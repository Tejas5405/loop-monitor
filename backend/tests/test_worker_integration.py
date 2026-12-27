"""Stage B integration tests: worker-driven monitoring via real HTTPX checks.

These tests exercise the full monitoring chain without performing outbound
HTTP inside user-facing API requests:

1. API registers a monitor and persists it to the real database.
2. The background worker claims due monitors and runs genuine HTTPX checks
   (DNS + httpx are mocked for determinism).
3. Check results are persisted; monitor health is updated.
4. Uptime analytics reflect persisted records.
5. Consecutive failures open an incident; recovery resolves it.
6. Notification records are created on each incident transition.
7. Cross-user access stays restricted.
"""

import socket
from datetime import UTC, datetime, timedelta

import httpx
import pytest
import respx
from app.core.ssrf import SSRFError, resolve_and_validate, validate_url_for_monitoring
from app.models.db import CheckResult, Incident, Monitor, Notification
from app.monitoring.checker import MonitorChecker
from app.schemas import MonitorCreate
from app.services import analytics as analytics_service
from app.services import incident as incident_service
from app.services.monitor import (
    claim_due_monitors,
    create_monitor,
    update_monitor_after_check,
)
from sqlmodel import select


def _mock_public_dns(monkeypatch):
    """Resolve hostnames deterministically: example.com -> public IP, localhost -> pulseback."""

    def fake_getaddrinfo(host, port, *args, **kwargs):
        ip = "127.0.0.1" if host == "localhost" else "1.2.3.4"
        return [(socket.AF_INET, socket.SOCK_STREAM, 6, "", (ip, port))]

    monkeypatch.setattr(socket, "getaddrinfo", fake_getaddrinfo)


def _make_monitor_payload() -> dict:
    return {
        "name": "Example",
        "url": "https://example.com",
        "monitor_type": "website",
        "interval_seconds": 60,
        "http_method": "GET",
        "timeout_seconds": 10,
        "expected_status_code": 200,
        "enabled": True,
        "failure_threshold": 3,
    }


def test_api_registers_and_persists_monitor(client, auth_headers, session):
    """Requirement 1: monitor created through the real API is persisted."""
    resp = client.post("/api/v1/monitors", json=_make_monitor_payload(), headers=auth_headers)
    assert resp.status_code == 201, resp.text
    data = resp.json()
    assert data["name"] == "Example"
    assert data["url"] == "https://example.com/"

    monitor = session.get(Monitor, data["id"])
    assert monitor is not None
    assert monitor.name == "Example"
    assert monitor.current_status == "unknown"


def test_worker_claims_due_monitor_and_runs_check(client, auth_headers, session, monkeypatch):
    """Requirements 2, 3, 4, 5: worker claims due job, HTTPX check, result persisted, health updated."""
    _mock_public_dns(monkeypatch)
    resp = client.post("/api/v1/monitors", json=_make_monitor_payload(), headers=auth_headers)
    assert resp.status_code == 201
    monitor_id = resp.json()["id"]

    now = datetime.now(UTC)
    monitor = session.get(Monitor, monitor_id)
    monitor.next_check_at = now - timedelta(seconds=1)
    session.add(monitor)
    session.commit()

    due = claim_due_monitors(session, limit=5, now=now)
    assert len(due) == 1
    assert due[0].id == monitor_id

    with respx.mock:
        pinned_url = resolve_and_validate("https://example.com").url
        respx.get(pinned_url).mock(return_value=httpx.Response(200, content=b"ok"))
        result = MonitorChecker(timeout_seconds=10).check(due[0].url)
        assert result.success is True
        assert result.status_code == 200
        assert result.resolved_ips == ["1.2.3.4"]

    db_result = update_monitor_after_check(
        session,
        due[0],
        status_code=result.status_code,
        latency_ms=result.latency_ms,
        success=result.success,
        error_message=result.error_message,
        response_size_bytes=result.response_size_bytes,
        now=now,
    )

    persisted = session.exec(select(CheckResult).where(CheckResult.monitor_id == monitor_id)).first()
    assert persisted is not None
    assert persisted.status_code == 200
    assert persisted.success == 1  # stored as Integer 0/1
    assert persisted.id == db_result.id

    session.refresh(monitor)
    assert monitor.current_status == "up"
    assert monitor.consecutive_failures == 0


