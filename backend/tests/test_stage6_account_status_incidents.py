"""Stage 6 account, public status, monitor validation, starter, and incident tests."""

from datetime import UTC, datetime, timedelta

from app.models.db import CheckResult, Incident
from app.schemas import MonitorCreate, UserCreate
from app.services import auth as auth_service
from app.services.monitor import create_monitor


def _make_monitor(session, user, name="Example", public=False):
    monitor = create_monitor(
        session,
        user.id,
        MonitorCreate(name=name, url="https://example.com", monitor_type="website", is_public=public),
    )
    session.commit()
    session.refresh(monitor)
    return monitor


def test_account_get_and_update(client, auth_headers, test_user, session):
    resp = client.get("/api/v1/account", headers=auth_headers)
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert data["email"] == test_user.email
    assert data["has_webhook_secret"] is False

    resp = client.patch(
        "/api/v1/account",
        json={"full_name": "T. User", "status_page_slug": "my-status", "status_page_enabled": True},
        headers=auth_headers,
    )
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert data["full_name"] == "T. User"
    assert data["status_page_slug"] == "my-status"
    assert data["status_page_enabled"] is True
    assert data["has_webhook_secret"] is False


def test_account_slug_conflict(client, auth_headers, session, test_user):
    other = auth_service.create_user(session, UserCreate(email="other@example.com", password="securepass123"))
    other.status_page_slug = "taken-slug"
    session.add(other)
    session.commit()

    resp = client.patch(
        "/api/v1/account",
        json={"status_page_slug": "taken-slug"},
        headers=auth_headers,
    )
    assert resp.status_code == 409, resp.text


def test_account_password_change(client, auth_headers, session, test_user):
    wrong = client.post(
        "/api/v1/account/password",
        json={"current_password": "wrong", "new_password": "Newpass123"},
        headers=auth_headers,
    )
    assert wrong.status_code == 400, wrong.text

    resp = client.post(
        "/api/v1/account/password",
        json={"current_password": "securepass123", "new_password": "Newpass123!"},
        headers=auth_headers,
    )
    assert resp.status_code == 204, resp.text

    login = client.post(
        "/api/v1/auth/login",
        json={"email": test_user.email, "password": "Newpass123!"},
    )
    assert login.status_code == 200, login.text


def test_account_webhook_secret_rotation(client, auth_headers, test_user):
    resp = client.post("/api/v1/account/rotate-webhook-secret", headers=auth_headers)
    assert resp.status_code == 200, resp.text
    secret = resp.json()["webhook_secret"]
    assert secret

    resp = client.get("/api/v1/account", headers=auth_headers)
    assert resp.status_code == 200, resp.text
    assert resp.json()["has_webhook_secret"] is True

    # Rotating again invalidates prior plaintext from normal reads.
    resp2 = client.post("/api/v1/account/rotate-webhook-secret", headers=auth_headers)
    assert resp2.status_code == 200, resp2.text
    assert resp2.json()["webhook_secret"] != secret


def test_account_identities_empty(client, auth_headers):
    resp = client.get("/api/v1/account/identities", headers=auth_headers)
    assert resp.status_code == 200, resp.text
    assert resp.json()["has_password"] is True
    assert resp.json()["identities"] == []


def test_public_status_directory_requires_public_monitor(client, session):
    user = auth_service.create_user(
        session,
        UserCreate(email="status@example.com", password="securepass123"),
    )
    user.status_page_enabled = True
    user.status_page_slug = "status-user"
    session.add(user)
    session.commit()

    resp = client.get("/api/v1/status")
    assert resp.status_code == 200, resp.text
    assert resp.json()["items"] == []

    _make_monitor(session, user, public=True)
    resp = client.get("/api/v1/status")
    assert resp.status_code == 200, resp.text
    items = resp.json()["items"]
    assert len(items) == 1
    assert items[0]["slug"] == "status-user"
    assert items[0]["monitor_count"] == 1
    assert "email" not in resp.text


def test_public_status_by_slug_is_safe(client, session, test_user):
    test_user.status_page_enabled = True
    test_user.status_page_slug = "test-user"
    session.add(test_user)
    session.commit()

    monitor = _make_monitor(session, test_user, public=True)
    incident = Incident(
        monitor_id=monitor.id,
        title="Example down",
        description="internal https://169.254.169.254 detail",
        state="open",
        started_at=datetime.now(UTC),
    )
    session.add(incident)
    session.commit()

    resp = client.get("/api/v1/status/test-user")
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert data["slug"] == "test-user"
    assert "https://169.254.169.254" not in resp.text
    assert "internal" not in resp.text
    assert data["active_incidents"][0]["title"] == "Example down"
    assert data["active_incidents"][0]["state"] == "open"
    assert data["services"][0]["id"] == monitor.id
    assert data["services"][0]["name"] == monitor.name
    assert data["services"][0]["uptime_24h_pct"] is None
    assert len(data["services"][0]["availability_buckets"]) == 12
    assert "url" not in data
    assert "webhook_secret" not in data


