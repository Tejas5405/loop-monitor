# Loop Stage 10.3D — Round 8 Final Blocker Closure Review (Read-Only, No Implementation)

**Status:** Read-only blocker closure review. NO implementation authorization.
**Source specification:** `/tmp/loop-monitor-10.3D-FINAL-ROUND7-REVISED-SPEC.md` (846 lines).
**Repository:** `Tejas5405/loop-monitor` at `5708f70afc984a492be86b9d0b758150f25a8381` (PR #5 head).
**Constraint:** No files modified, no branches/commits/PRs touched, no AWS resources accessed, no Terraform state accessed, no deployment performed.

All Round 7 decisions are preserved unless evidence demonstrates a defect.

---

## A. ECC Workflow Usage Report (Round 8)

| ECC Component | Availability | Use in this review |
|---|---|---|
| `planner` agent | Installed (`~/.claude/agents/planner.md`) | Blocker closure ordering, dependency mapping (Sections D, E) |
| `architect` agent | Installed (`~/.claude/agents/architect.md`) | Architecture and operational decision review (Sections B, C, E) |
| `code-reviewer` agent | Installed (`~/.claude/agents/code-reviewer.md`) | Workflow, HCL, YAML, command review (Sections B, C, D) |
| `security-reviewer` agent | Installed (`~/.claude/agents/security-reviewer.md`) | OIDC, IAM, worker security, deployment boundaries (Section B) |
| `tdd-guide` agent | Installed (`~/.claude/agents/tdd-guide.md`) | Test strategy and acceptance criteria (Section D) |
| Common rules (`security.md`, `development-workflow.md`, `code-review.md`) | Installed (`~/.claude/rules/common/`) | Security checklist, dev workflow, review standards |
| Subagent invocation via `task` tool | NOT available in this harness context | Limitation reported; ECC agent principles applied manually |

**Limitation:** The `task` tool subagent mechanism was not used because specialized subagent spawning is not available in this harness context. All ECC agent principles were applied manually by reading installed agent/rule files and applying their documented checklists.

---

## B. B8 — GitHub OIDC Subject Verification

### B.1 Repository evidence: existing OIDC trust policy

The repository **already defines** an OIDC trust policy in Terraform at `infrastructure/terraform/main.tf:194-213`:

```hcl
data "aws_iam_policy_document" "github_oidc_assume" {
  count = var.github_oidc_provider_arn != "" ? 1 : 0
  statement {
    actions = ["sts:AssumeRoleWithWebIdentity"]
    principals {
      type        = "Federated"
      identifiers = [var.github_oidc_provider_arn]
    }
    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:aud"
      values   = ["sts.amazonaws.com"]
    }
    condition {
      test     = "StringLike"
      variable = "token.actions.githubusercontent.com:sub"
      values   = ["repo:${var.github_repo}:environment:${var.environment}"]
    }
  }
}

resource "aws_iam_role" "github_deploy" {
  count              = var.github_oidc_provider_arn != "" ? 1 : 0
  name               = "${var.project_name}-${var.environment}-github-deploy"
  assume_role_policy = data.aws_iam_policy_document.github_oidc_assume[0].json
}
```

**Verified facts from the repository:**

| Item | Value | Source |
|---|---|---|
| OIDC provider | `token.actions.githubusercontent.com` | `main.tf:200` |
| `aud` condition | `sts.amazonaws.com` (StringEquals) | `main.tf:203-206` |
| `sub` condition | `repo:${var.github_repo}:environment:${var.environment}` (StringLike) | `main.tf:208-211` |
| `github_repo` default | `owner/loop-monitor` | `variables.tf:116-120` |
| `github_oidc_provider_arn` default | `""` (empty — role not created unless set) | `variables.tf:122-126` |
| Role name | `${project_name}-${environment}-github-deploy` | `main.tf:217-218` |
| OIDC role creation | Conditional on `github_oidc_provider_arn != ""` | `main.tf:195,216` |

### B.2 Subject examples

With `github_repo = "Tejas5405/loop-monitor"` and environment `prod`:
- **Subject:** `repo:Tejas5405/loop-monitor:environment:prod`
- **Audience:** `sts.amazonaws.com`
- **Provider:** `arn:aws:iam::<account-id>:oidc-provider/token.actions.githubusercontent.com`

With environment `dev`:
- **Subject:** `repo:Tejas5405/loop-monitor:environment:dev`

### B.3 Workflow permissions and role separation

**Current deploy workflow (`.github/workflows/deploy.yml`):**
- `permissions: id-token: write, contents: read` (line 13-15)
- `environment: ${{ github.event.inputs.environment }}` (line 25) — environment-based triggering
- Single role assumption: `${{ vars.AWS_DEPLOY_ROLE_ARN }}` (line 33)
- The deploy workflow uses ONE role for ALL actions: ECR push, ECS RunTask, ECS UpdateService, ECS Describe*

**Round 7 spec proposal:** Three separate roles:
1. **CI publisher:** S3 manifest `PutObject` only (write-once)
2. **Terraform provisioner:** Terraform state + task definition registration + `iam:PassRole`
3. **Application deployer:** ECS describe/verify only, zero S3 state access

### B.4 Design discrepancy: one role vs three roles

**Finding:** The repository implements a **single combined deploy role** (`github_deploy`) with permissions for ECR push, ECS RunTask/Describe/UpdateService/DescribeServices, and `iam:PassRole`. Round 7 proposes **three separate roles** with least-privilege separation.

**Resolution:** This is an architectural decision, not a defect. The Round 7 spec's three-role model is more secure (least privilege) but requires infrastructure changes not yet in the repository. The repository's single-role model is simpler but combines publisher/provisioner/deployer permissions in one OIDC role.

### B.5 Trust-policy conditions (proposed, matching repository pattern)

If adopting Round 7's three-role model, each role would use the same OIDC subject pattern but different `aud` or role names:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": {"Federated": "arn:aws:iam::<account-id>:oidc-provider/token.actions.githubusercontent.com"},
      "Action": "sts:AssumeRoleWithWebIdentity",
      "Condition": {
        "StringEquals": {
          "token.actions.githubusercontent.com:aud": "sts.amazonaws.com"
        },
        "StringLike": {
          "token.actions.githubusercontent.com:sub": "repo:Tejas5405/loop-monitor:environment:<env>"
        }
      }
    }
  ]
}
```

**Trigger-based access control:** A workflow triggered by `push` to `main` (CI workflow, no `environment:` key) would receive a subject of `repo:Tejas5405/loop-monitor:ref:refs/heads/main`, which would NOT match `repo:Tejas5405/loop-monitor:environment:prod`. This provides trigger-based separation: only `workflow_dispatch` with `environment: prod` can assume the prod deploy role.

### B.6 B8 Status: CLOSED (with caveats)

**Evidence:** The repository's Terraform at `main.tf:194-213` defines the exact subject format (`repo:${var.github_repo}:environment:${var.environment}`), audience (`sts.amazonaws.com`), and provider (`token.actions.githubusercontent.com`). This is verifiable repository evidence.

**Caveat:** The repository uses ONE combined deploy role, not three separate roles as Round 7 proposes. Adopting the three-role model requires creating new IAM roles and updating the deploy workflow to assume role-specific ARNs. This is an implementation choice, not a blocker to OIDC subject verification itself.

**Subject format:** `repo:Tejas5405/loop-monitor:environment:<env>` (e.g., `repo:Tejas5405/loop-monitor:environment:prod`)

---

## C. B9 — Worker Shutdown and Drain Evidence

### C.1 Existing implementation evidence (VERIFIED from source)

**File: `backend/app/workers/monitor_worker.py`**

**Signal handling (lines 88-92, 99-101):**
```python
stop = asyncio.Event()

