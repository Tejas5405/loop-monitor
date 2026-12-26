"""Pydantic schemas for API request/response validation."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field, HttpUrl, field_validator

from app.core.config import settings
from app.models.db import (
    DeploymentResult,
    IncidentState,
    MonitorType,
)


def _parse_allowed_ports() -> set[int]:
    return {int(p.strip()) for p in settings.allowed_ports.split(",") if p.strip()}


# ---------- User ----------


class UserBase(BaseModel):
    email: EmailStr
    full_name: str | None = None


class UserCreate(UserBase):
    password: str = Field(min_length=8, max_length=128)


class LoginCredentials(BaseModel):
    email: EmailStr
    password: str


class UserRead(UserBase):
    id: int
    is_active: bool
    is_verified: bool
    role: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class UserUpdate(BaseModel):
    full_name: str | None = None
    is_active: bool | None = None


# ---------- Token ----------


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"


class TokenPayload(BaseModel):
    sub: int | None = None


# ---------- Monitor ----------


class MonitorBase(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    url: HttpUrl
    monitor_type: MonitorType = MonitorType.website
    interval_seconds: int = Field(default=60, ge=30, le=86400)
    http_method: str = Field(default="GET", max_length=10)
    timeout_seconds: int = Field(default=10, ge=1, le=120)
    expected_status_code: int = Field(default=200, ge=100, le=599)
    enabled: bool = True
    is_public: bool = False
    failure_threshold: int = Field(default=3, ge=1, le=20)

    @field_validator("url")
    @classmethod
    def validate_url(cls, v: HttpUrl) -> str:
        scheme = v.scheme.lower()
        if scheme not in ("http", "https"):
            raise ValueError("Only http and https schemes are allowed")
        port = v.port or (443 if scheme == "https" else 80)
        allowed = _parse_allowed_ports()
        if port not in allowed:
            raise ValueError(f"Port {port} not allowed. Allowed: {sorted(allowed)}")
        return str(v)


class MonitorCreate(MonitorBase):
    pass


class MonitorUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=255)
    url: HttpUrl | None = None
    monitor_type: MonitorType | None = None
    interval_seconds: int | None = Field(default=None, ge=30, le=86400)
    http_method: str | None = Field(default=None, max_length=10)
    timeout_seconds: int | None = Field(default=None, ge=1, le=120)
    expected_status_code: int | None = Field(default=None, ge=100, le=599)
    enabled: bool | None = None
    is_public: bool | None = None
    failure_threshold: int | None = Field(default=None, ge=1, le=20)


class MonitorRead(MonitorBase):
    id: int
    user_id: int
    consecutive_failures: int
    is_public: bool = False
    next_check_at: datetime | None = None
    current_status: str
    last_checked_at: datetime | None = None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class MonitorList(BaseModel):
    items: list[MonitorRead]
    total: int


# ---------- Check Result ----------


class CheckResultRead(BaseModel):
    id: int
    monitor_id: int
    status_code: int | None = None
    latency_ms: float | None = None
    success: bool
    error_message: str | None = None
    checked_at: datetime
    response_size_bytes: int | None = None

    model_config = ConfigDict(from_attributes=True)


class CheckResultList(BaseModel):
    items: list[CheckResultRead]
    total: int


# ---------- Incident ----------


class IncidentBase(BaseModel):
    title: str = Field(min_length=1, max_length=255)
    description: str | None = None


class IncidentCreate(IncidentBase):
    monitor_id: int


class IncidentRead(IncidentBase):
    id: int
    monitor_id: int
    state: IncidentState
    failure_count: int
    started_at: datetime
    resolved_at: datetime | None = None
    acknowledged_at: datetime | None = None
    resolution_note: str | None = None
    resolution_duration_seconds: float | None = None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class IncidentList(BaseModel):
    items: list[IncidentRead]
    total: int


class IncidentStateUpdate(BaseModel):
    state: IncidentState


# ---------- Notification ----------


class NotificationRead(BaseModel):
    id: int
    monitor_id: int
    incident_id: int | None = None
    channel: str
    recipient: str
    subject: str
    status: str
    sent_at: datetime | None = None
    error_message: str | None = None
    attempts: int = 0
    last_attempt_at: datetime | None = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


# ---------- Deployment ----------


class DeploymentBase(BaseModel):
    application_name: str = Field(min_length=1, max_length=255)
    environment: str = Field(default="production", max_length=100)
    version: str = Field(min_length=1, max_length=100)
    commit_sha: str = Field(min_length=1, max_length=64)
    result: DeploymentResult = DeploymentResult.pending


class DeploymentCreate(DeploymentBase):
    monitor_id: int | None = None


class DeploymentRead(DeploymentBase):
    id: int
    monitor_id: int | None = None
    deployed_at: datetime
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class DeploymentList(BaseModel):
    items: list[DeploymentRead]
    total: int


# ---------- Public status (structured, no internal targets) ----------


class PublicStatusIncident(BaseModel):
    id: int
    title: str
    state: IncidentState
    started_at: datetime
    resolved_at: datetime | None = None


class PublicStatus(BaseModel):
    monitor_id: int
    name: str
    status: str
    last_checked_at: datetime | None = None
    incidents: list[PublicStatusIncident] = Field(default_factory=list)


# ---------- Analytics ----------


class UptimeStats(BaseModel):
    monitor_id: int
    period_hours: int
    total_checks: int
    successful_checks: int
    failed_checks: int
    uptime_percentage: float
    avg_latency_ms: float | None = None
    min_latency_ms: float | None = None
    max_latency_ms: float | None = None


class LatencyPoint(BaseModel):
    checked_at: datetime
    latency_ms: float | None = None
    success: bool


class AnalyticsRead(BaseModel):
    uptime: UptimeStats
    latency_history: list[LatencyPoint]


# ---------- Dashboard ----------


class AvailabilityBucket(BaseModel):
    period: str
    checks: int
    successful: int
    uptime_percentage: float


class DashboardMonitorSummary(BaseModel):
    total: int
    up: int
    degraded: int
    down: int
    pending: int


class DashboardStats(BaseModel):
    uptime_24h: float
    uptime_7d: float
    uptime_30d: float
    avg_latency_ms: float | None = None
    min_latency_ms: float | None = None
    max_latency_ms: float | None = None
    p95_latency_ms: float | None = None
    total_checks_24h: int = 0
    successful_checks_24h: int = 0
    failed_checks_24h: int = 0


class DashboardIncidentSummary(BaseModel):
    id: int
    monitor_id: int
    title: str
    state: IncidentState
    started_at: datetime
    resolved_at: datetime | None = None


class DashboardDeploymentSummary(BaseModel):
    id: int
    application_name: str
    environment: str
    version: str
    result: DeploymentResult
    deployed_at: datetime


class DashboardResponse(BaseModel):
    monitors: DashboardMonitorSummary
    stats: DashboardStats
    latency_history: list[LatencyPoint] = Field(default_factory=list)
    availability_buckets: list[AvailabilityBucket] = Field(default_factory=list)
    recent_incidents: list[DashboardIncidentSummary] = Field(default_factory=list)
    recent_deployments: list[DashboardDeploymentSummary] = Field(default_factory=list)
    worker: dict = Field(default_factory=dict)
    smtp_configured: bool = False


# ---------- Account ----------


class AccountRead(BaseModel):
    id: int
    email: str
    full_name: str | None = None
    role: str
    status_page_slug: str | None = None
    status_page_title: str | None = None
    status_page_enabled: bool = False
    has_webhook_secret: bool = False
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class AccountUpdate(BaseModel):
    full_name: str | None = None
    status_page_slug: str | None = Field(default=None, min_length=3, max_length=100)
    status_page_title: str | None = Field(default=None, max_length=255)
    status_page_enabled: bool | None = None


class PasswordChange(BaseModel):
    current_password: str
    new_password: str = Field(min_length=8, max_length=128)


class WebhookSecretRead(BaseModel):
    webhook_secret: str


class LinkedIdentityRead(BaseModel):
    provider: str
    provider_email: str | None = None


class ConnectedAccountsRead(BaseModel):
    has_password: bool = True
    identities: list[LinkedIdentityRead] = Field(default_factory=list)


# ---------- Notifications ----------


class NotificationList(BaseModel):
    items: list[NotificationRead]
    total: int
    smtp_configured: bool = False


class NotificationTestResponse(BaseModel):
    notification: NotificationRead
    delivery_status: str


class NotificationRetryResponse(BaseModel):
    notification: NotificationRead


# ---------- Incident actions ----------


class IncidentActionUpdate(BaseModel):
    action: str | None = None
    state: IncidentState | None = None
    note: str | None = None


# ---------- Monitor validation ----------


class MonitorValidationResponse(BaseModel):
    valid: bool
    reason: str | None = None
    normalized_url: str | None = None


class StarterMonitorResponse(BaseModel):
    created: int
    monitor_ids: list[int] = Field(default_factory=list)


# ---------- Public status directory ----------


class PublicStatusDirectoryEntry(BaseModel):
    slug: str
    title: str
    owner_name: str | None = None
    monitor_count: int


class PublicStatusDirectory(BaseModel):
    items: list[PublicStatusDirectoryEntry]
    total: int


class PublicStatusService(BaseModel):
    id: int
    name: str
    service_type: str
    status: str
    last_checked_at: datetime | None = None
    avg_latency_24h_ms: float | None = None
    uptime_24h_pct: float | None = None
    uptime_7d_pct: float | None = None
    uptime_30d_pct: float | None = None
    availability_buckets: list[AvailabilityBucket] = Field(default_factory=list)


class PublicStatusIncidentDetail(BaseModel):
    id: int
    monitor_id: int
    title: str
    state: IncidentState
    started_at: datetime
    resolved_at: datetime | None = None
    resolution_duration_seconds: float | None = None


class PublicStatusPage(BaseModel):
    slug: str
    title: str
    overall_status: str
    updated_at: datetime
    services: list[PublicStatusService]
    active_incidents: list[PublicStatusIncidentDetail]
    incident_history: list[PublicStatusIncidentDetail]


class MonitorValidationRequest(BaseModel):
    url: str
