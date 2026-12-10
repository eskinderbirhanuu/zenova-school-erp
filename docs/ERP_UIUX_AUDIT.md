# ZENOVA School ERP — UI/UX Audit (Stage 1 deliverable)

Date: 2026-10-04 · Scope: `frontend/` (ERP) · Auditor: principal UI/UX review per the 9-phase brief
Companion doc: [docs/UI_AUDIT.md](UI_AUDIT.md) (§10d contrast audit, §10e CC responsive fix — prior arcs)

---

## 1. Scope & method

**Inspected (files actually read):** `app/layout.tsx`, `app/globals.css`, `app/proxy.ts` (Next 16 middleware),
`services/auth-context.tsx`, `config/roles.ts`, `config/navigation.ts`, `hooks/use-theme.ts`,
`components/layout/role-layout.tsx`, `components/layout/theme-picker.tsx`, `components/ui/` (41 components;
`button.tsx`, `metric-card.tsx`, `kpi-card.tsx` read in full), `(director)/director/dashboard/page.tsx`,
`(public)/login/page.tsx`, `(admin)/admin/settings/page.tsx`, `(legacy)/settings/page.tsx`, plus directory
inventories of all 17 route groups and grep sweeps for hardcoded colors / Amharic / localStorage keys.

**Live checks:** ERP FE dev server :51385 (307→login, healthy); `/login` at 457×820 measured via DOM evals.

**Not inspected (stated honestly):** the other ~225 of 241 `page.tsx` files were not read individually (sampled
by route group + dashboard patterns); backend APIs, DB schema, and Playwright suites were not re-audited this
stage. `(teacher)/teacher/dashboard` and `(parent)/parent/dashboard` were read only partially (top ~70 lines).

**Classification buckets used:** Critical usability · Major design inconsistencies · Minor visual ·
Missing functionality · Technical debt.

---

## 2. System snapshot

| Layer | Finding |
|---|---|
| Framework | Next.js 16.2.9 (App Router, `proxy.ts` middleware) + React 19.2.4 |
| UI kit | Radix UI (dialog, dropdown, select, tabs, toast, avatar, label, separator, slot) + cva + lucide-react |
| State/data | TanStack Query 5, axios, react-hook-form, context-based auth |
| Viz/extra | recharts, framer-motion, three/@react-three (3D), html5-qrcode, qrcode.react |
| PWA | manifest.json, `register-sw`, install-prompt (offline-friendly school LANs) |
| Fonts | Self-hosted Inter + JetBrains Mono — **`latin` subsets only** |
| Routing | 17 route groups × (layout.tsx + error.tsx + loading.tsx), 241 `page.tsx`; standalone `parent/`, `dashboard/`, `platform/` areas |
| Styling | Tailwind + CSS-variable token system in `globals.css` (semantic colors incl. `success/warning/destructive/info` + `*-subtle`, type scale `text-h2/text-caption`, `tnum`, radii, shadows, `--dur-fast/--ease-standard`) |
| Auth | Cookie sessions + `proxy.ts` guards (below) + MFA (TOTP w/ setup + backup codes) + passkey/WebAuthn |

**Route protection is real and server-side** (`proxy.ts`): cookie auth (`access_token`, `user_role(s)`),
per-role URL prefixes (`config/roles.ts` ROLE_PREFIXES, 16 roles), CSRF cookie issuance, setup-status gate,
school↔org mode-aware redirects, `?redirect=` return paths, `/unauthorized` fallback. `auth-context.tsx`
resolves `/me` via TanStack Query, exposes `hasPermission/hasRole/activeRole`, and logout clears cookies +
query cache before redirecting to `/login`.

---

## 3. Request-coverage map — what the brief asks vs. what already exists

The theme system the brief requests **already exists and was verified in a prior arc** — extend it, don't rebuild:

| Brief requirement | Status | Evidence |
|---|---|---|
| 4 selectable themes (Clay/Glass/Skeuomorph/Neumorph) | ✅ Exists | `use-theme.ts` SurfaceId registry: `flat/glass/clay/neumorph/skeuomorph` (+ 8 color themes on the second axis, `DARK_THEMES` mapping) |
| Real system, not static demo pages | ✅ Exists | CSS-variable surface blocks in `globals.css`; `theme-<id>` + `dark` classes on `<html>`; verified 40-combo contrast audit (0 fails) |
| Switch from settings | ⚠️ Partial | `ThemePicker` lives in the **role-layout header** of every role — but **no settings page embeds it** (admin settings = VPS + preferences + passkey only) |
| No reload / no lost page, form, or session | ✅ Exists | Class-toggling on `<html>` only; localStorage write; no router/state touch |
| Visual preview + name per option | ⚠️ Partial | Header picker shows swatch + name + blurb; no large preview cards anywhere |
| Persist across sessions | ✅ Exists | `erp_theme` / `erp_surface` localStorage + pre-paint boot script in `app/layout.tsx` + OS `prefers-color-scheme` fallback + legacy light/dark migration |
| Persist **per user** | ❌ Missing | Storage is per **browser** only — shared school computers lose preferences |
| Safe local fallback | ✅ Exists | OS-preference fallback + legacy migration |
| Respect a11y preferences | ⚠️ Partial | Reduced-motion honored (`globals.css` :491); no `prefers-contrast` handling |