def handle_signal(signum, frame):
    stop.set()

signal.signal(signal.SIGTERM, handle_signal)
signal.signal(signal.SIGINT, handle_signal)
```

**Shutdown flow (lines 103-112, 97-101):**
```python
async def _run_loop(self, stop: asyncio.Event) -> None:
    while not stop.is_set():
        try:
            await self._tick(stop)
        except Exception:
            traceback.print_exc()
        try:
            await asyncio.wait_for(stop.wait(), timeout=self.poll_interval)
        except TimeoutError:
            pass

try:
    loop.run_until_complete(self._run_loop(stop))
finally:
    worker_up.set(0)
    loop.close()
```

**Lease claim (lines 138-146, via `monitor_service.claim_due_monitors`):**
- Claims monitors with `claimed_by = worker_id` and `lease_expires_at = now + lease_seconds`
- `lease_seconds = max(30, settings.monitoring_timeout_seconds * 3)` (line 65)
- Uses `SELECT ... FOR UPDATE SKIP LOCKED` — multiple workers cannot claim same monitor

**Lease renewal before check (lines 185-195):**
- Extends lease before slow HTTP request: `extended_lease = now + timedelta(seconds=max(self.lease_seconds, monitor.timeout_seconds * 3 + 30))`
- Conditional update: `WHERE Monitor.id = :id AND Monitor.claimed_by = :worker_id` — prevents overwriting reassigned lease

**Lease release after check (lines 178-180 in `monitor_service.py:update_monitor_after_check`):**
```python
monitor.claimed_by = None
monitor.claimed_at = None
monitor.lease_expires_at = None
```

**Heartbeat (lines 233-261):**
- Writes `WorkerHeartbeat` row every `worker_heartbeat_seconds` (default 15)
- Independent daemon thread; does not affect shutdown logic

**`worker_up` gauge (lines 77, 100):**
- Set to 1 on start, set to 0 in `finally` block on shutdown

### C.2 Shutdown behavior analysis

| Aspect | Implementation | Evidence |
|---|---|---|
| SIGTERM/SIGINT handling | `stop` event set; `finally` sets `worker_up=0` | `monitor_worker.py:88-92, 99-101` (VERIFIED) |
| Stop accepting new claims | Loop checks `stop.is_set()` at top of each tick | `monitor_worker.py:104` (VERIFIED) |
| In-flight HTTP check during shutdown | **NOT interrupted** — `_checker.check()` runs to completion before loop re-checks `stop` | `monitor_worker.py:197-202` (VERIFIED as finding) |
| Lease ownership during shutdown | Lease NOT explicitly released on shutdown; expires via TTL | `monitor_worker.py:99-101` — no `release_lease()` call (VERIFIED as finding) |
| Lease expiry and reaper recovery | Expired lease → another worker reclaims via `claim_due_monitors` | `monitor.py:122, 127` (VERIFIED) |
| Database session cleanup | Sessions closed via context managers; `loop.close()` in `finally` | `monitor_worker.py:101` (VERIFIED) |
| Worker termination timeout | No explicit termination timeout; `poll_interval` bounds wait | `monitor_worker.py:110` (VERIFIED) |
| Duplicate-result prevention | Lease check before check (`claimed_by != worker_id` → return) | `monitor_worker.py:176-180` (VERIFIED) |
| Recovery after forced termination | Lease expires → another worker reclaims monitor | `monitor.py:109-110` (VERIFIED) |

### C.3 Critical findings (NOT defects, but not "graceful drain")

1. **No in-flight drain-wait:** When SIGTERM is received, `stop` is set. The current `_tick` completes (including any in-flight `_process_monitor` HTTP checks). The loop then exits on the next `stop.is_set()` check. **The worker does NOT explicitly wait for in-flight checks to complete** — it simply lets the current tick finish.

2. **Lease not released on shutdown:** The worker does not release its lease (`claimed_by = None`, `lease_expires_at = None`) when shutting down. The lease expires via TTL (`max(30, timeout_seconds * 3)`). During the TTL window, no other worker can claim those monitors.

3. **Signal handler is async-unsafe:** `handle_signal` calls `stop.set()` from a signal handler context. While `asyncio.Event.set()` is thread-safe, calling it from a signal handler in the main thread is the standard pattern and works with asyncio.

4. **`worker_up` gauge set to 0 in `finally`:** Confirms the process marks itself as down on exit, but this is after the event loop closes.

### C.4 Existing test evidence

| Test file | Tests relevant to B9 | What they verify |
|---|---|---|
| `test_worker_heartbeat.py` | `test_worker_writes_heartbeat_row` | Heartbeat row written to DB; concurrency cap |
| `test_worker_leases.py` | `test_lease_prevents_double_claim_and_reclaims_expired` | Lease prevents double-claim; expired lease reclaimed |
| `test_worker_integration.py` | Full monitoring chain | Worker claims, runs check, persists result, health updated |
| `test_worker_runtime.py` | `test_worker_notifies_owner...`, `test_worker_processes_bounded_concurrency` | Concurrency cap; duplicate notification suppression |

**None of these tests exercise SIGTERM/SIGINT handling, drain behavior, or lease ownership during shutdown.**

### C.5 Proposed tests (NOT executed)

- T15 (Round 7): Worker shutdown (SIGTERM) — integration test, not executed
- T16 (Round 7): Stale runner resumes after losing ownership — failure injection, not executed

### C.6 B9 Status: OPEN

**B9 cannot be CLOSED.** The required behavior (graceful shutdown with in-flight drain, explicit lease release on shutdown) is **not demonstrably supported** by existing implementation evidence.

**What IS supported:**
- Signal handlers set a stop event
- Loop exits on next tick boundary
- Lease expires via TTL (recovery by another worker)
- `worker_up` gauge set to 0 on exit
- No double-checking via lease validation before check

**What is NOT supported / not evidenced:**
- Explicit wait for in-flight checks to complete before exit
- Explicit lease release on SIGTERM/SIGINT
- Termination timeout bounding shutdown duration
- Test evidence for graceful shutdown

**Required before production approval:**
1. Implement explicit drain-wait (wait for `_active_jobs == 0` or timeout)
2. Implement explicit lease release on shutdown (`claimed_by = None`, `lease_expires_at = None`)
3. Execute T15 and T16 with observed pass results

---

## D. B10–B13 and B18 — Decision-Required Blocker Analysis

### D.1 B10 — DynamoDB journal TTL duration

| Attribute | Value |
|---|---|
| Decision requested | Retention period for DynamoDB journal history records (`RELEASE#<release_id>` items) |
| Available choices | 30 days, 90 days, 1 year, indefinite (no TTL) |
| Recommended decision | 90 days (balance audit needs vs cost) |
| Security consequence | Longer retention = more historical data for forensics; higher storage cost |
| Operational consequence | Shorter retention = less cost; older deployments unrecoverable from journal |
| Maintenance consequence | TTL requires DynamoDB table TTL configuration; no application code change |
| Approval authority | Operations / platform team (cost governance) |
| Blocks implementation | No |
| Blocks deployment | No (cost governance only) |

