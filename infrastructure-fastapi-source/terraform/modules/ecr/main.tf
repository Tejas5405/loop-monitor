variable "environment" {
  type = string
}

resource "aws_ecr_repository" "app" {
  name                 = "pulse-${var.environment}"
  image_tag_mutability = "MUTABLE"

  image_scanning_configuration {
    scan_on_push = true
  }

  tags = { Name = "pulse-${var.environment}", Environment = var.environment }
}

output "repository_url" {
  value = aws_ecr_repository.app.repository_url
}

output "repository_arn" {
  value = aws_ecr_repository.app.arn
}
