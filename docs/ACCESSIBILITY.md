# Accessibility Documentation (WCAG 2.2 AA)

**Application:** Loop (`loop-monitor`)  
**Target Standard:** WCAG 2.2 Level AA  
**Last Verified:** December 25, 2026 (Phase 6 & Phase 7)

## Methodology

Accessibility verification combined three complementary checks:

1. **Mathematical & computed contrast checks:** Token-level luminance calculations in Node.js plus live DOM `getComputedStyle` verification in headless Chromium across both light and dark themes.
2. **Manual keyboard & interaction testing:** Automated Playwright keyboard flows validating `Tab` order, `Shift+Tab`, `Enter`/`Space`, `ArrowLeft`/`ArrowRight`, `Home`/`End`, `Escape`, focus trapping, and focus restoration.
3. **Semantic & ARIA inspection:** Verifying landmarks (`header`, `nav`, `main#main-content`, `footer`), heading hierarchy (`h1` count = 1), form labels (`aria-invalid`, `aria-describedby`, `role="alert"`), `role="status"` / `role="alertdialog"`, chart summaries, and `prefers-reduced-motion` handling.

> **Note:** `axe-core` is **not** installed as a dependency in `package.json`, so automated `axe-core` rule execution was **not** run inside this workspace. All checks above represent direct DOM, computed-style, and keyboard testing performed in headless Chromium.

## Improvements Implemented (Phase 6)

- **Skip-to-content navigation (WCAG 2.4.1):** Added `.skip-link` and `id="main-content" tabIndex={-1}` across `WorkspaceLayout`, `LandingPage`, `StatusDirectoryPage`, `PublicStatusPage`, and `AuthPage`. Verified `Tab` → `Enter` moves focus directly to `#main-content`.
- **Mobile drawer focus trap (WCAG 2.1.2 / 2.4.3):** Added `Tab`/`Shift+Tab` focus wrapping inside `WorkspaceLayout`'s mobile navigation drawer alongside `Escape` close and focus restoration to the hamburger trigger. Verified across 15 consecutive `Tab` presses inside Chromium at `390×844`.
- **Color contrast fixes (WCAG 1.4.3 / 1.4.11):**
  - Dark `--brand-primary`: raised from `#3B82F6` (`3.98:1` on `#1E293B` — **FAIL**) to `#60A5FA` (`5.75:1` on `#1E293B`, `6.98:1` on `#111827`, `7.41:1` on `#0B1120` — **PASS**).
  - Dark `--brand-hover`: raised to `#93C5FD` (`9.84:1` on `#111827`).
  - Light `--border-strong`: adjusted from `#94A3B8` (`2.56:1` on `#FFFFFF` — **FAIL** for 3:1 UI borders) to `#64748B` (`4.76:1` on `#FFFFFF`, `4.34:1` on `#F1F5F9` — **PASS**).
  - Dark `--border-strong`: adjusted from `#475569` (`2.34:1` on `#111827` — **FAIL**) to `#64748B` (`3.73:1` on `#111827`, `3.96:1` on `#0B1120` — **PASS**).
- **Tabpanel focus indicator:** Replaced `focus:outline-none` on `TabsContent` with `focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]`.
- **Accessible chart & timeline alternatives:**
  - `AvailabilityStrip` computes an accurate `aria-label` summarizing operational, degraded, down, and no-data interval counts.
  - Added `role="img"`, descriptive `aria-label`, and concise `sr-only` min/max/sample-count summaries to the `LandingPage`, `DashboardPage`, and `MonitorDetailPage` latency charts.
- **Reduced motion:** Global `@media (prefers-reduced-motion: reduce)` rule neutralizes animations (`loop-fade-in`, `loop-scale-in`, `loop-toast-in`, `loop-slide-in-left`) and smooth scrolling; skeletons apply `motion-reduce:animate-none`.

## Verified Contrast Samples (Live Chromium DOM)

| Element | Light Theme Ratio | Dark Theme Ratio | AA Status |
| --- | ---: | ---: | --- |
| `h1` heading | `17.06:1` | `17.19:1` | PASS (≥ 3:1 large / ≥ 4.5:1 normal) |
| `h2` heading | `17.06:1` | `17.19:1` | PASS |
| Brand eyebrow (`main p`) | `4.94:1` | `7.41:1` | PASS (≥ 4.5:1) |
| Header nav link (`nav a`) | `9.90:1` | `12.68:1` | PASS |
| Footer link (`footer a`) | `7.24:1` | `7.34:1` | PASS |
| Brand header button | `17.06:1` | `17.19:1` | PASS |

## Keyboard Verification Summary

| Control | Test Performed | Result |
| --- | --- | --- |
| Skip link | `Tab` → `Enter` on `/` | PASS (`#main-content` focused) |
| Showcase `Tabs` | `ArrowRight` / `Home` | PASS (switches to `Monitor management`) |
| FAQ Accordion | `Enter` on collapsed question | PASS (`aria-expanded`: `false` → `true`) |
| Landing mobile menu | Open + `Escape` at `390×844` | PASS (`aria-expanded="true"`, closes cleanly) |
| Workspace mobile drawer | Open + 15× `Tab` + `Escape` at `390×844` | PASS (focus stayed inside dialog, restored on close) |
| `ConfirmDialog` | Tab trap + `Escape` on Delete Monitor | PASS (focus stayed inside, restored to trigger button) |
| `Tooltip` | Keyboard focus + `Escape` | PASS (opens and dismisses cleanly) |

## Known Limitations

- Full screen-reader testing (VoiceOver, NVDA, JAWS) has **not** been executed in this container environment.
- `axe-core` automated rule scanning is not installed; consider adding `@axe-core/playwright` in CI for ongoing regression checks.
- Recharts tooltips remain pointer-triggered; `sr-only` summaries provide min/max/interval context to assistive technology users instead of interactive keyboard traversal of SVG points.
