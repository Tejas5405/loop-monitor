# Project Loop — Design System Specification

**Methodology Reference:** UI/UX Pro Max (`nextlevelbuilder/ui-ux-pro-max-skill`, **MIT License**) adapted specifically for Project Loop without installing global external skills.  
**Product Category:** Developer Tool / B2B SaaS / Uptime Monitoring & Deployment Intelligence Platform  
**Tagline:** *Monitor services. Detect failures. Track deployments.*

---

## 1. Visual Direction & Personality

**Concept:** *Architectural Observability Instrument* — calm, crisp, high-trust telemetry rather than neon cyberpunk or generic rounded purple SaaS cards.

- **Light Mode (default):** Warm-alabaster architectural canvas (`#F8F8F7`) with crisp white porcelain surfaces (`#FFFFFF`), ink obsidian actions (`#0F172A`), and precision cobalt telemetry signal (`#2563EB`).
- **Dark Mode:** Deep observability slate (`#0B0E14`, never harsh `#000000`) with elevated slate panels (`#111622`), hairline borders (`#222938`), crisp slate typography (`#F8FAFC`), and luminous cobalt signal (`#60A5FA`).
- **60–30–10 Color Discipline:**
  - **60%** Dominant neutral canvas (`--surface-canvas`)
  - **30%** Structural surfaces, hairline borders, and quiet text (`--surface-elevated`, `--surface-subtle`, `--border-subtle`)
  - **10%** High-intent obsidian CTA (`--brand-solid`) and cobalt telemetry accent (`--accent-signal`)
- **Brand Mark (`LoopLogo`):** Redesigned geometric interlocking continuous-loop mark rendered with Ink Obsidian → Cobalt Signal (`#0F172A → #2563EB` light; `#F8FAFC → #60A5FA` dark), eliminating the legacy indigo `#4F46E5` stop.

---

## 2. Color Tokens & WCAG 2.2 AA Contrast Verification

All tokens live strictly in `src/index.css` under `:root` and `.dark` (single source of truth).

### Surface & Border Hierarchy
| Token | Light | Dark | Role |
|---|---|---|---|
| `--surface-canvas` | `#F8F8F7` | `#0B0E14` | Primary page canvas |
| `--surface-elevated` | `#FFFFFF` | `#111622` | Cards, dialogs, sidebar, tables |
| `--surface-subtle` | `#F2F2F0` | `#171D2B` | Inset tonal rows, tab tracks, hover fills |
| `--surface-input` | `#FFFFFF` | `#141925` | Form controls |
| `--surface-inverse` | `#0F172A` | `#F8FAFC` | Tooltips, skip link |
| `--border-subtle` | `#E6E7EB` | `#222938` | Hairline dividers & card borders |
| `--border-default` | `#D5D7DE` | `#313B4F` | Input borders, interactive controls |
| `--border-strong` | `#64748B` | `#64748B` | Focus/hover emphasis |

### Typography Contrast Ratios (Calculated against Canvas / Elevated)
| Token | Light | Ratio vs `#FFFFFF` / `#F8F8F7` | Dark | Ratio vs `#111622` / `#0B0E14` |
|---|---|---|---|---|
| `--text-primary` | `#0F172A` | `17.8:1` / `16.8:1` (AAA) | `#F8FAFC` | `17.1:1` / `18.3:1` (AAA) |
| `--text-secondary` | `#334155` | `10.3:1` / `9.7:1` (AAA) | `#CBD5E1` | `12.1:1` / `12.9:1` (AAA) |
| `--text-muted` | `#526075` | `6.4:1` / `6.0:1` (AA+) | `#94A3B8` | `6.9:1` / `7.4:1` (AA+) |

### Semantic Actions & Telemetry States (Always paired with Icon + Text)
| Role | Light Token | Light Contrast | Dark Token | Dark Contrast |
|---|---|---|---|---|
| Primary CTA (`--brand-solid` / fg) | `#0F172A` / `#FFFFFF` | `17.8:1` (AAA) | `#F8FAFC` / `#0F172A` | `17.8:1` (AAA) |
| Accent Signal (`--accent-signal`) | `#2563EB` | `5.17:1` on `#FFFFFF` (AA) | `#60A5FA` | `6.8:1` on `#111622` (AA+) |
| Destructive Button (`--btn-destructive-bg` / fg) | `#B91C1C` / `#FFFFFF` | `6.47:1` (AA+) | `#DC2626` / `#FFFFFF` | `4.83:1` (AA) |
| Warning Button (`--btn-warning-bg` / fg) | `#B45309` / `#FFFFFF` | `5.02:1` (AA) | `#F59E0B` / `#0F172A` | `8.72:1` (AAA) |
| Status Up (`--status-up`) | `#047857` | `5.48:1` on `#FFFFFF` (AA) | `#34D399` | `8.8:1` on `#111622` (AAA) |
| Status Degraded (`--status-degraded`) | `#B45309` | `5.02:1` on `#FFFFFF` (AA) | `#FBBF24` | `10.4:1` on `#111622` (AAA) |
| Status Down (`--status-down`) | `#B91C1C` | `6.47:1` on `#FFFFFF` (AA) | `#F87171` | `6.5:1` on `#111622` (AA+) |

> **Rule:** Never convey status by color alone. Every service/incident/deployment state uses `StatusLabel` (icon + explicit label) or explicit legend text on `AvailabilityStrip`.

---

## 3. Typography & Tabular Numerals (2+1 Rule)

