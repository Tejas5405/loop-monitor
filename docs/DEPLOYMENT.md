# AWS Deployment Guide — Loop (`loop-monitor`)

> **Note:** Do not run `terraform apply` without explicit project owner authorization and budget approval.

## Production Topology

- **Vercel**: Hosts the React frontend (SPA) on its edge network with automatic Git-based deployments.
- **Amazon ECR**: Immutable container repository for backend images (`loop-monitor`) with `scan_on_push = true`.
- **Amazon ECS Fargate**: Separate services for the Loop API and Monitoring Worker (backend only).
- **Amazon RDS PostgreSQL**: Private, encrypted `db.t4g.micro` with 7-day automated backups.
- **AWS Secrets Manager**: Stores `JWT_SECRET`, `DATABASE_URL`, and SMTP credentials.
- **Amazon CloudWatch**: Structured JSON logs (14-day retention) and Container Insights.
- **Application Load Balancer**: Public-facing ALB with TLS (ACM) and HTTP→HTTPS redirect. Routes `/api/v1/*` to the FastAPI API (port `8000`, `/ready` health check). All other traffic is handled by Vercel.
- **GitHub Actions OIDC**: Federates deployments via short-lived STS tokens scoped strictly to the `loop-monitor` repository.

## Steps (Authorized Environments Only)

1. Configure remote S3 state bucket and DynamoDB lock table, then uncomment the `backend "s3"` block in `infrastructure/terraform/main.tf`.
2. Validate locally:
   ```bash
   cd infrastructure/terraform
   terraform fmt -check -recursive
   terraform init -backend=false
   terraform validate
   ```
3. Populate runtime secrets in AWS Secrets Manager (never in Git).
4. Set GitHub repository variable `AWS_DEPLOY_ROLE_ARN` and trigger `.github/workflows/deploy.yml`.

## Tear Down

```bash
cd infrastructure/terraform
terraform destroy
```
