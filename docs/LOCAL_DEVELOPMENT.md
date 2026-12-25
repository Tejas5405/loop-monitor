# Local Development Guide — Loop

## Mode 1: Full Production-Like Stack with Docker Compose (Recommended)

This runs the exact separated architecture used in production:

- **PostgreSQL 16** (`loop-postgres`, persistent named volume `loop_pgdata`, bound to `127.0.0.1:5432`)
- **One-shot Migrations** (`loop-migrate`, runs `server/migrate.ts` with advisory lock `pg_advisory_lock`)
- **Express API** (`loop-api`, stateless, `ENABLE_EMBEDDED_WORKER=false`, internal network only)
- **Standalone Worker** (`loop-worker`, runs `server/worker-main.ts`, internal metrics at `:9100`, zero public port)
- **React Frontend + Nginx** (`loop-frontend`, serves `dist/` at `http://localhost:3000`, proxies `/api/*`, blocks `/metrics`)

### Start
```bash
npm ci
npm run setup
docker compose up --build -d
docker compose ps
```

### Verify
```bash
npm run doctor
npm run smoke
```

### Verified Local URLs
- **Loop Web App & API Proxy:** `http://localhost:3000`
- **PostgreSQL 16 (localhost only):** `127.0.0.1:5432`
- **Prometheus (`--profile observability`):** `http://127.0.0.1:9090`
- **Grafana (`--profile observability`):** `http://127.0.0.1:3001` (anonymous access disabled; credentials in `.env`)

### Observability Stack (Optional)
```bash
docker compose --profile observability up -d
```
Prometheus scrapes both `api:3000/metrics` and `worker:9100/metrics` internally.

### Logs, Restart & Safe Shutdown
```bash
docker compose logs --tail=100
docker compose restart worker
docker compose down
```
> **Warning:** Do **not** run `docker compose down -v` during normal shutdown—the `-v` flag permanently deletes the PostgreSQL data volume (`loop_pgdata`).

## Mode 2: Isolated PostgreSQL 16 Integration Tests

Never run integration tests against a database holding real user monitors (PG 12–13 claim due monitors globally). Always use a dedicated `loop_monitor_test` database:

```bash
docker compose up -d postgres
docker compose exec -T postgres psql -U loop -d postgres -v ON_ERROR_STOP=1 \
  -c "DROP DATABASE IF EXISTS loop_monitor_test;" \
  -c "CREATE DATABASE loop_monitor_test OWNER loop;"

set -a && source .env && set +a
DATABASE_URL="postgresql://${POSTGRES_USER:-loop}:${POSTGRES_PASSWORD}@127.0.0.1:5432/loop_monitor_test" npm run migrate
DATABASE_URL="postgresql://${POSTGRES_USER:-loop}:${POSTGRES_PASSWORD}@127.0.0.1:5432/loop_monitor_test" npm run test:pg

# Clean up test database
docker compose exec -T postgres psql -U loop -d postgres -v ON_ERROR_STOP=1 \
  -c "DROP DATABASE IF EXISTS loop_monitor_test WITH (FORCE);"
```

## Mode 3: Fast Local Dev (SQLite Preview)

When iterating quickly without Docker:
```bash
npm run dev
```
Outside `NODE_ENV=production` and with `DATABASE_URL` unset, Loop uses `node:sqlite` at `./data/pulse.sqlite` and embeds the worker automatically.
