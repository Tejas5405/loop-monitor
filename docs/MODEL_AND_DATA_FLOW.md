# Model & Data Flow — Loop (`loop-monitor`)

## Relational Entities

- **`users`**: Account identity, scrypt password hash, public status page slug/title, unique webhook signing secret, per-user monitor quota.
- **`revoked_tokens`**: Server-side revocation list keyed by JWT `jti`.
- **`monitors`**: User-owned targets with interval, timeout, expected status range, consecutive failure threshold, visibility flag, current status, and worker lease columns (`lease_owner`, `lease_until`).
- **`check_results`**: Append-only probe results (`ok`, `status_code`, `latency_ms`, `resolved_ip`, `redirect_count`, `error_type`, `security_blocked`).
- **`incidents`**: State-tracked outage records linked to monitors with `trigger_failures`, `started_at`, `acknowledged_at`, `resolved_at`, and `resolution_duration_sec`.
- **`notifications`**: Audit trail of alerts (`service_down`, `service_recovered`, `test_alert`) with retry count and delivery status.
- **`deployments`**: Release metadata (`app_name`, `environment`, `version`, `commit_sha`, `result`, `source`) optionally linked to a monitor.
- **`webhook_deliveries`**: Processed delivery IDs enforcing replay protection on `/api/webhooks/github`.

## Check Execution Flow

1. Worker claims due monitors atomically (`lease_until` set 30s ahead).
2. `performSafeHttpProbe` validates URL syntax, resolves DNS, rejects non-public IPs, pins the socket IP, and validates each redirect hop.
3. Transaction records `check_results`, updates `monitors`, and evaluates `evaluateIncidentTransition`.
4. If an incident opens or resolves, `dispatchNotification` sends via SMTP (or logs in dev mode) and persists to `notifications`.
