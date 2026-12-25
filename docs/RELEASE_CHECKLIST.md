# Release Checklist — Loop (`loop-monitor`)

## Code & Packaging
- [ ] Node.js 22 pinned (`.nvmrc`, `.node-version`, `package.json` `engines`)
- [ ] `package-lock.json` matches `package.json` and `npm ci` succeeds
- [ ] No conflicting lockfiles remain (or documented why)
- [ ] `npm run typecheck` and `npm run lint` pass with 0 errors
- [ ] `npm test` passes (all unit & engine tests)
- [ ] `npm run build` succeeds and generates `dist/`
- [ ] No AI Studio-only runtime dependencies or preview URLs required

## Security & Secrets
- [ ] `.env` is excluded from Git and ZIP handoff
- [ ] `.env.example` matches actual runtime variables with placeholders only
- [ ] No real API keys, AWS credentials, private keys, or DB passwords in repo
- [ ] Production mode rejects missing PostgreSQL, short/placeholder `JWT_SECRET`, and wildcard CORS
- [ ] Public Nginx proxy blocks `/metrics` (`404`)
- [ ] Trivy fs, config, secret, and container scans pass in CI

## Docker & Database (Run on macOS or GitHub Actions)
- [ ] `docker compose config --quiet` succeeds
- [ ] `npm run setup` generates `.env` with mode `0600` without printing secrets
- [ ] `docker compose up --build -d` starts `postgres`, `migrate`, `api`, `worker`, `frontend`
- [ ] All 17 PostgreSQL 16 integration tests execute and pass (`0` skipped) on isolated `loop_monitor_test`
- [ ] `npm run doctor` reports 0 `BLOCKED` checks
- [ ] `npm run smoke` passes against `http://localhost:3000`
- [ ] Data persists across `docker compose restart worker` and `docker compose restart api`

## CI/CD & AWS Readiness (Optional / Authorized Only)
- [ ] GitHub Actions CI passes (including PostgreSQL 16 service container job)
- [ ] `terraform fmt -check -recursive && terraform init -backend=false && terraform validate` pass
- [ ] `docs/COST_ESTIMATION.md` reviewed before any AWS provisioning
- [ ] Remote S3/DynamoDB backend configured prior to `terraform apply`
