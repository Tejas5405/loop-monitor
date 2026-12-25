# VS Code Setup Guide (macOS) — Loop

## Prerequisites

- **macOS** (Apple Silicon or Intel)
- **Node.js 22** (use `nvm install 22 && nvm use 22` — repository includes `.nvmrc` and `.node-version`)
- **npm 10+** (bundled with Node.js 22)
- **Docker Desktop for Mac** (running for full local PostgreSQL 16 stack)
- **Visual Studio Code**

## Recommended VS Code Extensions

- **ESLint / TypeScript** (built-in TS support uses `tsconfig.json`)
- **Tailwind CSS IntelliSense**
- **Docker** (`ms-azuretools.vscode-docker`)
- **HashiCorp Terraform** (`hashicorp.terraform`) — for editing `infrastructure/terraform/`
- **GitHub Actions** (`github.vscode-github-actions`)

## First Run Inside VS Code

1. Extract `loop-monitor.zip` and open the folder in VS Code (`File > Open Folder...`).
2. Open the integrated terminal (`Ctrl + ~`).
3. Verify Node.js 22 and install dependencies from the lockfile:
   ```bash
   node -v
   npm ci
   ```
4. Generate a safe local `.env` (never prints or overwrites existing secrets):
   ```bash
   npm run setup
   ```
5. Review `.env` in VS Code. Optionally configure `SMTP_*` if you want real outbound alert emails.
6. Start the complete Docker Compose stack (PostgreSQL 16, migrations, API, standalone worker, Nginx frontend):
   ```bash
   docker compose up --build -d
   ```
7. Verify health and end-to-end functionality:
   ```bash
   npm run doctor
   npm run smoke
   ```
8. Open **http://localhost:3000** in your browser.

## Optional Local Dev Without Docker (SQLite Preview)

If Docker Desktop is stopped and you only want quick frontend/API iteration:
```bash
npm run dev
```
This runs Vite middleware + Express API + embedded worker using local SQLite at `./data/pulse.sqlite` (explicitly disabled in production).

## Common Commands

- `npm run dev` — Local dev server with Vite middleware + embedded worker
- `npm run worker` — Run the standalone background monitoring worker
- `npm run typecheck` / `npm run lint` — TypeScript check (`tsc --noEmit`)
- `npm test` — Run all unit and engine tests
- `npm run test:pg` — Run PostgreSQL 16 integration tests (requires `DATABASE_URL` pointing to an isolated test DB)
- `npm run build` — Build React production bundle into `dist/`
- `npm run verify` — Run `typecheck`, `test`, and `build`
- `npm run local:up` — `docker compose up --build -d`
- `npm run local:down` — `docker compose down` (preserves PostgreSQL data volume)
- `npm run logs` — Follow logs across Docker services
- `npm run smoke` — Run live smoke test against `http://localhost:3000`
