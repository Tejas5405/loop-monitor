# Responsive Testing Matrix

**Application:** Loop (`loop-monitor`)  
**Browser:** Headless Chromium via Playwright CLI (`playwright-cli`)  
**Last Verified:** December 25, 2026 (Phase 6 & Phase 7)

## Viewport Coverage (Horizontal Overflow Check)

Values report `Math.max(0, document.documentElement.scrollWidth - window.innerWidth)` in CSS pixels.

| Viewport | Device Class | `/` Landing Page | `/dashboard` (Authenticated) | `/login` | `/notifications` |
| --- | --- | ---: | ---: | ---: | ---: |
| `320 × 640` | Small mobile | `0px` (PASS) | `0px` (PASS) | `0px` (PASS) | — |
| `360 × 800` | Android compact | `0px` (PASS) | `0px` (PASS) | — | — |
| `390 × 844` | Modern mobile | `0px` (PASS) | `0px` (PASS) | — | `0px` (PASS, toast verified) |
| `430 × 932` | Large mobile | `0px` (PASS) | `0px` (PASS) | — | — |
| `768 × 1024` | Tablet portrait | `0px` (PASS) | `0px` (PASS) | — | — |
| `1024 × 768` | Tablet landscape | `0px` (PASS) | `0px` (PASS) | — | — |
| `1280 × 800` | Laptop | `0px` (PASS) | `0px` (PASS) | — | — |
| `1440 × 900` | Desktop | `0px` (PASS) | `0px` (PASS) | `0px` (PASS) | `0px` (PASS) |
| `1920 × 1080` | Wide desktop | `0px` (PASS) | `0px` (PASS) | — | — |

## Navigation & Adaptive Layout Checks

- **Landing navbar (`LandingNavbar.tsx`):** Switches cleanly to mobile hamburger drawer below `lg` (`1024px`). Verified `aria-expanded` toggles and `Escape` closes the drawer at `390×844`.
- **Workspace shell (`WorkspaceLayout.tsx`):** Collapsible sidebar on desktop (`lg+`), modal mobile drawer below `lg` with backdrop dismiss, `Escape` close, focus restoration, and verified `Tab`/`Shift+Tab` focus trap.
- **Toast positioning (`Toast.tsx`):** Full-width bottom inset (`left-3 right-3`) on mobile viewports (`390×844`) with zero clipping; bottom-right floating stack (`sm:left-auto sm:right-4`) on tablet/desktop.
- **Tables & data lists:** Monitors, incidents, deployments, and notifications adapt to stacked card layouts on smaller viewports without hiding core status or action controls.
- **Overflow guard:** Added `overflow-x-clip` to top-level wrappers on `LandingPage`, `StatusDirectoryPage`, `PublicStatusPage`, and `WorkspaceLayout` while keeping sticky headers functional.

## Known Limitations

- Verified on headless Chromium only; Safari/iOS WebKit, Firefox, and physical touch hardware were **not** tested in this environment.
- Viewports marked `—` on `/login` and `/notifications` were not individually re-measured in Phase 7 beyond the primary desktop/mobile checks above.
