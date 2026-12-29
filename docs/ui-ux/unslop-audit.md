# Project Loop — Unslop UI Anti-Pattern Audit

**Date:** 2026-12-29  
**Reference Criteria:** Unslop UI (`https://unslop.tools/ui`) 10-pass anti-slop review checklist  
**Score Note:** No external automated Unslop CLI/API scanner was executed; **no numerical Unslop score is fabricated**. Every finding below is verified directly against `src/` files and live browser screenshots.

---

## 1. Ten-Pass Audit Summary

| Pass | Category | Findings Found | Action |
|---|---|---|---|
| 1 | Direction & Scope | Strong editorial + observability core already exists; do not discard working architecture | Surgical refinement + targeted upgrades |
| 2 | Spacing | Generally consistent 4px/8px grid; `DashboardSkeleton` mismatched actual 5-column KPI strip | Sync skeleton geometry to eliminate CLS |
| 3 | Color | Legacy `#4F46E5` indigo stop in `LoopLogo.tsx`; dark-mode destructive & warning buttons fail AA contrast; hardcoded hexes in `DashboardPage.tsx` & `MonitorsPages.tsx` | Migrate logo to Obsidian/Cobalt; add AA button tokens; unify `chartTheme.ts` |
| 4 | Icons | `Sparkles` icon (classic AI-slop tell) used on "Honest reporting" (`LandingPage.tsx:84`) and "Honest uptime reporting" (`OperationalClaritySection.tsx:125`) | Replace `Sparkles` with `Scale` (honest measurement metaphor) |
| 5 | Copy | Clean, concrete domain copy overall; hero subtitle wraps `"pages."` orphan line; redundant `<em><span>` in hero `h1` | Apply `[text-wrap:balance]` + wider measure; flatten markup; preserve Phase 8B disclosure hygiene |
| 6 | Typography | All-caps shouting micro-labels in `WorkspaceLayout.tsx:262`, `Table.tsx:60`, `DashboardPage.tsx:767`, `IncidentsPages.tsx:507`, `AuthPages.tsx:252`, `MonitorsPages.tsx:1294` | Convert to calm sentence-case metadata with crisp tracking |
| 7 | Layout | Symmetrical 3-column card grid in `LandingPage.tsx` quick-start uses nested inner boxes; `ProductShowcase` uses pill tabs across 6 views | Flatten nested boxes with clean hairlines; switch `ProductShowcase` to architectural `underline` tabs |
| 8 | Details | Fake macOS window traffic-light dots (`HeroPreview.tsx:71-75`, `CapabilitiesBentoSection.tsx:250-254`); static bordered pill `loop-workspace · sample data` (`HeroPreview.tsx:81`); 2–3 levels of nested bordered boxes in bento/role/CTA cards | Remove fake dots & static pill; replace nested boxes with `divide-y`/`divide-x` hairlines & tonal surfaces |
| 9 | Visuals | Quiet footer lacks distinctive Loop brand signature; `AuthBrandPanel` uses nested bordered ledger | Add clean dot-matrix Loop wordmark signature in footer; streamline `AuthBrandPanel` hairline ledger |
| 10 | Motion | Existing transitions obey `<= 200ms` & `prefers-reduced-motion`; hero marquee pauses on hover/focus | Add subtle zero-dep `TiltFrame` on landing hero preview & `SpotlightCard` on landing cards only |

---

## 2. Detailed Defect Inventory