### D.2 B11 — S3 manifest bucket encryption, retention, Object Lock

| Attribute | Value |
|---|---|
| Decision requested | Encryption (SSE-S3 vs KMS), retention policy, Object Lock (GOVERNANCE vs COMPLIANCE vs none) |
| Available choices | SSE-S3 (default), KMS (customer-managed key); Object Lock enabled/disabled; retention period |
| Recommended decision | SSE-S3 + Object Lock GOVERNANCE with 1-year retention (allows privileged bypass for incident response) |
| Security consequence | KMS = key management overhead but stronger access control; Object Lock = immutable manifests prevents tampering even by compromised credentials |
| Operational consequence | Object Lock COMPLIANCE = no bypass possible (risk if lock misconfigured); KMS = key rotation operational burden |
| Maintenance consequence | KMS key policies, rotation, and monitoring required |
| Approval authority | Security team |
| Blocks implementation | No |
| Blocks deployment | Yes (production security posture) |

### D.3 B12 — SBOM/provenance requirement

| Attribute | Value |
|---|---|
| Decision requested | Whether SBOM (Software Bill of Materials) is required in manifest `build_provenance`, and what format |
| Available choices | None (provenance only), CycloneDX, SPDX, custom JSON |
| Recommended decision | CycloneDX SBOM included in `build_provenance` (CI generates, pipeline validates) |
| Security consequence | SBOM enables vulnerability scanning and license compliance; without it, supply chain visibility is limited |
| Operational consequence | SBOM generation adds CI build time; storage in S3 manifest increases object size |
| Maintenance consequence | SBOM tool updates, format migration if standards evolve |
| Approval authority | Security team |
| Blocks implementation | No |
| Blocks deployment | Yes (production security policy) |

