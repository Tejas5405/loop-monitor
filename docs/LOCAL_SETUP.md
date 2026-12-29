# Local macOS & VS Code Setup Guide — Loop (`loop-monitor`)

Exact step-by-step instructions verified directly against `package.json`, `server.ts`, `server/`, `scripts/`, `docker-compose.yml`, and `.github/workflows/ci.yml`.

> **See also:** [VS Code Setup](VS_CODE_SETUP.md) · [Local Development Modes](LOCAL_DEVELOPMENT.md) · [Environment Variables](ENVIRONMENT_VARIABLES.md) · [ZIP Export Guide](ZIP_EXPORT_GUIDE.md) · [Google Sign-In Setup](GOOGLE_AUTH_SETUP.md) · [Troubleshooting](TROUBLESHOOTING.md)

---

## 1. Prerequisites (macOS)

- **macOS** (Apple Silicon or Intel)
- **Node.js `>= 22.0.0`** (`.nvmrc` and `.node-version` pin `22`)
- **npm `>= 10.0.0`** (bundled with Node.js 22)
- **Git** (`xcode-select --install` if missing)
- **Visual Studio Code**
- **Docker Desktop for Mac** (required for local PostgreSQL 16 + separated API/worker/Nginx stack)

### Installing Node.js 22 on macOS

Option A — **nvm (recommended):**
```bash
# Install nvm if not present (see https://github.com/nvm-sh/nvm)
nvm install 22
nvm use 22
node -v   # Expect v22.x.x
npm -v    # Expect 10.x.x or newer
```

Option B — **Homebrew:**
```bash
brew install node@22
brew link --overwrite --force node@22
node -v
```

---

## 2. Clone from GitHub & Open in VS Code

```bash
git clone https://github.com/<your-username>/loop-monitor.git
cd loop-monitor
code .
```

*(If starting from an exported ZIP instead of GitHub, extract it to `~/Projects/loop-monitor`, delete any bundled `.env` or `data/` files if present, and run `code ~/Projects/loop-monitor`.)*

Open the VS Code integrated terminal (`Ctrl + ~`).

---

## 3. Install Dependencies

```bash
nvm use       # Uses .nvmrc (Node 22)
npm ci        # Clean install strictly from package-lock.json
```

---

## 4. Environment Configuration (`.env`)

Generate a safe local `.env` from `.env.example` with fresh random hex secrets (`mode 0600`, never printed to stdout, never overwrites an existing `.env`):

```bash
npm run setup
```

Review `.env` in VS Code. Key behaviors verified in `server/config.ts` and `server/db.ts`:
- `NODE_ENV=development` (default local dev)
- `DATABASE_URL` — Required for Docker Compose, `npm run migrate`, `npm run test:pg`, and `NODE_ENV=production`.
- `JWT_SECRET` — Minimum 32 chars in production/Docker; placeholder values are rejected at startup in production.
- `GOOGLE_CLIENT_ID` — Optional **public** OAuth Web Client ID for Google Sign-In (`docs/GOOGLE_AUTH_SETUP.md`). Leave blank to keep email/password auth active.
- `SMTP_HOST` / `SMTP_PORT` / `SMTP_SECURE` / `SMTP_USER` / `SMTP_PASS` / `SMTP_FROM` — Optional. Leave `SMTP_HOST` blank to log alerts safely to stdout in local dev.

Run diagnostics anytime:
```bash
npm run doctor
```

---

## 5. PostgreSQL 16 Setup & Database Migrations

### Recommended: Docker Compose PostgreSQL 16

Start PostgreSQL only (for running API/worker locally on macOS against Postgres):
```bash
docker compose up -d postgres
```

Apply all advisory-locked migrations (`migrations/001_initial_postgres.sql`, `002_hardening_indexes.sql`, `003_user_identities.sql`):
```bash
set -a && source .env && set +a
npm run migrate
```

Verify idempotency (second run reports all migrations skipped):
```bash
npm run migrate
```

> **Alternative (full stack inside Docker):** `npm run local:up` (`docker compose up --build -d`) starts PostgreSQL 16, runs the one-shot `migrate` service automatically, waits for `migrate` to succeed, and then starts `api`, `worker`, and `frontend` (Nginx on `http://localhost:3000`).

---

## 6. Starting the API, Frontend & Worker

### Option A — Full production-like stack via Docker Compose (Recommended)
```bash
npm run local:up      # docker compose up --build -d
docker compose ps
npm run smoke         # Verifies API, frontend proxy, auth flow & private /metrics
```
- **Web App & API proxy:** `http://localhost:3000`
- **PostgreSQL 16:** `127.0.0.1:5432` (localhost only)
- **Optional observability (Prometheus `:9090` + Grafana `:3001`):**
  ```bash
  docker compose --profile observability up -d
  ```
- **Safe shutdown (keeps database volume `loop_pgdata`):**
  ```bash
  npm run local:down    # docker compose down
  ```
  Never pass `-v` unless you intentionally want to wipe PostgreSQL data.

