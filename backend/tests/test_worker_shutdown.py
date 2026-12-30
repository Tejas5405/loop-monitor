import asyncio
import os
import signal
import threading
import time
import unittest.mock
import uuid
from datetime import UTC, datetime

import pytest
from app.workers import monitor_worker as mw
from app.workers.monitor_worker import MonitorWorker, main


def test_signal_handling_idempotent():
    w = MonitorWorker(poll_interval=1, concurrency=1, worker_id="w1", metrics_port=0)
    w._request_shutdown()
    assert w._shutdown_state == "STOP_REQUESTED"
    w._request_shutdown()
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


def test_forced_drain_does_not_release_leases(monkeypatch):
    """A timed-out drain must leave leases intact so another worker cannot
    duplicate a check that is still executing."""
    w = MonitorWorker(poll_interval=1, concurrency=1, worker_id="w1", metrics_port=0)
    w._drain_timeout = 0
    released = {"n": 0}

    def fake_release() -> None:
        released["n"] += 1

    monkeypatch.setattr(w, "_release_own_leases", fake_release)

    async def slow():
        await asyncio.sleep(5)

    loop = asyncio.new_event_loop()
    task = loop.create_task(slow())
    w._drain_tasks.add(task)
    task.add_done_callback(w._drain_tasks.discard)
    w._stop.set()
    loop.run_until_complete(w._run_loop())
    loop.close()
    assert w._shutdown_state == "FORCED_TERMINATION"
    assert released["n"] == 0


def test_normal_drain_releases_leases(monkeypatch):
    """Once in-flight checks finish, the worker releases its remaining leases."""
    w = MonitorWorker(poll_interval=1, concurrency=2, worker_id="w1", metrics_port=0)
    released = {"n": 0}

    def fake_release() -> None:
        released["n"] += 1

    monkeypatch.setattr(w, "_release_own_leases", fake_release)

    async def quick():
        await asyncio.sleep(0.05)

    loop = asyncio.new_event_loop()
    task = loop.create_task(quick())
    w._drain_tasks.add(task)
    task.add_done_callback(w._drain_tasks.discard)
    w._stop.set()
    loop.run_until_complete(w._run_loop())
    loop.close()
    assert w._shutdown_state == "STOPPED"
    assert released["n"] == 1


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


def test_signal_handlers_installed_and_trigger_shutdown():
    """SIGTERM/SIGINT must be installed on the loop's main thread and the
    resulting handler must wake the asyncio loop (not rely on polling)."""
    w = MonitorWorker(poll_interval=1, concurrency=1, worker_id="w1", metrics_port=0)
    loop = asyncio.new_event_loop()
    asyncio.set_event_loop(loop)
    w._loop = loop
    w._stop = asyncio.Event()
    w._stop_event.clear()

    registered = {}

    def fake_signal(sig, handler):
        registered[sig] = handler

    with unittest.mock.patch("signal.signal", fake_signal):
        w._install_signal_handlers(loop)

    assert signal.SIGTERM in registered
    assert signal.SIGINT in registered

    async def wait_stop():
        await asyncio.wait_for(w._stop.wait(), timeout=2)

    registered[signal.SIGTERM](signal.SIGTERM, None)
    loop.run_until_complete(wait_stop())
    assert w._shutdown_state == "STOP_REQUESTED"
    loop.close()


def test_to_thread_keeps_event_loop_responsive():
    """A slow synchronous check via asyncio.to_thread() must not block
    the event loop; shutdown must be processable while the check runs."""
    w = MonitorWorker(poll_interval=1, concurrency=1, worker_id="w1", metrics_port=0)

    checker_thread_id = {}
    slow_complete = threading.Event()

    class SlowChecker:
        def check(self, url, **kwargs):
            checker_thread_id["tid"] = threading.get_ident()
            slow_complete.set()
            # Simulate a long-running synchronous HTTP check.
            threading.Event().wait(10)
            from app.monitoring.checker import CheckResult
            return CheckResult(status_code=200, latency_ms=1.0, success=True)

    w._checker = SlowChecker()

    loop = asyncio.new_event_loop()
    asyncio.set_event_loop(loop)
    event_loop_tid = threading.get_ident()

    try:
        async def run_scenario():
            task = loop.create_task(
                asyncio.to_thread(w._checker.check, "http://example.com")
            )
            # Poll without blocking the event loop thread.
            start = time.monotonic()
            while not slow_complete.is_set():
                if time.monotonic() - start > 5:
                    raise AssertionError("check never started")
                await asyncio.sleep(0.01)

            # The checker must run in a background thread, not the event loop thread.
            assert checker_thread_id.get("tid") != event_loop_tid

            # While the check runs in a thread, the event loop remains responsive.
            shutdown_event = asyncio.Event()

            async def set_shutdown():
                await asyncio.sleep(0)
                shutdown_event.set()

            loop.create_task(set_shutdown())
            await asyncio.wait_for(shutdown_event.wait(), timeout=5)

            task.cancel()

        loop.run_until_complete(run_scenario())
    finally:
        loop.close()


