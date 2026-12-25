# Estimated Monthly AWS Cost — Loop (`loop-monitor`)

- **Region:** `us-east-1` (US East — N. Virginia)
- **Pricing Reference Date:** December 2026 (approximate on-demand list prices; verify in the AWS Pricing Calculator before provisioning)
- **Workload Assumptions:** Small production/portfolio deployment (1–5 users, up to 25 monitors, 60s check interval, ~1–2 GB/month CloudWatch logs, Single-AZ RDS PostgreSQL, low outbound transfer)

| Resource | Configuration | Est. Monthly Cost (USD) | Charges While Idle? |
| --- | --- | --- | --- |
| ECS Fargate (API) | 0.25 vCPU / 0.5 GB, 1 task | ~$9 | Yes |
| ECS Fargate (Worker) | 0.25 vCPU / 0.5 GB, 1 task | ~$9 | Yes |
| Amazon RDS PostgreSQL 16 | `db.t4g.micro`, 20 GB gp3 (Single-AZ) | ~$13–$16 | Yes (unless stopped) |
| Application Load Balancer | HTTP/HTTPS termination | ~$16–$20 | Yes |
| NAT Gateway (`enable_nat_gateway = true`) | 1 AZ NAT Gateway + data processing | ~$32–$35 | Yes |
| Public IPv4 Addresses | $0.005/hr per in-use public IPv4 (ALB/NAT EIP) | ~$3.65 each | Yes |
| Amazon ECR | < 1 GB image storage (lifecycle keeps 20 tags) | <$1 | Minimal |
| AWS Secrets Manager | 1 secret JSON object | ~$0.40 | Yes |
| CloudWatch Logs | 1–2 GB ingestion, 14–30 day retention | ~$1–$2 | Minimal |
| Data Transfer Out | Low outbound HTTP health checks (< 10 GB) | <$1 | Usage-based |

**Estimated baseline (dev, 1 API + 1 Worker, NAT Gateway enabled):** ~$85–$100 / month.  
**Estimated baseline (prod, 2 API + 1 Worker, `db.t4g.small`, NAT Gateway enabled):** ~$115–$140 / month.

## Low-Cost Option
- For local development & demos, run **`docker compose up --build -d`** at **$0 AWS cost**.
- For minimal cloud demos, run a single-AZ deployment with `api_desired_count = 1`, `worker_desired_count = 1`, `db.t4g.micro`, and AWS Free Tier eligibility where available.

## Cleanup Instructions
When finished testing in an authorized AWS account (after ensuring deletion protection is disabled on non-production environments):
```bash
cd infrastructure/terraform
terraform destroy -var-file=dev.tfvars
```
*(Never run `terraform destroy` against production without backups and explicit owner approval.)*