**Architecture verdict:** two-axis system (color theme × surface style) is the right model for the brief's
"four themes" — each brief theme maps 1:1 to a surface that composes with any color theme. No duplication needed.

---

## 4. Findings

### 4.1 Critical usability problems

| # | Finding | Location |
|---|---|---|
| C1 | **Fabricated "Enrollment Trend" chart** — data is synthesized (`Math.round(studentsCount × 0.7/0.85/0.95)`, months Sep–Dec) and presented to leadership as real enrollment over time. Violates the no-demo-data rule; the most serious honesty issue in the app. | `(director)/director/dashboard/page.tsx` — **FIXED 2026-10-05: renders real `/dashboard/trends` series** |
| C2 | **Synthesized "Recent Activity" feed** — items are derived from aggregate totals ("X students enrolled", "Total Revenue"), not actual events; mislabeled as activity. | same file — **FIXED 2026-10-05: renders real audit log (`overview.recent_activity`)** |
| C3 | **"Total Revenue" = trial-balance `debit + credit`** — sums both sides of the ledger (includes expenses/liabilities); accounting-incorrect label on an executive KPI. | same file — **FIXED 2026-10-05: "Revenue Collected" from `overview.finance.revenue`** |

### 4.2 Major design inconsistencies

| # | Finding | Location |
|---|---|---|
| M1 | **Theme picker absent from settings pages** (brief Phase 4.1) — header entry point exists, but admin/super-admin settings have no Appearance section. | `(admin)/admin/settings/page.tsx`, `(super-admin)/super-admin/settings/page.tsx` |
| M2 | **Per-browser-only theme persistence** (brief Phase 4.6) — app has individual accounts; preferences should follow the user, not the machine. | `hooks/use-theme.ts` (`erp_theme`/`erp_surface`) |
| M3 | **Raw Tailwind palette colors in dashboards** — `text-blue-400/green-400/purple-400/orange-400/cyan-400`, `bg-emerald-500` bypass the semantic token contract `MetricCard` documents (`iconColor` should be `text-success/info/...`); also `accentColor="bg-emerald-500"` hits the legacy prop path and silently falls back to `border-l-primary`. | `(director)/director/dashboard/page.tsx` + other dashboards |
| M4 | **Hardcoded org-sidebar color** `bg-[hsl(222_47%_7%)]` + inline `style={{borderLeftColor}}` accents bypass tokens; the sidebar can't adapt to light color themes. | `components/layout/role-layout.tsx` |
| M5 | **No Ethiopic font** despite Amharic text across admin pages — Amharic renders via system fallback, breaking type-scale consistency and offline-LAN determinism (brief Phase 2 explicitly requires Ethiopic support). | `app/layout.tsx` (latin-only subsets) |
| M6 | Login mode toggle is a raw 2-button grid with **no `aria-pressed`/radiogroup semantics**, and field labels have **no `htmlFor`/id association** with inputs. | `(public)/login/page.tsx` |

### 4.3 Minor visual issues

| # | Finding | Location |
|---|---|---|
| V1 | Login submit/passkey buttons are raw `<button>`s re-implementing the shared `Button` (duplicate state matrices). | `(public)/login/page.tsx` |
| V2 | PageHeader title "Executive Analytics" doesn't match nav label "Dashboard" — orientation friction. | `(director)/director/dashboard/page.tsx` vs `config/navigation.ts` |
| V3 | Desktop collapsed sidebar shows only first letters (+ sr-only labels); visually bare — icons-with-tooltips would read better. | `components/layout/role-layout.tsx` |
| V4 | `focus-visible` defined once in `globals.css`; correctness currently relies on per-component defaults (Button/links carry full rings — tables/cards/rows unverified). | `app/globals.css` |
| V5 | Raw hex colors on marketing/3D surfaces (`app/page.tsx` ×11, `3d/animated-background.tsx` ×7, `public/static-page-layout.tsx` ×4) — decorative areas, low impact. | see left |

### 4.4 Missing functionality

| # | Finding |
|---|---|
| F1 | Per-user theme preference storage (server-backed or at minimum user-namespaced local keys). |
| F2 | Settings-page Appearance section with preview cards (brief Phase 4.1–4.2). |
| F3 | Ethiopic (Noto Sans Ethiopic) self-hosted subset. |

### 4.5 Technical debt

