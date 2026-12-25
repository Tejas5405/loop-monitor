# ZIP Export Guide — Loop (`loop-monitor`)

This repository is prepared for clean export via Google AI Studio's built-in **Code → Export → Download ZIP** feature so it runs independently on macOS with zero AI Studio runtime dependency.

## How to Export

1. In Google AI Studio Build, open **Code → Export → Download ZIP**.
2. Save and extract the archive (e.g., to `~/Projects/loop-monitor`).
3. Confirm excluded secrets/local data are **not** present in the extracted folder before sharing or committing to Git.

## Must Be Included in the Archive

- `package.json`, `package-lock.json`, `.nvmrc`, `.node-version`, `tsconfig.json`, `vite.config.ts`, `index.html`
- `.env.example`, `.gitignore`, `.dockerignore`
- `metadata.json` (preserved untouched)
- `server.ts`, `server/`, `migrations/`, `src/`, `public/` (excluding temporary pasted assets if present)
- `scripts/setup.mjs`, `scripts/doctor.mjs`, `scripts/smoke.mjs`
- `Dockerfile`, `Dockerfile.frontend`, `nginx/default.conf`, `docker-compose.yml`
- `monitoring/` (Prometheus config + Grafana provisioning & dashboard)
- `.github/workflows/` (`ci.yml`, `deploy.yml`)
- `infrastructure/terraform/` (including `environments/*.tfvars.example`)
- `README.md`, `SECURITY.md`, `CONTRIBUTING.md`, `CHANGELOG.md`, `LICENSE`, `docs/`

## Must Be Excluded Before Sharing or Committing

If any of these exist in your downloaded ZIP (for example, local workspace runtime files), delete them from the extracted folder **before** pushing to Git or sharing:

- `.env`, `.env.local`, `.env.*` (except `.env.example`)
- `node_modules/`
- `dist/`, `build/`, `coverage/`
- `data/`, `*.sqlite`, `*.sqlite-shm`, `*.sqlite-wal`, `*.db`
- `public/assets/aistudio/` (unreferenced AI Studio paste artifact, if included)
- `firebase-applet-config.json` (unused AI Studio workspace provisioning file, if included in ZIP)
- `.aistudio/`, `.playwright-cli/`, `.vite/`
- `*.tfstate`, `*.tfstate.*`, `*.tfvars` (except `*.tfvars.example`), `.terraform/`
- Real API keys, AWS credentials, private keys (`*.pem`, `*.key`), or database passwords

## After Extracting

```bash
cd loop-monitor
npm ci
npm run setup
docker compose up --build -d
npm run doctor
npm run smoke
```
