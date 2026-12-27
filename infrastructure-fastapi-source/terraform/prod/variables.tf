variable "region" {
  type    = string
  default = "us-east-1"
}

variable "environment" {
  type    = string
  default = "prod"
}

variable "enable_managed_rds" {
  type    = bool
  default = false
}

variable "desired_count" {
  type    = number
  default = 2
}

variable "worker_desired_count" {
  type    = number
  default = 1
}

variable "backend_image" {
  type = string
}

variable "frontend_image" {
  type = string
}

variable "secret_key" {
  type      = string
  sensitive = true
}

variable "db_name" {
  type    = string
  default = "pulse"
}

variable "db_username" {
  type    = string
  default = "pulse"
}

variable "db_password" {
  type      = string
  sensitive = true
}

variable "deployment_webhook_secret" {
  type      = string
  sensitive = true
}