| ID | Severity | File & Line | AI-Slop / Anti-Pattern | Fix |
|---|---|---|---|---|
| U-01 | High | `src/components/ui/Button.tsx:25` | `#EF4444` dark-mode destructive fill with `#FFFFFF` text (`3.76:1`) | Use `--btn-destructive-bg` (`#B91C1C` light / `#DC2626` dark) |
| U-02 | High | `src/components/ui/Dialog.tsx:245` | Warning confirm button white text on amber (`3.19:1` / `2.15:1`) | Use `--btn-warning-bg` / `--btn-warning-fg` (`>= 5.0:1`) |
| U-03 | Medium | `src/components/ui/LoopLogo.tsx:20-24`, `index.html:15` | Indigo/violet `#4F46E5` / `#A5B4FC` gradient trap & thin stroke | Redesigned bold interlocking geometric Obsidian→Cobalt mark & synced SVG favicon (**Done**) |
| U-04 | Medium | `src/components/landing/HeroPreview.tsx:71-83` | Fake macOS traffic light dots + static bordered pill badge | Replace with crisp unboxed typography + `·` separators |
| U-05 | Medium | `src/components/landing/CapabilitiesBentoSection.tsx:197-215,248-256` | Fake traffic light dots + 3-layer nested bordered mini-cards | Clean hairline dividers & flat tonal verification surface |
| U-06 | Medium | `src/pages/LandingPage.tsx:84`, `OperationalClaritySection.tsx:125` | Generic `Sparkles` AI icon | Replace with `Scale` icon |
| U-07 | Medium | `src/pages/LandingPage.tsx:157-166` | Orphan `"pages."` line & double-nested `<em><span>` | Flatten `<em>` and balance hero subtitle |
| U-08 | Medium | `src/pages/LandingPage.tsx:285-292` | Bordered mini-box inside quick-start card | Replace with clean top-hairline metadata strip |
| U-09 | Medium | `src/components/landing/SecurityAndCtaSection.tsx:272-285,365-396` | 3-level nested card boxes in Role Card 3 & Bottom CTA | Flatten to hairline-divided structured rows |
| U-10 | Medium | `src/components/landing/ProductShowcase.tsx:68` | Rounded pill tabs for 6 workspace views | Architectural `underline` tabs with cobalt active line |
| U-11 | Medium | `src/components/ui/Table.tsx:60`, `WorkspaceLayout.tsx:262`, `DashboardPage.tsx:767`, `IncidentsPages.tsx:507`, `AuthPages.tsx:252` | Uppercase shouting micro-labels & table headers | Sentence-case `font-medium` labels |
| U-12 | Medium | `src/pages/DashboardPage.tsx:280-285`, `src/pages/MonitorsPages.tsx:1210-1215` | Hardcoded duplicated Recharts hex colors | Shared CSS-variable `CHART_THEME` (`chartTheme.ts`) |
| U-13 | Medium | `src/components/ui/Feedback.tsx:69-82` | `DashboardSkeleton` renders 6 cards vs real 5-col bar + 8/4 grid | Match live layout geometry exactly |
| U-14 | Low | `src/pages/LandingPage.tsx:338-454` | Plain footer lacking cohesive brand signature | Add restrained dot-matrix `LOOP` SVG signature & clean link grid |
| U-15 | Low | `src/pages/DashboardPage.tsx:302-322` | No honest "Updated" timestamp for live 15s polling | Show real `lastUpdatedAt` timestamp beside Refresh button |

---

## 3. Justified Retentions (Why We Kept These)
- **Live worker ping dot (`DashboardPage.tsx:372-377`):** Retained strictly because it represents a real live background monitoring heartbeat (`data.worker?.running`), never used as static decoration.
- **Warm-alabaster / deep-slate palette & `Fraunces` italic accent:** Intentional, distinctive brand pairing differentiating Loop from generic blue/white or neon SaaS templates.
- **Continuous capability marquee (`LandingPage.tsx:205-240`):** Smooth CSS-only compositor animation that pauses on hover/focus and stops completely under `prefers-reduced-motion`.
- **Single-column public status layout (`StatusPage.tsx`):** High-trust clarity matching industry expectations for customer-facing incident communication.
- **Tabular monospace numerals (`JetBrains Mono tabular-nums`):** Essential for vertically aligned latency, uptime percentages, and timestamps.
