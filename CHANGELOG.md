# Changelog

All notable changes to **Loop – Uptime & Deployment Monitoring Platform** (`loop-monitor`) are documented here.

## [1.0.0] - 2026-12-24

### Added
- Full-stack Loop platform with React 19, TypeScript, Tailwind CSS v4 (light/dark themes), Recharts, Node.js, and Express.
- All 13 application pages: Landing, Login, Registration, Dashboard, Monitors List, Create Monitor, Monitor Details, Incidents List, Incident Details, Public Status Pages, Deployment History, Notifications, and Account Settings.
- OWASP-aligned SSRF protection engine with IPv4/IPv6 CIDR filtering, DNS rebinding IP pinning, and per-hop redirect validation.
- Transactional lease-based background monitoring worker with SQS-ready queue abstraction.
- Honest uptime calculation (`null` when no checks exist; `no_data` buckets) and duplicate-preventing incident state machine.
- GitHub Actions deployment webhook endpoint with HMAC-SHA256 verification, timestamp skew check, and replay protection.
- SMTP-compatible alert dispatcher with durable history, retry support, and dev-mode structured logging fallback.
- Prometheus `/metrics` endpoint, OpenAPI 3.1 spec at `/api/openapi.json`, Grafana dashboard JSON, Docker Compose, GitHub Actions CI/CD, and modular AWS Terraform.
- Automated unit test suites covering SSRF, analytics, webhooks, and authentication (`18/18` passing).
