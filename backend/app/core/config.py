"""Application configuration using pydantic-settings."""

from functools import lru_cache

from pydantic import Field, model_validator
from pydantic_settings import BaseSettings

# Secrets that must never be accepted in production, even if long.
_INSECURE_SECRETS = {
    "changeme",
    "change-me",
    "secret",
    "development",
    "test-secret-key-do-not-use-in-production",
    "your-secret-key",
    "super-secret-key",
    "dev-secret-change-me",
    "dev-secret-change-me-in-production",
}


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    # Application
    app_name: str = "Pulse"
    app_version: str = "0.1.0"
    environment: str = Field(default="development")
    debug: bool = Field(default=False)
    secret_key: str = Field(...)
    algorithm: str = "HS256"
    access_token_expire_minutes: int = 30

    # Cross-origin / host hardening
    cors_origins: str = ""
    trusted_hosts: str = ""
    trusted_proxies: str = ""

    # Database
    database_url: str = Field(...)
    database_test_url: str = Field(default="")
    db_pool_size: int = Field(default=10)
    db_max_overflow: int = Field(default=20)
    db_pool_timeout: int = Field(default=30)
    db_pool_recycle: int = Field(default=1800)

    # Monitoring
    monitoring_interval_seconds: int = 60
    monitoring_concurrency: int = 5
    monitoring_timeout_seconds: int = 10
    max_response_body_bytes: int = Field(default=1_048_576)  # 1 MB default
    max_monitors_per_user: int = 20
    allowed_ports: str = "80,443"
    ssrf_allow_loopback: bool = Field(default=False)

    # Rate limiting
    rate_limit_enabled: bool = Field(default=True)
    rate_limit_auth: int = Field(default=20)
    rate_limit_auth_window: int = Field(default=900)
    rate_limit_webhook: int = Field(default=120)
    rate_limit_webhook_window: int = Field(default=60)
    rate_limit_analytics: int = Field(default=120)
    rate_limit_analytics_window: int = Field(default=3600)
    rate_limit_writes: int = Field(default=60)
    rate_limit_writes_window: int = Field(default=3600)
    rate_limit_default: int = Field(default=1200)
    rate_limit_default_window: int = Field(default=900)

    # Webhooks
    webhook_max_bytes: int = Field(default=262_144)

    # Notifications
    notification_max_attempts: int = Field(default=3)

    # Worker
    worker_metrics_port: int = Field(default=9101)
    worker_heartbeat_seconds: int = Field(default=15)
    worker_drain_timeout_seconds: int = Field(default=25)
    check_total_timeout_seconds: float = Field(default=12.0)
    worker_shutdown_log_level: str = Field(default="INFO")

    # Email / notifications
    smtp_host: str = Field(default="")
    smtp_port: int = Field(default=587)
    smtp_user: str = Field(default="")
    smtp_password: str = Field(default="")
    smtp_from: str = Field(default="noreply@pulse.local")

    # Deployment webhook
    deployment_webhook_secret: str = Field(default="")

    # OpenTelemetry
    otel_service_name: str = "pulse-backend"
    otel_endpoint: str = Field(default="http://localhost:4318")

    @property
    def cors_origin_list(self) -> list[str]:
        raw = self.cors_origins.strip()
        if not raw:
            if self.environment == "production":
                return []
            return ["http://localhost:5173", "http://127.0.0.1:5173"]
        return [origin.strip() for origin in raw.split(",") if origin.strip()]

    @property
    def trusted_host_list(self) -> list[str]:
        return [host.strip() for host in self.trusted_hosts.split(",") if host.strip()]

    @property
    def trusted_proxy_list(self) -> list[str]:
        return [proxy.strip() for proxy in self.trusted_proxies.split(",") if proxy.strip()]

    @model_validator(mode="after")
    def _validate_production_security(self) -> "Settings":
        if self.environment != "production":
            return self
        if len(self.secret_key) < 32:
            raise ValueError("SECRET_KEY must be at least 32 characters long in production")
        if self.secret_key.lower() in _INSECURE_SECRETS:
            raise ValueError("SECRET_KEY is a known insecure value and cannot be used in production")
        if not self.database_url.startswith("postgresql"):
            raise ValueError("Production must use a PostgreSQL database")
        if not self.cors_origins.strip():
            raise ValueError("CORS_ORIGINS must be set explicitly in production")
        return self

    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"
        extra = "ignore"


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
