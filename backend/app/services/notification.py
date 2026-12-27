"""Notification service with SMTP delivery, retries, and honest status reporting."""

import logging
import smtplib
from datetime import UTC, datetime, timedelta
from email.message import EmailMessage

from sqlmodel import Session, select

from app.core.config import settings
from app.models.db import Incident, Monitor, Notification

logger = logging.getLogger("pulse.notifications")


def _smtp_configured() -> bool:
    return bool(settings.smtp_host and settings.smtp_user and settings.smtp_password)


def _attempt_send(
    session: Session,
    notification: Notification,
    *,
    monitor: Monitor,
    incident: Incident | None,
    recipient: str,
    subject: str,
    body: str,
) -> Notification:
    """Attempt one delivery, persisting the attempt count and next retry time."""
    now = datetime.now(UTC)
    notification.attempts += 1
    notification.last_attempt_at = now
    notification.status = "pending"
    session.add(notification)
    session.commit()

    if not _smtp_configured():
        # Be explicit: do not claim a send succeeded when no transport exists.
        notification.status = "skipped"
        notification.error_message = "SMTP not configured"
        notification.next_attempt_at = None
        session.add(notification)
        session.commit()
        return notification

    try:
        msg = EmailMessage()
        msg["From"] = settings.smtp_from
        msg["To"] = recipient
        msg["Subject"] = subject
        msg.set_content(body)

        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=10) as smtp:
            smtp.starttls()
            smtp.login(settings.smtp_user, settings.smtp_password)
            smtp.send_message(msg)
        notification.status = "sent"
        notification.sent_at = now
        notification.error_message = None
        notification.next_attempt_at = None
    except Exception as exc:  # noqa: BLE001
        error = str(exc)
        logger.error("Email delivery failed (attempt %d): %s", notification.attempts, error)
        notification.error_message = error
        if notification.attempts < settings.notification_max_attempts:
            notification.status = "pending"
            delay = 30 * (2 ** (notification.attempts - 1))
            notification.next_attempt_at = now + timedelta(seconds=delay)
        else:
            notification.status = "failed"
            notification.next_attempt_at = None

    session.add(notification)
    session.commit()
    return notification


def send_email(
    session: Session,
    *,
    monitor: Monitor,
    incident: Incident | None,
    recipient: str,
    subject: str,
    body: str,
) -> Notification:
    """Create and deliver a notification. Returns the persisted record."""
    notification = Notification(
        monitor_id=monitor.id,
        incident_id=incident.id if incident else None,
        channel="email",
        recipient=recipient,
        subject=subject,
        status="pending",
        attempts=0,
    )
    session.add(notification)
    session.commit()
    session.refresh(notification)
    return _attempt_send(
        session,
        notification,
        monitor=monitor,
        incident=incident,
        recipient=recipient,
        subject=subject,
        body=body,
    )


def retry_due_notifications(session: Session, now: datetime | None = None) -> list[Notification]:
    """Re-deliver notifications that are due and have attempts remaining."""
    now = now or datetime.now(UTC)
    statement = select(Notification).where(
        Notification.status == "pending",
        Notification.next_attempt_at.is_not(None),
        Notification.next_attempt_at <= now,
        Notification.attempts < settings.notification_max_attempts,
    )
    due = session.exec(statement).all()
    retried: list[Notification] = []
    for notification in due:
        monitor = session.get(Monitor, notification.monitor_id)
        if monitor is None:
            notification.status = "failed"
            notification.error_message = "Monitor no longer exists"
            notification.next_attempt_at = None
            session.add(notification)
            continue
        incident = session.get(Incident, notification.incident_id) if notification.incident_id else None
        _attempt_send(
            session,
            notification,
            monitor=monitor,
            incident=incident,
            recipient=notification.recipient,
            subject=notification.subject,
            body=(
                f"Pulse Alert for {monitor.name} ({monitor.url})\n"
                f"Previously failed delivery attempt {notification.attempts} of "
                f"{settings.notification_max_attempts}.\n"
            ),
        )
        retried.append(notification)
    session.commit()
    return retried


def build_down_alert_body(monitor: Monitor, check_error: str | None) -> str:
    lines = [
        "Pulse Alert: Service Down",
        f"Monitor: {monitor.name}",
        f"URL: {monitor.url}",
        f"Expected status: {monitor.expected_status_code}",
    ]
    if check_error:
        lines.append(f"Error: {check_error}")
    lines.append(f"Dashboard: https://pulse.local/monitors/{monitor.id}")
    return "\n".join(lines)


def build_recovery_alert_body(monitor: Monitor) -> str:
    return (
        "Pulse Alert: Service Recovered\n"
        f"Monitor: {monitor.name}\n"
        f"URL: {monitor.url}\n"
        f"Dashboard: https://pulse.local/monitors/{monitor.id}\n"
    )