def test_public_status_includes_all_services_uptime_and_buckets(client, session, test_user):
    test_user.status_page_enabled = True
    test_user.status_page_slug = "full-status"
    test_user.status_page_title = "Full Status"
    session.add(test_user)

    first = _make_monitor(session, test_user, name="First", public=True)
    second = _make_monitor(session, test_user, name="Second", public=True)
    now = datetime.now(UTC)
    session.add(
        CheckResult(
            monitor_id=first.id,
            status_code=200,
            latency_ms=120,
            success=1,
            checked_at=now - timedelta(minutes=5),
        )
    )
    session.add(
        CheckResult(
            monitor_id=second.id,
            status_code=500,
            latency_ms=None,
            success=0,
            error_message="boom",
            checked_at=now - timedelta(minutes=6),
        )
    )
    session.commit()

    resp = client.get("/api/v1/status/full-status")
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert [service["id"] for service in data["services"]] == [first.id, second.id]
    first_service = next(service for service in data["services"] if service["id"] == first.id)
    second_service = next(service for service in data["services"] if service["id"] == second.id)
    assert first_service["uptime_24h_pct"] == 100.0
    assert first_service["avg_latency_24h_ms"] == 120.0
    assert second_service["uptime_24h_pct"] == 0.0
    assert second_service["avg_latency_24h_ms"] is None
    assert all(len(service["availability_buckets"]) == 12 for service in data["services"])
    assert data["overall_status"] == "degraded"
    assert "url" not in data
    assert "webhook_secret" not in data
    assert "169.254.169.254" not in resp.text


def test_public_status_disabled_slug_404(client, session):
    user = auth_service.create_user(
        session,
        UserCreate(email="disabled@example.com", password="securepass123"),
    )
    user.status_page_slug = "disabled-user"
    session.add(user)
    session.commit()

    resp = client.get("/api/v1/status/disabled-user")
    assert resp.status_code == 404, resp.text


def test_monitor_validation_public_and_private(client, auth_headers):
    payload = {"url": "https://example.com/health"}
    resp = client.post("/api/v1/monitors/validate-url", json=payload, headers=auth_headers)
    assert resp.status_code == 200, resp.text
    assert resp.json()["valid"] is True

    resp = client.post("/api/v1/monitors/validate-url", json={"url": "http://127.0.0.1/health"}, headers=auth_headers)
    assert resp.status_code == 200, resp.text
    assert resp.json()["valid"] is False
    assert "127.0.0.1" not in resp.text


def test_starter_monitors_created(client, auth_headers):
    before = client.get("/api/v1/monitors", headers=auth_headers).json()["total"]
    resp = client.post("/api/v1/monitors/starter", headers=auth_headers)
    assert resp.status_code == 201, resp.text
    data = resp.json()
    assert data["created"] == 2
    assert len(data["monitor_ids"]) == 2

    after = client.get("/api/v1/monitors", headers=auth_headers).json()["total"]
    assert after == before + 2


def test_incident_acknowledge_and_resolve(client, auth_headers, session, test_user):
    monitor = _make_monitor(session, test_user)
    incident = Incident(
        monitor_id=monitor.id,
        title="Down",
        state="open",
        started_at=datetime.now(UTC),
    )
    session.add(incident)
    session.commit()
    session.refresh(incident)

    resp = client.patch(f"/api/v1/incidents/{incident.id}", json={"action": "acknowledge"}, headers=auth_headers)
    assert resp.status_code == 200, resp.text
    assert resp.json()["state"] == "resolving"
    assert resp.json()["acknowledged_at"] is not None

    resp = client.patch(
        f"/api/v1/incidents/{incident.id}",
        json={"action": "resolve", "note": "Fixed by restart"},
        headers=auth_headers,
    )
    assert resp.status_code == 200, resp.text
    assert resp.json()["state"] == "resolved"
    assert resp.json()["resolution_note"] == "Fixed by restart"
    assert resp.json()["resolved_at"] is not None

    # Duplicate resolve conflicts.
    resp = client.patch(f"/api/v1/incidents/{incident.id}", json={"action": "resolve"}, headers=auth_headers)
    assert resp.status_code == 409, resp.text

    # Cross-user conflict.
    # Create another user so ownership is not inferred from the session.
    auth_service.create_user(session, UserCreate(email="other3@example.com", password="securepass123"))
    login = client.post(
        "/api/v1/auth/login", json={"email": "other3@example.com", "password": "securepass123"}
    )
    assert login.status_code == 200, login.text
    resp = client.patch(
        f"/api/v1/incidents/{incident.id}",
        json={"action": "acknowledge"},
        headers={"Authorization": f"Bearer {login.json()['access_token']}"},
    )
    assert resp.status_code == 403, resp.text