| # | Finding | Assessment |
|---|---|---|
| T1 | `KPICard` → `MetricCard` compat wrapper | Documented, intentional; finish the ~15-dashboard migration eventually or keep as-is |
| T2 | Raw-palette icon colors across dashboards | Sweep to semantic tokens (same fix as M3) |
| T3 | Teacher dashboard persists `teacher_timetable` / `teacher_ungraded` in localStorage | Needs verification — if demo/session data leaks across sessions it's a data-hygiene smell, not just tech debt |
| T4 | 241 pages / 17 route groups; `(legacy)/settings` is a 1-line redirect | Healthy structure overall (each group has error+loading); no action needed for themes |
| T5 | Hardcoded color scan: only 4 raw `hsl(` literals in all TSX; 37 `hsl(/rgba(` lines total | Token discipline is largely in place — residue is concentrated in decorative/public surfaces (V5) |

---

## 5. Verified strengths (keep these)

- **Theme/surface engine**: two-axis registry, pre-paint boot script, legacy migration, OS fallback — verified 40/40 contrast combos.
- **`role-layout.tsx`**: skip link → `#main-content`, `lg:` collapse (w-64 ↔ 68px), fixed mobile drawer with `role=dialog`/`aria-modal`/focus-trap/Escape, breadcrumbs, ⌘K command palette (listbox roles + keyboard nav), per-role accent hues, header ThemePicker + NotificationBell.
- **`Button`**: 7 variants, full idle→hover→active→focus→disabled matrix, `loading` + `aria-busy`, radius md so buttons never out-round inputs; token-driven durations.
- **`MetricCard`/`MetricGrid`**: tabular numerals, trend-with-comparison-window, decorative `aria-hidden` icons, whole-card keyboard links, 1/2/4-col responsive grid.
- **Route guards**: server-side `proxy.ts` + shared edge-safe `roles.ts`; MFA + passkey auth flows.
- **Error/loading boundaries**: every route group ships `error.tsx` + `loading.tsx`.
- **`ui/` inventory** (41 components): DataTable, EmptyState/ErrorState/LoadingState, Skeleton, ConfirmDialog, form-field, PageHeader/SectionHeader, Toolbar, Pagination, Sheet, Toast, Tooltip — a real system, not scatter.
- **Live spot-check** (`/login` @ 457×820): scrollWidth 457 = viewport, zero overflowing elements, 44px input touch target, school branding ("ZENOVA Demo Academy") rendering.

---

## 6. Responsive & accessibility assessment

- **Responsive**: code-level breakpoints are correct (`lg:` shell collapse, mobile drawer, `.table-container` overflow-x auto); live spot-check clean on `/login` at 457px. Full ERP route sweep (teacher/parent/admin dashboards + data tables) is planned as Stage 6 verification.
- **A11y**: strong structural base (skip link, focus trap, ⌘K palette, aria-busy, sr-only labels, reduced-motion). Gaps: login form label association + toggle semantics (M6), unverified focus rings on non-Button surfaces (V4), no `prefers-contrast` handling, collapsed-sidebar visual affordance (V3).
- **i18n**: Amharic text present but no Ethiopic font (M5) — highest-impact i18n fix.

---

## 7. Implementation plan (Stages 2–8) — pending your approval

**Guiding rules honored:** preserve backend/API contracts (no backend changes proposed except optional F1-C),
no demo data, no rewrite, reuse existing components, FE conventions only, no new large libraries.

### Stage 2 — Design-token completion (FE only)
- Add **Noto Sans Ethiopic** self-hosted woff2 subset (`font-display: swap`) to `app/layout.tsx` + `globals.css` font stack; wire `font-ethiopic` usage where Amharic strings render.
- Consolidate focus-visible utilities (ring token + `:where()` zero-specificity patterns) in `globals.css`; add `prefers-contrast: more` fallback token bump.
- *Risk:* font payload +~15–25 KB (subset only, offline LANs OK). No breaking changes.

### Stage 3 — Theme system extension + real switcher (FE only)
- **Settings Appearance section** (new shared `components/settings/appearance-settings.tsx` embedding `ThemePicker` + preview cards): mounted on `(admin)/admin/settings` and `(super-admin)/super-admin/settings`.
- **Per-user persistence (F1-B, no API change):** namespace local keys per user (`erp_theme:<user_id>`), migrate from `erp_theme` on first load, safe OS fallback retained.
- **Optional F1-C (needs explicit approval):** backend per-user preference endpoint (`PUT /settings/user-preferences`) — an API contract addition; only if you want preferences to roam across devices.
- *Risk:* none to sessions/unsaved state (class-toggling only); migration path preserves existing prefs.

### Stage 4 — Shared-component consistency (visual only)
- Sweep dashboard raw palette colors → semantic tokens (M3/T2); tokenize role-layout sidebar + accent colors with light-theme handling (M4).
- Login polish: shared `Button` + `form-field`, `htmlFor` association, `aria-pressed` toggle (M6/V1).
- Collapsed-sidebar icon+tooltip affordance (V3).
- *Risk:* purely visual; type-check + visual spot-verify each.

