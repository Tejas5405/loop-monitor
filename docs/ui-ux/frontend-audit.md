# Project Loop — Frontend Discovery & Audit

**Date:** 2026-12-29  
**Product:** Loop — Uptime Monitoring & Deployment Intelligence Platform  
**Tagline:** *Monitor services. Detect failures. Track deployments.*

## 1. Environment & Scope Verification (Honest Discrepancies)

Before modifying code, the workspace environment was inspected directly:

| Check | Prompt Assumption | Actual Workspace Reality | Status |
|---|---|---|---|
| Canonical backend | FastAPI backend | Node.js 22 + Express (`server.ts`, `server/*.ts`) with SQLite (dev) & PostgreSQL adapter (`server/db-postgres.ts`). **No FastAPI code exists in this workspace.** | Discrepancy flagged; backend untouched |
| Git & PR #6 (`b9/worker-graceful-shutdown`) | Inspect/branch from `b9/worker-graceful-shutdown` | `.git/` directory does not exist inside this AI Studio container (repo sync is managed externally). Branch state, HEAD SHA, and PR #6 cannot be inspected or checked out here. | Unverified / unavailable |
| ECC workflows & independent subagents | Use ECC Planner/Architect/Reviewer subagents | External ECC skills and independent subagents are not installed in this environment. Equivalent structured reviews are performed manually within this session. | Disclosed honestly |
| Automated a11y/perf CLIs | axe-core, Lighthouse, Docker, psql | Not installed in container. Playwright CLI (`playwright-cli`) + headless Chromium are installed and used for live DOM/screenshot verification. | Verified via Playwright CLI |
| Security disclosure guard | Keep internal details out of `src/` | `server/security.test.ts` subtest 6 actively enforces zero internal filenames, env vars, infra names, CLI commands, or `/api/openapi.json` inside `src/`. | Enforced |

**Boundary compliance:** Zero changes are made to `server.ts`, `server/`, `migrations/`, `docker-compose.yml`, `infrastructure/`, `metadata.json`, or `firebase-applet-config.json`.

---

## 2. Frontend Inventory

**Framework:** React 19 + TypeScript + Vite + Tailwind CSS v4 (`@import "tailwindcss";` with `@custom-variant dark (&:where(.dark, .dark *));`)  
**Icons:** `lucide-react`  
**Charts:** `recharts`  
**Tests:** `node:test` + `tsx` (`src/utils/ux.test.ts`, `server/security.test.ts`, etc. — 68 passing tests across 10 suites)

### Entry & Routing
- `index.html` — Document metadata, fonts (`Plus Jakarta Sans`, `Fraunces`, `JetBrains Mono`)
- `src/index.css` — Single-source semantic CSS custom properties (`:root` / `.dark`), `@theme`, animations, scrollbars
- `src/App.tsx`, `src/main.tsx`, `src/api.ts`, `src/types.ts`, `src/utils/ux.ts`

### Shared UI Primitives (`src/components/ui/`)
`AvailabilityStrip`, `Button`, `Card`, `Checkbox`, `Dialog` (`ConfirmDialog`), `DropdownMenu`, `Feedback` (`SkeletonRows`, `DashboardSkeleton`, `DetailPageSkeleton`, `StatusPageSkeleton`, `SettingsSkeleton`, `OfflineBanner`, `EmptyState`, `ErrorPanel`), `Input`, `Layout` (`Breadcrumbs`, `PageHeader`), `LoopLogo`, `Select`, `StatusLabel`, `Table`, `Tabs`, `Toast`, `Tooltip`, `cn`, `format`, `index`.

### Layout & Feature Modules
- `src/components/WorkspaceLayout.tsx` — Collapsible desktop sidebar, mobile focus-trapped drawer, top bar with breadcrumbs, account menu, theme switch
- `src/components/OnboardingChecklist.tsx` — Backend-state-driven setup checklist
- `src/components/RouteBoundary.tsx` — Error boundary & lazy-load fallback skeletons
- `src/components/auth/` — `AuthBrandPanel.tsx`, `ConnectedAccountsCard.tsx`, `GoogleSignInButton.tsx`
- `src/components/landing/` — `LandingNavbar.tsx`, `HeroPreview.tsx`, `CapabilitiesBentoSection.tsx`, `OperationalClaritySection.tsx`, `ProductShowcase.tsx`, `SecurityAndCtaSection.tsx`, `FaqAccordion.tsx`, `sampleData.ts`

