"""SQLModel database models for Pulse."""

from datetime import UTC, datetime
from enum import Enum as PyEnum

from sqlalchemy import Column, DateTime, Float, ForeignKey, Index, Integer, String, Text
from sqlmodel import Field, SQLModel


class MonitorType(str, PyEnum):
    website = "website"
    api = "api"
    http = "http"
    https = "https"


class MonitorStatus(str, PyEnum):
    active = "active"
    inactive = "inactive"
    paused = "paused"


class IncidentState(str, PyEnum):
    open = "open"
    resolving = "resolving"
    resolved = "resolved"


class DeploymentResult(str, PyEnum):
    success = "success"
    failure = "failure"
    pending = "pending"
    rolled_back = "rolled_back"


class User(SQLModel, table=True):
    __tablename__ = "users"
    __table_args__ = (Index("ix_users_email", "email", unique=True),)

    id: int = Field(default=None, primary_key=True)
    email: str = Field(sa_column=Column(String(255), unique=True, nullable=False))
    hashed_password: str = Field(sa_column=Column(String(255), nullable=False))
    full_name: str | None = Field(default=None, sa_column=Column(String(255)))
    status_page_slug: str | None = Field(default=None, sa_column=Column(String(100), unique=True, nullable=True))
    status_page_title: str | None = Field(default=None, sa_column=Column(String(255), nullable=True))
    status_page_enabled: bool = Field(default=False)
    webhook_secret: str | None = Field(default=None, sa_column=Column(String(255), nullable=True))
    is_active: bool = Field(default=True)
    is_verified: bool = Field(default=False)
    role: str = Field(default="user", sa_column=Column(String(50), nullable=False))
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(UTC),
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )
    updated_at: datetime = Field(
        default_factory=lambda: datetime.now(UTC),
        sa_column=Column(DateTime(timezone=True), nullable=False, onupdate=lambda: datetime.now(UTC)),
    )


class Monitor(SQLModel, table=True):
    __tablename__ = "monitors"
    __table_args__ = (
        Index("ix_monitors_user_id", "user_id"),
        Index("ix_monitors_next_check_at", "next_check_at"),
        Index("ix_monitors_enabled", "enabled"),
    )

    id: int = Field(default=None, primary_key=True)
    user_id: int = Field(sa_column=Column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False))
    name: str = Field(sa_column=Column(String(255), nullable=False))
    url: str = Field(sa_column=Column(String(1024), nullable=False))
    monitor_type: str = Field(
        default=MonitorType.website,
        sa_column=Column(String(20), nullable=False),
    )
    interval_seconds: int = Field(default=60, sa_column=Column(Integer, nullable=False))
    http_method: str = Field(default="GET", sa_column=Column(String(10), nullable=False))
    timeout_seconds: int = Field(default=10, sa_column=Column(Integer, nullable=False))
    expected_status_code: int = Field(default=200, sa_column=Column(Integer, nullable=False))
    enabled: bool = Field(default=True)
    is_public: bool = Field(default=False)
    consecutive_failures: int = Field(default=0, sa_column=Column(Integer, nullable=False, default=0))
    failure_threshold: int = Field(default=3, sa_column=Column(Integer, nullable=False))
    next_check_at: datetime | None = Field(default=None, sa_column=Column(DateTime(timezone=True)))
    current_status: str = Field(default="unknown", sa_column=Column(String(20), nullable=False))
    last_checked_at: datetime | None = Field(default=None, sa_column=Column(DateTime(timezone=True)))
    # Multi-worker lease: a worker that claimed the monitor owns it until
    # lease_expires_at. Expired leases are reclaimed by another worker.
    claimed_by: str | None = Field(default=None, sa_column=Column(String(100)))
    claimed_at: datetime | None = Field(default=None, sa_column=Column(DateTime(timezone=True)))
    lease_expires_at: datetime | None = Field(default=None, sa_column=Column(DateTime(timezone=True)))
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(UTC),
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )
    updated_at: datetime = Field(
        default_factory=lambda: datetime.now(UTC),
        sa_column=Column(DateTime(timezone=True), nullable=False, onupdate=lambda: datetime.now(UTC)),
    )