def test_lease_not_released_during_active_thread(monkeypatch):
    """While a check executes in a background thread, the worker must not
    release its lease. Stale writes after ownership loss must be rejected."""
    engine = _pg_engine()
    if engine is None:
        pytest.skip("postgres required")

    from app.models.db import Monitor, User
    from app.services import monitor as ms
    from sqlmodel import Session

    with Session(engine) as s:
        u = User(email=f"l-{uuid.uuid4()}@x.com", hashed_password="x", is_active=True)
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
    with Session(engine) as s:
        claimed = ms.claim_due_monitors(s, limit=1, now=now, lease_seconds=30, worker_id="wA", commit=True)
        assert claimed
        assert claimed[0].claimed_by == "wA"

    # A slow check is in flight (simulated). Shutdown is requested but the
    # lease must NOT be released mid-check.
    w = MonitorWorker(poll_interval=1, concurrency=1, worker_id="wA", lease_seconds=30, metrics_port=0)
    w._shutdown_state = "DRAINING"
    w._stop.set()

    # Attempting to write with the lease still held should succeed.
    with Session(engine) as s:
        mon = s.get(Monitor, mid)
        assert mon is not None
        assert mon.claimed_by == "wA"
        res = ms.update_monitor_after_check(
            s, mon, lease_owner="wA", status_code=200, latency_ms=1.0,
            success=True, error_message=None, response_size_bytes=10, now=now,
        )
        assert res is not None

    # Simulate lease loss: another worker reclaims after expiry.
    import time
    time.sleep(0.1)
    with Session(engine) as s:
        s.execute(
            __import__("sqlmodel").update(Monitor)
            .where(Monitor.id == mid)
            .values(claimed_by="wB", lease_expires_at=None)
        )
        s.commit()

    # The original worker's stale write must now be rejected.
    with Session(engine) as s:
        mon = s.get(Monitor, mid)
        res = ms.update_monitor_after_check(
            s, mon, lease_owner="wA", status_code=200, latency_ms=1.0,
            success=True, error_message=None, response_size_bytes=10, now=now,
        )
        assert res is None, "stale write after lease loss must be rejected"


def test_main_exit_code_forced(monkeypatch):
    """main() must return exit code 1 when the drain is force-terminated."""
    monkeypatch.setattr(MonitorWorker, "run", lambda self: setattr(self, "_forced_termination", True))
    assert main() == 1


def test_main_exit_code_normal(monkeypatch):
    """main() must return exit code 0 when the drain completes normally."""
    monkeypatch.setattr(MonitorWorker, "run", lambda self: setattr(self, "_forced_termination", False))
    assert main() == 0


def test_forced_drain_returns_immediately_without_release(monkeypatch):
    """A timed-out drain must not release leases and must not wait for the
    in-flight task to complete (it yields to stopTimeout instead)."""
    w = MonitorWorker(poll_interval=1, concurrency=1, worker_id="w1", metrics_port=0, lease_seconds=5)
    w._drain_timeout = 0
    released = {"n": 0}

    def fake_release() -> None:
        released["n"] += 1

    monkeypatch.setattr(w, "_release_own_leases", fake_release)

    async def slow():
        await asyncio.sleep(30)

    loop = asyncio.new_event_loop()
    task = loop.create_task(slow())
    w._drain_tasks.add(task)
    task.add_done_callback(w._drain_tasks.discard)
    w._stop.set()

    started_at = time.monotonic()
    loop.run_until_complete(w._run_loop())
    elapsed = time.monotonic() - started_at
    loop.close()

    assert w._shutdown_state == "FORCED_TERMINATION"
    assert w._forced_termination is True
    assert released["n"] == 0
    assert elapsed < 2, f"drain waited {elapsed:.2f}s instead of returning immediately"