### Pages (`src/pages/`)
1. `LandingPage.tsx` — Editorial marketing hero, live interactive sample workspace, marquee ticker, 3-step quick start, bento capabilities, clarity comparison, 6-view product showcase, security grid, role cards, FAQ, bottom CTA, footer
2. `AuthPages.tsx` — Split-layout Sign in / Register with Google Sign-In linking & password strength checks
3. `DashboardPage.tsx` — Priority triage banner, worker status, 5-column hairline KPI strip, 24h availability strip, latency area chart, fleet posture composition, service health table, recent incidents & deployments
4. `MonitorsPages.tsx` — `MonitorsListPage` (search/sort/filter/table/mobile cards), `CreateMonitorPage` (SSRF target verification), `MonitorDetailPage` (config summary, uptime windows, availability strip, latency chart, check log, incidents, deployments, edit modal)
5. `IncidentsPages.tsx` — `IncidentsListPage` (status tabs + search), `IncidentDetailPage` (lifecycle timeline, acknowledge/resolve notes, correlated checks & deployments)
6. `DeploymentsPage.tsx` — History table/cards, manual registration form, GitHub Actions HMAC-SHA256 webhook verification tester
7. `NotificationsPage.tsx` — Email preview/active banner, delivery status table/cards, test alert & retry actions
8. `SettingsPage.tsx` — Tabbed Account, Security (Connected Accounts + password), Appearance, Integrations (webhook secret reveal/copy/rotate), Monitoring quota
9. `StatusPage.tsx` — `StatusDirectoryPage` & privacy-scrubbed `PublicStatusPage`

---

## 3. Baseline Strengths (Keep & Protect)
1. **Honest telemetry model:** Unrecorded buckets explicitly render `No data` rather than synthetic 100% fill; landing widgets clearly label sample data.
2. **Strong accessibility foundations:** Skip links, `aria-label` on icon buttons, keyboard-navigable `Tabs` & `FaqAccordion`, focus-trapped `Dialog` & mobile drawer, `prefers-reduced-motion` CSS rule, icon + text `StatusLabel` (never hue-only).
3. **Phase 8B security discipline:** Strict separation of public vs private data, `server/security.test.ts` subtest 6 prevents leaking internal engineering details into customer-facing UI.
4. **Dual-theme wiring:** `@custom-variant dark` sits cleanly below `@import "tailwindcss";` and recent hardcoded dark panels (`SecurityAndCtaSection.tsx`, `OperationalClaritySection.tsx`, `CapabilitiesBentoSection.tsx`) were converted to semantic CSS variables (confirmed visually in Light Mode baseline screenshots).
5. **Typography stack:** Intentional pairing of `Plus Jakarta Sans` + `Fraunces` (editorial italic) + `JetBrains Mono` (`tabular-nums`).

---

## 4. Prioritized Defects & Improvement Opportunities

