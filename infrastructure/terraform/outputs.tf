output "ecr_repository_url" {
  description = "Amazon ECR repository URL for pulse-monitor images"
  value       = aws_ecr_repository.pulse.repository_url
}

output "ecs_cluster_name" {
  description = "Amazon ECS cluster name"
  value       = aws_ecs_cluster.main.name
}

output "secrets_manager_arn" {
  description = "Secrets Manager ARN storing runtime credentials"
  value       = aws_secretsmanager_secret.app_secrets.arn
}

output "cloudwatch_api_log_group" {
  description = "CloudWatch log group for the Pulse API service"
  value       = aws_cloudwatch_log_group.api.name
}

output "cloudwatch_worker_log_group" {
  description = "CloudWatch log group for the Pulse worker service"
  value       = aws_cloudwatch_log_group.worker.name
}

output "rds_endpoint" {
  description = "RDS PostgreSQL endpoint (private subnet only)"
  value       = aws_db_instance.postgres.endpoint
}
