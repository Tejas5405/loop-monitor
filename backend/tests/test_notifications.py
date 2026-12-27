"""Notification honesty / retry tests."""

from datetime import UTC, datetime, timedelta

from app.core.config import settings
from app.models.db import Monitor, Notification
from app.services.notification import retry_due_notifications, send_email


def _monitor(session, user) -> Monitor:
    monitor = Monitor(
        user_id=user.id,
        name="Notify test",
        url="https://example.com",
        interval_seconds=60,
        current_status="unknown",
    )
    session.add(monitor)
    session.commit()
    session.refresh(monitor)
    return monitor


def test_send_email_is_not_marked_sent_without_smtp(session, test_user, monkeypatch):
    monkeypatch.setattr(settings, "smtp_host", "")
    monkeypatch.setattr(settings, "smtp_user", "")
    monkeypatch.setattr(settings, "smtp_password", "")

    monitor = _monitor(session, test_user)
    notification = send_email(
        session,
        monitor=monitor,
        incident=None,
        recipient="admin@example.com",
        subject="Test",
        body="Body",
    )

    assert notification.status == "skipped"
    assert notification.attempts == 1
    assert "SMTP" in (notification.error_message or "")


def test_retry_redelivers_due_notification_within_limits(session, test_user, monkeypatch):
    monkeypatch.setattr(settings, "smtp_host", "")
    monkeypatch.setattr(settings, "smtp_user", "")
    monkeypatch.setattr(settings, "smtp_password", "")

    monitor = _monitor(session, test_user)
    now = datetime.now(UTC)
    notification = Notification(
        monitor_id=monitor.id,
        recipient="admin@example.com",
        subject="Retry",
        status="pending",
        attempts=1,
        next_attempt_at=now - timedelta(seconds=1),
    )
    session.add(notification)
    session.commit()

    retried = retry_due_notifications(session, now)

    assert len(retried) == 1
    session.refresh(notification)
    assert notification.attempts == 2
    assert notification.status == "skipped"


def test_retry_skips_exhausted_notifications(session, test_user):
    monitor = _monitor(session, test_user)
    now = datetime.now(UTC)
    notification = Notification(
        monitor_id=monitor.id,
        recipient="admin@example.com",
        subject="Exhausted",
        status="failed",
        attempts=settings.notification_max_attempts,
        next_attempt_at=now - timedelta(seconds=1),
    )
    session.add(notification)
    session.commit()

    assert retry_due_notifications(session, now) == []
    session.refresh(notification)
    assert notification.status == "failed"
    assert notification.attempts == settings.notification_max_attempts