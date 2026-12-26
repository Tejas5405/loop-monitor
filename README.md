# Loop — Uptime Monitoring & Deployment Intelligence Platform

**Repository:** `loop-monitor`
**Stack:** FastAPI · SQLModel · Python 3.13 · React 19 · TypeScript · Vite · PostgreSQL 16 · Alembic · Docker Compose · Prometheus · Grafana · Terraform · GitHub Actions
**Reference (preserved, not canonical):** Node.js 22 · Express implementation under `server/`.

Loop is a cloud-native uptime monitoring, automated incident detection, SSRF-safe HTTP probing, deployment tracking, and public status page platform. It runs completely independently on macOS, Linux, or Windows outside any hosted preview environment.

## Canonical architecture

The canonical production runtime is the **FastAPI backend** (`backend/`) paired with the **React + TypeScript + Vite frontend** (repository root, `src/`):

- **Backend:** FastAPI, SQLModel, PostgreSQL 16, Alembic migrations, API routes under `/api/v1`.
- **Frontend:** React 19 / Vite, served through Nginx in production; Vite dev proxy forwards `/api/v1` to FastAPI locally.
- **Database:** PostgreSQL 16, schema authority is Alembic (`backend/alembic.ini`, `backend/migrations/`).
- **Monitoring worker:** Python (`backend/app/workers/monitor_worker.py`), lease-based claim/execute/persist cycle, no synchronous on-demand checks.
- **API gateway:** Nginx forwards `/api/v1` to FastAPI on port 8000; internal metrics are not publicly exposed.

The original **Node.js / Express** implementation (`server.ts`, `server/`, root `Dockerfile`) is preserved strictly as reference material during the consolidation. It is **not** selected by the default `docker compose up` or by canonical GitHub CI, and it is not the production runtime.


## Core Capabilities

1. **Website & API Monitoring** — HTTP/HTTPS `GET`/`HEAD` checks using the Python monitoring worker with configurable intervals, timeouts, expected status ranges, failure thresholds, and per-account quotas.
2. **OWASP-Aligned SSRF Protection** — Scheme restriction (`http:`/`https:`), port restriction (`80`/`443`), full IPv4/IPv6 CIDR blocking (loopback, RFC 1918, link-local, cloud metadata `169.254.169.254`, IPv4-mapped IPv6, NAT64), DNS validation, pinned-IP TCP sockets, and per-hop redirect validation.
3. **Separated API & Monitoring Worker** — Stateless FastAPI API (`backend/app/main:app`) and independent Python monitoring worker (`backend/app/workers/monitor_worker.py`) using PostgreSQL `SELECT ... FOR UPDATE SKIP LOCKED` lease claiming and graceful shutdown. The worker does not run migrations and does not call `create_all()`; Alembic is the sole migration authority.
4. **Honest Uptime Analytics** — 24h, 7d, and 30d uptime percentages and avg/min/max/p95 latency computed strictly from persisted `check_results`. Missing intervals report `no_data` instead of fabricating `100%`.
5. **Incident State Machine** — Opens incidents after consecutive failures, prevents duplicate open incidents via partial unique index, tracks acknowledgement/resolution notes, and computes recovery duration.
6. **SMTP Notification System** — Service-down, recovery, and test alerts with delivery retry history and safe structured stdout fallback when SMTP is unconfigured.
7. **Deployment Tracking & GitHub Webhooks** — Manual release logging plus `POST /api/webhooks/github` with HMAC-SHA256 verification, timestamp skew window (`±300s`), and replay protection.
8. **Scrubbed Public Status Pages** — Unique `/status/:slug` URLs stripping internal URLs, headers, resolved IPs, and secrets.
9. **Observability** — Internal Prometheus `/metrics` endpoints on FastAPI (`:8000`) and the Python worker (`:9101`, blocked publicly by Nginx), structured JSON logs with redaction, and auto-provisioned Grafana dashboards.
10. **Cloud & DevSecOps** — Non-root multi-stage Dockerfiles (`Dockerfile`, `Dockerfile.frontend`), PostgreSQL 16 CI service container, Trivy scanning, GitHub Actions OIDC deploy, and AWS Terraform IaC.

## First Run (macOS / VS Code)

**Prerequisites:** Node.js 22, npm 10+, Docker Desktop, Visual Studio Code.

```bash
npm ci
npm run setup
docker compose up --build -d
npm run doctor
npm run smoke
```

- **Loop Web App & API Proxy:** `http://localhost:3000`
- **PostgreSQL 16 (localhost only):** `127.0.0.1:5432`
- **Prometheus (`--profile observability`):** `http://127.0.0.1:9090`
- **Grafana (`--profile observability`):** `http://127.0.0.1:3001`

To stop safely (preserving database data):
```bash
docker compose down
```
> **Never** run `docker compose down -v` unless you intentionally want to delete the `loop_pgdata` volume.

