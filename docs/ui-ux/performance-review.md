# Project Loop — Frontend Performance Review

**Date:** 2026-12-29  
**Measurement Method:** Production Vite build output (`npm run build`), static source inspection, and native `PerformanceObserver` instrumentation (`src/utils/vitals.ts`).  
**Tooling Note:** Lighthouse CLI and real-user CrUX/field telemetry are **UNVERIFIED** (not available in this container).

---

## 1. Production Bundle Measurements (`dist/`)

Measured directly from the final Vite 8.4.6 production build (`npm run build`, **`805ms`**):

| Asset | Raw Size | Gzip Size | Role / Loading Strategy |
|---|---:|---:|---|
| `index.html` | `2.90 kB` | `1.17 kB` | Entry document + inline theme script + Obsidian/Cobalt SVG favicon |
| `index-D1KvhIt1.css` | `63.19 kB` | `11.88 kB` | Tailwind v4 compiled utility + semantic token CSS |
| `index-BP45ZCHZ.js` | `109.17 kB` | `26.14 kB` | App shell, router, API client, shared UI primitives |
| `LandingPage-CSsq7Wyi.js` | `123.94 kB` | `22.08 kB` | Lazy route chunk (marketing + interactive preview) |
| `MonitorsPages-CgYivrHi.js` | `56.89 kB` | `11.71 kB` | Lazy route chunk (list + create + detail combined) |
| `DashboardPage-Bbw2sXhB.js` | `44.74 kB` | `8.95 kB` | Lazy route chunk |
| `SettingsPage-CJ9wAWO-.js` | `25.53 kB` | `5.99 kB` | Lazy route chunk |
| `IncidentsPages-CstXAh1s.js` | `22.16 kB` | `4.82 kB` | Lazy route chunk |
| `AuthPages-topfQXhY.js` | `20.66 kB` | `4.93 kB` | Lazy route chunk |
| `DeploymentsPage-BRFUyt7-.js` | `18.04 kB` | `4.47 kB` | Lazy route chunk |
| `StatusPage-LsWFGN7s.js` | `16.44 kB` | `3.44 kB` | Lazy route chunk |
| `NotificationsPage-2i52UDea.js` | `10.97 kB` | `2.75 kB` | Lazy route chunk |
| `GoogleSignInButton-7s580g1-.js` | `7.81 kB` | `2.79 kB` | Lazy GIS button chunk |
| `chartTheme-BPczmJ--.js` | `0.72 kB` | `0.33 kB` | Shared CSS-variable Recharts theme |
| `vendor-react-CcalKFEk.js` | `424.61 kB` | `129.14 kB` | Shared React 19 + DOM vendor chunk |
| `vendor-charts-C52OHDFU.js` | `430.45 kB` | `121.90 kB` | Isolated Recharts vendor chunk |

**Initial route note:** Authenticated views lazy-load only their own chunk alongside `index`, `vendor-react`, and (where charts render) `vendor-charts`.

---

## 2. Practical Performance Budgets (Baseline-Informed)

| Budget Metric | Target | Current Status |
|---|---|---|
| Entry CSS (gzip) | `<= 20 kB` | `11.88 kB` (**PASS**) |
| App shell JS (gzip) | `<= 40 kB` | `26.14 kB` (**PASS**) |
| Individual authenticated page chunk (gzip) | `<= 20 kB` | Largest is `MonitorsPages` at `11.71 kB` (**PASS**) |
| External motion library weight | `0 kB` | `0 kB` (zero-dependency `MotionEffects.tsx`, **PASS**) |
| Vendor chart bundle isolation | Separate chunk | `vendor-charts` split cleanly (**PASS**) |

---

## 3. Core Web Vitals & Runtime Optimizations

- **Code Splitting:** Every page in `src/App.tsx` uses `React.lazy` + `Suspense` with geometry-matched skeletons (`DashboardSkeleton`, `DetailPageSkeleton`, `StatusPageSkeleton`, `SettingsSkeleton`).
- **CLS Mitigation:** `DashboardSkeleton` was updated to match `DashboardPage`'s exact 5-column KPI strip + 8/4 asymmetric grid, eliminating the prior 6-card layout jump on load.
- **LCP & Font Loading:** `index.html` uses `<link rel="preconnect">` for `fonts.googleapis.com` and `fonts.gstatic.com`, with `display=swap` on `Plus Jakarta Sans`, `Fraunces`, and `JetBrains Mono`. All landing hero text and `HeroPreview` are immediately visible (zero scroll-reveal opacity blocking).
- **INP & Motion Performance:** `TiltFrame` and `SpotlightCard` animate strictly compositor-safe properties (`transform`, `opacity`), skip attachment on touch/reduced-motion devices, and avoid layout thrashing. Routine transitions settle within `140–200ms`.
- **Chart Reuse & Theme Lookups:** `CHART_THEME` (`chartTheme.ts`) centralizes CSS custom property references with zero duplicated inline theme objects.
- **Local CWV Instrumentation:** `src/utils/vitals.ts` observes `largest-contentful-paint`, `layout-shift`, and `event` duration locally into `window.__loopWebVitals` with zero network overhead.

---

## 4. Opportunities & Unverified Metrics
- **P2 — Split `MonitorsPages.tsx`:** Separating `MonitorsListPage`, `CreateMonitorPage`, and `MonitorDetailPage` reduces parse cost for users visiting only the monitor list.
- **P2 — Recharts on Landing:** `LandingPage` loads `vendor-charts` (`121.9 KB` gzip) for `HeroPreview` and `ProductShowcase`. Rendering a lightweight SVG sparkline on the landing preview and deferring Recharts to workspace routes would materially reduce first-load JS on marketing visits.
- **P3 — Self-hosted / Subsetted Fonts:** Self-hosting `.woff2` subsets removes external Google Fonts round-trips and simplifies strict CSP rules.
- **UNVERIFIED:** Lighthouse Performance score, mobile 4G throttled LCP/INP/CLS traces, and real-user field CWV metrics.
