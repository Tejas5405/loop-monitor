terraform {
  required_version = ">= 1.5"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
  backend "s3" {
    # Remote state guidance: configure bucket, key, region, and DynamoDB table
    # for state locking before running in a team environment.
    # Example (uncomment and populate):
    # bucket = "pulse-terraform-state-dev"
    # key    = "dev/terraform.tfstate"
    # region = "us-east-1"
    # dynamodb_table = "pulse-terraform-lock"
    # encrypt = true
  }
}

provider "aws" {
  region = var.region
}

data "aws_vpc" "default" {
  default = true
}

data "aws_subnets" "default" {
  filter {
    name   = "vpc-id"
    values = [data.aws_vpc.default.id]
  }
}

data "aws_caller_identity" "current" {}

module "ecr" {
  source = "../modules/ecr"
  environment = var.environment
}

module "iam_api" {
  source = "../modules/iam"
  environment = var.environment
  name = "api"
}

module "iam_worker" {
  source = "../modules/iam"
  environment = var.environment
  name = "worker"
}

module "rds" {
  source = "../modules/rds"
  environment = var.environment
  enabled = var.enable_managed_rds
  db_name = var.db_name
  db_username = var.db_username
  db_password = var.db_password
  vpc_security_group_ids = []
  db_subnet_group_name = ""
}

module "api" {
  source = "../modules/ecs_service"
  environment = var.environment
  name = "api"
  image = var.backend_image
  container_port = 8000
  container_name = "pulse-backend"
  desired_count = var.desired_count
  task_execution_role_arn = module.iam_api.task_execution_role_arn
  task_role_arn = module.iam_api.task_role_arn
  vpc_id = data.aws_vpc.default.id
  subnet_ids = data.aws_subnets.default.ids
  security_group_ids = []
  create_load_balancer = false
  environment_variables = {
    DATABASE_URL = var.enable_managed_rds ? module.rds.address : ""
    SECRET_KEY = var.secret_key
    ENVIRONMENT = var.environment
    MONITORING_INTERVAL_SECONDS = "60"
    MONITORING_CONCURRENCY = "5"
    MONITORING_TIMEOUT_SECONDS = "10"
    MAX_MONITORS_PER_USER = "20"
    ALLOWED_PORTS = "80,443"
  }
  secret_variables = {}
}

module "worker" {
  source = "../modules/ecs_service"
  environment = var.environment
  name = "worker"
  image = var.backend_image
  container_port = 8000
  container_name = "pulse-worker"
  desired_count = var.worker_desired_count
  task_execution_role_arn = module.iam_worker.task_execution_role_arn
  task_role_arn = module.iam_worker.task_role_arn
  vpc_id = data.aws_vpc.default.id
  subnet_ids = data.aws_subnets.default.ids
  security_group_ids = []
  create_load_balancer = false
  environment_variables = {
    DATABASE_URL = var.enable_managed_rds ? module.rds.address : ""
    SECRET_KEY = var.secret_key
    ENVIRONMENT = var.environment
    MONITORING_INTERVAL_SECONDS = "60"
    MONITORING_CONCURRENCY = "5"
    MONITORING_TIMEOUT_SECONDS = "10"
  }
  secret_variables = {}
}
