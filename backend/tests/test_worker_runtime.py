"""Worker notification wiring, duplicate suppression, and concurrency."""

import asyncio
from datetime import UTC, datetime, timedelta

from app.core.config import settings
from app.models.db import Monitor, Notification, User
from app.monitoring.checker import CheckResult
from app.services.monitor import claim_due_monitors
from app.workers import monitor_worker
from app.workers.monitor_worker import MonitorWorker
from sqlmodel import Session, SQLModel, create_engine, select


def _make_engine(tmp_path):
    engine = create_engine(
        f"sqlite:///{tmp_path / 'worker.db'}",
        connect_args={"check_same_thread": False},
    )
    SQLModel.metadata.create_all(engine)
    return engine


def _seed_monitors(engine, count: int) -> tuple[int, list[int]]:
    now = datetime.now(UTC)
    with Session(engine) as session:
        user = User(email="owner@example.com", hashed_password="x")
        session.add(user)
        session.commit()
        monitor_ids = []
        for index in range(count):
            monitor = Monitor(
                user_id=user.id,
                name=f"Monitor {index}",
                url="https://example.com",
                interval_seconds=60,
                http_method="GET",
                timeout_seconds=7,
                expected_status_code=204,
                failure_threshold=1,
                next_check_at=now - timedelta(seconds=1),
                current_status="unknown",
            )
            session.add(monitor)
            session.flush()
            monitor_ids.append(monitor.id)
        session.commit()
        return user.id, monitor_ids


def test_worker_notifies_owner_uses_monitor_settings_and_suppresses_duplicates(tmp_path, monkeypatch):
    engine = _make_engine(tmp_path)
    monkeypatch.setattr(monitor_worker, "engine", engine)
    monkeypatch.setattr(settings, "smtp_host", "")
    monkeypatch.setattr(settings, "smtp_user", "")
    monkeypatch.setattr(settings, "smtp_password", "")

    user_id, monitor_ids = _seed_monitors(engine, 1)
    monitor_id = monitor_ids[0]

    class FakeChecker:
        def __init__(self) -> None:
            self.calls: list[dict] = []

        def check(self, url: str, **kwargs) -> CheckResult:
            self.calls.append(kwargs)
            return CheckResult(
                status_code=500,
                latency_ms=12.5,
                success=False,
                error_message="HTTP 500 returned, expected 204",
                response_size_bytes=0,
                resolved_ips=["93.184.216.34"],
            )

    worker = MonitorWorker(worker_id="test-worker", concurrency=1)
    checker = FakeChecker()
    worker._checker = checker

    with Session(engine) as session:
        due = claim_due_monitors(
            session,
            limit=1,
            now=datetime.now(UTC),
            worker_id="test-worker",
            commit=True,
        )
        assert len(due) == 1
        asyncio.run(worker._process_monitor(due[0].id))

    with Session(engine) as session:
        notifications = session.exec(select(Notification)).all()
        assert len(notifications) == 1
        assert notifications[0].recipient == "owner@example.com"
        assert notifications[0].status == "skipped"
        assert session.get(User, user_id) is not None
        monitor = session.get(Monitor, monitor_id)
        assert monitor is not None
        assert monitor.current_status == "down"

    assert checker.calls[0]["method"] == "GET"
    assert checker.calls[0]["expected_status_code"] == 204
    assert checker.calls[0]["timeout_seconds"] == 7

    # A subsequent failure while an incident is open must not create a
    # second notification.
    with Session(engine) as session:
        monitor = session.get(Monitor, monitor_id)
        assert monitor is not None
        monitor.next_check_at = datetime.now(UTC) - timedelta(seconds=1)
        session.commit()
        due = claim_due_monitors(
            session,
            limit=1,
            now=datetime.now(UTC),
            worker_id="test-worker",
            commit=True,
        )
        assert len(due) == 1
        asyncio.run(worker._process_monitor(due[0].id))

    with Session(engine) as session:
        assert len(session.exec(select(Notification)).all()) == 1


def test_worker_processes_bounded_concurrency(tmp_path, monkeypatch):
    engine = _make_engine(tmp_path)
    monkeypatch.setattr(monitor_worker, "engine", engine)
    _, monitor_ids = _seed_monitors(engine, 5)

    worker = MonitorWorker(worker_id="concurrency-worker", concurrency=3, poll_interval=1)
    state = {"active": 0, "max_active": 0, "completed": 0}

    async def fake_process(monitor_id: int) -> None:
        worker._active_jobs += 1
        state["active"] += 1
        state["max_active"] = max(state["max_active"], state["active"])
        try:
            with Session(engine) as session:
                monitor = session.get(Monitor, monitor_id)
                assert monitor is not None
                monitor.lease_expires_at = None
                monitor.claimed_by = None
                monitor.next_check_at = datetime.now(UTC) + timedelta(hours=1)
                session.commit()
            await asyncio.sleep(0.01)
        finally:
            worker._active_jobs -= 1
            state["active"] -= 1
            state["completed"] += 1

    worker._process_monitor = fake_process

    async def run() -> None:
        await worker._tick()
        # _tick fires check tasks and returns; wait for them to complete so
        # the concurrency observations are stable before asserting.
        for _ in range(200):
            if state["completed"] == len(monitor_ids):
                return
            await asyncio.sleep(0.05)

    asyncio.run(run())

    assert state["max_active"] <= 3
    assert state["completed"] == len(monitor_ids)
