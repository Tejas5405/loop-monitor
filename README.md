# Loop – Uptime & Deployment Monitoring Platform

**Repository:** `loop-monitor`

Loop is a cloud-native uptime monitoring, automated incident detection, deployment tracking, and public status page platform built with React, TypeScript, Tailwind CSS, Recharts, Node.js, Express, and SQL persistence (SQLite for zero-config local preview; PostgreSQL migration provided for Docker Compose & AWS production).

## Core Capabilities

1. **Website & API Monitoring** — HTTP/HTTPS `GET`/`HEAD` checks with configurable intervals, timeouts, expected status ranges, failure thresholds, and per-account quotas.
2. **OWASP-Aligned SSRF Protection** — Scheme restriction (`http:`/`https:`), port restriction (`80`/`443`), full IPv4/IPv6 CIDR blocking (loopback, RFC 1918, link-local, cloud metadata `169.254.169.254`, IPv4-mapped IPv6, NAT64), DNS validation, pinned-IP TCP sockets to prevent DNS rebinding, and per-hop redirect validation.
3. **Background Monitoring Worker** — Lease-based concurrent job claiming inside atomic SQL transactions (`SQS`-ready `MonitorQueueProvider` abstraction).
4. **Honest Uptime Analytics** — 24h, 7d, and 30d uptime percentages, avg/min/max/p95 latency computed strictly from persisted `check_results`. Missing intervals report `no_data` rather than `100%`.
5. **Incident State Machine** — Opens incidents only after configured consecutive failures, prevents duplicates while active, tracks acknowledgement/resolution notes, and computes recovery duration.
6. **SMTP Notification System** — Service-down, recovery, and test alerts with delivery retry history and automatic structured dev logging when SMTP credentials are absent.
7. **Deployment Tracking & GitHub Webhooks** — Manual release logging plus `POST /api/webhooks/github` with HMAC-SHA256 verification, timestamp skew window (`±300s`), and delivery ID replay protection.
8. **Scrubbed Public Status Pages** — Unique `/status/:slug` URLs displaying service status, uptime %, availability strip, and incident timelines while strictly stripping internal URLs, headers, resolved IPs, and secrets.
9. **Observability** — Prometheus text exposition metrics at `GET /metrics`, structured JSON logging with redaction, `X-Request-Id` / `traceparent` propagation, and preconfigured Grafana dashboard.
10. **Cloud & DevSecOps** — Multi-stage non-root Dockerfile, Docker Compose with optional `observability` profile, GitHub Actions CI/CD with Trivy scanning & OIDC AWS deploy, and Terraform IaC.

## Architecture

```text
Browser (React 19 + TypeScript + Tailwind CSS + Recharts)
        │  HTTPS / Authorization: Bearer <token in JS memory>
        ▼
Loop API (Express + Zod + OpenAPI + Trace Propagation)
   ├── /metrics          → Prometheus & Grafana
   ├── /api/webhooks/*   → HMAC-SHA256 + Timestamp + Replay Guard
   ├── /api/status/:slug → Scrubbed Public Status Projection
   └── Relational Store (node:sqlite preview / PostgreSQL prod)
        ▲
        │  Atomic lease claim (MonitorQueueProvider abstraction)
Background Monitoring Worker
   └── IP-pinned SSRF-safe HTTP Probe
        └── Incident State Machine → SMTP Notifications
```

## Uptime Formula

```text
uptime_pct = (successful_checks / total_recorded_checks) × 100
```

When `total_recorded_checks === 0`, Loop returns `null` (`—` in the UI) instead of fabricating `100%`.

## Quick Start

### Local Development
```bash
npm install
npm test
npm run lint
npm run build
npm run dev
```

### Docker Compose (Core Stack)
```bash
cp .env.example .env
docker compose up --build
```

### Docker Compose with Prometheus & Grafana
```bash
docker compose --profile observability up --build
```

- Loop App: `http://localhost:3000`
- Prometheus: `http://127.0.0.1:9090` (auth-scoped localhost binding)
- Grafana: `http://127.0.0.1:3001` (anonymous access disabled)

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Security Model](SECURITY.md)
- [API Documentation](docs/API_DOCUMENTATION.md)
- [Model & Data Flow](docs/MODEL_AND_DATA_FLOW.md)
- [AWS Deployment](docs/DEPLOYMENT.md)
- [Cost Estimation](docs/COST_ESTIMATION.md)
- [ADR-001: SSRF Protection](docs/adr/001-ssrf-protection.md)
- [Contributing](CONTRIBUTING.md)
- [Changelog](CHANGELOG.md)

## Known Limitations

- The live sandbox runtime uses Node 22 native SQLite (`node:sqlite`) for zero-config persistence; PostgreSQL migration (`migrations/001_initial_postgres.sql`) is provided for Docker Compose and AWS RDS deployments.
- Docker daemon and Terraform CLI are not executed inside the preview sandbox; run `docker compose up --build` and `terraform validate` in an environment with those binaries installed or via GitHub Actions.
- AWS resources are defined in Terraform but intentionally **not** provisioned without explicit owner authorization.

## License

MIT License — see [LICENSE](LICENSE).
