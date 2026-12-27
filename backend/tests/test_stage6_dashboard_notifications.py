"""Stage 6 dashboard and notification backend tests."""

from datetime import UTC, datetime, timedelta

from app.models.db import CheckResult, Notification
from app.schemas import MonitorCreate, UserCreate
from app.services import auth as auth_service
from app.services.monitor import create_monitor


def _make_monitor(session, user, name="Example", status="up", public=False):
    monitor = create_monitor(
        session,
        user.id,
        MonitorCreate(name=name, url="https://example.com", monitor_type="website", is_public=public),
    )
    monitor.current_status = status
    session.add(monitor)
    session.commit()
    session.refresh(monitor)
    return monitor


def _make_check(session, monitor, success=True, minutes_ago=5, status_code=200):
    check = CheckResult(
        monitor_id=monitor.id,
        status_code=status_code,
        latency_ms=42.0,
        success=1 if success else 0,
        checked_at=datetime.now(UTC) - timedelta(minutes=minutes_ago),
    )
    session.add(check)
    session.commit()
    return check


def test_dashboard_empty_returns_no_data(client, auth_headers, session, test_user):
    resp = client.get("/api/v1/dashboard", headers=auth_headers)
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert data["monitors"]["total"] == 0
    assert data["stats"]["uptime_24h"] == 0.0
    assert data["latency_history"] == []
    assert data["availability_buckets"] == []
    assert data["recent_incidents"] == []
    assert data["recent_deployments"] == []


def test_dashboard_aggregates_user_data(client, auth_headers, session, test_user):
    monitor = _make_monitor(session, test_user, status="up", public=True)
    _make_check(session, monitor, success=True)
    _make_check(session, monitor, success=False)

    other = auth_service.create_user(session, UserCreate(email="other@example.com", password="securepass123"))
    _make_monitor(session, other, status="down")

    resp = client.get("/api/v1/dashboard", headers=auth_headers)
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert data["monitors"]["total"] == 1
    assert data["monitors"]["up"] == 1
    assert data["stats"]["total_checks_24h"] == 2
    assert data["stats"]["uptime_24h"] == 50.0
    assert data["stats"]["avg_latency_ms"] == 42.0


def test_notifications_empty(client, auth_headers):
    resp = client.get("/api/v1/notifications", headers=auth_headers)
    assert resp.status_code == 200, resp.text
    assert resp.json()["items"] == []
    assert resp.json()["total"] == 0


def test_test_notification_skipped_without_smtp(client, auth_headers, session, test_user):
    _make_monitor(session, test_user)
    resp = client.post("/api/v1/notifications/test", headers=auth_headers)
    assert resp.status_code == 201, resp.text
    data = resp.json()
    assert data["delivery_status"] == "skipped"
    assert data["notification"]["status"] == "skipped"
    assert data["notification"]["recipient"] == test_user.email


def test_notification_retry_ownership(client, auth_headers, session, test_user):
    monitor = _make_monitor(session, test_user)
    notification = Notification(
        monitor_id=monitor.id,
        channel="email",
        recipient=test_user.email,
        subject="Test",
        status="pending",
        attempts=0,
        next_attempt_at=datetime.now(UTC),
    )
    session.add(notification)
    session.commit()
    session.refresh(notification)

    # Create another user so ownership is not inferred from the session.
    auth_service.create_user(session, UserCreate(email="other2@example.com", password="securepass123"))
    # Use login for other user.
    login = client.post("/api/v1/auth/login", json={"email": "other2@example.com", "password": "securepass123"})
    assert login.status_code == 200, login.text
    other_token = login.json()["access_token"]

    resp = client.post(
        f"/api/v1/notifications/{notification.id}/retry",
        headers={"Authorization": f"Bearer {other_token}"},
    )
    assert resp.status_code == 403, resp.text

    resp = client.post(f"/api/v1/notifications/{notification.id}/retry", headers=auth_headers)
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert data["notification"]["id"] == notification.id
    assert data["notification"]["attempts"] == 1
