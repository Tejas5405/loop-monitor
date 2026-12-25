variable "aws_region" {
  description = "AWS region for Loop infrastructure"
  type        = string
  default     = "us-east-1"
}

variable "project_name" {
  description = "Technical identifier for Loop AWS resources"
  type        = string
  default     = "loop-monitor"
}

variable "environment" {
  description = "Deployment environment (dev or prod)"
  type        = string
  default     = "dev"

  validation {
    condition     = contains(["dev", "prod"], var.environment)
    error_message = "environment must be either \"dev\" or \"prod\"."
  }
}

variable "vpc_cidr" {
  description = "CIDR block for the dedicated Loop VPC"
  type        = string
  default     = "10.20.0.0/16"
}

variable "enable_nat_gateway" {
  description = "Create a NAT Gateway so private-subnet ECS worker tasks can make outbound HTTP checks (recommended for prod; disable only if using public subnets with security groups)"
  type        = bool
  default     = true
}

variable "db_instance_class" {
  description = "Amazon RDS PostgreSQL instance class"
  type        = string
  default     = "db.t4g.micro"
}

variable "db_name" {
  description = "Initial PostgreSQL database name"
  type        = string
  default     = "loop_monitor"
}

variable "db_username" {
  description = "Master PostgreSQL username (password managed automatically by RDS Secrets Manager)"
  type        = string
  default     = "loop_admin"
}

variable "api_desired_count" {
  description = "Number of ECS Fargate tasks for the Loop API service"
  type        = number
  default     = 1
}

variable "worker_desired_count" {
  description = "Number of ECS Fargate tasks for the Loop monitoring worker service"
  type        = number
  default     = 1
}

variable "container_image_tag" {
  description = "Immutable Git commit SHA tag pushed to Amazon ECR"
  type        = string
  default     = "bootstrap"
}

variable "acm_certificate_arn" {
  description = "Optional ACM TLS certificate ARN to enable HTTPS (443) and redirect HTTP (80) on the ALB"
  type        = string
  default     = ""
}

variable "allowed_origins" {
  description = "Comma-separated explicit HTTPS browser origins allowed by CORS on the Loop API"
  type        = string
  default     = ""
}

variable "github_repo" {
  description = "GitHub repository in owner/repo format for OIDC trust policy"
  type        = string
  default     = "owner/loop-monitor"
}

variable "github_oidc_provider_arn" {
  description = "Optional existing IAM OIDC provider ARN for token.actions.githubusercontent.com"
  type        = string
  default     = ""
}