### Stage 5 — Dashboards (Director/Teacher/Parent)
- **Director:** replace fabricated enrollment trend with a real series if an endpoint exists, else remove the chart and keep honest "At a glance" tiles (C1); re-label/fix Total Revenue semantics (C3 — re-label is FE-only; a corrected endpoint would need approval); retitle PageHeader to "Dashboard" or align nav (V2); wire Recent Activity to the real audit/events feed if present, else rename honestly (C2).
- **Teacher:** verify `teacher_timetable`/`teacher_ungraded` localStorage contents; clear demo residue if found (T3).
- **Parent:** verify child-switcher privacy boundaries (parent scope is already `PARENT`-only in `roles.ts`).
- *Risk:* data availability — prefer removal over fabrication; no backend changes without approval.

### Stage 6 — Responsive + a11y sweep
- Live ERP sweep at 457px + tablet 820px across `/login`, teacher/parent/admin dashboards, `/admin/students` table; touch-target audit; reduced-motion verification; fix whatever the sweep surfaces.

### Stage 7 — Tests & QA
- `npm run type-check`, `vitest run`, `playwright test`, `next build --webpack` (all in `frontend/`).
- New tests: `use-theme` unit tests (persist/migrate/per-user keys), ThemePicker interaction test, form-input-preserved-during-theme-switch test.

### Stage 8 — Docs & completion report
- Extend `docs/UI_AUDIT.md` (§11) with the ERP arc; final report with modified-file list, remaining bugs, run instructions.

---

## 8. Limitations

- ~225/241 pages sampled, not individually read; backend/DB not re-audited this stage.
- Live preview screenshots are unreliable in this environment (DOM evals used as ground truth).
- Contrast was verified in the prior 40-combo arc (0 fails); surface-specific re-verification happens in Stage 7.

---

## 9. Resolution log

- **2026-10-05 — C1/C2/C3 fixed** in `(director)/director/dashboard/page.tsx`: the enrollment chart now renders the real `/dashboard/trends` monthly series (`useDashboardTrends(12)`, honest empty state when a school has no enrollment data); "Recent Activity" renders the real audit log (`overview.recent_activity`) with relative times and an honest empty state — aggregate totals are never dressed up as events; the KPI is now **"Revenue Collected"** sourced from `overview.finance.revenue` (sum of recorded payments) instead of the trial-balance debit+credit sum, using the semantic `text-success` token. The unused `useTrialBalance`/`toNumber`/`StatusBadge` imports were dropped.
- **Verified:** live at :51385/director/dashboard — real audit entries rendered ("BULK CREATE in exam_result — 2 days ago", "SUPPLIER PAYMENT REVERSED …"), area chart drawn from real data, KPI shows "Br 4,500.50 · All recorded payments"; `npm run type-check` exit 0; `vitest run` 27/27 passed (4 files).
- **Pre-existing (not introduced by this change):** recharts bar-animation duplicate-key console warnings from `BarChartCard` (component and `resourceData` unchanged by the fix); noted for the Stage 4 component-consistency sweep.
- **Still open on this dashboard (Stage 4/5 scope):** raw-palette KPI icon colors (M3) and the PageHeader-vs-nav title mismatch (V2).
- **2026-10-06 — Stages 2–3 + M3/V2 fixed** (theme rollout):
  - **Stage 2 (M5/F3):** self-hosted **Noto Sans Ethiopic** via `next/font/google` (`ethiopic` subset, `display: swap`) in `app/layout.tsx`; the variable is wired into the `--font-sans` / `--font-heading` / `--font-mono` stacks in `globals.css` ahead of the system-name fallbacks, so Amharic text renders with correct shapes offline.
  - **Stage 2 (V4):** focus ring consolidated in `globals.css` — the base `:focus-visible` rule stays the single ring source, a zero-specificity `:where()` block now guarantees the ring on interactive surfaces without their own styles (rows, summaries, role widgets), and a `prefers-contrast: more` block bumps border/muted/input/ring tokens plus a 3px focus ring for low-vision users.
  - **Stage 3 (M1/F2):** new shared `components/settings/appearance-settings.tsx` — large preview-card grid for all 8 color themes and 5 surface styles (radiogroup/radio/aria-checked semantics) — mounted on `(admin)/admin/settings` and `(super-admin)/super-admin/settings`.
  - **Stage 3 (M2/F1-B):** per-user theme persistence in `hooks/use-theme.ts` — signed-in preferences store under `erp_theme:<user_id>` / `erp_surface:<user_id>` (via the new null-safe `useOptionalAuth` in `services/auth-context.tsx`), first load migrates the browser-global choice into the user's namespace, signed-out surfaces keep the per-browser keys, OS fallback retained. Boot script untouched (pre-auth default only).
  - **M3/V2 on the director dashboard:** KPI icon colors moved to semantic tokens (`text-info/success/warning/primary`, rail mapping in MetricCard now resolves correctly) and PageHeader retitled "Dashboard" to match the sidebar nav.
  - **Verified:** `npm run type-check` exit 0; `vitest run` 27/27 (4 files). Live checks below.
