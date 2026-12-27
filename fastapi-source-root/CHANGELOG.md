# Changelog — Pulse

## [Unreleased] — Stage D hardening

### Added
- Database-backed fixed-window rate limiting (per user/IP, auth/webhook/analytics/write buckets) with `429` + `Retry-After`/`X-RateLimit-*`
- SSRF IP pinning: resolve once, validate all addresses, connect to the validated IP with original-host SNI/Host
- Worker leases with crash reclamation, per-check transactions, capped concurrency, `/metrics` on `:9101`, heartbeat rows, and queue/active-job gauges
- Production fail-fast config: strong `SECRET_KEY`, PostgreSQL, and explicit `CORS_ORIGINS` required
- Webhook replay protection (delivery-id idempotency, 409) and 256 KB body limit
- SMTP retries with backoff and honest notification states (`sent`/`failed`/`pending`/`skipped`)
- Configurable CORS/trusted hosts/pool limits; high-cardinality monitor-ID labels removed from metrics
- Alembic `0002_hardening`; Grafana dashboard and Prometheus scrape updated for the worker

### Changed
- Migration `0002_hardening` adds leases, notification attempts/next-retry, rate limits, worker heartbeats, and webhook event idempotency

## [0.1.0] — 2026-12-25

### Added
- Initial release of Pulse — Uptime & Deployment Monitoring Platform
- FastAPI backend with SQLModel + PostgreSQL (Alembic migrations)
- Authentication: registration, login, bcrypt password hashing, JWT, protected routes, user ownership
- Monitor CRUD with SSRF-safe URL validation (HTTP/HTTPS, ports 80/443, public IP only, no redirects)
- Background monitoring worker with PostgreSQL-leased scheduling (SKIP LOCKED)
- Real HTTP checks with latency measurement; check results persisted
- Incident state machine: open on consecutive-failure threshold, resolved on recovery
- Email notifications (SMTP + local logging fallback)
- Uptime analytics (24h/7d/30d) and response-time history
- Prometheus metrics endpoint (`/metrics`)
- Public status pages (HTML, no auth)
- Deployment tracking + HMAC-signed GitHub webhook ingestion
- React + TypeScript + Vite frontend (dashboard, monitors, incidents, deployments, settings)
- Docker Compose (backend, worker, frontend, Postgres; optional Prometheus/Grafana profile)
- Multi-stage Dockerfiles, non-root containers, health checks
- GitHub Actions CI (lint, tests, Trivy, Terraform validate) and OIDC deploy workflow
- Terraform modules (ECR, IAM, ECS Fargate, optional RDS) with dev/prod configs
- Documentation: README, ARCHITECTURE, SECURITY, DEPLOYMENT, COST_ESTIMATION, API docs, model/data flow
