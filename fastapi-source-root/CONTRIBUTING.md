# Contributing — Pulse

## Development workflow

1. Fork the repository and create a feature branch.
2. Run the app locally: `cp .env.example .env && docker compose up --build`.
3. Backend tests: `cd backend && python -m pytest tests/`.
4. Frontend: `cd frontend && npm ci && npm run build && npm run typecheck`.
5. Lint: `ruff check` (backend), `eslint` (frontend).
6. Submit a pull request; CI must pass (tests, lint, Trivy, Terraform validate).

## Code style

- Backend: Ruff (line length 120), type annotations, docstrings on public modules.
- Frontend: TypeScript strict, ESLint, Prettier via Tailwind class ordering.

## Commit conventions

Use conventional commits (e.g. `feat:`, `fix:`, `docs:`, `chore:`).

## Reporting security issues

See `SECURITY.md`. Do not disclose vulnerabilities in public issues.