- **2026-10-06 — Stage 4 fixed** (shared-component consistency sweep):
  - **M4:** `role-layout.tsx` sidebar no longer hardcodes `bg-[hsl(222_47%_7%)]` — the `.org-sidebar` token block owns the surface (`bg-sidebar`), and the role accent is applied as a `--role-accent` CSS variable consumed by the logo chip, so light color themes now compose correctly. Both desktop and mobile drawers.
  - **V3:** collapsed sidebar items get native `title` tooltips (sections + links) restoring the label affordance.
  - **M3/T2 raw-palette sweep → semantic tokens:** student (`amber/green/red/yellow/emerald` → `warning/success/destructive/bg-success`), parent (`amber/emerald` → `warning/success`), teacher due-date chips (`red/amber/blue` → `destructive/warning/info`), registrar funnel (`blue/indigo/purple/violet/emerald` → `bg-chart-1..5`), plus 9 dead `accentColor="bg-emerald-500"`-style KPICard props across corporate/hr/cafeteria/auditor/inventory/finance/super-admin/student migrated to `iconColor` semantic tokens (`text-success`/`text-destructive`). `MetricCard.accentColor` documented as a deprecated no-op.
  - **M6/V1 login polish:** mode toggle is now a `radiogroup` with `role="radio"` + `aria-checked`; identifier and password labels are `htmlFor`-associated; submit and passkey buttons use the shared `Button` (`loading` + `aria-busy`) instead of re-implemented state matrices.
  - **Recharts duplicate-key warnings:** verified GONE in a real browser on both `/registrar/dashboard` and `/director/dashboard` (0 warnings after page load) — root cause was the fabricated enrollment series (C1), so no chart-component change was needed.
  - **Verified:** `npm run type-check` exit 0; `vitest run` 27/27; live DOM checks — login radiogroup + label associations + `aria-busy` submit; sidebar computed from tokens (`bg-sidebar`/`glass`, no raw hsl classes), logo chip resolves `--role-accent`; registrar funnel renders `bg-chart-1..5` bars; director dashboard 5 bars + 1 area with a clean console; admin settings Appearance cards intact (8+5).
- **2026-10-06 — Stage 5 fixed** (dashboards — data honesty & privacy):
  - **T3 (teacher dashboard):** the `teacher_timetable`/`teacher_ungraded` localStorage cache was removed — state is recomputed from live API data on every load, so a shared school computer can never surface another teacher's schedule or fabricated mock entries. **New honesty bug found and fixed in the same file:** `computeClassDistribution` filled days without entries with `Math.random()` counts and a hardcoded Mon–Fri mock array — it now counts the teacher's real timetable entries per `day_of_week` (0-count for empty days, no synthesis). Live-verified: page renders from real data and writes **zero** `teacher_*` localStorage keys.
  - **Parent privacy scope (verified, no fix needed):** `/parent-portal/dashboard` resolves children server-side from `ParentStudentLink.parent_id` (after `get_parent_for_user`), never client-selected; `/attendance` scopes parent/student users via `_scoped_attendance_student_ids`; `/exam-results` scopes via `_scoped_exam_student_ids`. Backend regression tests `tests/test_parent_portal_endpoints.py` **6/6 passed**. No parent-linked user exists in the dev DB, so browser-level parent checks remain pending until a test parent is seeded.
  - **Verified:** `npm run type-check` exit 0; `vitest run` 27/27; teacher dashboard live render (KPIs from real data, 5 chart bars, empty states honest, clean console, no `teacher_*` localStorage).
- **2026-10-06 — Stage 6 done** (responsive + a11y sweep, live at 457px + 820px):
  - **Overflow:** zero horizontal overflow on `/login`, `/admin/dashboard`, `/teacher/dashboard`, `/admin/students` at both 457px and 820px (fixed-position elements excluded; the sanctioned table scroll region accounted for).
  - **Responsive table pattern verified:** `/admin/students` swaps the table (visible ≥`lg`) for a 25-row card list on mobile — clean breakpoint switch, no clipped columns.
  - **Drawer nav verified at 820px:** desktop sidebar is hidden below `lg:` and the header "Open navigation" button opens the full drawer with a close button.
  - **Reduced motion verified:** the `prefers-reduced-motion: reduce` block (animation/transition kill, opacity preserved, skeleton shimmer hidden) is in place; `prefers-contrast: more` token bumps from Stage 2 cover low-vision contrast.
  - **Touch targets fixed in `(public)/login/page.tsx`:** mode toggle `py-2`→`py-2.5` (37→41px), password show/hide button expanded from an 18×18 icon hit area to 38×38 via padding (`right-3.5`→`right-2` `p-2.5`, layout-neutral), "Forgot your password?" link 16px→36px hit area (`inline-flex py-2 -my-2`).
  - **V2 consistency:** teacher dashboard h1 retitled "Classroom Dashboard" → "Dashboard" to match the sidebar nav (same class as the director fix).
  - **Verified:** `npm run type-check` exit 0; `vitest run` 27/27 (exit 0); live DOM re-check at 457px — no overflow, mode toggle 41px, no target under 36px.
