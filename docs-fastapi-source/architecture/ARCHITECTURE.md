# Architecture — Pulse

## Logical architecture

Pulse is a modular monolith (not a microservices mesh) with three runtimes:

1. **Frontend** — React + TypeScript + Vite SPA served via nginx.
2. **Backend** — FastAPI REST API (auth, monitors, checks, incidents, analytics, deployments, webhooks, public status pages).
3. **Worker** — standalone background process that leases due monitors from PostgreSQL and performs real HTTP checks.

All state lives in PostgreSQL (SQLModel/SQLAlchemy). The worker and API share the same database.

### Components

| Component | Responsibility |
|---|---|
| API | Authentication, CRUD, on-demand checks, analytics, incident state, deployments, webhooks, public status pages |
| Worker | Due-monitor claiming (SKIP LOCKED), real HTTP checks, latency measurement, incident processing |
| PostgreSQL | Users, monitors, check results, incidents, notifications, deployments |
| Frontend | SaaS dashboard, monitor management, incidents, status pages |

### Data flow

1. User creates a monitor via the API (URL validated for SSRF).
2. Worker claims due monitors (`SELECT ... FOR UPDATE SKIP LOCKED`).
3. Worker performs a real `GET` (redirects disabled, SSRF-validated).
4. Check result persisted; monitor health updated (`up` / `degraded` / `down`).
5. Incident state machine: open after `failure_threshold` consecutive failures; resolved on first successful check.
6. Notifications (email) emitted on open/resolve (SMTP or local log fallback).

## Database design

Core tables: `users`, `monitors`, `check_results`, `incidents`, `notifications`, `deployments`.

- `users.id → monitors.user_id` (CASCADE)
- `monitors.id → check_results.monitor_id` (CASCADE)
- `monitors.id → incidents.monitor_id` (CASCADE)
- `monitors.id → notifications.monitor_id` (CASCADE)
- `incidents.id → notifications.incident_id` (SET NULL)
- `deployments.monitor_id → monitors.id` (SET NULL)

Migrations are managed with Alembic (`backend/migrations/`).

## Uptime formula

```
uptime_percentage = successful_checks / total_checks * 100
```

Computed over a configurable period (default 24h). Missing checks are **not**
counted as successful.

## Security model

- JWT authentication (`HS256`, short expiry)
- User-level resource ownership; cross-user access returns 403
- OWASP-aligned SSRF protection on every monitored URL
- Per-user monitor quotas
- Secrets via environment variables / Secrets Manager in production

## Deployment

- Local: `docker compose up --build`
- Production: AWS ECS Fargate (API + separate worker), ECR images, optional
  managed RDS, Terraform, GitHub Actions OIDC.

## Observability

- `/metrics` Prometheus endpoint on the backend
- Optional Prometheus + Grafana via `--profile observability`
- Structured logs; OpenTelemetry tracing hooks present
