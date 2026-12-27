variable "region" {
  description = "AWS region"
  type        = string
  default     = "us-east-1"
}

variable "environment" {
  description = "Deployment environment (dev|prod)"
  type        = string
}

variable "vpc_id" {
  description = "VPC ID for ECS placement"
  type        = string
}

variable "subnet_ids" {
  description = "Subnet IDs for ECS tasks"
  type        = list(string)
}

variable "security_group_ids" {
  description = "Security group IDs"
  type        = list(string)
  default     = []
}

variable "db_name" {
  description = "Database name"
  type        = string
  default     = "pulse"
}

variable "db_username" {
  description = "Database master username"
  type        = string
  default     = "pulse"
}

variable "db_password" {
  description = "Database master password (sensitive)"
  type        = string
  sensitive   = true
}

variable "backend_image" {
  description = "Backend container image URI"
  type        = string
}

variable "frontend_image" {
  description = "Frontend container image URI"
  type        = string
}

variable "deployment_webhook_secret" {
  description = "HMAC secret for deployment webhook"
  type        = string
  sensitive   = true
}

variable "secret_key" {
  description = "Application secret key"
  type        = string
  sensitive   = true
}

variable "enable_managed_rds" {
  description = "Provision managed RDS PostgreSQL (costs money)"
  type        = bool
  default     = false
}

variable "desired_count" {
  description = "Desired ECS task count for API"
  type        = number
  default     = 1
}

variable "worker_desired_count" {
  description = "Desired ECS task count for worker"
  type        = number
  default     = 1
}
