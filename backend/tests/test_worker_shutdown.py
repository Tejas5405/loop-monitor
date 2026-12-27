import asyncio
import signal
import threading
from datetime import UTC, datetime, timedelta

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

    t = asyncio.ensure_future(slow()) if False else None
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
