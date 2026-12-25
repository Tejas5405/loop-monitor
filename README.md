# Loop — Uptime Monitoring & Deployment Intelligence Platform

**Repository:** `loop-monitor`  
**Stack:** Node.js 22 · Express · React 19 · TypeScript · Vite · PostgreSQL 16 (`pg`) · Docker Compose · Prometheus · Grafana · Terraform · GitHub Actions

Loop is a cloud-native uptime monitoring, automated incident detection, SSRF-safe HTTP probing, deployment tracking, and public status page platform. It runs completely independently on macOS, Linux, or Windows outside any hosted preview environment.

## Core Capabilities

1. **Website & API Monitoring** — HTTP/HTTPS `GET`/`HEAD` checks using Node.js HTTP with configurable intervals, timeouts, expected status ranges, failure thresholds, and per-account quotas.
2. **OWASP-Aligned SSRF Protection** — Scheme restriction (`http:`/`https:`), port restriction (`80`/`443`), full IPv4/IPv6 CIDR blocking (loopback, RFC 1918, link-local, cloud metadata `169.254.169.254`, IPv4-mapped IPv6, NAT64), DNS validation, pinned-IP TCP sockets, and per-hop redirect validation.
3. **Separated API & Monitoring Worker** — Stateless Express API (`server.ts`) and independent background worker (`server/worker-main.ts`) using PostgreSQL `SELECT ... FOR UPDATE SKIP LOCKED` lease claiming and graceful shutdown.
4. **Honest Uptime Analytics** — 24h, 7d, and 30d uptime percentages and avg/min/max/p95 latency computed strictly from persisted `check_results`. Missing intervals report `no_data` instead of fabricating `100%`.
5. **Incident State Machine** — Opens incidents after consecutive failures, prevents duplicate open incidents via partial unique index, tracks acknowledgement/resolution notes, and computes recovery duration.
6. **SMTP Notification System** — Service-down, recovery, and test alerts with delivery retry history and safe structured stdout fallback when SMTP is unconfigured.
7. **Deployment Tracking & GitHub Webhooks** — Manual release logging plus `POST /api/webhooks/github` with HMAC-SHA256 verification, timestamp skew window (`±300s`), and replay protection.
8. **Scrubbed Public Status Pages** — Unique `/status/:slug` URLs stripping internal URLs, headers, resolved IPs, and secrets.
9. **Observability** — Internal Prometheus `/metrics` endpoints on both API (`:3000`) and Worker (`:9100`, blocked publicly by Nginx), structured JSON logs with redaction, and auto-provisioned Grafana dashboards.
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

## Canonical Scripts

| Command | Purpose |
| --- | --- |
| `npm run setup` | Checks Node 22 and creates `.env` with generated local dev secrets (never overwrites/prints secrets) |
| `npm run doctor` | Checks Node, npm, lockfile, `.env`, Docker, Compose, PostgreSQL TCP, and ports (`PASS`/`WARNING`/`BLOCKED`) |
| `npm run dev` | Starts single-process dev server (Vite middleware + API + embedded worker, SQLite if `DATABASE_URL` unset) |
| `npm run start` | Starts Express API via `tsx server.ts` |
| `npm run worker` | Starts standalone monitoring worker (`server/worker-main.ts`, internal `/metrics` on `:9100`) |
| `npm run migrate` | Runs advisory-locked PostgreSQL migrations (`server/migrate.ts`) |
| `npm run build` | Builds React production bundle into `dist/` |
| `npm run typecheck` / `npm run lint` | Runs `tsc --noEmit` |
| `npm test` | Runs unit & engine tests |
| `npm run test:pg` | Runs 17 PostgreSQL 16 integration tests (requires `DATABASE_URL` pointing to an isolated test DB) |
| `npm run verify` | Runs `typecheck`, `test`, and `build` |
| `npm run local:up` / `npm run local:down` | Starts / stops Docker Compose stack |
| `npm run logs` | Follows Docker Compose logs |
| `npm run smoke` | Runs live end-to-end smoke check against `http://localhost:3000` |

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

- PostgreSQL 16 and Docker Compose runtime tests cannot execute inside environments without Docker/PostgreSQL installed; run them on macOS or via `.github/workflows/ci.yml`.
- Google Sign-In requires `GOOGLE_CLIENT_ID` and authorized origins; outbound email alerts require `SMTP_HOST` (otherwise alerts honestly record as `Logged (dev)`).
- AWS resources are defined in `infrastructure/terraform/` but are **not** provisioned automatically.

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
