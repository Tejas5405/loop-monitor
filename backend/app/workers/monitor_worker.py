"""Pulse monitoring worker — background process that runs due health checks.

The worker claims monitors with a lease, performs the (slow) HTTP check outside
the database transaction, and persists results in short transactions. If the
worker dies mid-check the lease expires and another worker reclaims the monitor.

Exposes /metrics on a separate port (default 9101) and writes a heartbeat row so
liveness and queue depth are observable from the API/DB.
"""

import asyncio
import os
import signal
import socket
import sys
import threading
import time
import traceback
from datetime import UTC, datetime, timedelta

from prometheus_client import start_http_server
from sqlalchemy import func, or_, update
from sqlmodel import Session, select

from app.core.config import settings
from app.core.database import engine
from app.models.db import Monitor, User, WorkerHeartbeat
from app.monitoring.checker import MonitorChecker
from app.services import incident as incident_service
from app.services import monitor as monitor_service
from app.services import notification as notification_service
from app.workers.metrics import (
    monitors_total,
    monitors_up,
    worker_active_jobs,
    worker_last_success_timestamp,
    worker_queued_monitors,
    worker_up,
)


def _aware(value: datetime | None) -> datetime | None:
    """Normalize a DB datetime to UTC-aware (SQLite returns naive values)."""
    if value is not None and value.tzinfo is None:
        return value.replace(tzinfo=UTC)
    return value


