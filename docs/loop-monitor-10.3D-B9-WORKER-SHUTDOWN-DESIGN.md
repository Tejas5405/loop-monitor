# B9 Worker Shutdown Design — Pulse Monitoring Worker

**Stage:** Loop 10.3D Round 9
**Status:** Design only — read-only, no implementation authorization
**Scope:** `backend/app/workers/monitor_worker.py`
**Related:** `backend/app/services/monitor.py`, `backend/app/monitoring/checker.py`, `infrastructure/terraform/ecs.tf`

---

## 1. Existing Implementation Findings

### 1.1 Current signal handling (`monitor_worker.py:75-102`)
- `run()` installs `SIGTERM`/`SIGINT` handlers that set an `asyncio.Event()` named `stop` (lines 86-92).
- `_run_loop(stop)` (lines 103-112) exits its `while not stop.is_set()` loop as soon as the event is set, then closes the event loop.
- No drain period, no wait for in-flight checks, no lease release on shutdown.
- `_heartbeat_loop` is a daemon thread — terminated abruptly with the main thread.

### 1.2 Claim lifecycle (`monitor.py:96-139`, `monitor_worker.py:166-231`)
- `claim_due_monitors()` sets `claimed_by`, `claimed_at`, `lease_expires_at` and commits before the slow HTTP check.
- `_process_monitor()` extends the lease, runs `MonitorChecker.check()` (slow, blocking, not interruptible), then `update_monitor_after_check()` which releases the lease (`claimed_by = None`, etc.) and commits.
- If the worker dies mid-check, the lease eventually expires (`lease_expires_at`) and another worker reclaims — but there is no immediate lease release on orderly shutdown.

### 1.3 ECS task context (`ecs.tf:221-279`)
- Worker runs as a Fargate task (`cpu=256`, `memory=512`), `essential=true`.
- ECS sends SIGTERM on task stop, then SIGKILL after the task's stop timeout (default 30s, configurable via `stopTimeout`).
- No `stopTimeout` is set on the worker container definition — ECS default applies.

### 1.4 Gap summary (B9 blocker evidence)
| Gap | Location | Risk |
|-----|----------|------|
| No drain-wait for in-flight checks | `_run_loop:104-112` | Checks killed mid-flight; lease held until expiry |
| No lease release on shutdown | `_process_monitor:197-212` | Lease orphaned until `lease_expires_at` |
| No shutdown state machine | — | Unobservable shutdown progress |
| Heartbeat thread not stoppable | `_heartbeat_loop:233-239` | Runs until process death |
| No shutdown tests | `backend/tests/` | Zero coverage of SIGTERM path |

---

## 2. Proposed Shutdown Design

### 2.1 Design principles
1. **Safety first:** never double-check a monitor; a lease is always released or expired before another worker can claim.
2. **Bounded shutdown:** drain must complete within ECS stop timeout; forced termination as fallback.
3. **Observability:** shutdown state and active job count exposed via heartbeat + metrics.
4. **No new dependencies:** reuse `asyncio.Event`, `threading.Event`, existing session/engine.

### 2.2 State machine

```
 RUNNING --(SIGTERM/SIGINT)--> STOP_REQUESTED --(drain complete)--> STOPPED
      |                              |
      | (drain timeout exceeded)     | (force)
      v                              v
 FORCED_TERMINATION  <--(stopTimeout)-- LEASE_RECOVERY (on restart, lease expired)
```

| State | Meaning | Transitions out |
|-------|---------|-----------------|
| `RUNNING` | Normal claim/check/publish loop | `STOP_REQUESTED` on signal |
| `STOP_REQUESTED` | Signal received; stop accepting new claims, let in-flight jobs finish | `STOPPED` when `_active_jobs == 0`; `FORCED_TERMINATION` on drain timeout |
| `DRAINING` | Active jobs completing; no new claims | `STOPPED` when drain complete |
| `STOPPED` | All in-flight checks done, leases released, process exiting | terminal |
| `FORCED_TERMINATION` | ECS stopTimeout hit; process killed by SIGKILL | terminal (lease recovery on restart) |
| `LEASE_RECOVERY` | Restart after crash/forced termination; expired leases reclaimed by `claim_due_monitors` | `RUNNING` |

### 2.3 Component changes

#### 2.3.1 `MonitorWorker.__init__` — add shutdown state
- `self._shutdown_state: str = "RUNNING"`
- `self._drain_timeout: int` — configurable, default `min(settings.monitoring_timeout_seconds * 4, 25)` to stay under ECS default 30s stop timeout.
- `self._stop_event: threading.Event` — cross-thread signal flag (heartbeat thread reads it).
- `self._drain_complete: asyncio.Event` — set when `_active_jobs` reaches 0 during drain.