- **Display & UI Sans:** `Plus Jakarta Sans` (Weights: 400, 500, 600, 700)
- **Editorial Accent (Landing Headings Only):** `Fraunces` Italic (Weight: 400, tight `-0.02em` tracking)
- **Telemetry / Code / Metrics:** `JetBrains Mono` with `font-variant-numeric: tabular-nums`

| Scale | Size / Line-Height | Usage |
|---|---|---|
| Hero Display | `clamp(2.35rem, 4.6vw, 3.85rem)` / `1.08` | Landing hero headline (`text-wrap: balance`) |
| Section Display | `clamp(1.875rem, 3vw, 2.25rem)` / `1.15` | Landing section headings |
| Page Title | `1.5rem` (`24px`) / `1.25` | Authenticated workspace `PageHeader` `h1` |
| Card Title | `1rem` (`16px`) / `1.5` | Section/card titles (`font-semibold`) |
| Body Prose | `0.875rem–1rem` / `1.55–1.65` | Descriptions, max measure `65ch–70ch` |
| Micro / Metadata | `0.75rem` (`12px`) | Table headers (sentence-case, **no shouting all-caps**), timestamps, inline separators (`·`) |

Dark-mode optical compensation: `letter-spacing: 0.006em` on `.dark body`.

---

## 4. Spacing, Layout & Surface Depth

- **4px/8px Grid:** `--space-1` (`4px`) through `--space-12` (`48px`).
- **Workspace Shell:** Collapsible sidebar (`248px` expanded / `68px` collapsed) + sticky single-row top bar (`60px`, <= 15% mobile height) + centered max-`1280px` fluid content frame.
- **Single-Elevation Rule:** Maximum 1 bordered card layer per viewport group. Inner regions separate with `divide-y` / `divide-x` hairlines or subtle `--surface-subtle` fills — **never cards inside bordered cards inside cards**.
- **Radius Scale:** `--radius-sm` (`6px`), `--radius-md` (`8px`), `--radius-lg` (`12px`), `--radius-xl` (`16px`).
- **Responsive Breakpoints Verified:** `320px`, `375px`, `430px`, `768px`, `1024px`, `1280px`, `1440px`, `1920px`. Tables automatically switch to stacked accessible mobile cards below `md` (`768px`).

---

## 5. Component Specifications

- **Top Bar Contract (Marketing):** 3 clean zones separated by `gap-8`: Single-line `LoopLogo` + `Loop` wordmark | 5 single-line text nav links | Theme switch + Sign in + 1 primary CTA.
- **Buttons:** Min height `40px` (`md`), `44px` (`lg`), `36px` (`sm`), icon buttons `40×40px` (`whitespace-nowrap shrink-0`). All variants AA-compliant in both themes.
- **Tables:** Sentence-case `font-medium` column headers, right-aligned monospace numeric columns (`tabular-nums`), subtle row hover, compact comfortable row height (`44px–52px`).
- **Tabs:**
  - `underline` (default & `ProductShowcase`): Cobalt bottom active rule, clean architectural line.
  - `pill` (segmented time-window controls only, e.g. `24h | 7d | 30d`).
- **Forms & Dialogs:** Native `<label>`, `aria-invalid`, `aria-describedby`, inline field error messages, Escape & focus-trap restoration in `Dialog` and mobile drawer.
- **Empty / Loading / Error States:** Geometry-matched skeletons (`DashboardSkeleton` synced to 5-column KPI strip + 8/4 split), actionable `EmptyState`, classified retryable `ErrorPanel`.

---

## 6. Charting Guidelines (`Recharts`)

- **Single source of truth:** All charts reference CSS custom properties (`var(--chart-grid)`, `var(--chart-tick)`, `var(--chart-secondary)`, `var(--chart-tooltip-bg)`, `var(--chart-tooltip-border)`, `var(--chart-tooltip-text)`) via `src/components/ui/chartTheme.ts` — **zero duplicated hardcoded hexes in pages**.
- **Accessibility:** Every chart wrapper includes `role="img"`, descriptive `aria-label`, and an `.sr-only` range summary.
- **Honest gaps:** `AvailabilityStrip` clearly labels unrecorded buckets as `No data` (`--status-muted-solid`) with explicit legend text.

---

## 7. Selective Visual Effects & Motion Budget

**Library Selection Evaluation:**
- `DavidHDev/react-bits` (**MIT + Commons Clause v1.0**): Permitted in end-user apps, restricted from resale as component kits, and often pulls `framer-motion`/`gsap`/`ogl`.
- `gfazioli/react-tilt`: Extra dependency with potential React 19 peer noise.
- **Decision:** Build clean, **zero-dependency, MIT-native React 19** primitives in `src/components/ui/MotionEffects.tsx`:
  - `TiltFrame`: Subtle `<= 2.5deg` 3D perspective tilt on fine-pointer desktops only, **strictly on the landing `HeroPreview`**. Automatically disabled on touch devices and `prefers-reduced-motion: reduce`.
  - `SpotlightCard`: Subtle radial cobalt hairline light sheen on hover (`opacity`/`transform` only), **strictly on non-operational landing capability cards**.
- **Strict Motion Rules:**
  - Routine micro-interactions settle within `140–200ms` using `cubic-bezier(0.16, 1, 0.3, 1)`.
  - Compositor-only properties (`transform`, `opacity`).
  - Zero arrival blocking: all content is visible immediately in the DOM without waiting for scroll reveals.
  - Zero motion/tilt on operational tables, forms, modals, alerts, or sidebar navigation.
  - Full compliance with `@media (prefers-reduced-motion: reduce)`.
