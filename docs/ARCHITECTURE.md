# Loop Architecture

## System Overview

Loop (`loop-monitor`) is organized as a clean modular monolith with separated runtime responsibilities:

1. **Web Client (`src/`)**: React 19 + TypeScript SPA styled with Tailwind CSS v4 (light/dark themes) and Recharts visualizations. Holds bearer session tokens solely in JS memory.
2. **API Server (`server.ts`)**: Express REST API with Zod schema validation, security headers, OpenTelemetry-compatible request trace propagation, OpenAPI 3.1 spec (`/api/openapi.json`), and Prometheus exposition metrics (`/metrics`).
3. **Monitoring Worker (`server/worker.ts`)**: Independent background scheduler using a `MonitorQueueProvider` interface. Currently backed by atomic SQL lease claiming (`BEGIN IMMEDIATE` transaction in SQLite; `FOR UPDATE SKIP LOCKED` equivalent in PostgreSQL) and designed to plug into Amazon SQS for multi-worker ECS deployments.
4. **SSRF Guard (`server/ssrf.ts`)**: Validates syntax, schemes, ports, DNS records, and pins resolved IPs per socket hop.
5. **Notification Dispatcher (`server/notifications.ts`)**: SMTP-compatible via `nodemailer` with automatic structured dev-mode fallback and retry tracking.
6. **Persistence (`server/db.ts` & `migrations/001_initial_postgres.sql`)**: Relational schema covering `users`, `revoked_tokens`, `monitors`, `check_results`, `incidents`, `notifications`, `deployments`, and `webhook_deliveries`.
