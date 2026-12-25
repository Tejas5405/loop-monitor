variable "aws_region" {
  description = "AWS region for Pulse infrastructure"
  type        = string
  default     = "us-east-1"
}

variable "project_name" {
  description = "Technical identifier for Pulse AWS resources"
  type        = string
  default     = "pulse-monitor"
}

variable "environment" {
  description = "Deployment environment (dev or prod)"
  type        = string
  default     = "dev"
}

variable "db_instance_class" {
  description = "Amazon RDS PostgreSQL instance class"
  type        = string
  default     = "db.t4g.micro"
}

variable "github_repo" {
  description = "GitHub repository in owner/repo format for OIDC trust policy"
  type        = string
  default     = "owner/pulse-monitor"
}

variable "github_oidc_provider_arn" {
  description = "Optional existing IAM OIDC provider ARN for token.actions.githubusercontent.com"
  type        = string
  default     = ""
}
