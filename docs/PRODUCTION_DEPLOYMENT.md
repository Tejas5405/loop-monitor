# Production Deployment Guide — Loop (`loop-monitor`)

> **Important:** Do **not** run `terraform apply` or provision AWS resources without explicit owner authorization and budget approval.

## Production vs. Development Separation

| Concern | Local Development | Testing | Production (AWS) |
| --- | --- | --- | --- |
| Database | Local Docker PostgreSQL 16 (or SQLite preview) | Isolated `loop_monitor_test` | Private Amazon RDS PostgreSQL 16 (`PG_SSL=true`) |
| Secrets | Generated into `.env` by `npm run setup` | Ephemeral CI env vars | AWS Secrets Manager |
| Worker | Separate Compose container (or embedded in `npm run dev`) | Direct unit/integration tests | Separate ECS Fargate worker service (`ENABLE_EMBEDDED_WORKER=false` on API) |
| TLS / Ingress | `http://localhost:3000` (localhost-bound) | N/A | ALB with ACM TLS 1.3 redirect (`443`) |
| CORS | `http://localhost:3000,http://127.0.0.1:3000` | N/A | Explicit `https://` allowlist via `ALLOWED_ORIGINS` |
| Metrics | Prometheus scrapes `api:3000` & `worker:9100` internally | N/A | Private VPC/CloudWatch only (blocked publicly) |

## Deployment Architecture (Terraform + GitHub Actions OIDC)

1. **Network (`network.tf`):** 2-AZ VPC, public subnets for ALB, private subnets for ECS API, ECS Worker, one-shot migration task, and RDS PostgreSQL 16.
2. **Compute (`ecs.tf`):**
   - `loop-monitor-<env>-migrate`: One-shot Fargate task running `alembic upgrade head` with PostgreSQL advisory locking.
   - `loop-monitor-<env>-api`: Stateless Fargate API behind ALB (`/ready` healthcheck on port 8000).
   - `loop-monitor-<env>-worker`: Separate Fargate worker running `app/workers/monitor_worker.py` with zero public ingress (metrics port 9101 not exposed via ALB).
3. **Frontend hosting:** React SPA hosted on Vercel edge network with automatic Git-based deployments. No frontend ECS service, ECR repository, or ALB target group required.
4. **Ingress & routing (ALB):** `/api/v1/*` → API target group (port 8000, path preserved, not stripped). All other traffic handled by Vercel. TLS via ACM with HTTP→HTTPS redirect in prod.
5. **Storage & Secrets (`main.tf`):** Private encrypted RDS PostgreSQL 16 (`manage_master_user_password = true`), AWS Secrets Manager secret JSON (`DATABASE_URL`, `JWT_SECRET`, optional SMTP), immutable ECR repository with lifecycle rules (backend images only).
6. **CI/CD:** GitHub Actions assumes an IAM role via **OIDC** scoped strictly to `repo:<owner>/loop-monitor:environment:<dev|prod>` (zero long-lived AWS access keys). Frontend deploys automatically via Vercel Git integration.

## Authorized Rollout Sequence

1. Bootstrap S3 remote state bucket + DynamoDB lock table and uncomment `backend "s3"` in `infrastructure/terraform/main.tf`.
2. Copy `environments/dev.tfvars.example` or `prod.tfvars.example` to `dev.tfvars`/`prod.tfvars` (gitignored).
3. Validate before applying:
   ```bash
   cd infrastructure/terraform
   terraform fmt -check -recursive
   terraform init
   terraform validate
   terraform plan -var-file=prod.tfvars
   ```
4. Populate AWS Secrets Manager JSON keys (`DATABASE_URL`, `JWT_SECRET`, optional `SMTP_*`).
5. Configure GitHub Environment variables (`AWS_DEPLOY_ROLE_ARN`, `AWS_REGION`, `ECS_PRIVATE_SUBNET_IDS`, `ECS_WORKER_SG_ID`, optional `APP_BASE_URL`).
6. Trigger `.github/workflows/deploy.yml`:
   - Builds and pushes immutable commit-SHA tag to ECR
   - Runs one-shot migration task and verifies exit code `0`
   - Forces new deployment for API and Worker services
   - Waits for `services-stable` and verifies `GET /api/health/ready`

## Rollback Procedure

1. Identify the previous stable immutable Git commit SHA tag in Amazon ECR.
2. Update task definitions (or re-run `deploy.yml` from the previous release commit) to point back to that SHA tag.
3. Keep database migrations backward-compatible (additive schema changes) so rolling back application code does not require destructive DB resets.
4. Verify `GET /api/health/ready` and monitor CloudWatch logs for errors.
