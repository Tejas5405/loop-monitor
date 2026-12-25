"""Public status endpoint returns structured data without internal targets."""

from datetime import UTC, datetime

from app.models.db import Incident, Monitor, User
from app.schemas import UserCreate
from app.services import auth as auth_service
from sqlmodel import select


def test_public_status_returns_structured_safe_data(client, session):
    user = session.exec(select(User).where(User.email == "public@example.com")).first()
    if user is None:
        user = auth_service.create_user(
            session,
            UserCreate(email="public@example.com", password="securepass123"),
        )

    monitor = Monitor(
        user_id=user.id,
        name="Public Status Safe",
        url="https://internal.example.com/secret/path",
        monitor_type="website",
        interval_seconds=60,
        current_status="up",
        next_check_at=datetime.now(UTC),
        last_checked_at=datetime.now(UTC),
    )
    session.add(monitor)
    session.commit()
    session.refresh(monitor)

    incident = Incident(
        monitor_id=monitor.id,
        title="Database failover",
        description="contains internal detail https://internal.example.com/secret/path",
        state="open",
        failure_count=1,
        started_at=datetime.now(UTC),
    )
    session.add(incident)
    session.commit()

    resp = client.get(f"/api/v1/deployments/status/{monitor.id}")

    assert resp.status_code == 200
    assert resp.headers["content-type"].startswith("application/json")
    data = resp.json()
    assert data["monitor_id"] == monitor.id
    assert data["name"] == "Public Status Safe"
    assert data["status"] == "up"
    assert len(data["incidents"]) == 1
    assert data["incidents"][0]["title"] == "Database failover"
    assert data["incidents"][0]["state"] == "open"
    assert "https://internal.example.com/secret/path" not in resp.text
    assert "contains internal detail" not in resp.text


def test_public_status_missing_monitor_returns_404(client):
    resp = client.get("/api/v1/deployments/status/999999")
    assert resp.status_code == 404