| Priority | Area | Finding (File / Line) | Impact | Planned Fix |
|---|---|---|---|---|
| **High** | WCAG Contrast | `Button.tsx:25` destructive button uses `bg-[var(--status-down-solid)] text-white` (`#EF4444` in dark mode = **3.76:1**, fails AA 4.5:1) | Low contrast on destructive confirm actions in dark mode | Add AA-compliant `--btn-destructive-bg` (`#B91C1C` light / `#DC2626` dark, >= 4.83:1 with white) |
| **High** | WCAG Contrast | `Dialog.tsx:245` `ConfirmDialog` warning button uses `bg-[var(--status-degraded-solid)] text-white` (`#D97706` = **3.19:1**, `#F59E0B` = **2.15:1**) | Fails WCAG AA contrast on warning confirmations | Add AA-compliant `--btn-warning-bg` (`#B45309` light, `#D97706` w/ dark `#0F172A` text in dark = >= 5.0:1) |
| **Medium** | Layout Shift | `Feedback.tsx:69-82` `DashboardSkeleton` renders 6 separate KPI cards, whereas `DashboardPage.tsx:425` renders a unified 5-column hairline bar + 8/4 asymmetric grid | Visible layout jump on initial load | Align `DashboardSkeleton` geometry with the actual 5-column bar + 8/4 split |
| **Medium** | Token Duplication | `DashboardPage.tsx:280-285` & `MonitorsPages.tsx:1210-1215` hardcode dark/light hex colors instead of CSS custom properties | Breaks single source of truth | Use shared `CHART_THEME` CSS variable references matching `HeroPreview.tsx` & `ProductShowcase.tsx` |
| **Medium** | Typography & Orphan | `LandingPage.tsx:163` hero subtitle wraps `"pages."` onto an orphan 3rd line (confirmed in `before-landing-light-1440.png`); redundant `<em><span>` nesting at line 157 | Weakens hero typographic polish | Add `max-w-2xl [text-wrap:balance]` and flatten redundant `<em>` wrapper |
| **Medium** | Anti-Slop / Nesting | Nested bordered cards in `LandingPage.tsx:285`, `CapabilitiesBentoSection.tsx:197-215,248`, `SecurityAndCtaSection.tsx:272-285,365-396` (up to 3 border layers) | Visual clutter / generic card-box feel | Replace inner bordered card boxes with clean hairline dividers (`divide-y` / `divide-x`) and tonal shading |
| **Medium** | Brand Mark & Footer | `LoopLogo.tsx:20-24` still uses legacy `#4F46E5` indigo/sky thin stroke; `LandingPage.tsx` footer is clean but lacks signature dot-matrix band | Brand inconsistency with cobalt/obsidian tokens | Redesign `LoopLogo` as bold interlocking geometric cobalt/obsidian mark; add clean dot-matrix brand signature in footer |
| **Medium** | All-Caps Micro-Labels | `WorkspaceLayout.tsx:262`, `Table.tsx:60`, `DashboardPage.tsx:767`, `IncidentsPages.tsx:507`, `AuthPages.tsx:252` use shouting uppercase micro-labels | Reduces calm observability legibility | Convert to crisp sentence-case medium/semibold metadata |
| **Medium** | AI-Slop Decorative Icons/Chrome | `Sparkles` icon in `LandingPage.tsx:84` & `OperationalClaritySection.tsx:125`; fake macOS window dots in `HeroPreview.tsx:71-75` & `CapabilitiesBentoSection.tsx:250-254`; bordered pill badge in `HeroPreview.tsx:81` | Generic AI-generated SaaS tells | Replace `Sparkles` with `Scale`, remove fake window dots & header pill enclosures |
| **Low** | Selective Motion | No subtle interactive depth on landing hero showcase or bento cards | Static marketing presence | Add zero-dependency, `prefers-reduced-motion`-safe `TiltFrame` (hero preview, desktop fine-pointer only) & `SpotlightCard` (landing cards only; zero operational table/form clutter) |
| **Low** | Operational Polish | `DashboardPage.tsx` lacks honest "Last updated" timestamp next to auto-refresh controls; `Tabs` on `ProductShowcase.tsx` uses `pill` variant | Minor clarity & distinction polish | Show real last-refreshed time on Dashboard; use architectural `underline` tabs on `ProductShowcase` |

---

## 5. Baseline Visual Captures
Captured via `playwright-cli` against running dev server (`http://localhost:3000`, `1440×900`, Light Mode, **0 console errors, 0 warnings**):
- `.playwright-cli/before-landing-light-1440.png` — Confirms light hero grid, orphan `"pages."` line, fake window dots, and pill label in `HeroPreview`.
- `.playwright-cli/before-bento-light-1440.png` — Confirms light-mode dark-panel fix is working cleanly on `CapabilitiesBentoSection`.
- `.playwright-cli/before-clarity-light-1440.png` — Confirms light-mode trace panel fix in `OperationalClaritySection` and pill tabs in `ProductShowcase`.

---

## 6. Transformation Roadmap
1. **Stage 2:** Complete `docs/ui-ux/design-system.md` (grounded in UI/UX Pro Max principles & MIT license check).
2. **Stage 3:** Complete `docs/ui-ux/unslop-audit.md` (10-pass anti-slop evaluation, no fabricated score).
3. **Stage 4:** Update `src/index.css` tokens (single source of truth + WCAG-safe button tokens), `Button.tsx`, `Dialog.tsx`, `Table.tsx`, `LoopLogo.tsx`, `Feedback.tsx`, `chartTheme.ts`, and `MotionEffects.tsx`.
4. **Stage 5–6:** Refine `WorkspaceLayout.tsx`, `LandingPage.tsx` + landing components, `AuthPages.tsx` + `AuthBrandPanel.tsx`, `DashboardPage.tsx`, `MonitorsPages.tsx`, `IncidentsPages.tsx`, `StatusPage.tsx`, and `NotificationsPage.tsx`.
5. **Stage 7–9:** Verify across all 8 viewports (`320`, `375`, `430`, `768`, `1024`, `1280`, `1440`, `1920`), keyboard navigation, Light/Dark contrast, `prefers-reduced-motion`, unit/security tests, build, and write `docs/ui-ux/final-review.md`.
