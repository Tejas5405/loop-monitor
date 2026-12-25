# Estimated Monthly AWS Cost — Loop (`loop-monitor`)

- **Region:** `us-east-1` (US East — N. Virginia)
- **Pricing Reference Date:** December 2026 (approximate on-demand list prices; verify in the AWS Pricing Calculator before provisioning)
- **Workload Assumptions:** Small portfolio deployment (1–5 users, up to 25 monitors, 60s check interval, ~1–2 GB/month CloudWatch logs, Single-AZ database, low outbound transfer)

| Resource | Configuration | Est. Monthly Cost (USD) | Charges While Idle? |
| --- | --- | --- | --- |
| ECS Fargate (API) | 0.25 vCPU / 0.5 GB, 1 task | ~$9 | Yes |
| ECS Fargate (Worker) | 0.25 vCPU / 0.5 GB, 1 task | ~$9 | Yes |
| Amazon RDS PostgreSQL | `db.t4g.micro`, 20 GB gp3 (Single-AZ) | ~$13–$16 | Yes (unless stopped) |
| Application Load Balancer | Optional HTTPS termination | ~$16–$20 | Yes |
| NAT Gateway (if used) | 1 AZ NAT Gateway + data processing | ~$32–$35 | Yes |
| Public IPv4 Addresses | $0.005/hr per in-use public IPv4 (ALB/tasks) | ~$3.65 each | Yes |
| Amazon ECR | < 1 GB image storage (lifecycle enabled) | <$1 | Minimal |
| AWS Secrets Manager | 1 secret | ~$0.40 | Yes |
| CloudWatch Logs | 1–2 GB ingestion, 14-day retention | ~$1–$2 | Minimal |
| Data Transfer Out | Low outbound HTTP health checks (< 10 GB) | <$1 | Usage-based |

**Estimated baseline (ALB, public subnets without NAT Gateway):** ~$52–$65 / month.  
**Estimated baseline (private subnets WITH 1 NAT Gateway):** ~$84–$100 / month.

**Cost reduction tips:** Use AWS Free Tier eligibility where available, run locally with `docker compose up --build` during development, use VPC endpoints or single-AZ strategies carefully, and run `terraform destroy` promptly after demos.
