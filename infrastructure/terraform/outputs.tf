output "ecr_repository_url" {
  description = "Amazon ECR repository URL for loop-monitor images"
  value       = aws_ecr_repository.loop.repository_url
}

output "ecs_cluster_name" {
  description = "Amazon ECS cluster name"
  value       = aws_ecs_cluster.main.name
}

output "alb_dns_name" {
  description = "Application Load Balancer DNS name for Loop API/Web"
  value       = aws_lb.main.dns_name
}

output "private_subnet_ids" {
  description = "Private subnet IDs used by ECS tasks and one-shot migrations"
  value       = aws_subnet.private[*].id
}

output "worker_security_group_id" {
  description = "Security group ID for the Loop worker service only"
  value       = aws_security_group.worker.id
}

output "secrets_manager_arn" {
  description = "Secrets Manager ARN storing runtime credentials"
  value       = aws_secretsmanager_secret.app_secrets.arn
}

output "cloudwatch_api_log_group" {
  description = "CloudWatch log group for the Loop API and migration tasks"
  value       = aws_cloudwatch_log_group.api.name
}

output "cloudwatch_worker_log_group" {
  description = "CloudWatch log group for the Loop worker service"
  value       = aws_cloudwatch_log_group.worker.name
}

output "cloudwatch_frontend_log_group" {
  description = "CloudWatch log group for the Loop frontend service"
  value       = aws_cloudwatch_log_group.frontend.name
}

output "frontend_ecr_repository_url" {
  description = "Amazon ECR repository URL for Loop frontend images"
  value       = aws_ecr_repository.frontend.repository_url
}

output "rds_endpoint" {
  description = "RDS PostgreSQL endpoint (private subnet only)"
  value       = aws_db_instance.postgres.endpoint
}

output "github_deploy_role_arn" {
  description = "IAM role ARN for GitHub Actions OIDC deployments (when OIDC provider ARN is supplied)"
  value       = length(aws_iam_role.github_deploy) > 0 ? aws_iam_role.github_deploy[0].arn : null
}

output "migration_security_group_id" {
  description = "Security group ID for the one-shot Alembic migration task"
  value       = aws_security_group.migrate.id
}