### D.4 B13 — Branch protection + environment approval enforcement

| Attribute | Value |
|---|---|
| Decision requested | Which branches require PR reviews, which environments require manual approval, who can approve |
| Available choices | `main` + `integration/fastapi-canonical` protected; `prod` environment requires approval; specific approver teams |
| Recommended decision | Protect `main` and `integration/fastapi-canonical` (require PR review + status checks); `prod` environment requires manual approval from platform team; `dev` auto-approve |
| Security consequence | Unprotected branches = direct pushes can bypass review; unapproved environments = unauthorized deployments |
| Operational consequence | Approval gates slow deployments but prevent accidental production changes |
| Maintenance consequence | GitHub repository settings maintenance; approver team membership changes |
| Approval authority | Repository admin / platform team |
| Blocks implementation | No |
| Blocks deployment | Yes (deployment governance) |

### D.5 B18 — Terraform bootstrap runbook

| Attribute | Value |
|---|---|
| Decision requested | Documented procedure for creating S3 state bucket, DynamoDB journal table, OIDC provider, IAM roles out-of-band |
| Available choices | Terraform root module, AWS Console, CloudFormation, CLI script |
| Recommended decision | Terraform root module (bootstrap) that creates bucket + table + OIDC provider + IAM roles, then application Terraform uses them |
| Security consequence | Bootstrapped resources must have correct encryption, versioning, and IAM from day one |
| Operational consequence | Without a runbook, environment setup is ad-hoc and error-prone |
| Maintenance consequence | Bootstrap module versioned and tested like application infrastructure |
| Approval authority | Platform team |
| Blocks implementation | No |
| Blocks deployment | Yes (operational prerequisite not documented) |