### Option B — Separated local Node.js processes (against Docker Postgres)
Terminal 1 — **API + Vite Frontend middleware** (disable embedded worker so it doesn't duplicate Terminal 2):
```bash
set -a && source .env && set +a
ENABLE_EMBEDDED_WORKER=false npm run dev
```

Terminal 2 — **Standalone monitoring worker** (exposes internal `/health` and `/metrics` on `:9100`):
```bash
set -a && source .env && set +a
npm run worker
```

### Option C — Single-process fast local dev (SQLite, no Docker required)
With `DATABASE_URL` unset (or commented out in `.env`):
```bash
npm run dev
```
This runs Express API + Vite middleware + embedded worker backed by `node:sqlite` at `./data/pulse.sqlite`. SQLite is **strictly refused** when `NODE_ENV=production`.

---

## 7. Verified `package.json` Scripts

Every script below exists in `package.json` and was verified directly against the repository:

| Script | Actual Command | Purpose |
| --- | --- | --- |
| `npm run setup` | `node scripts/setup.mjs` | Checks Node 22 and creates `.env` with generated local dev secrets |
| `npm run doctor` | `node scripts/doctor.mjs` | Checks Node, npm, lockfile, `.env`, secrets, Google/SMTP status, Docker, Postgres TCP & ports |
| `npm run dev` | `tsx server.ts` | Starts API + Vite middleware (+ embedded worker outside production) |
| `npm run start` | `tsx server.ts` | Starts Express API server (`server.ts`) |
| `npm run worker` | `tsx server/worker-main.ts` | Starts standalone background monitoring worker (`WORKER_METRICS_PORT=9100`) |
| `npm run migrate` | `tsx server/migrate.ts` | Applies advisory-locked PostgreSQL migrations |
| `npm run test` | `tsx --test ...` | Runs 9 unit & security test files (68 tests across SSRF, analytics, webhook, auth, Google auth, engine, config, security, UX) |
| `npm run test:pg` | `tsx --test server/postgres.integration.test.ts` | Runs all 17 PostgreSQL 16 integration tests (requires isolated test DB) |
| `npm run lint` | `tsc --noEmit` | TypeScript lint check (note: aliases `tsc --noEmit`, no separate ESLint script) |
| `npm run typecheck` | `tsc --noEmit` | TypeScript compiler typecheck |
| `npm run build` | `vite build` | Production React frontend build into `dist/` |
| `npm run verify` | `npm run typecheck && npm test && npm run build` | Combined CI-equivalent pre-commit check |

Additional helper scripts in `package.json`: `preview`, `clean`, `local:up`, `local:down`, `logs`, `smoke`.

---

## 8. Running Tests & Builds

```bash
# Typecheck, lint, unit tests & production build
npm run verify

# Isolated PostgreSQL 16 integration tests (all 17 tests)
docker compose up -d postgres
docker compose exec -T postgres psql -U loop -d postgres -v ON_ERROR_STOP=1 \
  -c "DROP DATABASE IF EXISTS loop_monitor_test;" \
  -c "CREATE DATABASE loop_monitor_test OWNER loop;"
set -a && source .env && set +a
DATABASE_URL="postgresql://${POSTGRES_USER:-loop}:${POSTGRES_PASSWORD}@127.0.0.1:5432/loop_monitor_test" npm run migrate
DATABASE_URL="postgresql://${POSTGRES_USER:-loop}:${POSTGRES_PASSWORD}@127.0.0.1:5432/loop_monitor_test" npm run test:pg
docker compose exec -T postgres psql -U loop -d postgres -v ON_ERROR_STOP=1 \
  -c "DROP DATABASE IF EXISTS loop_monitor_test WITH (FORCE);"
```

> **Never** run `npm run test:pg` against a database containing real user monitors — tests PG 12–13 claim due monitors globally.

---

## 9. Troubleshooting Common Errors

| Symptom | Cause | Fix |
| --- | --- | --- |
| `Node.js >= 22 required` | Active shell uses Node 18/20 | Run `nvm install 22 && nvm use 22` |
| `DATABASE_URL must be set...` on `npm run migrate` | `.env` not sourced in shell | Run `set -a && source .env && set +a` before `npm run migrate` |
| `Production mode requires DATABASE_URL` | `NODE_ENV=production` without Postgres URI | Set `DATABASE_URL` to PostgreSQL or unset `NODE_ENV=production` for SQLite dev |
| `JWT_SECRET appears to be a placeholder` | Left `CHANGE_ME_...` in `.env` | Delete placeholder or run `openssl rand -hex 32` and update `.env` |
| Port `3000` already in use | Old `npm run dev` or Docker container running | Run `lsof -i :3000` or `npm run local:down` |
| Docker daemon unreachable | Docker Desktop stopped | Open Docker Desktop on Mac and re-run `npm run doctor` |
| Google Sign-In button shows setup notice | `GOOGLE_CLIENT_ID` unset | Add public Web Client ID in `.env` and restart `api` (`docker compose up -d api`) |
| Test email shows `Logged (dev)` | `SMTP_HOST` unset | Expected in dev; configure `SMTP_*` vars to send real emails |