class CheckResult(SQLModel, table=True):
    __tablename__ = "check_results"
    __table_args__ = (
        Index("ix_check_results_monitor_id", "monitor_id"),
        Index("ix_check_results_checked_at", "checked_at"),
        Index("ix_check_results_monitor_checked", "monitor_id", "checked_at"),
    )

    id: int = Field(default=None, primary_key=True)
    monitor_id: int = Field(sa_column=Column(ForeignKey("monitors.id", ondelete="CASCADE"), nullable=False))
    status_code: int | None = Field(default=None, sa_column=Column(Integer, nullable=True))
    latency_ms: float | None = Field(default=None, sa_column=Column(Float, nullable=True))
    success: int = Field(default=0, sa_column=Column(Integer, nullable=False, server_default="0"))
    error_message: str | None = Field(default=None, sa_column=Column(Text, nullable=True))
    checked_at: datetime = Field(
        default_factory=lambda: datetime.now(UTC),
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )
    response_size_bytes: int | None = Field(default=None, sa_column=Column(Integer, nullable=True))


class Incident(SQLModel, table=True):
    __tablename__ = "incidents"
    __table_args__ = (
        Index("ix_incidents_monitor_id", "monitor_id"),
        Index("ix_incidents_state", "state"),
        Index("ix_incidents_created_at", "created_at"),
    )

    id: int = Field(default=None, primary_key=True)
    monitor_id: int = Field(sa_column=Column(ForeignKey("monitors.id", ondelete="CASCADE"), nullable=False))
    title: str = Field(sa_column=Column(String(255), nullable=False))
    description: str | None = Field(default=None, sa_column=Column(Text, nullable=True))
    state: str = Field(default=IncidentState.open, sa_column=Column(String(20), nullable=False))
    failure_count: int = Field(default=1, sa_column=Column(Integer, nullable=False))
    started_at: datetime = Field(
        default_factory=lambda: datetime.now(UTC),
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )
    resolved_at: datetime | None = Field(default=None, sa_column=Column(DateTime(timezone=True), nullable=True))
    acknowledged_at: datetime | None = Field(default=None, sa_column=Column(DateTime(timezone=True), nullable=True))
    resolution_note: str | None = Field(default=None, sa_column=Column(Text, nullable=True))
    resolution_duration_seconds: float | None = Field(default=None, sa_column=Column(Float, nullable=True))
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(UTC),
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )
    updated_at: datetime = Field(
        default_factory=lambda: datetime.now(UTC),
        sa_column=Column(DateTime(timezone=True), nullable=False, onupdate=lambda: datetime.now(UTC)),
    )


class Notification(SQLModel, table=True):
    __tablename__ = "notifications"
    __table_args__ = (
        Index("ix_notifications_monitor_id", "monitor_id"),
        Index("ix_notifications_created_at", "created_at"),
    )

    id: int = Field(default=None, primary_key=True)
    monitor_id: int = Field(sa_column=Column(ForeignKey("monitors.id", ondelete="CASCADE"), nullable=False))
    incident_id: int | None = Field(
        default=None,
        sa_column=Column(ForeignKey("incidents.id", ondelete="SET NULL"), nullable=True, index=True),
    )
    channel: str = Field(default="email", sa_column=Column(String(20), nullable=False))
    recipient: str = Field(sa_column=Column(String(255), nullable=False))
    subject: str = Field(sa_column=Column(String(255), nullable=False))
    status: str = Field(default="pending", sa_column=Column(String(20), nullable=False))
    sent_at: datetime | None = Field(default=None, sa_column=Column(DateTime(timezone=True), nullable=True))
    error_message: str | None = Field(default=None, sa_column=Column(Text, nullable=True))
    attempts: int = Field(default=0, sa_column=Column(Integer, nullable=False, default=0))
    last_attempt_at: datetime | None = Field(default=None, sa_column=Column(DateTime(timezone=True)))
    next_attempt_at: datetime | None = Field(default=None, sa_column=Column(DateTime(timezone=True)))
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(UTC),
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )


