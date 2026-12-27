"""Worker lease / multi-worker claim tests."""

from datetime import UTC, datetime, timedelta

from app.models.db import Monitor, User
from app.services.monitor import claim_due_monitors
from sqlalchemy import update
from sqlmodel import Session, SQLModel, create_engine


def _setup(tmp_path):
    engine = create_engine(
        f"sqlite:///{tmp_path / 'leases.db'}",
        connect_args={"check_same_thread": False},
    )
    SQLModel.metadata.create_all(engine)
    with Session(engine) as session:
        user = User(email="leases@example.com", hashed_password="x")
        session.add(user)
        session.commit()
        monitor = Monitor(
            user_id=user.id,
            name="Lease test",
            url="https://example.com",
            interval_seconds=60,
            next_check_at=datetime.now(UTC) - timedelta(seconds=1),
            current_status="unknown",
        )
        session.add(monitor)
        session.commit()
        session.refresh(monitor)
        monitor_id = monitor.id
    return engine, monitor_id


def test_lease_prevents_double_claim_and_reclaims_expired(tmp_path):
    engine, monitor_id = _setup(tmp_path)
    now = datetime.now(UTC)

    try:
        with Session(engine) as session:
            due = claim_due_monitors(session, limit=5, now=now, worker_id="worker-a", commit=True)
            assert [monitor.id for monitor in due] == [monitor_id]

        # A live lease must not be handed to another worker.
        with Session(engine) as session:
            due = claim_due_monitors(session, limit=5, now=now, worker_id="worker-b", commit=False)
            assert due == []

        # Simulate worker A dying mid-check: expire its lease.
        with Session(engine) as session:
            session.execute(
                update(Monitor).where(Monitor.id == monitor_id).values(lease_expires_at=now - timedelta(seconds=1))
            )
            session.commit()

        with Session(engine) as session:
            due = claim_due_monitors(session, limit=5, now=now, worker_id="worker-b", commit=False)
            assert [monitor.id for monitor in due] == [monitor_id]
            assert due[0].claimed_by == "worker-b"
    finally:
        engine.dispose()