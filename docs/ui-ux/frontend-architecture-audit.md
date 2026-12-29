# Project Loop — Frontend Architecture Audit

**Date:** 2026-12-29  
**Product:** Loop — Uptime Monitoring & Deployment Intelligence Platform  
**Tagline:** *Monitor services. Detect failures. Track deployments.*

---

## 1. Environment & Repository Discrepancies (Disclosed Honestly)

| Item | Spec Expectation | Verified Workspace Reality | Status |
|---|---|---|---|
| Backend runtime | FastAPI + Alembic | Node.js 22 + Express (`server.ts`, `server/*.ts`) with SQLite dev store & PostgreSQL adapter (`server/db-postgres.ts`). No FastAPI/Alembic code exists here. | Discrepancy disclosed; backend untouched |
| Git / Branch / PR #6 (`b9/worker-graceful-shutdown`) | Feature branch from latest `main`; B9 isolated | `.git/` directory is absent inside this AI Studio container; branch, commit SHA, diff state, and PR #6 cannot be inspected or modified here. | **UNVERIFIED** |
| External ECC agents | Planner / Architect / Reviewer subagents | Not installed in this container; structured reviews were performed within this single engineering session. | Disclosed honestly |
| External CLI tools | `axe-core`, Lighthouse, Docker, `psql`, Terraform | Unavailable in this container. `playwright-cli` + headless Chromium, `tsc`, `vite`, and `node:test` (`tsx --test`) are available and executed. | Disclosed honestly |

**Untouched Boundaries:** `server.ts`, `server/`, `migrations/`, `docker-compose.yml`, `Dockerfile`, `Dockerfile.frontend`, `nginx/default.conf`, `infrastructure/`, `metadata.json`, `firebase-applet-config.json`, and `src/api.ts` architecture were left untouched.

---

## 2. Verified Frontend Stack & Dependencies (`package.json`)

- **UI Runtime:** React `^19.0.1` + React DOM `^19.0.1`
- **Build & Tooling:** Vite `^8.3.0`, TypeScript `^7.0.2`, `@tailwindcss/vite` + Tailwind CSS `^4.3.3`
- **UI Icons & Data Visualization:** `lucide-react` `^0.546.0`, `recharts` `^3.11.3`
- **Validation:** `zod` `^4.6.7` (shared/server-side)
- **Test Runner:** Node built-in `node:test` via `tsx --test` (no Vitest or React Testing Library installed; avoided adding duplicate frameworks)
- **Motion Libraries:** Zero external animation libraries (`framer-motion`, `gsap`, `react-bits` not installed). All motion is native CSS + lightweight React 19 primitives (`MotionEffects.tsx`).
- **Supply-Chain Audit:** `npm audit --omit=dev --audit-level=moderate` reported **`found 0 vulnerabilities`**.

---

## 3. Source Architecture Inventory

### Core Entry, Routing & Client Infrastructure
- `index.html` — Metadata, OpenGraph/Twitter tags, redesigned Obsidian/Cobalt SVG favicon, Google Fonts (`Plus Jakarta Sans`, `Fraunces`, `JetBrains Mono`), and pre-paint theme hydration script (`loop_theme` / `pulse_theme`).
- `src/index.css` — Single-source semantic design tokens (`:root` / `.dark`), `@custom-variant dark`, `@theme` mapping, motion keyframes, `.loop-spotlight-card`, focus/skip-link styling, and `prefers-reduced-motion` guard.
- `src/App.tsx` — Client-side SPA router with `React.lazy` route-level splitting, `Suspense` fallbacks, `RouteErrorBoundary`, in-memory auth bootstrap, single-flight 401 redirect guard, offline banner, and `startWebVitalsObserver()`.
- `src/api.ts` — Centralized HTTP wrapper storing Bearer session token strictly in JavaScript memory (never `localStorage`/`sessionStorage`), handling response sanitization, `Retry-After` headers, and typed API errors.
- `src/utils/ux.ts` & `src/utils/ux.test.ts` — Pure helpers for API error classification, `Retry-After` parsing, monitor health display states, persisted onboarding step logic, toast deduplication, form validators, and allow-listed URL filter query sync (`parseListFilterParams` / `buildListFilterSearch`).
- `src/utils/vitals.ts` — Zero-dependency `PerformanceObserver` capturing local lab LCP, CLS, and interaction latency (`window.__loopWebVitals`) with zero off-device telemetry.

