"""Monitor CRUD and ownership tests."""

import socket

import pytest
from app.models.db import Monitor


def _fake_dns(monkeypatch, ip: str) -> None:
    def fake_getaddrinfo(host, port, *args, **kwargs):
        return [(socket.AF_INET, socket.SOCK_STREAM, 6, "", (ip, port))]

    monkeypatch.setattr(socket, "getaddrinfo", fake_getaddrinfo)


@pytest.fixture(autouse=True)
def public_dns(monkeypatch):
    _fake_dns(monkeypatch, "93.184.216.34")


def test_create_monitor(client, auth_headers):
    resp = client.post(
        "/api/v1/monitors",
        json={
            "name": "Example",
            "url": "https://example.com",
            "monitor_type": "website",
            "interval_seconds": 60,
            "http_method": "GET",
            "timeout_seconds": 10,
            "expected_status_code": 200,
            "enabled": True,
            "failure_threshold": 3,
        },
        headers=auth_headers,
    )
    assert resp.status_code == 201, resp.text
    data = resp.json()
    assert data["name"] == "Example"
    assert data["url"] == "https://example.com/"


def test_list_monitors(client, auth_headers):
    resp = client.get("/api/v1/monitors", headers=auth_headers)
    assert resp.status_code == 200
    assert "items" in resp.json()


def test_cross_user_access_blocked(client, auth_headers, session):
    from app.schemas import MonitorCreate, UserCreate
    from app.services import auth as auth_service
    from app.services.monitor import create_monitor

    # create a monitor owned by a different user
    other = auth_service.create_user(session, UserCreate(email="other@example.com", password="securepass123"))
    monitor = create_monitor(
        session,
        user_id=other.id,
        monitor_in=MonitorCreate(
            name="Owned",
            url="https://example.org",
            monitor_type="website",
        ),
    )
    # test_user tries to access monitor owned by other user
    resp = client.get(f"/api/v1/monitors/{monitor.id}", headers=auth_headers)
    assert resp.status_code == 403, resp.text


def test_invalid_url_blocked(client, auth_headers):
    resp = client.post(
        "/api/v1/monitors",
        json={"name": "Bad", "url": "ftp://example.com", "monitor_type": "website"},
        headers=auth_headers,
    )
    assert resp.status_code == 422, resp.text


def test_create_monitor_blocks_private_resolution(client, auth_headers, monkeypatch):
    _fake_dns(monkeypatch, "127.0.0.1")

    resp = client.post(
        "/api/v1/monitors",
        json={
            "name": "Private target",
            "url": "https://example.com/health",
            "monitor_type": "website",
        },
        headers=auth_headers,
    )

    assert resp.status_code == 400, resp.text
    assert "SSRF" in resp.json()["detail"]


def test_update_monitor_blocks_private_resolution(client, auth_headers, session, monkeypatch):
    created = client.post(
        "/api/v1/monitors",
        json={"name": "Updatable", "url": "https://example.com", "monitor_type": "website"},
        headers=auth_headers,
    )
    assert created.status_code == 201, created.text
    monitor_id = created.json()["id"]

    _fake_dns(monkeypatch, "127.0.0.1")
    resp = client.patch(
        f"/api/v1/monitors/{monitor_id}",
        json={"url": "https://example.com/moved"},
        headers=auth_headers,
    )

    assert resp.status_code == 400, resp.text
    assert "SSRF" in resp.json()["detail"]
    session.expire_all()
    monitor = session.get(Monitor, monitor_id)
    assert monitor is not None
    assert monitor.url == "https://example.com/"


def test_update_monitor_persists_public_change(client, auth_headers, monkeypatch):
    created = client.post(
        "/api/v1/monitors",
        json={"name": "Updatable", "url": "https://example.com", "monitor_type": "website"},
        headers=auth_headers,
    )
    assert created.status_code == 201, created.text
    monitor_id = created.json()["id"]

    resp = client.patch(
        f"/api/v1/monitors/{monitor_id}",
        json={"interval_seconds": 120},
        headers=auth_headers,
    )

    assert resp.status_code == 200, resp.text
    assert resp.json()["interval_seconds"] == 120


def test_create_monitor_blocks_literal_private_ip(client, auth_headers):
    resp = client.post(
        "/api/v1/monitors",
        json={"name": "Literal", "url": "http://127.0.0.1/health", "monitor_type": "website"},
        headers=auth_headers,
    )

    assert resp.status_code == 400, resp.text
    assert "SSRF" in resp.json()["detail"]