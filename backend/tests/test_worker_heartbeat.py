"""Worker heartbeat / concurrency cap tests."""

from app.core.config import settings
from app.workers.monitor_worker import MonitorWorker
from sqlmodel import SQLModel, create_engine


def test_worker_caps_concurrency(monkeypatch):
    monkeypatch.setattr(settings, "monitoring_concurrency", 3)
    worker = MonitorWorker(concurrency=50)
    assert worker.concurrency == 3


def test_worker_writes_heartbeat_row(tmp_path, monkeypatch):
    from app.workers import monitor_worker

    engine = create_engine(
        f"sqlite:///{tmp_path / 'heartbeat.db'}",
        connect_args={"check_same_thread": False},
    )
    SQLModel.metadata.create_all(engine)
    monkeypatch.setattr(monitor_worker, "engine", engine)

    worker = MonitorWorker(worker_id="test-worker")
    worker._write_heartbeat()

    with engine.connect() as connection:
        rows = connection.exec_driver_sql(
            "SELECT worker_id, hostname, status, active_jobs, queued_count FROM worker_heartbeats"
        ).fetchall()
    assert len(rows) == 1
    row = rows[0]
    assert row[0] == "test-worker"
    assert row[2] == "healthy"
    assert row[3] == 0 and row[4] == 0

    engine.dispose()