class Deployment(SQLModel, table=True):
    __tablename__ = "deployments"
    __table_args__ = (
        Index("ix_deployments_monitor_id", "monitor_id"),
        Index("ix_deployments_created_at", "created_at"),
        Index("ix_deployments_commit_sha", "commit_sha"),
    )

    id: int = Field(default=None, primary_key=True)
    monitor_id: int | None = Field(
        default=None, sa_column=Column(ForeignKey("monitors.id", ondelete="SET NULL"), nullable=True)
    )
    application_name: str = Field(sa_column=Column(String(255), nullable=False))
    environment: str = Field(default="production", sa_column=Column(String(100), nullable=False))
    version: str = Field(sa_column=Column(String(100), nullable=False))
    commit_sha: str = Field(sa_column=Column(String(64), nullable=False))
    result: str = Field(default=DeploymentResult.pending, sa_column=Column(String(30), nullable=False))
    deployed_at: datetime = Field(
        default_factory=lambda: datetime.now(UTC),
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(UTC),
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )


class RateLimit(SQLModel, table=True):
    """Fixed-window rate limit counters, shared across API and worker processes."""

    __tablename__ = "rate_limits"
    __table_args__ = (Index("ix_rate_limits_key_window", "key", "window_start", unique=True),)

    id: int = Field(default=None, primary_key=True)
    key: str = Field(sa_column=Column(String(255), nullable=False))
    window_start: datetime = Field(sa_column=Column(DateTime(timezone=True), nullable=False))
    count: int = Field(default=0, sa_column=Column(Integer, nullable=False, default=0))


class WorkerHeartbeat(SQLModel, table=True):
    """Liveness and queue snapshot for each monitoring worker process."""

    __tablename__ = "worker_heartbeats"
    __table_args__ = (Index("ix_worker_heartbeats_last_seen", "last_seen_at"),)

    worker_id: str = Field(sa_column=Column(String(100), primary_key=True))
    hostname: str = Field(default="", sa_column=Column(String(255), nullable=False))
    started_at: datetime = Field(
        default_factory=lambda: datetime.now(UTC),
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )
    last_seen_at: datetime = Field(
        default_factory=lambda: datetime.now(UTC),
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )
    active_jobs: int = Field(default=0, sa_column=Column(Integer, nullable=False, default=0))
    queued_count: int = Field(default=0, sa_column=Column(Integer, nullable=False, default=0))
    last_success_at: datetime | None = Field(default=None, sa_column=Column(DateTime(timezone=True)))
    status: str = Field(default="healthy", sa_column=Column(String(20), nullable=False))


class WebhookEvent(SQLModel, table=True):
    """Idempotency records for inbound webhook deliveries (replay protection)."""

    __tablename__ = "webhook_events"
    __table_args__ = (
        Index("ix_webhook_events_delivery_id", "delivery_id", unique=True),
        Index("ix_webhook_events_received_at", "received_at"),
    )

    id: int = Field(default=None, primary_key=True)
    delivery_id: str = Field(sa_column=Column(String(255), nullable=False))
    event_type: str = Field(default="deployment", sa_column=Column(String(50), nullable=False))
    received_at: datetime = Field(
        default_factory=lambda: datetime.now(UTC),
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )


# Schema aliases used across the codebase for type clarity
MonitorCreate = Monitor
MonitorUpdate = Monitor
CheckResultCreate = CheckResult
IncidentCreate = Incident
NotificationCreate = Notification
DeploymentCreate = Deployment