- **2026-10-07 — Stage 7 done** (QA gate — theme unit tests, Playwright, production build):
  - **New theme-system test suite:** `src/test/ThemeSystem.test.tsx` — **16 tests** covering: OS fallback (light/dark), legacy key normalization (light/dark), per-browser persistence, per-user namespacing (`erp_theme:<user_id>` written, global key NOT written), browser-global migration on first signed-in load, shared-machine separation (u1 forest vs u2 day), invalid theme-id rejection, `AppearanceSettings` renders 8 theme + 5 surface radios and persists on click, `ThemePicker` aria-label, and form input preserved during theme switch. Two fix iterations were needed inside the tests themselves (top-level `vi.mock` hoisting; `mockedUseOptionalAuth` accessor via `vi.mocked`).
  - **Vitest:** full suite **43/43 passed** (27 pre-existing + 16 new), exit 0. **Type-check:** exit 0 (re-verified after the E2E helper/spec changes — tsconfig `**/*.ts` includes `e2e/`).
  - **Production build:** `npx next build --webpack` — **exit 0**, 230 pages, static + dynamic routes generated cleanly.
  - **Playwright:** first run **7/28** — all authenticated specs failed at the 90s `beforeEach` timeout. **Root cause (confirmed via error-context snapshot + live reproduction):** not the rate limiter and not a code regression — Playwright's `fill()` ran **before React hydration attached its handlers** to the login inputs (cold dev-server chunk compiles delay hydration well past `load`); hydration then reset the controlled inputs to their empty state, so the form submitted empty credentials, the backend returned `422 "String should have at least 8 characters"`, and navigation never happened. Live browser login with the same creds worked (200 → `/admin/dashboard` fully rendered); direct API check confirmed both valid (`200`, role ADMIN) and invalid (`401 AUTH_001`) login paths behave correctly.
  - **Fix:** new shared `e2e/helpers.ts` — `waitForHydration(page)` (waits for `__reactProps`/`__reactFiber` on `input[name="email"]`) + hydration-safe `login(page, email, password, urlPattern)`. Wired into all 8 `beforeEach` blocks (admin, dashboard, nfc, payments, registrar, student, teacher, auth.setup) and the invalid-creds/success tests in auth.spec + login.spec. No application code changed.
  - **Re-run result: 28/28 passed (13.9m), exit 0** — every previously-failing spec now green (setup 16s, admin 3/3, auth 5/5, dashboard 2/2, login 3/3, nfc 2/2, payments 3/3, registrar 3/3, student 3/3, teacher 3/3). Stage 7 QA gate complete.
- **2026-10-07 — Stage 8 done** (final report):
  - **QA gate summary:** type-check exit 0 · vitest 43/43 · `next build --webpack` exit 0 (230 pages) · Playwright 28/28 · backend regression suite 6/6 (parent portal, from Stage 5).
  - **Files modified across Stages 2–7:** `app/layout.tsx` (Noto Sans Ethiopic), `globals.css` (font stacks, focus/`:where()`/`prefers-contrast`, `.org-sidebar` tokens), `components/settings/appearance-settings.tsx` (new), `hooks/use-theme.ts` (per-user persistence + exports), `services/auth-context.tsx` (`useOptionalAuth`), `components/layout/role-layout.tsx` (M4/V3), `components/layout/theme-picker.tsx`, `components/dashboard/metric-card.tsx` (accentColor deprecated), `(public)/login/page.tsx` (M6/V1 + touch targets), `(admin)/admin/settings` + `(super-admin)/super-admin/settings` (AppearanceSettings mount), `(director)/director/dashboard/page.tsx` (C1/C2/C3), `(teacher)/teacher/dashboard/page.tsx` (T3 + V2), student/parent/teacher/registrar dashboards (M3/T2 token sweep), corporate/hr/cafeteria/auditor/inventory/finance/super-admin dashboards (dead KPICard props), `src/test/ThemeSystem.test.tsx` (new, 16 tests), `e2e/helpers.ts` (new, hydration-safe login) + all 10 e2e spec files updated.
  - **Remaining open items (optional, out of QA-gate scope):** (1) ~~F1-B backend preference endpoint~~ **DONE (2026-10-07, see entry below)** — `GET/PUT /users/me/preferences` implemented and verified; (2) parent browser walkthrough — **DONE (2026-10-07):** `roleparent@zenova.app` + linked Parent profile (`DEMO-PAR-001`) + 2 children seeded; live browser walkthrough verified login, `/parent/wallet` (200-backed), `/parent-portal/dashboard`, `/parent/payments` — child-scoping privacy confirmed end-to-end (only linked children visible). Also surfaced + fixed the `/wallet/my/transactions` route-order 403 (details in the entry below); (3) ~~dead frontend code~~ **corrected below — the "dead" hooks are actually used; the real bug was the wallet endpoint mismatch, fixed below.**