---

## E. B16 — Test-Execution Classification

### E.1 Classification of all 21 tests

| ID | Classification | Can validate without implementation/AWS? | Blocks specification readiness? | Blocks implementation readiness? | Blocks deployment readiness? |
|---|---|---|---|---|---|
| T1 | Failure-injection | No (requires deployment in progress) | No | No | Yes (post-implementation) |
| T2 | Failure-injection | No (requires runner termination) | No | No | Yes (post-implementation) |
| T3 | Failure-injection | No (requires RunTask + network error) | No | No | Yes (post-implementation) |
| T4 | Failure-injection | No (requires clientToken expiry simulation) | No | No | Yes (post-implementation) |
| T5 | Failure-injection | No (requires apply interruption) | No | No | Yes (post-implementation) |
| T6 | Failure-injection | No (requires journal/ECS disagreement) | No | No | Yes (post-implementation) |
| T7 | Failure-injection | No (requires concurrent runs) | No | No | Yes (post-implementation) |
| T8 | Failure-injection | No (requires token mismatch) | No | No | Yes (post-implementation) |
| T9 | Unit test | Yes (mocked ECR) | No | Yes (pre-implementation) | No |
| T10 | Unit test | Yes (two different digests) | No | Yes (pre-implementation) | No |
| T11 | Unit test | Yes (P3 plan JSON inspection) | No | Yes (pre-implementation) | No |
| T12 | Integration test | No (requires dev env + DB) | No | No | Yes (post-implementation) |
| T13 | Integration test | No (requires ECR + Terraform) | No | No | Yes (post-implementation) |
| T14 | Integration test | Yes (CI logs inspection — no AWS) | No | Yes (pre-implementation) | No |
| T15 | Integration test | No (requires SIGTERM + worker) | No | Yes (prod gate) | Yes (post-implementation) |
| T16 | Failure-injection | No (requires stale runner scenario) | No | No | Yes (post-implementation) |
| T17 | Failure-injection | No (requires concurrent recovery) | No | No | Yes (post-implementation) |
| T18 | Failure-injection | No (requires empty RunTask response) | No | No | Yes (post-implementation) |
| T19 | Failure-injection | No (requires rollback interruption) | No | No | Yes (post-implementation) |
| T20 | Failure-injection | No (requires concurrent S3 publishers) | No | No | Yes (post-implementation) |
| T21 | Infrastructure validation | No (requires bucket policy applied) | No | No | Yes (post-implementation) |

### E.2 Tests that CAN be validated in read-only phase

| ID | How to validate without implementation/AWS |
|---|---|
| T9 | Write unit test against mocked ECR `BatchGetImage` response; verify digest parsing |
| T10 | Inspect HCL task definitions; verify backend digest used for api/worker/migrate, frontend digest for frontend |
| T11 | Run `terraform plan` locally (read-only, `TF_DATA_DIR` in tmp) and inspect JSON for P3 service isolation |
| T14 | Inspect CI workflow; verify no `id-token: write` or `aws-actions/configure-aws-credentials` in PR/fork context |

### E.3 Circular requirement avoidance

**Do NOT require:** "All tests must pass before implementation exists." This is circular — infrastructure tests (T1-T8, T12-T13, T15-T21) require deployed resources that don't exist yet.

**Correct ordering:**
1. Unit tests (T9, T10, T11) can run against code/plan without deployment
2. CI isolation test (T14) can run against workflow YAML without AWS
3. Implementation happens
4. Integration and failure-injection tests run against deployed resources

