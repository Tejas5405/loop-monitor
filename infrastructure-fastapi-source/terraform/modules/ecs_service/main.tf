variable "environment" {
  type = string
}
variable "region" {
  type    = string
  default = "us-east-1"
}
variable "name" {
  type = string
}
variable "image" {
  type = string
}
variable "container_port" {
  type = number
}
variable "container_name" {
  type = string
}
variable "desired_count" {
  type = number
}
variable "task_execution_role_arn" {
  type = string
}
variable "task_role_arn" {
  type = string
}
variable "vpc_id" {
  type = string
}
variable "subnet_ids" {
  type = list(string)
}

variable "access_log_bucket" {
  type    = string
  default = ""
  description = "S3 bucket for ALB access logs. Empty disables access logging."
}
variable "security_group_ids" {
  type    = list(string)
  default = []
}
variable "cpu" {
  type    = number
  default = 256
}
variable "memory" {
  type    = number
  default = 512
}
variable "health_check_path" {
  type    = string
  default = "/health"
}
variable "environment_variables" {
  type    = map(string)
  default = {}
}
variable "secret_variables" {
  type    = map(string)
  default = {}
}
variable "create_load_balancer" {
  type    = bool
  default = true
}

resource "aws_security_group" "service" {
  name        = "pulse-${var.environment}-${var.name}-sg"
  description = "Pulse ${var.name} service security group"
  vpc_id      = var.vpc_id

  ingress {
    description = "HTTP from ALB"
    from_port   = var.container_port
    to_port     = var.container_port
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  egress {
    description = "Allow all outbound"
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = { Name = "pulse-${var.environment}-${var.name}-sg", Environment = var.environment }
}

resource "aws_ecs_cluster" "cluster" {
  name = "pulse-${var.environment}-cluster"
  setting {
    name  = "containerInsights"
    value = "enabled"
  }
}

resource "aws_ecs_task_definition" "task" {
  family                   = "pulse-${var.environment}-${var.name}"
  container_definitions    = jsonencode([{
    name      = var.container_name
    image     = var.image
    cpu       = var.cpu
    memory    = var.memory
    essential = true
    portMappings = [{
      containerPort = var.container_port
      hostPort      = var.container_port
      protocol      = "tcp"
    }]
    logConfiguration = {
      logDriver = "awslogs"
      options = {
        "awslogs-group"         = "/ecs/pulse-${var.environment}-${var.name}"
        "awslogs-region"        = var.region
        "awslogs-create-group"  = "true"
        "awslogs-datetime-format" = "%Y-%m-%dT%H:%M:%S"
      }
    }
  }])
  execution_role_arn = var.task_execution_role_arn
  task_role_arn      = var.task_role_arn
  requires_compatibilities = ["FARGATE"]
  network_mode           = "awsvpc"
  runtime_platform {
    cpu_architecture = "ARM64"
    operating_system_family = "LINUX"
  }
}

data "aws_caller_identity" "current" {}

resource "aws_lb" "alb" {
  count               = var.create_load_balancer ? 1 : 0
  name                = "pulse-${var.environment}-${var.name}-alb"
  internal            = false
  load_balancer_type  = "application"
  security_groups     = var.security_group_ids
  subnets             = var.subnet_ids
  enable_deletion_protection = false

  # Access logging requires a dedicated S3 bucket with the appropriate
  # bucket policy for ELB log delivery. Configure via var.access_log_bucket.
  dynamic "access_logs" {
    for_each = var.access_log_bucket != "" ? [1] : []
    content {
      bucket  = var.access_log_bucket
      prefix  = "alb"
      enabled = true
    }
  }

  tags = { Name = "pulse-${var.environment}-${var.name}-alb", Environment = var.environment }
}

resource "aws_lb_target_group" "tg" {
  count     = var.create_load_balancer ? 1 : 0
  name      = "pulse-${var.environment}-${var.name}-tg"
  port      = var.container_port
  protocol  = "HTTP"
  vpc_id    = var.vpc_id
  target_type = "ip"

  health_check {
    path             = var.health_check_path
    interval         = 30
    timeout          = 5
    healthy_threshold = 2
    unhealthy_threshold = 3
    matcher          = "200"
  }

  tags = { Name = "pulse-${var.environment}-${var.name}-tg", Environment = var.environment }
}

resource "aws_lb_listener" "http" {
  count = var.create_load_balancer ? 1 : 0
  load_balancer_arn = aws_lb.alb[0].arn
  port     = "80"
  protocol = "HTTP"
  default_action {
    type = "forward"
    target_group_arn = aws_lb_target_group.tg[0].arn
  }
}

resource "aws_ecs_service" "service" {
  name            = "pulse-${var.environment}-${var.name}"
  cluster         = aws_ecs_cluster.cluster.id
  task_definition = aws_ecs_task_definition.task.arn
  desired_count   = var.desired_count
  launch_type     = "FARGATE"

  network_configuration {
    subnets         = var.subnet_ids
    security_groups = var.security_group_ids
  }

  depends_on = [aws_lb_listener.http]
}

output "cluster_name" {
  value = aws_ecs_cluster.cluster.name
}

output "service_name" {
  value = aws_ecs_service.service.name
}

output "alb_dns_name" {
  value = var.create_load_balancer ? aws_lb.alb[0].dns_name : null
}
