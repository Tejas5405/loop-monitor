# Deployment — Pulse

## Local (Docker Compose)

```bash
cp .env.example .env
docker compose up --build
```

Optional observability: `docker compose --profile observability up --build`.

## Production (AWS ECS Fargate + Terraform)

1. Build and push images to Amazon ECR.
2. Configure `infrastructure/terraform/prod/terraform.tfvars` (image URIs,
   secrets referenced from Secrets Manager — not committed).
3. `terraform init -backend=false && terraform validate`
4. `terraform apply` — only after explicit authorization.

### Required AWS resources

- ECR repositories (`pulse-dev` / `pulse-prod`)
- ECS cluster + Fargate services (API + worker)
- Application Load Balancer (HTTPS in production)
- Managed RDS PostgreSQL (optional; dev uses local/self-managed)
- Secrets Manager for `SECRET_KEY`, `DB_PASSWORD`, `DEPLOYMENT_WEBHOOK_SECRET`
- IAM task execution + task roles (least privilege)
- CloudWatch log groups

### CI/CD deploy

`.github/workflows/deploy.yml` authenticates to AWS via OIDC
(`aws-actions/configure-aws-credentials` with `role-to-assume`), builds/pushes
images to ECR, runs `terraform validate`, then `terraform apply` against the
`prod` environment.

**Do not provision cloud resources without explicit owner authorization.**

## Database (production)

Prefer managed RDS PostgreSQL. Keep credentials in Secrets Manager, enable
backups, restrict network access to the ECS security group. Document the
database endpoint configuration separately from local development.

The backend image entrypoint waits for PostgreSQL, applies Alembic migrations,
then starts the API. Compose and single-instance deployments use this path.
For multi-task ECS deployments, run migrations as a separate release job before
rolling out new code so tasks do not migrate concurrently; the entrypoint is
idempotent but is not a substitute for a controlled migration step.

The monitoring worker exposes Prometheus metrics on port `9101` (`/metrics`) and
writes `worker_heartbeats`; scrape it alongside the API (`monitoring/prometheus`).

The frontend build receives `VITE_API_URL` at build time (default `/api`, which
nginx proxies to the backend). Build it with the same value used in deployment;
the runtime environment variable is not substituted into the static bundle.
