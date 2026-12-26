"""Incident state machine and recovery logic."""

from datetime import UTC, datetime

from sqlmodel import Session

from app.core.metrics import record_incident
from app.models.db import Incident, IncidentState, Monitor
from app.services.notification import build_down_alert_body, build_recovery_alert_body, send_email


def create_incident(
    session: Session,
    monitor: Monitor,
    *,
    started_at: datetime,
    check_error: str | None = None,
    recipient: str | None = None,
) -> Incident:
    """Create a new open incident for a monitor. Duplicate prevention is the
    caller's responsibility (only call when no active incident exists)."""
    incident = Incident(
        monitor_id=monitor.id,
        title=f"Service down: {monitor.name}",
        description=(
            f"{monitor.name} ({monitor.url}) has failed " f"{monitor.consecutive_failures} consecutive check(s)."
        ),
        state=IncidentState.open,
        failure_count=monitor.consecutive_failures,
        started_at=started_at,
    )
    session.add(incident)
    session.commit()
    session.refresh(incident)
    record_incident(str(monitor.id))

    if recipient:
        send_email(
            session,
            monitor=monitor,
            incident=incident,
            recipient=recipient,
            subject=f"[Pulse] Incident opened: {monitor.name}",
            body=build_down_alert_body(monitor, check_error),
        )
    return incident


def resolve_incident(
    session: Session,
    incident: Incident,
    *,
    resolved_at: datetime,
    recipient: str | None = None,
) -> Incident:
    """Transition an incident to resolved and record resolution duration."""
    incident.state = IncidentState.resolved
    incident.resolved_at = resolved_at
    started_at = incident.started_at
    if started_at.tzinfo is None:
        started_at = started_at.replace(tzinfo=UTC)
    resolved = resolved_at
    if resolved.tzinfo is None:
        resolved = resolved.replace(tzinfo=UTC)
    delta = (resolved - started_at).total_seconds()
    incident.resolution_duration_seconds = delta
    session.add(incident)
    session.commit()
    session.refresh(incident)

    monitor = session.get(Monitor, incident.monitor_id)
    if recipient and monitor:
        send_email(
            session,
            monitor=monitor,
            incident=incident,
            recipient=recipient,
            subject=f"[Pulse] Incident resolved: {monitor.name}",
            body=build_recovery_alert_body(monitor),
        )
    return incident


def process_incident_state(
    session: Session,
    monitor: Monitor,
    *,
    success: bool,
    check_error: str | None = None,
    now: datetime,
    recipient: str | None = None,
) -> Incident | None:
    """Decide whether to open, keep open, or resolve an incident based on the
    latest check result. Returns the incident if state changed, else None."""
    active = _get_active(session, monitor.id)

    if success:
        if active and active.state in (IncidentState.open, IncidentState.resolving):
            return resolve_incident(session, active, resolved_at=now, recipient=recipient)
        return None

    # Check failed.
    if active:
        active.failure_count = monitor.consecutive_failures
        session.add(active)
        session.commit()
        return active
    # No active incident: open a new one once threshold is met.
    if monitor.consecutive_failures >= monitor.failure_threshold:
        return create_incident(session, monitor, started_at=now, check_error=check_error, recipient=recipient)
    return None


def _get_active(session: Session, monitor_id: int) -> Incident | None:
    return session.exec(
        __import__("sqlmodel")
        .select(Incident)
        .where(
            Incident.monitor_id == monitor_id,
            Incident.state.in_([IncidentState.open, IncidentState.resolving]),
        )
    ).first()
