# Project Loop — Frontend Security & CSP Review

**Date:** 2026-12-29  
**Scope:** Client-side code (`src/`), `index.html`, production dependencies (`package.json`), and read-only review of `nginx/default.conf`.  
**Boundary Compliance:** Production Nginx config, backend routes, Dockerfiles, and infrastructure files were **not** modified.

---

## 1. Static Frontend Security Scan (`src/`)

| Check | Result | Evidence |
|---|---|---|
| Dangerous HTML / DOM sinks (`dangerouslySetInnerHTML`, `innerHTML`, `outerHTML`, `document.write`) | **PASS** (0 matches) | Static grep across `src/` |
| Dynamic code execution (`eval(`, `new Function`) | **PASS** (0 matches) | Static grep across `src/` |
| Unsafe navigation / popups (`window.open`, `javascript:` URIs) | **PASS** (0 matches) | Static grep across `src/` |
| Debug output (`console.log`) | **PASS** (0 matches) | Static grep across `src/` |
| Customer-facing disclosure guard (no internal paths, env vars, infra names, CLI commands) | **PASS** | `server/security.test.ts` subtest 6 |
| Auth token storage | **PASS** | Bearer token stored strictly in JS memory (`src/api.ts`), never `localStorage`/`sessionStorage` |
| `localStorage` usage audit | **PASS** | Non-sensitive UI prefs only: `loop_sidebar_collapsed`, `loop_onboarding_dismissed_<userId>`, `loop_theme` / `pulse_theme` |
| URL query parameter filtering (`parseListFilterParams`) | **PASS** | Explicit status/sort allow-lists + 120-char cap on `q`; zero raw HTML rendering |
| Production error handling | **PASS** | `classifyApiError` strips HTML pages & multiline stack traces before surfacing user messages (`src/utils/ux.ts`) |
| Public status pages | **PASS** | Displays scrubbed public state only; zero private target URLs, emails, headers, or internal IPs |

---

## 2. Dependency & Supply-Chain Audit

- Command: `npm audit --omit=dev --audit-level=moderate`
- Result: **`found 0 vulnerabilities`** (**PASS**).
- Zero new npm packages were added during the UI/UX transformation.

---

## 3. Read-Only Review of `nginx/default.conf` & CSP Recommendation

### Currently Configured Headers (`nginx/default.conf`)
- `server_tokens off;`
- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy: geolocation=(), microphone=(), camera=()`
- `/metrics` explicitly returns `404`.
- `client_max_body_size 2m;`

### Gaps Observed (Not Modified in This Task)
- No `Content-Security-Policy` header is currently set.
- No `X-Frame-Options` / `frame-ancestors` directive is currently set.
- `index.html` currently contains:
  1. An **inline `<script>`** (lines 22–33) hydrating dark mode from `localStorage.getItem('loop_theme')`.
  2. External font requests to `https://fonts.googleapis.com` and `https://fonts.gstatic.com`.
  3. An inline `data:image/svg+xml` favicon.
  4. Optional Google Sign-In script/origin (`https://accounts.google.com`) when configured.

### Recommended Compatible CSP (Test in `Report-Only` First!)
Before enforcing, move the inline theme hydration script into a static asset (or compute its exact SHA-256 hash) and verify Google Sign-In behavior on staging:

```nginx
add_header Content-Security-Policy-Report-Only "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; script-src 'self' https://accounts.google.com 'sha256-<THEME_SCRIPT_HASH>'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://accounts.google.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: https:; connect-src 'self' https://accounts.google.com; frame-src https://accounts.google.com;" always;
add_header X-Frame-Options "DENY" always;
```

*Notes:*
- `'unsafe-inline'` in `style-src` accounts for dynamic inline styles emitted by Recharts tooltips/sizing and CSS variable transitions; test removing it only after chart verification.
- Replace `'sha256-<THEME_SCRIPT_HASH>'` with the exact hash of the theme script or move the script to an external file served from `'self'`.
- Always test inside AI Studio preview / staging carefully before setting `frame-ancestors 'none'` (keep embedded preview environments working).

---

## 4. Residual Findings & Follow-Ups
- **P2:** Externalize `index.html` theme hydration script to eliminate needing a script hash in CSP.
- **P2:** Trial `Content-Security-Policy-Report-Only` in staging/production Nginx once running on local/deployed Docker stack.
- **UNVERIFIED:** Live reverse-proxy TLS/HSTS headers, backend PostgreSQL runtime hardening, and container vulnerability scanning (`trivy`) — outside container access.