#### 2.3.2 Signal handler — `handle_signal`
- Transition `RUNNING` → `STOP_REQUESTED`, set `stop` event and `_stop_event`.
- Log signal receipt with worker ID.

#### 2.3.3 `_run_loop(stop)` — drain-aware exit
- After `stop.is_set()`, enter drain phase: stop calling `_tick()` (no new claims).
- Wait on `_drain_complete` with `asyncio.wait_for(timeout=self._drain_timeout)`.
- On drain complete → transition to `STOPPED`, release any leases still held by this worker (defensive; normally `update_monitor_after_check` already released them).
- On drain timeout → transition to `FORCED_TERMINATION`, log active job count, exit non-zero.

#### 2.3.4 `_tick(stop)` — stop accepting new claims
- Guard the claim block with `if self._shutdown_state != "RUNNING": return` — no new claims once stopping.
- Existing `while not stop.is_set()` inner loop preserved for concurrency scheduling.

#### 2.3.5 `_process_monitor(monitor_id)` — shutdown-aware
- Increment/decrement `_active_jobs` around the whole body (existing `finally` already does this).
- When `_active_jobs` reaches 0 during shutdown, set `_drain_complete`.
- Lease release remains in `update_monitor_after_check` (unchanged).
- Defensive: if shutdown requested while a job is in flight, let it complete (do not cancel the slow HTTP check — it is not interruptible safely).

#### 2.3.6 `_heartbeat_loop` — stoppable
- Loop condition: `while not self._stop_event.is_set()`.
- On exit, write a final heartbeat with `status = "stopping"` or `"stopped"`.

#### 2.3.7 `run()` — orchestrate shutdown
- After `loop.run_until_complete(self._run_loop(stop))` returns, ensure heartbeat thread has exited (it is daemon, but `_stop_event` now allows clean exit).
- `worker_up.set(0)` before process exit (existing).

### 2.4 Lifecycle / state-transition matrix

| Event | RUNNING | STOP_REQUESTED | DRAINING | STOPPED | FORCED_TERMINATION |
|-------|---------|----------------|----------|---------|--------------------|
| SIGTERM/SIGINT | → STOP_REQUESTED, set stop | (ignored) | (ignored) | — | — |
| `_tick` called | claim + check | return (no new claims) | return | — | — |
| Job starts | `_active_jobs += 1` | `_active_jobs += 1` | `_active_jobs += 1` | — | — |
| Job ends | `_active_jobs -= 1` | `_active_jobs -= 1`; if 0 → set drain_complete | `_active_jobs -= 1`; if 0 → set drain_complete | — | — |
| Drain complete | — | → STOPPED | → STOPPED | — | — |
| Drain timeout | — | → FORCED_TERMINATION | → FORCED_TERMINATION | — | — |
| Process exit | — | — | — | terminal | terminal |

### 2.5 Failure scenarios

| Scenario | Behavior | Residual risk |
|----------|----------|---------------|
| SIGTERM during idle poll | `_run_loop` sees `stop.is_set()`, drains 0 jobs, exits cleanly | None |
| SIGTERM during claim (DB transaction) | Transaction commits or rolls back; claim either held or not. If held, lease expires at `lease_expires_at`. | Lease held up to `lease_seconds` if process dies mid-claim |
| SIGTERM during slow HTTP check | Check runs to completion (not interruptible), result published, lease released. Drain waits for it. | Check latency adds to drain time; bounded by `monitor.timeout_seconds` |
| SIGTERM during `update_monitor_after_check` commit | Commit completes or rolls back; lease released on success. If rolled back, lease expires naturally. | Lease held up to `lease_seconds` on rollback |
| Drain exceeds `_drain_timeout` | FORCED_TERMINATION; ECS sends SIGKILL. Leases expire naturally; another worker reclaims. | In-flight check result lost; monitor re-checked after lease expiry |
| ECS stopTimeout < `_drain_timeout` | ECS SIGKILLs before drain completes. Same as above. | Set `_drain_timeout` < ECS default 30s |
| Worker crash (no signal) | No graceful shutdown; lease expires; another worker reclaims | Same as existing behavior |
| Duplicate SIGTERM | Second signal ignored in STOP_REQUESTED/DRAINING | None |

### 2.6 Configuration

| Setting | Env var | Default | Notes |
|---------|---------|---------|-------|
| Worker drain timeout seconds | `WORKER_DRAIN_TIMEOUT_SECONDS` | 25 | Must be < ECS `stopTimeout` (30s default) |
| Worker shutdown log level | `WORKER_SHUTDOWN_LOG_LEVEL` | `INFO` | — |

---

## 3. Test Specifications

### 3.1 Pre-implementation (no AWS, unit-testable)