def test_dashboard_analytics_reflect_persisted_results(client, auth_headers, session, monkeypatch):
    """Requirement 6: uptime statistics calculated from actual database records."""
    _mock_public_dns(monkeypatch)
    resp = client.post("/api/v1/monitors", json=_make_monitor_payload(), headers=auth_headers)
    monitor_id = resp.json()["id"]
    monitor = session.get(Monitor, monitor_id)

    now = datetime.now(UTC)
    # 8 successful, 2 failed persisted results.
    for i in range(8):
        update_monitor_after_check(
            session,
            monitor,
            status_code=200,
            latency_ms=100.0,
            success=True,
            error_message=None,
            response_size_bytes=100,
            now=now + timedelta(seconds=i),
        )
    for i in range(2):
        update_monitor_after_check(
            session,
            monitor,
            status_code=500,
            latency_ms=500.0,
            success=False,
            error_message="boom",
            response_size_bytes=None,
            now=now + timedelta(seconds=10 + i),
        )

    stats = analytics_service.compute_uptime_stats(session, monitor_id, period_hours=24)
    assert stats.total_checks == 10
    assert stats.successful_checks == 8
    assert stats.failed_checks == 2
    assert stats.uptime_percentage == 80.0

    history = analytics_service.get_latency_history(session, monitor_id, period_hours=24)
    assert len(history) == 10


def test_incident_opens_on_failures_and_resolves_on_recovery(client, auth_headers, session, monkeypatch):
    """Requirements 7, 8: incident created on consecutive failures, resolved on recovery."""
    _mock_public_dns(monkeypatch)
    payload = _make_monitor_payload()
    payload["failure_threshold"] = 2
    resp = client.post("/api/v1/monitors", json=payload, headers=auth_headers)
    monitor_id = resp.json()["id"]
    monitor = session.get(Monitor, monitor_id)

    now = datetime.now(UTC)

    # Two consecutive failures -> incident opened.
    for _ in range(2):
        update_monitor_after_check(
            session,
            monitor,
            status_code=500,
            latency_ms=100.0,
            success=False,
            error_message="down",
            response_size_bytes=None,
            now=now,
        )
        session.refresh(monitor)
    inc = incident_service.process_incident_state(
        session, monitor, success=False, check_error="down", now=now, recipient=None
    )
    assert inc is not None
    assert inc.state == "open"
    persisted_inc = session.get(Incident, inc.id)
    assert persisted_inc.state == "open"

    # Recovery -> incident resolved.
    update_monitor_after_check(
        session,
        monitor,
        status_code=200,
        latency_ms=50.0,
        success=True,
        error_message=None,
        response_size_bytes=100,
        now=now + timedelta(seconds=60),
    )
    session.refresh(monitor)
    resolved = incident_service.process_incident_state(
        session, monitor, success=True, check_error=None, now=now + timedelta(seconds=60), recipient=None
    )
    assert resolved is not None
    assert resolved.state == "resolved"
    assert resolved.resolution_duration_seconds is not None