- **2026-10-07 — "Dead hooks" audit corrected + wallet ownership-scoping fixed:**
  - **Correction:** the earlier "dead code" note was wrong. `usePayroll` powers `(finance)/finance/payroll` (and `financeService.payroll.list` already hits `/payroll-runs` — the endpoint mismatch was fixed previously); `useDeviceReviews`/`useApproveDeviceReview`/`useRejectDeviceReview` power `super-admin/device-changes` + `admin/device-changes`; `useProcurementItems` powers the legacy `/procurement` redirect page. **Nothing to purge.** `useWalletTransactions` is used by 5 pages and hits `GET /wallets` — a real endpoint (`finance.py:247`), but staff-only (FINANCE/CAFETERIA_POS perms).
  - **Real bug found & fixed:** the parent and student wallet pages shared `useWalletTransactions` → `GET /wallets` → **403** for PARENT/STUDENT roles (staff-only permission gate), so "My Wallet" was broken for exactly the roles it exists for. **Fix:** new ownership-scoped backend endpoint `GET /wallet/my/transactions` (`finance.py`) — students see their own wallet transactions, parents their linked children's (Phase-3 scoping via `resolve_accessible_student_ids`, deny-by-default empty list for other roles, staff get the school-wide view, `limit` capped 1–500, newest-first sort with a UTC-aware fallback). Frontend: `financeService.myWalletTransactions` + `useMyWalletTransactions` hook; `(student)/student/wallet` and `(parent)/parent/wallet` switched to it. Cafeteria POS + finance staff pages keep `/wallets`.
  - **Verified:** backend regression tests `tests/test_my_wallet_transactions.py` **7/7 passed** (student-own, parent-merged-newest-first + naive-datetime safety, parent-no-link empty, staff school-wide, unknown-role deny, no-school 400, limit cap); full backend suite **589 passed**; `npm run type-check` exit 0.
- **2026-10-07 — Parent-linked test user + browser privacy walkthrough done (last approvable open item closed):**
  - **Seeding:** no new seeding needed — `seed_local_demo.py` had already created the linked parent infra: `roleparent@zenova.app` / `DryrunTest123!` (PARENT role, school `698b5cd9`) with Parent profile `DEMO-PAR-001` linked via `ParentStudentLink` to **DSTU0001 (Abebe Kebede)** + **DSTU0002 (Tigist Hailu)**.
  - **Route-order bug found & fixed during walkthrough:** live browser hit of `GET /wallet/my/transactions` returned **403 PERM_001** ("Missing one of: finance.journal.create, finance.reports.view, audit.view") — `/wallet/{student_id}/transactions` (VIEW_FINANCE-gated) was declared **before** `/wallet/my/transactions`, so FastAPI matched `student_id="my"` and the staff permission gate fired. The 7/7 unit tests called the endpoint function directly, bypassing route matching, so the bug slipped through (page showed the empty-state fallback, masking the 403). **Fix:** moved the static `/wallet/my/transactions` declaration above `/wallet/{student_id}/transactions` in `finance.py`. **New regression test** `test_my_route_matches_before_wallet_student_id_route` (pure Starlette `Match.FULL` route matching, no DB) asserts the static route wins — catches the route-order class of bug. Wallet tests now **8/8**; backend restarted (uvicorn :8000) and re-verified live: `GET /wallet/my/transactions` → **200 `[]`** as PARENT.
  - **Browser walkthrough (roleparent@zenova.app, FE :52758):** login 200 → `/parent/dashboard` fully rendered (My Children: 2, only linked students; Parent Name "Demo Parent"; invoice INV-2025-00002 for Tigist) → `/parent/wallet` renders with 200-backed empty state (no transactions exist for the linked wallets — correct, not a 403) → `/parent/payments` Payment Center (Total Outstanding ETB 250, Total Paid 250, Children: 2) with Invoices tab showing only Tigist's INV-2025-00002 (partial) and Children tab showing exactly Abebe Kebede + Tigist Hailu. **Child-scoping privacy verified end-to-end in a real browser: no foreign student data on any parent page.**
  - **Note:** `/parent/invoices` (as listed earlier) does not exist — parent invoices live at `/parent/payments` (Invoices tab, fed by `parent-portal/dashboard.recent_invoices`).
  - **New E2E spec + 8th bug fix (same session):** `frontend/e2e/parent.spec.ts` (4 tests, 1 worker) covers `/parent/dashboard`, `/parent/wallet`, `/parent/payments` (Invoices + Children tabs) with child-scoping privacy assertions — linked children (Abebe Kebede / Tigist Hailu) visible, foreign same-school students (Dawit Lemma / Meron Tesfaye, DSTU0003/4) and their invoices (INV-2025-00003/4) asserted to have zero matches; the wallet test asserts the scoped endpoint returns **200** (a 403 leaves `waitForResponse` waiting and fails) and no `PERM_001` error text. **Bug found:** `parent_portal.py` children_data lacked the `name` key (`parent_payment_service.py` has it) → dashboard child-selector buttons rendered unlabeled (empty name paragraph, a11y/usability). Fixed by adding `"name": f"{first} {last}"` to match the payments-service convention; regression assertion added to `test_parent_portal_endpoints.py`. **Result: Playwright 5/5 passed (setup + 4, 1.1m)**; backend suite **590 passed**; wallet tests 8/8. Test gotcha: "Tigist Hailu" matches 3 elements on the dashboard (selector button + spotlight heading + section description) — use `getByRole("heading", { name: /Tigist\\s+Hailu/ })` (the spotlight renders full_name with a double space from the empty middle_name).
