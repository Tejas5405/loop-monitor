# API Compatibility Matrix

Canonical backend prefix: `/api/v1`

## Authentication

| Frontend need | FastAPI endpoint | Method | Request | Response | Status |
|---|---|---|---|---|---|
| Register | `/api/v1/auth/register` | POST | `UserCreate`: `email`, optional `full_name`, `password` | `UserRead` | 201 |
| Login | `/api/v1/auth/login` | POST | `LoginCredentials`: `email`, `password` | `Token`: `access_token`, `token_type` | 200 |
| Current user | `/api/v1/auth/me` | GET | Bearer token | `UserRead` | 200 |

Notes: registration does not return a token; frontend must login afterward. No logout/revocation endpoint exists.

## Monitors

| Frontend need | FastAPI endpoint | Method | Request | Response | Status |
|---|---|---|---|---|---|
| List monitors | `/api/v1/monitors` | GET | query: `skip`, `limit` | `MonitorList`: `items`, `total` | 200 |
| Create monitor | `/api/v1/monitors` | POST | `MonitorCreate` | `MonitorRead` | 201 |
| Get monitor | `/api/v1/monitors/{monitor_id}` | GET | path id | `MonitorRead` | 200 |
| Update monitor | `/api/v1/monitors/{monitor_id}` | PATCH | `MonitorUpdate` | `MonitorRead` | 200 |
| Delete monitor | `/api/v1/monitors/{monitor_id}` | DELETE | path id | no body | 204 |

`MonitorRead` fields use snake_case and integer IDs: `id`, `user_id`, `name`, `url`, `monitor_type`, `interval_seconds`, `http_method`, `timeout_seconds`, `expected_status_code`, `enabled`, `failure_threshold`, `consecutive_failures`, `next_check_at`, `current_status`, `last_checked_at`, `created_at`, `updated_at`.

## Checks

| Frontend need | FastAPI endpoint | Method | Request | Response | Status |
|---|---|---|---|---|---|
| Schedule on-demand check | `/api/v1/{monitor_id}/run` | POST | path monitor id | `{status, monitor_id, scheduled_at}` | 202 |
| List check results | `/api/v1/{monitor_id}/results` | GET | query: `skip`, `limit` | `CheckResultList`: `items`, `total` | 200 |

On-demand checks are asynchronous. The frontend must poll results and must not perform outbound monitoring HTTP requests.

## Incidents

| Frontend need | FastAPI endpoint | Method | Request | Response | Status |
|---|---|---|---|---|---|
| List incidents | `/api/v1/incidents` | GET | query: `skip`, `limit` | `IncidentList`: `items`, `total` | 200 |
| Get incident | `/api/v1/incidents/{incident_id}` | GET | path id | `IncidentRead` | 200 |
| Update incident state | `/api/v1/incidents/{incident_id}/state` | PATCH | `IncidentStateUpdate`: `state` | `IncidentRead` | 200 |

Backend incident states are `open`, `resolving`, `resolved`. Acknowledgement is not a supported backend state.

## Analytics

| Frontend need | FastAPI endpoint | Method | Request | Response | Status |
|---|---|---|---|---|---|
| Monitor uptime | `/api/v1/{monitor_id}/uptime` | GET | query: `hours` | `AnalyticsRead`: `uptime`, `latency_history` | 200 |

## Deployments

| Frontend need | FastAPI endpoint | Method | Request | Response | Status |
|---|---|---|---|---|---|
| Create deployment | `/api/v1/deployments` | POST | `DeploymentCreate` | `DeploymentRead` | 201 |
| List deployments | `/api/v1/deployments` | GET | query: `skip`, `limit` | `DeploymentList`: `items`, `total` | 200 |

`DeploymentResult` values: `success`, `failure`, `pending`, `rolled_back`.

## Public status

| Frontend need | FastAPI endpoint | Method | Request | Response | Status |
|---|---|---|---|---|---|
| Monitor status | `/api/v1/deployments/status/{monitor_id}` | GET | path monitor id | `PublicStatus` | 200 |

Response contains only safe public fields: `monitor_id`, `name`, `status`, `last_checked_at`, and `incidents`.

## Error format

FastAPI returns errors as:

```json
{"detail": "..."}
```

or validation errors as:

```json
{"detail": [{"loc": [...], "msg": "...", "type": "..."}]}
```

The frontend adapter must normalize these into the frontend's existing error model.

## Unavailable in Stage 5

- Dashboard aggregate API
- Notifications list/test/retry
- Account profile/password management
- Slug-based public status directory
- Google authentication
- Incident acknowledgement/resolution notes
- Monitor validation/starter endpoints
- Enhanced deployment metadata

These remain scheduled for Stage 6.