class MonitorWorker:
    """Background worker that claims due monitors and runs real HTTP checks."""

    def __init__(
        self,
        poll_interval: int | None = None,
        concurrency: int | None = None,
        worker_id: str | None = None,
        lease_seconds: int | None = None,
        metrics_port: int | None = None,
    ):
        self.poll_interval = poll_interval or settings.monitoring_interval_seconds
        configured = concurrency or settings.monitoring_concurrency
        # Never exceed the configured global concurrency cap.
        self.concurrency = max(1, min(configured, settings.monitoring_concurrency))
        self.worker_id = worker_id or f"{socket.gethostname()}:{os.getpid()}"
        self.lease_seconds = lease_seconds or max(30, settings.monitoring_timeout_seconds * 3)
        self.metrics_port = metrics_port or settings.worker_metrics_port
        self._running = False
        self._checker = MonitorChecker(timeout_seconds=settings.monitoring_timeout_seconds)
        self._hostname = socket.gethostname()
        self._started_at = datetime.now(UTC)
        self._last_success_at: datetime | None = None
        self._active_jobs = 0
        self._queued = 0

        # Graceful shutdown state machine.
        #   RUNNING    - normal claim/check/publish loop
        #   STOP_REQUESTED - signal received; stop claiming new monitors
        #   DRAINING   - in-flight checks completing; no new claims
        #   STOPPED    - drain complete; process exiting
        #   FORCED_TERMINATION - drain timeout exceeded; yielding to stopTimeout
        self._shutdown_state: str = "RUNNING"
        self._drain_timeout: int = settings.worker_drain_timeout_seconds
        self._stop = asyncio.Event()
        self._stop_event = threading.Event()
        self._drain_tasks: set[asyncio.Task] = set()
        self._loop: asyncio.AbstractEventLoop | None = None
        self._forced_termination = False

    def _request_shutdown(self) -> None:
        """Request graceful shutdown.

        Safe to call from the main-thread signal handler or from tests. The
        asyncio event is updated through ``call_soon_threadsafe`` so the loop
        wakes up even when the signal arrives while it is blocked in epoll.
        """
        if self._shutdown_state == "RUNNING":
            self._shutdown_state = "STOP_REQUESTED"
        self._stop_event.set()
        loop = self._loop
        if loop is not None and not loop.is_closed():
            try:
                loop.call_soon_threadsafe(self._stop.set)
            except RuntimeError:
                self._stop.set()
        else:
            self._stop.set()
        print(
            f"[worker] shutdown requested (id={self.worker_id}); shutdown state={self._shutdown_state}",
            file=sys.stderr,
            flush=True,
        )

    def _install_signal_handlers(self, loop: asyncio.AbstractEventLoop) -> None:
        """Register SIGTERM/SIGINT handlers on the loop's main thread.

        ``signal.signal`` is used (rather than ``loop.add_signal_handler``) so
        the handler is delivered reliably regardless of which process is PID 1.
        The worker must be in the foreground (entrypoint uses ``exec``) so the
        kernel delivers the container's SIGTERM to this process directly.
        """
        self._loop = loop

        def _handle_signal(signum: int, frame: object) -> None:
            self._request_shutdown()

        try:
            signal.signal(signal.SIGTERM, _handle_signal)
            signal.signal(signal.SIGINT, _handle_signal)
        except ValueError:
            print(
                "[worker] warning: cannot install signal handlers outside the main thread",
                file=sys.stderr,
                flush=True,
            )

    def run(self) -> None:
        print(f"[worker] run() started (id={self.worker_id})", file=sys.stderr, flush=True)
        self._running = True
        worker_up.set(1)

        try:
            start_http_server(self.metrics_port)
        except OSError as exc:
            print(f"[worker] metrics server on :{self.metrics_port} unavailable: {exc}", file=sys.stderr)

        loop = asyncio.new_event_loop()
        asyncio.set_event_loop(loop)
        self._loop = loop
        self._stop = asyncio.Event()
        self._stop_event.clear()

        self._install_signal_handlers(loop)

        heartbeat = threading.Thread(target=self._heartbeat_loop, daemon=True)
        heartbeat.start()

        try:
            loop.run_until_complete(self._run_loop())
        finally:
            print("[worker] run_loop done, shutting down", flush=True)
            worker_up.set(0)
            loop.close()
            # Stop the heartbeat thread and write a final heartbeat so
            # observability reflects the orderly shutdown.
            self._stop_event.set()
            heartbeat.join(timeout=5)
            final_status = "forced_termination" if self._forced_termination else "stopped"
            try:
                self._write_heartbeat(status=final_status)
            except Exception as exc:  # noqa: BLE001
                print(f"[worker] final heartbeat error: {exc}", file=sys.stderr)
            print(f"[worker] run() exiting ({final_status})", flush=True)

    async def _run_loop(self) -> None:
        while not self._stop.is_set() and not self._stop_event.is_set():
            try:
                await self._tick()
            except Exception:  # noqa: BLE001
                traceback.print_exc()
            try:
                await asyncio.wait_for(self._stop.wait(), timeout=self.poll_interval)
            except TimeoutError:
                pass

        # Drain phase: stop accepting new claims, let in-flight jobs finish.
        self._shutdown_state = "DRAINING"
        print(f"[worker] drain start (in_flight={len(self._drain_tasks)})", flush=True)
        if self._drain_tasks:
            try:
                await asyncio.wait_for(
                    asyncio.gather(*self._drain_tasks, return_exceptions=True),
                    timeout=self._drain_timeout,
                )
            except TimeoutError:
                self._forced_termination = True
                self._shutdown_state = "FORCED_TERMINATION"
                print(
                    f"[worker] drain timed out after {self._drain_timeout}s; "
                    "leaving leases to expire instead of releasing them mid-check",
                    flush=True,
                )
                return
        self._shutdown_state = "STOPPED"
        print("[worker] drain complete", flush=True)
        self._release_own_leases()

    def _update_monitor_gauges(self) -> None:
        total_statement = select(func.count(Monitor.id))
        up_statement = select(func.count(Monitor.id)).where(Monitor.current_status == "up")
        with Session(engine) as session:
            monitors_total.set(int(session.exec(total_statement).one()))
            monitors_up.set(int(session.exec(up_statement).one()))

    def _count_due(self, now: datetime) -> int:
        statement = select(func.count(Monitor.id)).where(
            Monitor.enabled.is_(True),
            Monitor.next_check_at <= now,
            or_(Monitor.lease_expires_at.is_(None), Monitor.lease_expires_at <= now),
        )
        with Session(engine) as session:
            return int(session.exec(statement).one())

    async def _tick(self) -> None:
        while not self._stop.is_set() and not self._stop_event.is_set():
            available = self.concurrency - self._active_jobs
            if available <= 0:
                try:
                    await asyncio.wait_for(self._stop.wait(), timeout=0.1)
                except TimeoutError:
                    pass
                continue
            if self._shutdown_state != "RUNNING":
                # Stop accepting new claims once shutting down; let in-flight
                # jobs drain instead.
                return

            now = datetime.now(UTC)
            with Session(engine) as session:
                due = monitor_service.claim_due_monitors(
                    session,
                    limit=available,
                    now=now,
                    lease_seconds=self.lease_seconds,
                    worker_id=self.worker_id,
                    commit=True,
                )
                due_ids = [monitor.id for monitor in due]
            worker_queued_monitors.set(self._queued)
            self._update_monitor_gauges()

            with Session(engine) as session:
                notification_service.retry_due_notifications(session, now)

            if not due_ids:
                return

            # Fire each check as a tracked task so the drain phase can await
            # them with a bounded timeout. Claims are already leased, so
            # parallel checks cannot duplicate work.
            for monitor_id in due_ids:
                task = asyncio.create_task(self._process_monitor(monitor_id))
                self._drain_tasks.add(task)
                task.add_done_callback(self._drain_tasks.discard)

            # Yield so in-flight tasks can update _active_jobs (and release
            # their leases) before we re-check capacity and claim the next
            # batch. This keeps the concurrency cap enforced without blocking
            # on a hung check.
            await asyncio.sleep(0)

    async def _process_monitor(self, monitor_id: int) -> None:
        self._active_jobs += 1
        worker_active_jobs.set(self._active_jobs)
        try:
            with Session(engine) as session:
                monitor = session.get(Monitor, monitor_id)
                if monitor is None:
                    return
                now = datetime.now(UTC)
                lease_expires_at = _aware(monitor.lease_expires_at)
                if monitor.claimed_by != self.worker_id or (lease_expires_at is not None and lease_expires_at < now):
                    # Lease was lost or reassigned; do not double-check.
                    return

                # A per-monitor timeout can exceed the global worker timeout,
                # so extend the lease before the slow request. The conditional
                # update prevents overwriting a lease reassigned meanwhile.
                extended_lease = now + timedelta(seconds=max(self.lease_seconds, monitor.timeout_seconds * 3 + 30))
                renewed = session.execute(
                    update(Monitor)
                    .where(Monitor.id == monitor.id, Monitor.claimed_by == self.worker_id)
                    .values(lease_expires_at=extended_lease)
                )
                if renewed.rowcount != 1:
                    return
                session.commit()

                result = await asyncio.to_thread(
                    self._checker.check,
                    monitor.url,
                    method=monitor.http_method,
                    expected_status_code=monitor.expected_status_code,
                    timeout_seconds=monitor.timeout_seconds,
                )
                persisted = monitor_service.update_monitor_after_check(
                    session,
                    monitor,
                    lease_owner=self.worker_id,
                    status_code=result.status_code,
                    latency_ms=result.latency_ms,
                    success=result.success,
                    error_message=result.error_message,
                    response_size_bytes=result.response_size_bytes,
                    now=now,
                )
                if persisted is None:
                    return
                session.refresh(monitor)
                owner = session.get(User, monitor.user_id)
                recipient = owner.email if owner is not None and owner.is_active else None
                incident_service.process_incident_state(
                    session,
                    monitor,
                    success=result.success,
                    check_error=result.error_message,
                    now=now,
                    recipient=recipient,
                )
                if result.success:
                    self._last_success_at = now
                    worker_last_success_timestamp.set(now.timestamp())
        except Exception:  # noqa: BLE001
            traceback.print_exc()
        finally:
            self._active_jobs -= 1
            worker_active_jobs.set(self._active_jobs)

    def _heartbeat_loop(self) -> None:
        while not self._stop_event.is_set():
            try:
                self._write_heartbeat()
            except Exception as exc:  # noqa: BLE001
                print(f"[worker] heartbeat error: {exc}", file=sys.stderr)
            time.sleep(max(1, settings.worker_heartbeat_seconds))

    def _write_heartbeat(self, status: str = "healthy") -> None:
        now = datetime.now(UTC)
        with Session(engine) as session:
            heartbeat = session.exec(select(WorkerHeartbeat).where(WorkerHeartbeat.worker_id == self.worker_id)).first()
            if heartbeat is None:
                heartbeat = WorkerHeartbeat(
                    worker_id=self.worker_id,
                    hostname=self._hostname,
                    started_at=self._started_at,
                    last_success_at=self._last_success_at,
                )
                session.add(heartbeat)
            heartbeat.hostname = self._hostname
            heartbeat.last_seen_at = now
            heartbeat.active_jobs = self._active_jobs
            heartbeat.queued_count = self._queued
            heartbeat.last_success_at = self._last_success_at
            heartbeat.status = status
            session.commit()

    def _release_own_leases(self) -> None:
        """Defensively release leases still held by this worker.

        Only called after drain, when no check is executing, so this never
        releases a lease mid-check (requirement 4). Expired leases are reclaimed
        by another worker via ``claim_due_monitors``.
        """
        with Session(engine) as session:
            session.execute(
                update(Monitor)
                .where(Monitor.claimed_by == self.worker_id)  # type: ignore[arg-type]
                .values(claimed_by=None, claimed_at=None, lease_expires_at=None)
            )
            session.commit()


def main() -> int:
    worker = MonitorWorker(
        poll_interval=settings.monitoring_interval_seconds,
        concurrency=settings.monitoring_concurrency,
    )
    print(f"[worker] Pulse monitoring worker starting (id={worker.worker_id})...")
    worker.run()
    return 1 if worker._forced_termination else 0


if __name__ == "__main__":
    sys.exit(main())