- **2026-10-07 — F1-B implemented: `GET/PUT /users/me/preferences` (cross-device theme sync):**
  - **Backend:** new nullable `users.preferences` JSON `Text` column + reversible Alembic migration `f1b0c3d4e5f6` (on head `d0a1b2c3d4e5`, applied to the dev Postgres). `GET /users/me/preferences` returns the stored dict (defensive parse — corrupt/non-dict JSON reads as `{}`, never 500s); `PUT` accepts a **partial** body (`UserPreferencesUpdate`, `extra="forbid"`) and **merges** it, so theme and surface persist independently. Validation: only `theme` (8 valid ids) / `surface` (5 valid ids) keys accepted — unknown keys 422 via schema, invalid values 422 via endpoint check. Both auth'd via `get_current_user`, no permission gate (own-account data). Endpoints in `users.py` registered before the dynamic user routes — no route-order conflict (no `GET /users/{user_id}` exists).
  - **Frontend:** `services/api.ts` gained `userPreferencesService.get/update`; `hooks/use-theme.ts` keeps localStorage as the immediate cache but the server is now the **source of truth** when signed in — on load a best-effort GET adopts stored server prefs when they differ from the local cache (compares via refs so the effect doesn't re-run), and every local `setTheme`/`setSurface` change is best-effort PUT back (`persistToServer`). Signed-out surfaces and the pre-paint boot script unchanged (per-browser keys + OS fallback).
  - **Tests:** new `backend/tests/test_user_preferences.py` **11/11** (stored/empty/corrupt GET, merge + partial PUT, none→set, invalid theme/surface 422, unknown-key ValidationError, 404 user, commit-not-called on rejection). Full backend suite **601 passed**; frontend `tsc --noEmit` **0 errors**; vitest **43/43**.
  - **Live verification (curl, cookies + CSRF, uvicorn :8000):** GET1 `{}` → PUT `{"theme":"ocean","surface":"glass"}` → partial PUT `theme=forest` → GET2 `{"theme":"forest","surface":"glass"}` (merge persisted); invalid theme → 422; unknown key → 422; unauthenticated → 401; **cross-user isolation**: `roleadmin` sees `{}` while `roleparent` has prefs (per-user, not per-school). FE dev server restarted on :51290 this session (Next picks a new ephemeral port per run) — **fixed (same day): dev port pinned to 52758** in `frontend/package.json` (`"dev": "next dev --webpack -H 0.0.0.0 -p 52758"`) so the app is always at the documented URL after restarts; verified FE 200 on :52758 + login → /admin/dashboard renders in a real browser.
  - **Env gotchas (for future sessions):** Docker Desktop was down after the Freebuff restart → `backend-redis-1` had to be `docker start`ed, and the **stale uvicorn process from before the restart kept :8000 with a tripped `_redis_unavailable` latch** in `redis_client.py` (one failure poisons the process; no self-heal) → `SRV_001` "Rate-limit service temporarily unavailable" on every login. `taskkill //PID <bash-pid>` killed the shell wrapper, not python — find the real PID with `netstat -ano | grep :8000`, kill it, relaunch. Redis itself was healthy; TestClient login in-process passed while the stale server 503'd, which isolated the cause.
  - **Remaining (nice-to-have):** E2E/browser-level proof of the sync flow (login → change theme → second device adopts); preferences surfaced in `/auth/me` response if other consumers want them.