These map to existing Round 7 tests T9–T11, T14 plus new shutdown-specific tests.

| Test | Target | What it verifies | Can run pre-impl |
|------|--------|------------------|------------------|
| T9 | `claim_due_monitors` | Atomic claim, lease set, skip_locked | Yes |
| T10 | `update_monitor_after_check` | Lease released after check persisted | Yes |
| T11 | Lease expiry and reclaim | Expired lease reclaimed by another worker_id | Yes |
| T14 | Monitor status transition | up/down/degraded persisted correctly | Yes |
| **T20** | Signal → stop event set | SIGTERM handler sets `stop` event | Yes (mock signal) |
| **T21** | No new claims after stop | `_tick` returns early when `stop.is_set()` | Yes |
| **T22** | Drain waits for in-flight job | `_run_loop` does not exit until `_active_jobs == 0` | Yes (mock slow check) |
| **T23** | Drain timeout → forced termination | `_run_loop` exits after `_drain_timeout` even with active jobs | Yes (mock check that never completes) |
| **T24** | Lease released on shutdown | No orphaned leases after drain complete | Yes |
| **T25** | Heartbeat stops on shutdown | `_heartbeat_loop` exits when `_stop_event` set | Yes |

### 3.2 Post-implementation (requires deploy authorization)

T1–T8, T12, T13, T15–T19 from Round 7 (integration, ECS stop, load, canary, etc.) remain blocked pending separate deployment authorization.

### 3.3 Test fixtures (conftest already provides)
- `session` — transactional SQLModel session with override
- `test_user`, `auth_token`, `auth_headers` — API auth (not needed for worker unit tests)
- `deterministic_public_dns` — DNS monkeypatch for `example.com`/`example.org`
- Worker unit tests construct `MonitorWorker` directly with an in-memory SQLite engine via `DATABASE_TEST_URL`.

### 3.4 Acceptance criteria (implementation)
1. `SIGTERM` → worker stops accepting new claims within one poll cycle.
2. In-flight checks complete before process exit (drain).
3. No lease remains `claimed_by = <this worker>` after graceful shutdown.
4. Shutdown completes within `_drain_timeout` (default 25s) under ECS stopTimeout.
5. Heartbeat thread exits cleanly; final heartbeat written with `status = "stopped"`.
6. Tests T20–T25 pass; existing T9–T11, T14 continue to pass.
7. `lint` + `typecheck` clean; coverage ≥ 80% on `monitor_worker.py`.

---

## 4. Combined-Role B8 Security Review (reference)

From Round 8: B8 CLOSED. The GitHub Actions deploy workflow assumes a single combined role (`github_deploy`) via OIDC with trust policy scoped to `repo:${var.github_repo}:environment:${var.environment}` and `aud=sts.amazonaws.com` (`main.tf:194-213`). No cross-account role chaining; single role assumption. `id-token: write` present in `deploy.yml`, absent in `ci.yml`. Compensating control: `iam:PassRole` restricted to `ecs_execution` and `ecs_task` roles only (`main.tf:257-263`). No action required for B9.

---

## 5. ECC Workflow Report

- **Authority:** Loop Stage 10.3D review cycle (Rounds 6–9), read-only boundary.
- **Implementation authorization:** NOT GRANTED. This document is a design artifact only.
- **Next step:** Separate explicit implementation authorization required before any code change to `monitor_worker.py` or related files.
- **Verification path:** After authorization, implement per Section 2, run `pytest backend/tests/` (T20–T25 new + T9–T11, T14 existing), run lint/typecheck, then request code review.
- **Deployment path:** Remains blocked until B10–B13, B18 decisions and B16 test execution are resolved (Round 8).

---

## 6. Files referenced (read-only, unmodified)

- `backend/app/workers/monitor_worker.py` — worker implementation (signal handling at 88-92, run loop at 103-112, lease renewal at 185-195, no drain-wait)
- `backend/app/services/monitor.py` — `claim_due_monitors` (96-139), `update_monitor_after_check` lease release (177-180)
- `backend/app/monitoring/checker.py` — `MonitorChecker.check()` — slow HTTP check, not interruptible
- `backend/app/models/db.py` — `Monitor` model with `claimed_by`, `claimed_at`, `lease_expires_at` (90-92)
- `backend/app/core/database.py` — engine + session factory (18-36)
- `backend/app/core/config.py` — settings including `monitoring_timeout_seconds`, `monitoring_concurrency` (48-50)
- `backend/tests/conftest.py` — pytest fixtures (session, client, test_user, auth_token)
- `infrastructure/terraform/ecs.tf` — worker task definition (221-279), `essential=true`, no `stopTimeout`
- `infrastructure/terraform/main.tf` — OIDC trust policy (194-213), deploy permissions (221-271)
