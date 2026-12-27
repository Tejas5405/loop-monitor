# Pulse — Uptime & Deployment Monitoring Platform

Pulse is a cloud-native uptime monitoring and deployment intelligence platform.
Monitor websites and APIs, record health checks, detect incidents, visualize
service reliability, and track deployments — all from a centralized dashboard.

Originally scoped as "ShipWatch"; renamed to **Pulse** (repository: `pulse-monitor`).

## Problem statement

Developers often lack a centralized solution for monitoring their deployed
applications, identifying failures, analysing uptime, and tracking
deployment-related incidents. Pulse fills that gap.

## Main capabilities

1. Website and API monitoring (real HTTP checks)
2. Real-time service health dashboard
3. Uptime and response-time analytics (24h / 7d / 30d)
4. Automated incident detection (consecutive-failure threshold)
5. Incident resolution tracking
6. Email alerts (SMTP, with local logging fallback)
7. Public status pages
8. GitHub deployment integrations (HMAC-signed webhooks)
9. Cloud infrastructure automation (Terraform + AWS ECS Fargate)
10. Application observability (Prometheus, Grafana, OpenTelemetry, CloudWatch)

## Technology stack

- Backend: FastAPI, SQLModel, SQLAlchemy, Alembic, PostgreSQL
- Background worker: standalone monitoring worker (PostgreSQL-leased scheduling)
- Frontend: React, TypeScript, Vite, Tailwind CSS, Recharts
- Containerization: Docker, Docker Compose (multi-stage builds, non-root)
- Production: AWS ECS Fargate, ECR, RDS (optional), Secrets Manager, CloudWatch
- Infrastructure: Terraform (dev/prod environments)
- CI/CD: GitHub Actions (tests, lint, Trivy scans, Terraform validate, OIDC deploy)
- Security: OWASP-aligned SSRF protection, Trivy scanning, least-privilege IAM

## Architecture

```
┌─────────────┐      ┌─────────────┐      ┌──────────────┐
│  Frontend   │────▶│  Backend    │─────▶│ PostgreSQL   │
│  (React)    │     │ (FastAPI)   │      │ (SQLModel)   │
└─────────────┘     └──────┬──────┘      └──────────────┘
                          │
                    ┌─────▼─────┐
                    │ Worker    │◀── real HTTP checks
                    │ (Pulse)   │     with SSRF protection
                    └───────────┘
```

See `docs/architecture/` and `ARCHITECTURE.md` for the detailed design,
database schema, monitoring workflow, and security model.

## Quick start (Docker Compose)

The entire application runs locally with:

```bash
git clone https://github.com/<you>/pulse-monitor.git
cd pulse-monitor
cp .env.example .env
# edit .env as needed (SECRET_KEY, etc.)
docker compose up --build
```

- Frontend: http://localhost:5173
- Backend API: http://localhost:8000 (docs at http://localhost:8000/docs)
- API health: http://localhost:8000/health

Optional observability stack (opt-in):

```bash
docker compose --profile observability up --build
```

- Prometheus: http://localhost:9090
- Grafana: http://localhost:3000

## Environment variables

See `.env.example` for the full list. Key variables:

| Variable | Purpose |
|---|---|
| `SECRET_KEY` | JWT signing secret (change in production) |
| `DATABASE_URL` | PostgreSQL connection string |
| `SMTP_HOST/PORT/USER/PASSWORD` | Email alerts (leave empty for local logging) |
| `DEPLOYMENT_WEBHOOK_SECRET` | HMAC secret for GitHub deployment webhooks |
| `ALLOWED_PORTS` | Allowed monitor ports (default: 80,443) |
| `MAX_MONITORS_PER_USER` | Per-user monitor quota (default: 20) |
| `VITE_API_URL` | Frontend API base URL |

Never commit real secrets. `.env` is gitignored.

## Security

Pulse accepts user-supplied URLs and makes outbound HTTP requests, so SSRF
defences are a core requirement:

- Only `http`/`https` schemes allowed
- Ports restricted to 80 and 443 (MVP)
- Literal IP addresses rejected; DNS resolution required
- Every resolved IP must be a globally routable public address
- Pulseback, private, link-local, multicast, reserved, and cloud-metadata
  addresses are blocked
- Redirects are disabled (no redirect-based SSRF)
- Strict request timeouts and concurrency limits
- Per-user monitor quotas

See `SECURITY.md` and `docs/security/` for details.

## Testing

Backend:

```bash
cd backend
python -m venv .venv && . .venv/bin/activate
pip install -q fastapi sqlmodel psycopg2-binary "pydantic-settings" \
  "python-jose[cryptography]" "passlib[bcrypt]" python-multipart httpx \
  pytest pytest-asyncio respx ruff
DATABASE_URL="sqlite:///./test_pulse.db" SECRET_KEY="test-secret" \
  python -m pytest tests/
```

Frontend:

```bash
cd frontend
npm ci
npm run typecheck
npm run test
```

## CI/CD

GitHub Actions (`.github/workflows/`):

- `ci.yml` — lint, backend tests, frontend typecheck/build, integration
  tests, container builds, Trivy scans, Terraform validate.
- `deploy.yml` — production deploy to AWS ECS Fargate via OIDC (no long-lived
  credentials).

## AWS deployment

Infrastructure is defined in Terraform under `infrastructure/terraform/`
with separate `dev/` and `prod/` environments.

```bash
cd infrastructure/terraform/dev
terraform init -backend=false
terraform validate
terraform apply   # only after explicit authorization
```

See `DEPLOYMENT.md`, `docs/deployment/`, and `COST_ESTIMATION.md` before
provisioning any paid resources.

**Do not run `terraform apply` without explicit owner authorization.**

## Project structure

```
pulse-monitor/
├── backend/            # FastAPI API + worker
├── frontend/           # React + Vite SPA
├── infrastructure/terraform/  # dev/prod Terraform
├── monitoring/         # Prometheus + Grafana config
├── docs/               # architecture, deployment, security, ADRs
├── .github/workflows/  # CI/CD
├── docker-compose.yml
├── .env.example
├── README.md
├── SECURITY.md
├── CONTRIBUTING.md
├── CHANGELOG.md
└── LICENSE
```

## Reused starter components and attribution

The backend scaffolding is inspired by the
[FastAPI Full Stack Template](https://github.com/fastapi/full-stack-fastapi-template)
(MIT License). Pulse is an original implementation; the starter's useful
architecture (FastAPI + SQLModel + PostgreSQL + Docker Compose + GitHub
Actions) was preserved and extended with original Pulse modules.

Observability reference: OpenTelemetry Demo
(https://github.com/open-telemetry/opentelemetry-demo) — architectural
learning reference only.

Security scanning: Trivy (https://github.com/aquasecurity/trivy)
(Apache 2.0).

## License

MIT License. See `LICENSE`.
