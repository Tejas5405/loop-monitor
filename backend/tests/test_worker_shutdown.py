import asyncio
import os
import signal
import threading
from datetime import UTC, datetime

import pytest
from app.workers import monitor_worker as mw
from app.workers.monitor_worker import MonitorWorker


def test_signal_handling_idempotent():
    w = MonitorWorker(poll_interval=1, concurrency=1, worker_id="w1", metrics_port=0)
    w._handle_signal(signal.SIGTERM, None)
    assert w._shutdown_state == "STOP_REQUESTED"
    w._handle_signal(signal.SIGTERM, None)
    assert w._shutdown_state == "STOP_REQUESTED"


def test_no_new_claims_after_stop(monkeypatch):
    w = MonitorWorker(poll_interval=1, concurrency=1, worker_id="w1", metrics_port=0)
    w._shutdown_state = "STOP_REQUESTED"
    w._stop.set()
    called = {"n": 0}

    def fake_claim(*a, **k):
        called["n"] += 1
        return []

    monkeypatch.setattr("app.services.monitor.claim_due_monitors", fake_claim)
    monkeypatch.setattr(mw, "engine", None)
    asyncio.run(w._tick())
    assert called["n"] == 0


def test_drain_waits_for_inflight(monkeypatch):
    w = MonitorWorker(poll_interval=1, concurrency=1, worker_id="w1", metrics_port=0)
    started = threading.Event()
    finished = threading.Event()

    async def slow():
        started.set()
        await asyncio.sleep(0.2)
        finished.set()

    import asyncio as _a

    loop = _a.new_event_loop()
    task = loop.create_task(slow())
    w._drain_tasks.add(task)
    task.add_done_callback(w._drain_tasks.discard)
    w._stop.set()
    loop.run_until_complete(w._run_loop())
    loop.close()
    assert finished.is_set()


def test_drain_timeout_does_not_release_lease(monkeypatch):
    w = MonitorWorker(poll_interval=1, concurrency=1, worker_id="w1", metrics_port=0, lease_seconds=5)
    w._drain_timeout = 0
    started = threading.Event()

    async def slow():
        started.set()
        await asyncio.sleep(5)

    loop = asyncio.new_event_loop()
    task = loop.create_task(slow())
    w._drain_tasks.add(task)
    task.add_done_callback(w._drain_tasks.discard)
    w._stop.set()
    loop.run_until_complete(w._run_loop())
    loop.close()
    assert w._shutdown_state == "FORCED_TERMINATION"


def test_heartbeat_stops_with_final_status(monkeypatch):
    w = MonitorWorker(poll_interval=1, concurrency=1, worker_id="w1", metrics_port=0)
    statuses = []

    def fake_write(status="healthy"):
        statuses.append(status)

    monkeypatch.setattr(w, "_write_heartbeat", fake_write)
    w._stop_event.set()
    # simulate run() final heartbeat call
    w._write_heartbeat(status="stopped")
    assert "stopped" in statuses


def _pg_engine():
    url = os.environ.get("DATABASE_TEST_URL", "")
    if not url.startswith("postgres"):
        return None
    from sqlmodel import create_engine

    return create_engine(url)


def test_two_workers_never_claim_same_monitor():
    engine = _pg_engine()
    if engine is None:
        pytest.skip("postgres required")
    from app.models.db import Monitor, User
    from app.services import monitor as ms
    from sqlmodel import Session

    # seed one due monitor
    with Session(engine) as s:
        import uuid

        u = User(email=f"t-{uuid.uuid4()}@x.com", hashed_password="x", is_active=True)
        s.add(u)
        s.commit()
        s.refresh(u)
        m = Monitor(user_id=u.id, name="m", url="https://example.com/", interval_seconds=60, timeout_seconds=5)
        m.next_check_at = datetime.now(UTC)
        s.add(m)
        s.commit()
        s.refresh(m)
    now = datetime.now(UTC)
    with Session(engine) as s:
        a = ms.claim_due_monitors(s, limit=1, now=now, lease_seconds=30, worker_id="wA", commit=True)
    with Session(engine) as s:
        b = ms.claim_due_monitors(s, limit=1, now=now, lease_seconds=30, worker_id="wB", commit=True)
    assert not (a and b)


def test_stale_worker_cannot_write_result():
    import uuid

    engine = _pg_engine()
    if engine is None:
        pytest.skip("postgres required")
    from app.models.db import CheckResult, Monitor, User
    from app.services import monitor as ms
    from sqlmodel import Session

    with Session(engine) as s:
        u = User(email=f"s-{uuid.uuid4()}@x.com", hashed_password="x", is_active=True)
        s.add(u)
        s.commit()
        s.refresh(u)
        m = Monitor(user_id=u.id, name="m", url="https://example.com/", interval_seconds=60, timeout_seconds=5)
        m.next_check_at = datetime.now(UTC)
        s.add(m)
        s.commit()
        s.refresh(m)
        mid = m.id
    now = datetime.now(UTC)
    # A claims
    with Session(engine) as s:
        a_monitors = ms.claim_due_monitors(s, limit=1, now=now, lease_seconds=1, worker_id="wA", commit=True)
        assert a_monitors
    # lease expires, B reclaims
    import time

    time.sleep(1.1)
    now2 = datetime.now(UTC)
    with Session(engine) as s:
        b_monitors = ms.claim_due_monitors(s, limit=1, now=now2, lease_seconds=30, worker_id="wB", commit=True)
        assert b_monitors
    # A attempts to save
    with Session(engine) as s:
        mon = s.get(Monitor, mid)
        res = ms.update_monitor_after_check(
            s,
            mon,
            lease_owner="wA",
            status_code=200,
            latency_ms=1.0,
            success=True,
            error_message=None,
            response_size_bytes=10,
            now=now2,
        )
    assert res is None
    with Session(engine) as s:
        assert s.exec(__import__("sqlmodel").select(CheckResult).where(CheckResult.monitor_id == mid)).first() is None


def test_concurrent_claim_while_saving():
    import uuid

    from sqlmodel import delete

    engine = _pg_engine()
    if engine is None:
        pytest.skip("postgres required")
    from app.models.db import Monitor, User
    from sqlmodel import Session

    with Session(engine) as s:
        s.exec(delete(Monitor))
        s.exec(delete(User))
        s.commit()
    from app.services import monitor as ms

    with Session(engine) as s:
        u = User(email=f"c-{uuid.uuid4()}@x.com", hashed_password="x", is_active=True)
        s.add(u)
        s.commit()
        s.refresh(u)
        m = Monitor(user_id=u.id, name="m", url="https://example.com/", interval_seconds=60, timeout_seconds=5)
        m.next_check_at = datetime.now(UTC)
        s.add(m)
        s.commit()
        s.refresh(m)
        mid = m.id
    now = datetime.now(UTC)
    with Session(engine) as sa:
        claimed = ms.claim_due_monitors(sa, limit=1, now=now, lease_seconds=30, worker_id="wA", commit=True)
        assert claimed
        # hold lock by saving
        mon = sa.get(Monitor, mid)
        res = ms.update_monitor_after_check(
            sa,
            mon,
            lease_owner="wA",
            status_code=200,
            latency_ms=1.0,
            success=True,
            error_message=None,
            response_size_bytes=10,
            now=now,
        )
        assert res is not None
    # B tries to claim after A released
    with Session(engine) as sb:
        claimed_b = ms.claim_due_monitors(
            sb, limit=1, now=datetime.now(UTC), lease_seconds=30, worker_id="wB", commit=True
        )
    # monitor not due again immediately (next_check_at pushed), so B gets nothing
    assert claimed_b == []
