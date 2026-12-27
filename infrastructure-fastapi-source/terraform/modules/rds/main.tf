variable "environment" {
  type = string
}

variable "enabled" {
  type    = bool
  default = false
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

variable "vpc_security_group_ids" {
  type    = list(string)
  default = []
}

variable "db_subnet_group_name" {
  type    = string
  default = ""
}

locals {
  db_instance_name = "pulse-${var.environment}"
}

resource "aws_db_instance" "pulse" {
  count = var.enabled ? 1 : 0

  identifier             = local.db_instance_name
  engine                 = "postgres"
  engine_version         = "16"
  instance_class         = "db.t3.micro"
  allocated_storage      = 20
  storage_type           = "gp3"
  db_name                = var.db_name
  username               = var.db_username
  password               = var.db_password
  port                   = 5432
  vpc_security_group_ids = var.vpc_security_group_ids
  db_subnet_group_name   = var.db_subnet_group_name
  backup_retention_period = 7
  storage_encrypted      = true
  skip_final_snapshot    = true
  deletion_protection    = false
  multi_az               = false
  publicly_accessible    = false

  tags = { Name = local.db_instance_name, Environment = var.environment }
}

output "address" {
  value = var.enabled ? aws_db_instance.pulse[0].address : null
}

output "arn" {
  value = var.enabled ? aws_db_instance.pulse[0].arn : null
}
