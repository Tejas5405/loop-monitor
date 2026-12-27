# API Documentation — Pulse

Base URL (local): `http://localhost:8000/api/v1`

## Authentication

### POST /auth/register
Register a new user.
Body: `{ email, password, full_name? }`
Response: `User`

### POST /auth/login
Login and receive a JWT access token.
Body: `{ email, password }`
Response: `{ access_token, token_type }`

### GET /auth/me
Get the current authenticated user.
Requires: Bearer token
Response: `User`

## Monitors

### GET /monitors
List the current user's monitors.
Requires: Bearer token
Query: `offset`, `limit`
Response: `{ items: Monitor[], total }`

### POST /monitors
Create a monitor.
Body: `MonitorCreate`
Requires: Bearer token
Response: `Monitor`

### GET /monitors/{id}
Get a monitor by id (owner only).
Requires: Bearer token
Response: `Monitor`

### PATCH /monitors/{id}
Update a monitor (owner only).
Body: `MonitorUpdate`
Requires: Bearer token
Response: `Monitor`

### DELETE /monitors/{id}
Delete a monitor (owner only).
Requires: Bearer token
Response: 204

## Checks

### POST /checks/{id}/run
Run an on-demand check against a monitor.
Requires: Bearer token
Response: `CheckResult`

### GET /checks/{id}/results
List check results for a monitor.
Requires: Bearer token
Query: `offset`, `limit`
Response: `{ items: CheckResult[], total }`

## Incidents

### GET /incidents
List incidents for the current user's monitors.
Requires: Bearer token
Query: `offset`, `limit`
Response: `{ items: Incident[], total }`

### GET /incidents/{id}
Get an incident (owner only).
Requires: Bearer token
Response: `Incident`

### PATCH /incidents/{id}/state
Update incident state (open/resolved).
Body: `{ state }`
Requires: Bearer token
Response: `Incident`

## Analytics

### GET /analytics/{id}/uptime
Uptime stats + latency history for a monitor.
Requires: Bearer token
Query: `period_hours` (1-720, default 24)
Response: `Analytics`

## Deployments

### POST /deployments
Record a deployment.
Body: `DeploymentCreate`
Requires: Bearer token
Response: `Deployment`

### GET /deployments
List deployments.
Requires: Bearer token
Query: `monitor_id?`, `offset`, `limit`
Response: `{ items: Deployment[], total }`

## Webhooks

### POST /webhooks/deployment
GitHub Actions deployment webhook (HMAC-signed).
Headers: `x-hub-signature-256`, `x-github-delivery`
Body: `{ application_name, environment, version, commit_sha, result, monitor_id? }`
Response: `{ status, id }`

## Public status pages

### GET /deployments/status/{monitor_id}
Public HTML status page (no auth).

## Health

### GET /health
`{ status: "ok", service: "pulse-backend" }`

### GET /metrics
Prometheus metrics (plain text).

## Schemas

**User**: id, email, full_name, is_active, is_verified, role, created_at  
**Monitor**: id, user_id, name, url, monitor_type, interval_seconds, http_method, timeout_seconds, expected_status_code, enabled, consecutive_failures, failure_threshold, next_check_at, current_status, last_checked_at, created_at, updated_at  
**CheckResult**: id, monitor_id, status_code, latency_ms, success, error_message, checked_at, response_size_bytes  
**Incident**: id, monitor_id, title, description, state, failure_count, started_at, resolved_at, resolution_duration_seconds, created_at, updated_at  
**Deployment**: id, monitor_id?, application_name, environment, version, commit_sha, result, deployed_at, created_at  
**Analytics**: uptime { monitor_id, period_hours, total_checks, successful_checks, failed_checks, uptime_percentage, avg/min/max_latency_ms }, latency_history [{ checked_at, latency_ms, success }]

## Errors

Standard HTTP status codes with JSON body `{ detail: string }`.

## Public Status API

`GET /api/v1/deployments/status/{monitor_id}` returns a structured JSON status object:

```json
{
  "monitor_id": 1,
  "name": "Example",
  "status": "up",
  "last_checked_at": "2026-12-26T00:00:00Z",
  "incidents": [
    {
      "id": 1,
      "title": "Database failover",
      "state": "open",
      "started_at": "2026-12-26T00:00:00Z",
      "resolved_at": null
    }
  ]
}
```

The endpoint intentionally omits monitor URLs, resolved IP addresses, credentials, descriptions, and other internal details. The frontend renders the returned fields as text; it does not inject HTML.

### Future slug-based public status API

A public slug route (`/api/v1/status/{slug}`) is intentionally not implemented in Stage 2. Adding it requires a documented Alembic migration that:

- adds a unique, non-null public slug column to `monitors` (or a separate public-status mapping table);
- backfills existing monitors with stable slug values;
- defines slug validation and uniqueness rules;
- preserves the existing monitor-id endpoint during transition;
- updates API, frontend, and tests before removing the old route.
