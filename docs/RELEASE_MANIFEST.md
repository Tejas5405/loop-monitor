# Release Manifest — Loop (`loop-monitor`)

This manifest lists the canonical files included in a clean `loop-monitor` handoff package.

## Root Configuration
- `package.json` — Scripts, Node 22 engines, dependencies
- `package-lock.json` — Deterministic npm lockfile for `npm ci`
- `.nvmrc`, `.node-version` — Node.js `22` version pins
- `tsconfig.json`, `vite.config.ts`, `index.html` — TypeScript & Vite SPA config
- `.env.example` — Authoritative environment variable template (no secrets)
- `.gitignore`, `.dockerignore` — Exclusion rules for Git and container builds
- `metadata.json` — Preserved platform metadata
- `Dockerfile` — Multi-stage non-root Node 22 image (API, Worker, Migrate)
- `Dockerfile.frontend` — Multi-stage non-root Nginx 1.27 image (React SPA + API proxy)
- `nginx/default.conf` — Reverse proxy (`/api/*`) + blocks public `/metrics`
- `docker-compose.yml` — PostgreSQL 16, migrate, API, worker, frontend, optional Prometheus/Grafana
- `README.md`, `SECURITY.md`, `CONTRIBUTING.md`, `CHANGELOG.md`, `LICENSE`

## Application Source
- `server.ts` — Express API entrypoint (with optional dev embedded worker & CORS allowlist)
- `server/worker-main.ts` — Standalone worker entrypoint (internal `:9100/health` & `/metrics`)
- `server/worker.ts` — Lease-based monitoring scheduler & check executor
- `server/config.ts` — Fail-fast startup configuration validator
- `server/db.ts`, `server/db-types.ts`, `server/db-postgres.ts`, `server/db-sqlite.ts` — Explicit DB adapters
- `server/migrate.ts`, `server/migrations.ts` — Advisory-locked PostgreSQL migration runner
- `server/auth.ts`, `server/google-auth.ts`, `server/google-auth-service.ts`, `server/ssrf.ts`, `server/webhook.ts`, `server/analytics.ts`, `server/notifications.ts`, `server/metrics.ts`, `server/openapi.ts`
- `migrations/001_initial_postgres.sql`, `migrations/002_hardening_indexes.sql`, `migrations/003_user_identities.sql`
- `src/` — React 19 + TypeScript + Tailwind CSS + Recharts frontend

## Automation Scripts & Tests
- `scripts/setup.mjs` — Cross-platform `npm run setup`
- `scripts/doctor.mjs` — Cross-platform `npm run doctor`
- `scripts/smoke.mjs` — Live stack `npm run smoke`
- `server/ssrf.test.ts`, `server/analytics.test.ts`, `server/webhook.test.ts`, `server/auth.test.ts`, `server/google-auth.test.ts`, `server/engine.test.ts`, `server/config.test.ts`, `server/security.test.ts`, `src/utils/ux.test.ts`
- `server/postgres.integration.test.ts` — 17-test PostgreSQL 16 integration suite

## Observability, CI/CD & Cloud IaC
- `monitoring/prometheus/prometheus.yml` — Scrapes `api:3000` and `worker:9100`
- `monitoring/grafana/provisioning/` & `monitoring/grafana/dashboards/loop-overview.json`
- `.github/workflows/ci.yml` — CI with Node 22, PostgreSQL 16 service container, Docker builds, Trivy scans, Terraform checks
- `.github/workflows/deploy.yml` — OIDC AWS ECS Fargate deploy with one-shot migration task
- `infrastructure/terraform/main.tf`, `network.tf`, `ecs.tf`, `variables.tf`, `outputs.tf`
- `infrastructure/terraform/environments/dev.tfvars.example`, `prod.tfvars.example`

## Documentation (`docs/`)
- `docs/LOCAL_SETUP.md`, `docs/VS_CODE_SETUP.md`, `docs/ZIP_EXPORT_GUIDE.md`
- `docs/ENVIRONMENT_VARIABLES.md`, `docs/GOOGLE_AUTH_SETUP.md`, `docs/LOCAL_DEVELOPMENT.md`
- `docs/PRODUCTION_DEPLOYMENT.md`, `docs/RELEASE_CHECKLIST.md`, `docs/TROUBLESHOOTING.md`, `docs/RELEASE_MANIFEST.md`
- `docs/ARCHITECTURE.md`, `docs/API_DOCUMENTATION.md`, `docs/MODEL_AND_DATA_FLOW.md`, `docs/DEPLOYMENT.md`, `docs/COST_ESTIMATION.md`
- `docs/ACCESSIBILITY.md`, `docs/PERFORMANCE.md`, `docs/RESPONSIVE_TESTING.md`, `docs/UI_QA.md`, `docs/REFERENCE_THEME_AUDIT.md`
- `docs/adr/001-ssrf-protection.md`

## Excluded From Clean Distribution
`.env`, `.env.local`, `node_modules/`, `dist/`, `data/`, `*.sqlite*`, `*.tfstate*`, `*.tfvars`, `.terraform/`, `.playwright-cli/`, `.aistudio/`, `public/assets/aistudio/`, `firebase-applet-config.json`, `bun.lock`, `*.tmp`, `*.zip`, real credentials/keys.