def test_notification_created_on_incident_transition(client, auth_headers, session, monkeypatch):
    """Requirement 9: notification events generated from incident transitions."""
    _mock_public_dns(monkeypatch)
    payload = _make_monitor_payload()
    payload["failure_threshold"] = 1
    resp = client.post("/api/v1/monitors", json=payload, headers=auth_headers)
    monitor_id = resp.json()["id"]
    monitor = session.get(Monitor, monitor_id)

    now = datetime.now(UTC)

    update_monitor_after_check(
        session,
        monitor,
        status_code=500,
        latency_ms=100.0,
        success=False,
        error_message="down",
        response_size_bytes=None,
        now=now,
    )
    session.refresh(monitor)
    inc = incident_service.process_incident_state(
        session, monitor, success=False, check_error="down", now=now, recipient="admin@example.com"
    )
    assert inc is not None

    notifications = session.exec(select(Notification).where(Notification.monitor_id == monitor_id)).all()
    assert len(notifications) >= 1
    assert notifications[0].channel == "email"
    assert notifications[0].recipient == "admin@example.com"
    assert notifications[0].status in ("sent", "failed", "skipped")

    # Recovery generates a second notification.
    update_monitor_after_check(
        session,
        monitor,
        status_code=200,
        latency_ms=50.0,
        success=True,
        error_message=None,
        response_size_bytes=100,
        now=now + timedelta(seconds=60),
    )
    session.refresh(monitor)
    incident_service.process_incident_state(
        session,
        monitor,
        success=True,
        check_error=None,
        now=now + timedelta(seconds=60),
        recipient="admin@example.com",
    )
    notifications = session.exec(select(Notification).where(Notification.monitor_id == monitor_id)).all()
    assert len(notifications) >= 2


def test_run_check_schedules_without_sync_http(client, auth_headers, session, monkeypatch):
    """Architectural requirement: API schedules, never performs outbound HTTP synchronously."""
    _mock_public_dns(monkeypatch)
    resp = client.post("/api/v1/monitors", json=_make_monitor_payload(), headers=auth_headers)
    monitor_id = resp.json()["id"]

    before = session.get(Monitor, monitor_id).next_check_at
    now_before = datetime.now(UTC)
    if before.tzinfo is None:
        before = before.replace(tzinfo=UTC)
    assert before > now_before  # not yet due (creation + 60s)

    with respx.mock:
        # No request should be issued by the API route itself.
        route = respx.get("https://example.com").mock(return_value=httpx.Response(200, content=b"ok"))
        run_resp = client.post(f"/api/v1/checks/{monitor_id}/run", headers=auth_headers)
        assert run_resp.status_code == 202, run_resp.text
        assert route.call_count == 0  # API performed no outbound request

    run_data = run_resp.json()
    assert run_data["status"] == "scheduled"
    assert run_data["monitor_id"] == monitor_id

    after = session.get(Monitor, monitor_id).next_check_at
    now_after = datetime.now(UTC)
    if after.tzinfo is None:
        after = after.replace(tzinfo=UTC)
    assert after <= now_after + timedelta(seconds=5)  # now due for the worker
    assert after < before  # moved earlier by scheduling


def test_checks_endpoint_cross_user_access_blocked(client, auth_headers, session):
    """Requirement 10: cross-user access restricted on check endpoints."""
    from app.schemas import UserCreate
    from app.services import auth as auth_service

    other = auth_service.create_user(session, UserCreate(email="other@example.com", password="securepass123"))
    monitor = create_monitor(
        session,
        user_id=other.id,
        monitor_in=MonitorCreate(**_make_monitor_payload()),
    )

    resp = client.post(f"/api/v1/checks/{monitor.id}/run", headers=auth_headers)
    assert resp.status_code == 403, resp.text

    resp = client.get(f"/api/v1/checks/{monitor.id}/results", headers=auth_headers)
    assert resp.status_code == 403, resp.text


def test_ssrf_protection_preserved(monkeypatch):
    """Requirement: SSRF protections remain in place before any outbound request."""
    _mock_public_dns(monkeypatch)
    # Public https allowed (DNS resolves to public IP).
    validate_url_for_monitoring("https://example.com")

    # Private / pulseback / metadata still rejected at validation stage.
    for url in [
        "http://127.0.0.1/",
        "http://localhost/",
        "http://169.254.169.254/",
        "http://192.168.1.1/",
        "ftp://example.com/",
        "http://example.com:8080/",
    ]:
        with pytest.raises(SSRFError):
            validate_url_for_monitoring(url)
