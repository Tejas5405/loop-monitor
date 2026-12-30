"""Concurrency tests for atomic monitor claims on PostgreSQL.

SQLite has no row-level locks, so these tests require a real PostgreSQL
instance (DATABASE_TEST_URL) and are skipped otherwise. They verify that
``claim_due_monitors`` uses ``SELECT ... FOR UPDATE SKIP LOCKED`` so N worker
threads cannot claim the same monitor, and that a row locked by another
transaction is skipped rather than waited on.
"""

import os
import threading
import time
import uuid
from datetime import UTC, datetime, timedelta

import pytest
from app.models.db import CheckResult, Monitor, User
from app.services.monitor import claim_due_monitors
from sqlmodel import Session, delete, select

PG_URL = os.environ.get("DATABASE_TEST_URL", "")
pytestmark = pytest.mark.skipif(not PG_URL.startswith("postgres"), reason="PostgreSQL required")


def _engine():
    from sqlmodel import create_engine

    return create_engine(PG_URL, pool_size=16, max_overflow=0, pool_pre_ping=True)


def _reset(engine) -> None:
    with Session(engine) as session:
        session.exec(delete(CheckResult))
        session.exec(delete(Monitor))
        session.exec(delete(User))
        session.commit()


def _seed(engine, count: int) -> tuple[int, list[int]]:
    now = datetime.now(UTC)
    with Session(engine) as session:
        user = User(email=f"conc-{uuid.uuid4()}@example.com", hashed_password="x", is_active=True)
        session.add(user)
        session.commit()
        session.refresh(user)
        monitors = [
            Monitor(
                user_id=user.id,
                name=f"concurrent-{index}",
                url="https://example.com",
                interval_seconds=60,
                timeout_seconds=5,
                next_check_at=now - timedelta(seconds=30),
                current_status="unknown",
            )
            for index in range(count)
        ]
        session.add_all(monitors)
        session.commit()
        ids = list(session.exec(select(Monitor.id).where(Monitor.user_id == user.id)).all())
    return user.id, ids


def _cleanup(engine, user_id: int) -> None:
    with Session(engine) as session:
        owned_monitor_ids = select(Monitor.id).where(Monitor.user_id == user_id)
        session.exec(delete(CheckResult).where(CheckResult.monitor_id.in_(owned_monitor_ids)))
        session.exec(delete(Monitor).where(Monitor.user_id == user_id))
        session.exec(delete(User).where(User.id == user_id))
        session.commit()


def test_concurrent_claims_are_exclusive_and_complete():
    engine = _engine()
    user_id: int | None = None
    try:
        _reset(engine)
        user_id, monitor_ids = _seed(engine, 24)
        worker_count = 8
        per_worker = 4
        barrier = threading.Barrier(worker_count)
        results: list[list[int]] = [[] for _ in range(worker_count)]
        errors: list[BaseException] = []

        def claim(index: int) -> None:
            try:
                with Session(engine) as session:
                    barrier.wait(timeout=10)
                    claimed = claim_due_monitors(
                        session,
                        limit=per_worker,
                        now=datetime.now(UTC),
                        lease_seconds=30,
                        worker_id=f"worker-{index}",
                        commit=True,
                    )
                    results[index] = [monitor.id for monitor in claimed]
            except BaseException as exc:  # noqa: BLE001
                errors.append(exc)

        threads = [threading.Thread(target=claim, args=(i,)) for i in range(worker_count)]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join(timeout=20)

        assert not errors, errors
        assert all(not thread.is_alive() for thread in threads)

        flat = [monitor_id for result in results for monitor_id in result]
        assert len(flat) == len(monitor_ids)
        assert sorted(flat) == sorted(monitor_ids)
        assert len(set(flat)) == len(flat)

        with Session(engine) as session:
            rows = session.exec(select(Monitor).where(Monitor.user_id == user_id)).all()
            assert len(rows) == len(monitor_ids)
            assert all(row.claimed_by is not None for row in rows)
            assert all(row.lease_expires_at is not None for row in rows)
            assert all(row.claimed_by.startswith("worker-") for row in rows)

        with Session(engine) as session:
            assert claim_due_monitors(
                session,
                limit=100,
                now=datetime.now(UTC),
                lease_seconds=30,
                worker_id="worker-late",
                commit=True,
            ) == []
    finally:
        if user_id is not None:
            _cleanup(engine, user_id)


def test_claim_skips_rows_locked_by_another_transaction():
    engine = _engine()
    user_id: int | None = None
    try:
        _reset(engine)
        now = datetime.now(UTC)
        with Session(engine) as session:
            user = User(email=f"lock-{uuid.uuid4()}@example.com", hashed_password="x", is_active=True)
            session.add(user)
            session.commit()
            session.refresh(user)
            user_id = user.id
            locked_monitor = Monitor(
                user_id=user.id,
                name="locked",
                url="https://example.com",
                interval_seconds=60,
                timeout_seconds=5,
                next_check_at=now - timedelta(seconds=60),
                current_status="unknown",
            )
            free_monitor = Monitor(
                user_id=user.id,
                name="free",
                url="https://example.com",
                interval_seconds=60,
                timeout_seconds=5,
                next_check_at=now - timedelta(seconds=30),
                current_status="unknown",
            )
            session.add_all([locked_monitor, free_monitor])
            session.commit()
            session.flush()
            locked_id = locked_monitor.id
            free_id = free_monitor.id

        holder_locked = threading.Event()
        release_holder = threading.Event()

        def hold_lock() -> None:
            with Session(engine) as session:
                session.exec(select(Monitor).where(Monitor.id == locked_id).with_for_update())
                holder_locked.set()
                release_holder.wait(timeout=10)

        holder = threading.Thread(target=hold_lock)
        holder.start()
        assert holder_locked.wait(timeout=5), "holder did not acquire the row lock"

        started = time.monotonic()
        with Session(engine) as session:
            claimed = claim_due_monitors(
                session,
                limit=2,
                now=datetime.now(UTC),
                lease_seconds=30,
                worker_id="worker-skipper",
                commit=True,
            )
            claimed_ids = [monitor.id for monitor in claimed]
        elapsed = time.monotonic() - started

        assert elapsed < 5, f"claim blocked for {elapsed:.1f}s; SKIP LOCKED not applied"
        assert claimed_ids == [free_id]

        release_holder.set()
        holder.join(timeout=5)
    finally:
        if user_id is not None:
            _cleanup(engine, user_id)