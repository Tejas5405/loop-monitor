"""Monitor CRUD and ownership services."""

from datetime import UTC, datetime, timedelta

from sqlalchemy import or_
from sqlmodel import Session, func, select

from app.core.config import settings
from app.core.metrics import record_check, set_monitor_status
from app.core.ssrf import SSRFError, validate_url_for_monitoring
from app.models.db import CheckResult, Incident, Monitor
from app.schemas import MonitorCreate, MonitorRead, MonitorUpdate


def _validate_monitor_url(url: str) -> None:
    try:
        validate_url_for_monitoring(url)
    except SSRFError as exc:
        raise ValueError(f"Monitor URL rejected by SSRF protection: {exc}") from exc


def compute_next_check_at(monitor: MonitorCreate, now: datetime | None = None) -> datetime:
    now = now or datetime.now(UTC)
    return now + timedelta(seconds=monitor.interval_seconds)


def create_monitor(session: Session, user_id: int, monitor_in: MonitorCreate) -> Monitor:
    _validate_monitor_url(str(monitor_in.url))
    existing = session.exec(select(func.count(Monitor.id)).where(Monitor.user_id == user_id)).one()
    existing = session.exec(select(func.count(Monitor.id)).where(Monitor.user_id == user_id)).one()
    if existing >= settings.max_monitors_per_user:
        raise ValueError(f"Monitor quota exceeded (max {settings.max_monitors_per_user} per user)")

    now = datetime.now(UTC)
    monitor = Monitor(
        user_id=user_id,
        name=monitor_in.name,
        url=str(monitor_in.url),
        monitor_type=monitor_in.monitor_type,
        interval_seconds=monitor_in.interval_seconds,
        http_method=monitor_in.http_method,
        timeout_seconds=monitor_in.timeout_seconds,
        expected_status_code=monitor_in.expected_status_code,
        enabled=monitor_in.enabled,
        is_public=monitor_in.is_public,
        failure_threshold=monitor_in.failure_threshold,
        next_check_at=compute_next_check_at(monitor_in, now),
        current_status="unknown",
    )
    session.add(monitor)
    session.commit()
    session.refresh(monitor)
    return monitor


def get_monitor(session: Session, monitor_id: int) -> Monitor | None:
    return session.get(Monitor, monitor_id)


def get_monitors_by_user(session: Session, user_id: int, offset: int = 0, limit: int = 100) -> list[Monitor]:
    return session.exec(select(Monitor).where(Monitor.user_id == user_id).offset(offset).limit(limit)).all()


def count_monitors_by_user(session: Session, user_id: int) -> int:
    return session.exec(select(func.count(Monitor.id)).where(Monitor.user_id == user_id)).one()


def update_monitor(session: Session, monitor: Monitor, monitor_in: MonitorUpdate) -> Monitor:
    data = monitor_in.model_dump(exclude_unset=True)
    final_url = str(data["url"]) if data.get("url") is not None else monitor.url
    _validate_monitor_url(final_url)
    for field, value in data.items():
        if field == "url" and value is not None:
            value = str(value)
        setattr(monitor, field, value)
    monitor.updated_at = datetime.now(UTC)
    session.add(monitor)
    session.commit()
    session.refresh(monitor)
    return monitor


def delete_monitor(session: Session, monitor: Monitor) -> None:
    session.delete(monitor)
    session.commit()


def owns_monitor(monitor: Monitor, user_id: int) -> bool:
    return monitor.user_id == user_id


def monitor_to_read(monitor: Monitor) -> MonitorRead:
    return MonitorRead.model_validate(monitor)


def claim_due_monitors(
    session: Session,
    limit: int,
    now: datetime,
    *,
    lease_seconds: int | None = None,
    worker_id: str = "worker",
    commit: bool = False,
) -> list[Monitor]:
    """Atomically claim monitors due for checking.

    Uses ``SELECT ... FOR UPDATE SKIP LOCKED`` so multiple worker instances
    cannot claim the same check concurrently. Each claim is paired with a lease
    (``lease_expires_at``); if a worker dies mid-check the lease expires and
    another worker reclaims the monitor. The caller must commit (the worker
    does) before performing the slow HTTP request.
    """
    lease_seconds = lease_seconds or max(30, settings.monitoring_timeout_seconds * 3)

    statement = (
        select(Monitor)
        .where(Monitor.enabled.is_(True))
        .where(
            # Eligible when the monitor is due and has no live lease. The
            # lease condition must be ANDed with due-time: an expired lease on
            # a not-yet-due monitor must not be reclaimed early.
            or_(Monitor.lease_expires_at.is_(None), Monitor.lease_expires_at <= now),
            Monitor.next_check_at <= now,
        )
        .order_by(Monitor.next_check_at)
        .limit(limit)
    )
    if session.get_bind().dialect.name == "postgresql":
        statement = statement.with_for_update(skip_locked=True)
    monitors = list(session.exec(statement).all())

    lease_until = now + timedelta(seconds=lease_seconds)
    for monitor in monitors:
        monitor.claimed_by = worker_id
        monitor.claimed_at = now
        monitor.lease_expires_at = lease_until

    if commit:
        session.commit()
    return monitors


def update_monitor_after_check(
    session: Session,
    monitor: Monitor,
    *,
    lease_owner: str | None = None,
    status_code: int | None,
    latency_ms: float | None,
    success: bool,
    error_message: str | None,
    response_size_bytes: int | None,
    now: datetime,
) -> CheckResult | None:
    """Persist a check result and update monitor health state."""
    if lease_owner is not None:
        locked = session.exec(
            select(Monitor).where(Monitor.id == monitor.id).with_for_update()
        ).first()
        if locked is None or locked.claimed_by != lease_owner:
            return None

    result = CheckResult(
        monitor_id=monitor.id,
        status_code=status_code,
        latency_ms=latency_ms,
        success=1 if success else 0,
        error_message=error_message,
        checked_at=now,
        response_size_bytes=response_size_bytes,
    )
    session.add(result)

    monitor.last_checked_at = now
    monitor.next_check_at = now + timedelta(seconds=monitor.interval_seconds)
    if success:
        monitor.current_status = "up"
        monitor.consecutive_failures = 0
    else:
        monitor.consecutive_failures += 1
        if monitor.consecutive_failures >= monitor.failure_threshold:
            monitor.current_status = "down"
        else:
            monitor.current_status = "degraded"

    # Release the lease once the check has been persisted.
    monitor.claimed_by = None
    monitor.claimed_at = None
    monitor.lease_expires_at = None

    session.add(monitor)
    session.commit()
    session.refresh(result)
    session.refresh(monitor)

    outcome = "up" if success else "down"
    record_check(str(monitor.id), outcome, latency_ms)
    set_monitor_status(str(monitor.id), success)

    return result


def get_active_incident_for_monitor(session: Session, monitor_id: int) -> Incident | None:
    return session.exec(
        select(Incident).where(
            Incident.monitor_id == monitor_id,
            Incident.state.in_(["open", "resolving"]),
        )
    ).first()
