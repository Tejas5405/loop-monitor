# Cost estimation — Pulse

These are illustrative monthly estimates (us-east-1, on-demand, small scale).
Actual costs vary by region, usage, and pricing changes. Validate with the
AWS Pricing Calculator before provisioning.

## Local development

$0 (Docker Desktop, local PostgreSQL).

## AWS production (small scale, ECS Fargate)

| Resource | Config | Est. USD/month |
|---|---|---|
| ECS Fargate API | 0.25 vCPU / 0.5 GB, 1 task | ~$15 |
| ECS Fargate worker | 0.25 vCPU / 0.5 GB, 1 task | ~$15 |
| ALB | application load balancer | ~$18 |
| ECR storage | ~1 GB | ~$0.10 |
| RDS PostgreSQL (db.t3.micro, optional) | 20 GB storage | ~$15–$20 |
| CloudWatch logs | modest | ~$1–$3 |
| Data transfer | variable | ~$1–$5 |

**Approx. $65–$75/month** without managed RDS; **~$80–$95/month** with RDS.

## Resources that continue charging while idle

- ECS Fargate tasks (pay per vCPU/hour and GB/hour while running).
- Application Load Balancer (hourly charge + LCU).
- RDS instance (hourly charge even idle, plus storage).
- ECR storage (per GB stored).
- CloudWatch log storage.

## How to destroy idle infrastructure

```bash
cd infrastructure/terraform/prod
terraform init -backend=false
terraform destroy   # after explicit authorization
```

Remove the ECR images and CloudWatch log groups separately if no longer needed.