### Shared UI Primitives (`src/components/ui/`)
`AvailabilityStrip`, `Button`, `Card`, `chartTheme` (`CHART_THEME`), `Checkbox`, `Dialog` (`ConfirmDialog`), `DropdownMenu`, `Feedback` (`SkeletonRows`, `DashboardSkeleton`, `DetailPageSkeleton`, `StatusPageSkeleton`, `SettingsSkeleton`, `OfflineBanner`, `EmptyState`, `ErrorPanel`), `Input`, `Layout` (`Breadcrumbs`, `PageHeader`), `LoopLogo`, `MotionEffects` (`TiltFrame`, `SpotlightCard`), `Select`, `StatusLabel`, `Table`, `Tabs`, `Toast`, `Tooltip`, `cn`, `format`, `index`.

### Feature & Layout Modules
- `src/components/WorkspaceLayout.tsx` — Collapsible sidebar (`248px`/`68px`, `loop_sidebar_collapsed`), focus-trapped mobile drawer, sticky top bar with breadcrumbs, theme toggle, and account menu.
- `src/components/OnboardingChecklist.tsx` — Persisted-data-only setup progression (dismissible per user ID via `loop_onboarding_dismissed_<userId>`).
- `src/components/RouteBoundary.tsx` — Error boundary and route fallback skeletons.
- `src/components/auth/` — `AuthBrandPanel.tsx`, `ConnectedAccountsCard.tsx`, `GoogleSignInButton.tsx`.
- `src/components/landing/` — `LandingNavbar.tsx`, `HeroPreview.tsx`, `CapabilitiesBentoSection.tsx`, `OperationalClaritySection.tsx`, `ProductShowcase.tsx`, `SecurityAndCtaSection.tsx`, `FaqAccordion.tsx`, `sampleData.ts`.

### Pages (`src/pages/`)
1. `LandingPage.tsx` — Editorial marketing landing page with clearly labeled sample previews, marquee, quick start, bento capabilities, clarity comparison, 6-tab showcase, security grid, role cards, FAQ, CTA, and dot-matrix `LOOP` footer signature.
2. `AuthPages.tsx` — Split Sign in / Register with inline validation, password rules, and Google Sign-In linking.
3. `DashboardPage.tsx` — Priority triage banner, worker heartbeat indicator, 5-column hairline KPI strip, 24h availability strip, latency area chart, fleet posture, service health table, recent incidents & deployments, honest `lastUpdatedAt` timestamp beside Refresh.
4. `MonitorsPages.tsx` — `MonitorsListPage` (URL-synced search/status/sort, table + mobile cards), `CreateMonitorPage` (SSRF target verification), `MonitorDetailPage` (config, windows, availability strip, latency chart, logs, incidents, deployments, edit dialog).
5. `IncidentsPages.tsx` — `IncidentsListPage` (URL-synced search/status tabs + mobile cards), `IncidentDetailPage` (timeline, acknowledge/resolve notes, correlated checks/deployments).
6. `DeploymentsPage.tsx` — History table/cards, manual deployment registration, HMAC-SHA256 webhook verification tester.
7. `NotificationsPage.tsx` — Email alert status banner, delivery log table/cards, test alert & retry actions.
8. `SettingsPage.tsx` — Account, Security (Connected Accounts + password), Appearance, Integrations (webhook secret reveal/copy/rotate), Monitoring quota.
9. `StatusPage.tsx` — Public status directory and privacy-scrubbed `PublicStatusPage`.

---

## 4. Technical Debt & Architectural Observations
- **Large page modules:** `src/pages/MonitorsPages.tsx` (`1,760` lines) bundles list, create, and detail views in one route chunk (`55 KB` raw / `11.47 KB` gzip). Splitting create/detail views into separate lazy chunks is a safe future P2 optimization.
- **No React Router:** Routing uses lightweight History API handling in `src/App.tsx`. It works cleanly with zero extra dependency weight, though list views originally lacked URL filter persistence (addressed in this pass via `parseListFilterParams` / `buildListFilterSearch`).
- **Automated DOM component testing:** Only pure Node unit/security tests exist (`node:test`). Adding optional Playwright E2E regression scripts inside CI (without duplicating unit runners) is documented as a P2 follow-up.
- **Vendor chunk size:** `vendor-charts` (`421 KB` raw / `121.90 KB` gzip) is already isolated from the initial landing chunk for non-chart routes, though Recharts is imported on `LandingPage` via `HeroPreview` and `ProductShowcase`.
