# Environment Variable Reference

All variables are loaded by `backend/app/core/config.py` via pydantic-settings
from `.env` (and the process environment). Secret values must never be committed
to version control.

| Variable | Purpose | Required for | Example |
|---|---|---|---|
| `DATABASE_URL` | PostgreSQL connection string (SQLAlchemy/psycopg2 format) | Production | `postgresql+psycopg2://pulse:pulse@db:5432/pulse` |
| `SECRET_KEY` | JWT token signing / signing key | Production | `dev-secret-change-me-in-production` |
| `ENVIRONMENT` | Application environment name | All environments | `development`, `production` |
| `DEBUG` | Debug mode flag | All environments | `true`, `false` |
| `APP_NAME` | Application display name | All environments | `Pulse` |
| `APP_VERSION` | Application version | All environments | `0.1.0` |
| `ALLOWED_PORTS` | Comma-separated allowed outbound monitoring ports | All environments | `80,443` |
| `MONITORING_INTERVAL_SECONDS` | Default monitor check interval | All environments | `60` |
| `MONITORING_CONCURRENCY` | Worker concurrency limit | All environments | `5` |
| `MONITORING_TIMEOUT_SECONDS` | Per-check HTTP timeout | All environments | `10` |
| `MAX_MONITORS_PER_USER` | Monitor quota per user | All environments | `20` |
| `DATABASE_TEST_URL` | Test database connection string | Test | `sqlite:///./test_loop.db` |
| `SMTP_HOST` | SMTP email server host | Optional (notifications) | `smtp.example.com` |
| `SMTP_PORT` | SMTP email server port | Optional (notifications) | `587` |
| `SMTP_USER` | SMTP authentication username | Optional (notifications) | `user@example.com` |
| `SMTP_PASSWORD` | SMTP authentication password | Optional (notifications) | — |
| `SMTP_FROM` | Notification from address | Optional (notifications) | `noreply@pulse.local` |
| `DEPLOYMENT_WEBHOOK_SECRET` | GitHub Actions HMAC SHA256 webhook secret | Production (webhooks) | `change-me` |
| `OTEL_SERVICE_NAME` | OpenTelemetry service name | Optional (tracing) | `pulse-backend` |
| `OTEL_ENDPOINT` | OpenTelemetry collector endpoint | Optional (tracing) | `http://tempo:4318` |
| `VITE_API_URL` | Frontend API origin (Vite) | Production (frontend) | `http://localhost:8000` |

Notes:
- `SECRET_KEY`, `DATABASE_URL` are required fields with no default; the app fails
  to start if they are missing.
- SMTP fields default to empty; notifications fall back to structured logging
  when SMTP credentials are not configured.
- `DATABASE_TEST_URL` defaults to an empty string and is overridden in tests to
  use SQLite; production always uses PostgreSQL via `DATABASE_URL`.
- No `PULSE_` prefixed environment variables are used anywhere in the codebase.
