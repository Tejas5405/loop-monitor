# Performance & Bundle Documentation

**Application:** Loop (`loop-monitor`)  
**Build Tool:** Vite 8.4.6 (Rolldown)  
**Last Verified:** December 25, 2026 (Phase 6 & Phase 7)

## Bundle Size Comparison (Production `vite build`)

### Baseline (Before Phase 6 Code Splitting)

| File | Raw | Gzip | Brotli |
| --- | ---: | ---: | ---: |
| `dist/assets/index-PneZqBEg.js` (monolithic) | `1,239,856 B` (`1,210.8 KB`) | `325,362 B` (`317.7 KB`) | `259,942 B` (`253.8 KB`) |
| `dist/assets/index-Bj3mB52U.css` | `49,319 B` | `9,578 B` | `8,142 B` |
| `dist/index.html` | `2,637 B` | `1,095 B` | `823 B` |

**Baseline Dependency Breakdown (via esbuild metafile on `src/main.tsx`):**
- `node_modules/recharts` — `1,623.9 KB` (`32.6%` of input source bytes)
- `node_modules/lucide-react` — `1,418.9 KB` (`28.5%`, tree-shaken in production)
- `node_modules/react-dom` — `620.3 KB` (`12.5%`)
- `src/` — `438.3 KB` (`8.8%`)
- Transitive chart libs (`es-toolkit`, `@reduxjs/toolkit`, `immer`, `d3-*`, `react-redux`) — `~600+ KB`

### After Phase 6 (Route-Level Code Splitting + Vendor Chunks)

| Chunk | Raw | Gzip | Brotli | Loaded When |
| --- | ---: | ---: | ---: | --- |
| `dist/assets/index-CdATS1Jf.js` (app shell) | `100,636 B` | `24,268 B` | `20,574 B` | Always |
| `dist/assets/vendor-react-CcalKFEk.js` | `424,617 B` | `128,032 B` | `104,138 B` | Always (cached separately) |
| `dist/assets/vendor-charts-Ca0vSwlA.js` | `426,067 B` | `119,278 B` | `100,193 B` | Only `/`, `/dashboard`, `/monitors/:id` |
| `dist/assets/LandingPage-B-qiod3W.js` | `91,782 B` | `19,038 B` | `14,898 B` | `/` |
| `dist/assets/MonitorsPages-D_fL5ta2.js` | `56,454 B` | `11,612 B` | `9,659 B` | `/monitors*` |
| `dist/assets/DashboardPage-9Hllt19s.js` | `35,922 B` | `8,351 B` | `7,210 B` | `/dashboard` |
| `dist/assets/SettingsPage-Bg5ACWoi.js` | `25,749 B` | `6,029 B` | `5,018 B` | `/settings` |
| `dist/assets/IncidentsPages-5HtsxNxz.js` | `21,692 B` | `4,669 B` | `3,993 B` | `/incidents*` |
| `dist/assets/AuthPages-gYw-xqGJ.js` | `19,841 B` | `4,887 B` | `4,090 B` | `/login`, `/register` |
| `dist/assets/DeploymentsPage-BJ-9QLQD.js` | `18,213 B` | `4,527 B` | `3,859 B` | `/deployments` |
| `dist/assets/StatusPage-Cn8Mtay3.js` | `16,612 B` | `3,514 B` | `2,961 B` | `/status*` |
| `dist/assets/NotificationsPage-HnkkX9qJ.js` | `11,012 B` | `2,803 B` | `2,430 B` | `/notifications` |
| `dist/assets/GoogleSignInButton-N1b5NOTo.js` | `5,563 B` | `2,183 B` | `1,893 B` | Auth / Security tab |
| `dist/assets/index-wqz6t2Yp.css` | `49,738 B` | `9,688 B` | `8,232 B` | Always |

- Total JS across all chunks is `1,257,455 B` raw (`341,463 B` gzip, `282,973 B` brotli) — a slight total overhead from chunk wrappers in exchange for **dramatically smaller initial route payloads** (the app shell dropped from `1,239.9 KB` to `100.6 KB` raw, and routes without charts avoid the `426.1 KB` `vendor-charts` chunk completely).
- Eliminated the Vite 8 `configLoader: 'native'` `__dirname` warning in `vite.config.ts` using `import.meta.dirname`.

## Optimizations Applied

- **Route-level `React.lazy` + `Suspense`:** All public and protected routes load on demand with `RouteFallback` (reduced-motion-safe skeletons) and `RouteErrorBoundary` (safe recovery UI on chunk load failure).
- **Font trimming:** Removed the unused italic axis from `DM Sans` in `index.html` while keeping `Plus Jakarta Sans`, `DM Sans`, and `JetBrains Mono` with `display=swap`.
- **Rendering memoization (targeted only):**
  - `AvailabilityStrip`: memoized tooltip strings and interval counts via `useMemo` + shared `Intl.DateTimeFormat`.
  - `DashboardPage` & `MonitorDetailPage`: memoized Recharts latency arrays and `sr-only` summaries with `useMemo` + shared `Intl.DateTimeFormat` so unrelated dialog/focus updates do not recompute series data.
- **Asset hygiene:** Confirmed zero unused raster assets in `public/` or `src/assets/`. The Loop logo is inline SVG.

## Core Web Vitals (Local Laboratory Measurement Only)

A zero-dependency native `PerformanceObserver` (`src/utils/vitals.ts`) captures local laboratory metrics in `window.__loopWebVitals` with **zero external telemetry or PII**.

| Metric | Target (p75 field) | Measured on `/` (Local Dev Server, Headless Chromium) | Notes |
| --- | --- | --- | --- |
| LCP | `≤ 2,500 ms` | `2,064 ms` | Single local lab run |
| CLS | `≤ 0.1` | `0.0004` | Single local lab run |
| INP | `≤ 200 ms` | `464 ms` | Max raw `event` duration observed during dev Vite transform + Tab/Enter |

> **Important:** These numbers are **single local laboratory readings from the dev server**, not Lighthouse scores and not real-user field Core Web Vitals (CrUX / p75). Lighthouse CLI is not installed in this container. Run Lighthouse against `npm run preview` (production `dist/`) or collect anonymized RUM metrics in production before asserting production Web Vitals compliance.
