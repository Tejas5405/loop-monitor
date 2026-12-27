# Frontend Architecture

## Canonical frontend

The canonical frontend is the React 19/Vite application at the repository root:

- Entry point: `src/main.tsx`
- Application shell and routes: `src/App.tsx`
- API boundary: `src/api.ts`
- Domain types: `src/types.ts`
- Shared UI primitives: `src/components/`
- Pages: `src/pages/`
- Utilities: `src/utils/`

The imported FastAPI React frontend remains preserved in `frontend-fastapi-source/` as a fallback/reference only. It is excluded from the canonical TypeScript and Vite build.

## Architectural boundaries

The canonical frontend communicates with any backend only through `src/api.ts`.

The frontend must not import:

- Express server modules from `server/`
- Node database adapters or SQL migrations
- Node worker implementation
- Backend-only credentials or configuration

Backend-only dependencies remain available for the temporary Node reference implementation and must not be imported by `src/`.

## Current API boundary

`src/api.ts` centralizes all HTTP access through `apiFetch<T>()`.

- Bearer tokens are kept in JavaScript memory, not `localStorage`.
- Unauthorized responses trigger one centralized session-expiry flow.
- Retry-After handling and error classification are centralized.
- Route-level API calls use paths such as `/api/auth/me`, `/api/monitors`, `/api/incidents`, `/api/deployments`, `/api/notifications`, `/api/status/:slug`, and `/api/monitors/validate-url`.

## FastAPI integration target for Stage 5

The React frontend will be connected to FastAPI without changing its visual design or route structure.

Expected FastAPI integration work:

- Map frontend API paths to `/api/v1/...`.
- Convert frontend numeric/string and camelCase contracts to FastAPI integer IDs, snake_case fields, and ISO timestamps, or add a typed adapter layer.
- Replace Node-only endpoints with FastAPI equivalents.
- Preserve in-memory bearer-token session handling and 401 handling.
- Keep all route, loading, error, accessibility, and responsive behavior unchanged.

## Domain types

`src/types.ts` is the frontend contract source of truth until Stage 5. It currently models Node-oriented response shapes, including UUID-style string IDs, millisecond timestamps, and camelCase fields. These must be reconciled with FastAPI contracts in Stage 5.

## Build and TypeScript isolation

- Canonical TypeScript project: root `tsconfig.json` includes `src`, `server`, and `scripts`.
- Preserved FastAPI frontend is excluded from the canonical typecheck.
- Canonical Vite configuration is root `vite.config.ts`.
- Tailwind 4 is used through `@tailwindcss/vite`; no Tailwind 3 configuration is active in the canonical frontend.

## Verification

Stage 4 verification completed with:

- `npm run typecheck`: passed
- `npm test`: 68 tests passed
- `npm run build`: passed
- `npm ci`: failed because the committed lockfile is missing platform-specific optional dependency entries on this machine; `npm install` was used to complete verification

## AWS Hosting (Stage 10.3C)

The React frontend is built into a production container (`Dockerfile.frontend`) and hosted on AWS ECS/Fargate:

- **Image**: multi-stage build; Vite build output served by Nginx (`nginx:1.30.9-alpine`) on port `8080`. Non-root `nginx` user. Healthcheck `GET /healthz`.
- **Repository**: dedicated Amazon ECR repository `loop-monitor-frontend` (immutable tags, `scan_on_push`, AES-256 encryption, lifecycle policy), decoupled from the backend `loop-monitor` repository.
- **Compute**: ECS Fargate task definition (`loop-monitor-<env>-frontend`) + service (`loop-monitor-<env>-frontend`) in private subnets, behind the Application Load Balancer, zero public ingress.
- **Load balancing**: the ALB forwards `/api/v1/*` to the FastAPI API target group (port `8000`, path preserved, not stripped) and all other traffic to the frontend target group (port `8080`). API health checks use `/ready`; frontend health checks use `/healthz`.
- **SPA routing**: Nginx `try_files $uri $uri/ /index.html` enables direct navigation and page refreshes for client-side routes.
- **Security**: frontend security group allows `8080` only from the ALB security group. Worker metrics (`9101`) are not exposed through the ALB. TLS (ACM) on the ALB with HTTP→HTTPS redirect when `acm_certificate_arn` is set.
- **Logging**: CloudWatch log group `/ecs/loop-monitor-<env>/frontend`.