### E.4 B16 Status: NOT EXECUTED

**Zero tests executed.** All 21 tests remain "Proposed." This blocks implementation readiness because test-first acceptance criteria cannot be verified without execution.

---

## F. Regression Review

Checked Round 7 corrections for regressions against Round 5/Round 6 verified behavior:

| Area | Round 5/Round 6 | Round 7 | Regression? |
|---|---|---|---|
| S3 manifest conditional writes | `StringEquals` invalid; overriding Deny blocks all puts | `Null` operator correct; scoped Deny; `ObjectCreationOperation` for MPU | **No** — corrected, more secure |
| Terraform backend state IAM | `s3:DeleteObject` on state (incorrect); `.terraform.tfstate.lock` wrong key | `s3:DeleteObject` removed from state; `terraform.tfstate.tflock` correct key | **No** — corrected, least-privilege |
| `ecs:RegisterTaskDefinition` permissions | Unverified; assumed resource-level | Documented: no resource-level support; granted on `*` with compensating controls | **No** — documented correctly |
| `iam:PassRole` restrictions | Not specified | Restricted to exact ecs_execution/ecs_task role ARNs with `iam:PassedToService` condition | **No** — added restriction |
| Image digest and platform validation | UNVERIFIED multi-platform; index digest assumed OK | Single-platform-only (`linux/amd64`); manifest index rejected | **No** — stricter, validated |
| Deployment verification | `echo "(placeholder)"` | Concrete `describe-services`/`describe-tasks`/`curl` with assertions | **No** — replaced placeholder with real commands |
| Rollback | `echo "Rollback smoke verified (placeholder)"` | Concrete smoke verification: ARN match, service stability, /ready, /healthz, Alembic version | **No** — replaced placeholder with real commands |
| Lock ownership and fencing | Verified sound in Round 5 | Unchanged from Round 5 | **No** — preserved |
| Migration reconciliation | Verified sound in Round 5 | Unchanged from Round 5 | **No** — preserved |
| Recovery state transitions | Verified sound in Round 5 | Unchanged from Round 5 | **No** — preserved |

**No regressions found.** All Round 7 corrections are improvements or neutral preservation of verified behavior.

---

## G. Final Blocker Register (B8–B18)

| ID | Severity | Status | Evidence | Required correction or decision | Implementation impact | Deployment impact |
|---|---|---|---|---|---|---|
| B8 | P0 | CLOSED | Repository `main.tf:194-213` defines subject `repo:${var.github_repo}:environment:${var.environment}`, `aud=sts.amazonaws.com`, provider `token.actions.githubusercontent.com` | Trust policy matches repository pattern; three-role vs single-role is an implementation choice | Trust policy can be finalized using repository subject format | OIDC role must exist before deployment |
| B9 | P0 | OPEN | `monitor_worker.py:75-102` shows stop event but no drain-wait; no lease release on shutdown; no shutdown tests | Implement drain-wait + lease release; execute T15/T16 | Blocks prod approval | Blocks production deployment |
| B10 | P0 | DECISION REQUIRED | No TTL on DynamoDB journal table | Choose retention period (recommended: 90 days) | No | Cost governance only |
| B11 | P0 | DECISION REQUIRED | S3 encryption/retention/Object Lock not specified | Choose SSE-S3/KMS; Object Lock GOVERNANCE/COMPLIANCE/none | No | Production security posture |
| B12 | P0 | DECISION REQUIRED | `build_provenance` present but SBOM not mandated | Choose SBOM format (recommended: CycloneDX) | No | Production security policy |
| B13 | P0 | DECISION REQUIRED | GitHub branch protection + environment approval not verified | Configure protected branches + environment approvers | No | Deployment governance |
| B14 | MEDIUM | CLOSED | Round 7 Section F.1 concrete verify commands | None | None | None |
| B15 | MEDIUM | CLOSED | Round 7 Section F.2 concrete rollback smoke commands | None | None | None |
| B16 | MEDIUM | NOT EXECUTED | Zero of 21 tests executed | Execute tests (unit first, then integration post-deployment) | Blocks implementation readiness | Blocks deployment readiness |
| B17 | MEDIUM | DECISION RECOMMENDED | Single PK `ENV#<env>` creates hot partition | Consider separate lock/journal tables | No | Scalability concern |
| B18 | MEDIUM | DECISION REQUIRED | No bootstrap runbook for S3/DynamoDB/OIDC/IAM | Document bootstrap procedure (recommended: Terraform root module) | No | Operational prerequisite |