- **Loop Web App (React via Nginx):** `http://localhost:3000`
- **FastAPI backend (internal, not published to host):** `http://backend:8000` inside Compose
- **PostgreSQL 16 (localhost only):** `127.0.0.1:5432`
- **Prometheus (`--profile observability`):** `http://127.0.0.1:9090`
- **Grafana (`--profile observability`):** `http://127.0.0.1:3001`

## Canonical Scripts

| Command | Purpose |
| --- | --- |
| `npm run setup` | Checks Node 22 and creates `.env` with generated local dev secrets (never overwrites/prints secrets) |
| `npm run doctor` | Checks Node, npm, lockfile, `.env`, Docker, Compose, PostgreSQL TCP, and ports (`PASS`/`WARNING`/`BLOCKED`) |
| `npm run dev` | Starts Vite dev server (`http://localhost:5173`); its `/api/v1` proxy forwards to local FastAPI on `127.0.0.1:8000` |
| `npm run start` | Serves the built frontend (`vite preview`); reference only |
| `npm run build` | Builds React production bundle into `dist/` |
| `npm run typecheck` / `npm run lint` | Runs `tsc --noEmit` |
| `npm test` | Runs frontend unit & engine tests |
| `npm run verify` | Runs `typecheck`, `test`, and `build` |
| `npm run local:up` / `npm run local:down` | Starts / stops the canonical Docker Compose stack (FastAPI backend + Python worker + Nginx frontend + PostgreSQL 16 + Alembic migration) |
| `npm run logs` | Follows Docker Compose logs |
| `npm run smoke` | Runs live end-to-end smoke check against `http://localhost:3000` |
| `cd backend && python -m alembic upgrade head` | Applies Alembic migrations against the configured database (canonical migration authority) |
| `cd backend && python app/workers/monitor_worker.py` | Starts the canonical Python monitoring worker (reference; Compose runs it as the `worker` service) |

The root `npm run worker` / `npm run migrate` / `npm run start` scripts target the preserved Node/Express implementation under `server/` and remain as reference material; they are **not** part of the canonical runtime.


## Documentation

- [Local macOS & VS Code Setup](docs/LOCAL_SETUP.md)
- [VS Code Setup Guide (macOS)](docs/VS_CODE_SETUP.md)
- [ZIP Export Guide](docs/ZIP_EXPORT_GUIDE.md)
- [Local Development Guide](docs/LOCAL_DEVELOPMENT.md)
- [Environment Variables Reference](docs/ENVIRONMENT_VARIABLES.md)
- [Reference Theme Audit (Phase 8)](docs/REFERENCE_THEME_AUDIT.md)
- [Production Deployment Guide](docs/PRODUCTION_DEPLOYMENT.md)
- [Release Checklist](docs/RELEASE_CHECKLIST.md)
- [Troubleshooting Guide](docs/TROUBLESHOOTING.md)
- [Release Manifest](docs/RELEASE_MANIFEST.md)
- [Architecture](docs/ARCHITECTURE.md)
- [API Documentation](docs/API_DOCUMENTATION.md)
- [AWS Cost Estimation](docs/COST_ESTIMATION.md)
- [Accessibility (WCAG 2.2 AA)](docs/ACCESSIBILITY.md)
- [Performance & Bundle Analysis](docs/PERFORMANCE.md)
- [Responsive Testing Matrix](docs/RESPONSIVE_TESTING.md)
- [UI/UX QA Report & Demo Script](docs/UI_QA.md)
- [Google Sign-In Setup](docs/GOOGLE_AUTH_SETUP.md)
- [Security Model](SECURITY.md)

## Known Limitations

- Browser end-to-end journeys, Nginx runtime routing, and real external HTTP monitoring require Docker and outbound network/DNS access; they have not been fully verified in this environment. Run them via `.github/workflows/ci.yml` or locally with Docker available.
- Google authentication / identity-linking is **not implemented**. The Google signup option is not presented in the UI; email/password is the only auth path.
- AWS resources are defined in `infrastructure/terraform/` but are **not** provisioned automatically.
- The Node/Express implementation under `server/` is reference material only and is not the canonical runtime.

## License

MIT License — see [LICENSE](LICENSE).

## Consolidated Architecture

Loop is being consolidated into one FastAPI-backed product:

- Canonical backend: FastAPI, SQLModel, PostgreSQL 16, Alembic, and the Python monitoring worker from `backend/`.
- Canonical frontend: React 19/Vite application at the repository root (`src/`).
- Temporary Node/Express implementation remains in `server/` as a reference during migration.
- The original FastAPI React frontend is preserved in `frontend-fastapi-source/`.
- FastAPI source provenance and subsystem ownership are documented in `docs/CONSOLIDATION_SOURCE_MAP.md`.
- Frontend/backend integration is documented in `docs/FRONTEND_ARCHITECTURE.md` and will be implemented in Stage 5.
