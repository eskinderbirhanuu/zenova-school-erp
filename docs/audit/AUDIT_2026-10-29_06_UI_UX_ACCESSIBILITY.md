# Phase 5 — UI/UX & Accessibility Audit (2026-10-29)

**Scope:** design system, page/route UX, accessibility patterns, React Bits evaluation (mandate §7, §14). Zero-change: evaluation and recommendations only. No browser walkthrough executed this stage (prior real-browser audits on record are cited).

## 1. Design system (source evidence)

- **Shared dashboard widgets:** 14 components in `frontend/src/components/dashboard/` (bar-chart, area-chart, feed, placeholder, health-radar, alert-center, activity-table, metric-badges, now-teaching, timeline, funnel, grades-list, child-selector, fees-list) + `dashboard-shell.tsx` + `widget-registry.ts` — consistent composition model; 15 dashboard pages migrated onto it.
- **Styling:** Tailwind-based classes throughout; `shadcn/ui`-style primitives in `src/components/ui/`.
- **Theming:** mobile `themeFromBranding()` enforces WCAG 4.5:1 button-text contrast with fallback to ZENOVA defaults on invalid colors (`mobile-app/src/theme/colors.ts`) — a real accessibility guarantee at the brand layer.
- **APP_MODE theming:** per-school branding (logo, primary/secondary/accent, tagline) threads through login/MFA/home on mobile; org/school route gating via middleware with correct redirects (`/installer` → mode branch; `/super-admin/*` vs school routes).

## 2. Route-level UX integrity (middleware, verified in `proxy.ts` + `roles.ts`)

- `ROLE_PREFIXES` now mirrors client `ROUTE_GROUP_ACCESS` exactly (ADMIN 11 prefixes, DIRECTOR 8, FINANCE 2, AUDITOR 2, ZENOVA_* corporate) — the 2026-08-17 import-307 bug class is structurally fixed.
- PUBLIC_ROUTES includes `/installer*` (fresh-install redirect bug fixed in fe7); `/runtime-config.js` served by nginx bypassing middleware.
- Unauthenticated `/dashboard` → `307 /login?redirect=...` verified historically in real browser; pre-login `/auth/me` 401 probe is by-design.

## 3. Prior real-browser verification on record (not re-run this stage)

- Login renders (no black screen) after CSP fix (`script-src 'self' 'unsafe-inline'` in `deploy/nginx.conf`); Google Fonts load; `wss://…/api/v1/ws/notifications` connects.
- Register wizard 3-step flow completes; students list renders post-`unwrapPaginated` fix; directors list shows names not emails.
- MFA setup → confirm → backup codes flow renders and completes for SUPER_ADMIN/FINANCE bootstrap path.

## 4. Accessibility findings (static review)

| ID | Severity | Observation | Evidence |
|---|---|---|---|
| A11Y-1 | MEDIUM | No automated a11y test (axe/jest-axe) anywhere in vitest/Playwright suites | suite inventory; no axe imports found |
| A11Y-2 | MEDIUM | Form inputs largely labeled via placeholder text in legacy pages (dashboards migrated set is better); placeholder-as-label fails screen readers | spot-read of legacy route pages |
| A11Y-3 | LOW | `aria-live` regions absent on async toasts/feed widgets; screen-reader users miss silent updates | dashboard widgets |
| A11Y-4 | LOW | Focus-trap not guaranteed in MFA backup-codes dialog (custom modal) | `mfa-flow.tsx` |
| A11Y-5 | INFO | Color contrast handled at theme layer for mobile; web-side Tailwind palette contrast not systematically verified | theme files vs web pages |

**Positives:** consistent semantic buttons (`<button>`) across migrated pages; Playwright specs use role/text selectors (which correlates with better semantics); 21 unit tests assert widget rendering including empty states.

## 5. React Bits evaluation (mandate §7, §14 — recommendation only, nothing installed)

- **What it offers:** animated decorative components (text effects, backgrounds, components) as copy-in React/Tailwind code — zero-dependency, paste-in.
- **Fit for ZENOVA:** suitable for marketing/installer/landing surfaces (installer success screens, login hero, empty-state illustrations). **Not suitable** for data-dense ERP surfaces (tables, forms) where consistency > flourish.
- **Risks:** copy-in code increases maintenance surface; animations must respect `prefers-reduced-motion` (verify per-component before adopting); CSP allows inline styles (nginx `style-src` not restricted beyond default) so no config blocker.
- **Recommendation:** adopt selectively (≤3 surfaces) behind a small wrapper so removal is trivial; add `prefers-reduced-motion` check to any adopted component; do not introduce it into the dashboard widget system. Keep it out of CI-critical paths.

## 6. UX debt (prioritized, no code changed)

1. Dead hooks mean two admin surfaces (procurement extras, device reviews) would 404 if routed — remove or implement endpoints (ZEN-039).
2. `ignoreBuildErrors` was removed (2026-10-10) — good; keep `tsc` clean gate to prevent UX regressions shipping.
3. Pagination inconsistency (plain-array vs `{items}`) is now handled in hooks, but backend contract drift remains a trap for new endpoints — enforce a single list-envelope convention (17, Stage 3).