---

## H. Final Readiness Verdicts

### H.1 Specification readiness: SPECIFICATION-READY

The Round 7 specification is internally consistent and technically evidence-backed:
- S3 bucket policy corrected with `Null` operator and `ObjectCreationOperation`
- Terraform lockfile key corrected to `terraform.tfstate.tflock`
- IAM assumptions documented (RegisterTaskDefinition on `*`, PassRole restricted)
- All P0 assumptions either CLOSED or marked DECISION REQUIRED/OPEN with clear rationale
- P8/P9 placeholders closed with concrete commands
- Test plan classified (21 tests)
- OIDC subject format verified from repository (`main.tf:194-213`)

**No specification defects remain.**

### H.2 Implementation readiness: NOT IMPLEMENTATION-READY

Blocking items:
- **B9 — Worker shutdown/drain evidence:** OPEN. No evidence of drain-wait or explicit lease release on shutdown. Prod approval gate blocked.
- **B16 — All 21 tests NOT executed:** NOT EXECUTED. Zero test evidence. Cannot claim implementation readiness without test execution (at minimum T9, T10, T11, T14 which can run pre-implementation).

Non-blocking but required before implementation:
- B8 trust policy finalization (CLOSED — subject format verified)
- B10-B13, B18 decisions (DECISION REQUIRED — operational/governance, not implementation)

### H.3 Deployment readiness: NOT DEPLOYMENT-READY

Blocking items:
- **B9 — Worker shutdown/drain evidence:** OPEN (prod approval gate)
- **B11 — S3 encryption/Object Lock:** DECISION REQUIRED (production security posture)
- **B12 — SBOM/provenance:** DECISION REQUIRED (production security policy)
- **B13 — Branch protection + environment approval:** DECISION REQUIRED (deployment governance)
- **B16 — Tests not executed:** NOT EXECUTED (cannot claim coverage)
- **B18 — Bootstrap runbook:** DECISION REQUIRED (operational prerequisite)

---

## I. Official Documentation References

| Topic | URL | Verified |
|---|---|---|
| S3 conditional-write enforcement | https://docs.aws.amazon.com/AmazonS3/latest/userguide/conditional-writes-enforce.html | Yes |
| S3 bucket policy condition keys | https://docs.aws.amazon.com/AmazonS3/latest/userguide/bucket-policy-keys.html | Yes |
| Terraform S3 backend | https://developer.hashicorp.com/terraform/language/backend/s3 | Yes |
| ECS RegisterTaskDefinition API | https://docs.aws.amazon.com/AmazonECS/latest/APIReference/API_RegisterTaskDefinition.html | Yes |
| AWS IAM ECS actions reference | https://docs.aws.amazon.com/service-authorization/latest/reference/list_amazonecs.html | Yes |
| ECS Fargate developer guide | https://docs.aws.amazon.com/AmazonECS/latest/developerguide/AWS_Fargate.html | Yes |
| GitHub Actions OIDC security hardening | https://docs.github.com/en/actions/deployment/security-hardening-your-deployments/about-security-hardening-with-openid-connect | Referenced, not fetched |
| Repository OIDC trust policy | `infrastructure/terraform/main.tf:194-213` | Yes (VERIFIED in repo) |
| Worker signal handling | `backend/app/workers/monitor_worker.py:75-102` | Yes (VERIFIED in repo) |
| Worker lease claim/release | `backend/app/services/monitor.py:96-180` | Yes (VERIFIED in repo) |
| Worker tests | `backend/tests/test_worker_*.py` | Yes (VERIFIED in repo) |
| Deploy workflow | `.github/workflows/deploy.yml` | Yes (VERIFIED in repo) |
| CI workflow | `.github/workflows/ci.yml` | Yes (VERIFIED in repo) |

---

## J. Explicit Read-Only Confirmation

This review is read-only. **No files were modified, no branches/commits/PRs touched, no Terraform state accessed or changed, no AWS resources accessed or modified, no credentials used, no `terraform apply/destroy` run, and no deployment performed.** All repository references verified by reading the read-only clone at `5708f70afc984a492be86b9d0b758150f25a8381`. PR #5 remains untouched and unapproved. Stage 10.3D implementation remains unauthorized. **Awaiting separate explicit implementation authorization.**
