# Consolidation Source Map

## Sources

### Source A — VS Code implementation (FastAPI canonical)
- Local path: `/Users/tejasraykar/pulse-monitor/`
- Git history: none; imported as a filesystem snapshot.
- Canonical for: FastAPI backend, SQLModel models/schemas, Alembic migrations, monitoring worker, checker, SSRF/rate-limit/security modules, backend tests, Docker/Nginx/Terraform/observability configuration, and FastAPI documentation.

### Source B — Google AI Studio implementation (React donor)
- GitHub: `https://github.com/Tejas5405/loop-monitor`
- Base branch: `main`
- Base commit: `7c8234d`
- Canonical for: React 19/Vite UI, landing page, design system, accessibility utilities, authentication UI, monitor/incident/deployment/notification/settings pages, and Google authentication UI.

## Imported locations

- `backend/` — complete FastAPI backend, tests, migrations, Dockerfile, and entrypoint from Source A.
- `frontend-fastapi-source/` — preserved FastAPI React/Vite frontend from Source A.
- `infrastructure-fastapi-source/` — preserved Terraform from Source A.
- `monitoring-fastapi-source/` — preserved Prometheus/Grafana configuration from Source A.
- `docs-fastapi-source/` — preserved FastAPI documentation from Source A.
- `nginx-fastapi-source/` — preserved FastAPI Nginx configuration from Source A.
- `fastapi-source-root/` — preserved non-conflicting Source A root files.
- `README.fastapi-source.md`, `docker-compose.fastapi-source.yml`, `.env.example.fastapi-source`, `.github/workflows/fastapi-ci-source.yml.disabled`, `.github/workflows/fastapi-deploy-source.yml.disabled` — preserved conflicting Source A root files.

## Canonical subsystem decisions

| Subsystem | Canonical source | Notes |
|---|---|---|
| Backend API | Source A (FastAPI) | Node/Express backend is donor/reference only. |
| Database schema | Source A (PostgreSQL 16 + Alembic) | UUID conversion is explicitly out of scope. |
| Monitoring worker | Source A (Python worker) | Only monitoring worker for production. |
| Frontend UI | Source B (React 19) | FastAPI frontend retained as fallback/reference. |
| Infrastructure | Source A, reconciled with Source B CI/Docker | Terraform and observability from Source A. |
| Authentication backend | Source A | Google auth UI from Source B; backend integration is later. |

## Temporary preservation copies

- `frontend-fastapi-source/`
- `infrastructure-fastapi-source/`
- `monitoring-fastapi-source/`
- `docs-fastapi-source/`
- `nginx-fastapi-source/`
- `fastapi-source-root/`
- `README.fastapi-source.md`
- `docker-compose.fastapi-source.yml`
- `.env.example.fastapi-source`
- `fastapi-ci-source.yml.disabled`
- `fastapi-deploy-source.yml.disabled`

These are reference copies and must not be activated as duplicate production configuration.

## Files to merge later

- React API adapter from Source A contracts to Source B UI.
- Dashboard, notifications, account settings, and public status APIs.
- Google authentication backend integration.
- Docker/Nginx/CI configuration reconciliation.
- Documentation consolidation.

## Attribution

- Source A retains its existing license and project documentation.
- Source B remains available through the original GitHub `main` branch and commit history.
- No original commit history was invented for Source A.

## Stage 4 frontend consolidation

- Canonical frontend: React 19/Vite application at repository root (`src/`, `vite.config.ts`, `tsconfig.json`).
- Fallback frontend: `frontend-fastapi-source/`.
- Node/Express implementation remains in `server/` as a temporary reference.
- Canonical TypeScript build excludes `frontend-fastapi-source/` and other preserved source directories.
- Frontend/backend integration is intentionally deferred to Stage 5.
