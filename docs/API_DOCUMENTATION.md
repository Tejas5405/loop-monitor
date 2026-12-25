# Loop API Documentation

Live OpenAPI 3.1 JSON specification is served at `GET /api/openapi.json`.

## Core Endpoints

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/api/health` | Public | Liveness probe |
| GET | `/api/health/ready` | Public | Readiness probe (DB + worker state) |
| GET | `/metrics` | Public (restrict in prod) | Prometheus text exposition metrics |
| POST | `/api/auth/register` | Public | Register account & generate webhook secret |
| POST | `/api/auth/login` | Public | Authenticate & issue Bearer token |
| POST | `/api/auth/logout` | Bearer | Revoke current token server-side |
| GET | `/api/dashboard` | Bearer | Real aggregated uptime, latency & breakdown |
| GET/POST | `/api/monitors` | Bearer | List or create SSRF-validated monitors |
| POST | `/api/monitors/validate-url` | Bearer | Pre-flight SSRF & DNS validation |
| POST | `/api/monitors/starter` | Bearer | Add two real public reference monitors |
| GET/PATCH/DELETE | `/api/monitors/:id` | Bearer | Monitor detail, update, or delete |
| POST | `/api/monitors/:id/check` | Bearer | Execute an immediate outbound HTTP probe |
| GET | `/api/incidents` | Bearer | List incidents (`?status=all\|active\|resolved`) |
| GET/PATCH | `/api/incidents/:id` | Bearer | Incident detail, acknowledge, or resolve |
| GET/POST | `/api/deployments` | Bearer | List or record deployments |
| POST | `/api/webhooks/github` | HMAC-SHA256 | Signed GitHub Actions webhook with replay guard |
| GET | `/api/notifications` | Bearer | Notification history & SMTP status |
| POST | `/api/notifications/test` | Bearer | Dispatch test alert |
| POST | `/api/notifications/:id/retry` | Bearer | Retry alert delivery |
| GET | `/api/status` | Public | Directory of public status pages |
| GET | `/api/status/:slug` | Public | Scrubbed status page view |
