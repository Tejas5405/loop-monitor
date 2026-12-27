# Model and Data Flow — Pulse

## Data model (SQLModel)

| Table | Key fields | Relationships |
|---|---|---|
| users | id, email, hashed_password, role, created_at | owns monitors |
| monitors | id, user_id, name, url, interval_seconds, failure_threshold, current_status, next_check_at | user → many check_results, incidents, notifications |
| check_results | id, monitor_id, status_code, latency_ms, success, error_message, checked_at | monitor → one check_result |
| incidents | id, monitor_id, title, state, failure_count, started_at, resolved_at | monitor → one incident |
| notifications | id, monitor_id, incident_id?, channel, recipient, subject, status | monitor, incident |
| deployments | id, monitor_id?, application_name, environment, version, commit_sha, result, deployed_at | monitor → one deployment |

## Monitoring workflow (data flow)

1. **Schedule**: Worker claims due monitors with a lease (`claimed_by`/`lease_expires_at`) in a committed transaction using `SELECT ... FOR UPDATE SKIP LOCKED`; expired leases are reclaimed. It collects monitor IDs and processes each check in its own short transaction.
2. **Check**: The checker resolves the hostname once, validates every returned IP (private/loopback/metadata blocked), and connects to the pinned IP while preserving the original hostname for SNI, certificate verification, and the `Host` header. Redirects are disabled.
3. **Persist**: A `check_results` row is written (status, latency, success, error). `monitors.last_checked_at`, `next_check_at`, `consecutive_failures`, `current_status`, and the lease release are updated in one transaction.
4. **Metrics**: The API exposes aggregate `pulse_checks_total{outcome}`, `pulse_check_latency_seconds`, and `pulse_incidents_total{state}` (no monitor-ID labels). The worker exposes `pulse_worker_*` and `pulse_monitors_up/total` on `:9101` and writes `worker_heartbeats` rows.
5. **Incident**: If failures reach `failure_threshold` and no active incident exists, an `incidents` row (state=open) is created; a notification is queued. On recovery (success while incident open), the incident transitions to resolved and `resolution_duration_seconds` is recorded.
6. **Notify**: SMTP delivery retries with exponential backoff up to `NOTIFICATION_MAX_ATTEMPTS`; statuses are `sent`, `failed` (exhausted), `pending` (retrying), or `skipped` (honest when SMTP is not configured). The worker retries due pending notifications.
7. **Deploy**: GitHub Actions posts a signed webhook → the endpoint enforces a 256 KB limit, verifies the HMAC/timestamp, and deduplicates on `X-GitHub-Delivery` (409 on replay) before inserting the deployment.

## Concurrency safety

- Due-monitor claiming uses PostgreSQL row-level locks with `SKIP LOCKED` plus a lease; expired leases are reclaimed by another worker.
- Each check+health update happens in a single transaction and releases the lease.
- Multiple worker instances are safe; no duplicate claims while a lease is live.
- SQLite returns naive datetimes; the worker normalizes timestamps before comparing leases.

## Uptime calculation

`uptime_percentage = successful_checks / total_checks * 100` over the requested window. Missing checks are neither success nor failure.
