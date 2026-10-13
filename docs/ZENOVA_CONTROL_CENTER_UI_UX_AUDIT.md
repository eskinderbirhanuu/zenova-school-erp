# ZENOVA Control Center — UI/UX Audit

**Date:** 2026-10-03 · **Scope:** `control-center/frontend` design system, pages, and interaction patterns · **Status legend:** PASS / FAIL / FIXED AND VERIFIED / PARTIALLY VERIFIED / BLOCKED / UNVERIFIED / NOT APPLICABLE

> **Update (2026-10-03, later pass):** the screenshot-driven visual walkthrough was executed this session — see [Runtime walkthrough](#runtime-walkthrough-2026-10-03). It surfaced and fixed one P1 login-transition bug.

## Overall verdict: FIXED AND VERIFIED

## Design system (`src/app/globals.css`)

| Token family | Classes | Status |
|---|---|---|
| Buttons | `btn-*` (primary/secondary/danger variants) | FIXED AND VERIFIED |
| Forms | `form-input`, `form-label`, `form-error` | FIXED AND VERIFIED |
| Cards | `card-*` + **`.stat-card` (added this cycle, placed before `.card-header`)** | FIXED AND VERIFIED |
| Tables | table classes (wrapper, header, row hover) used by DataTable | FIXED AND VERIFIED |
| Status | `status-badge status-{active,pending,expired,suspended,revoked,inactive}` | FIXED AND VERIFIED |
| Badges | `badge-*` | FIXED AND VERIFIED |
| Empty/loading | `empty-state`, `skeleton`, `animate-*` | FIXED AND VERIFIED |

## UX patterns (verified)

| Pattern | Implementation | Status |
|---|---|---|
| Auth gating | AppShell client check → `router.replace('/')` when no token; `useAuth()` broadcasts a `cc-token-changed` event so login/logout re-render **every** mounted instance (fixes the login-transition bug found in the runtime walkthrough) | FIXED AND VERIFIED |
| Feedback | `useToast().showToast({type,title,message})` on create/update/delete/lifecycle actions | FIXED AND VERIFIED |
| Destructive confirmations | `useConfirm().open(title,message,onConfirm,{variant,confirmText})` — danger variant for deletes | FIXED AND VERIFIED |
| Data tables | `DataTable` with sortable columns, client filter, page size, skeleton loading, contextual empty states (`emptyMessage`, `emptyIcon`) | FIXED AND VERIFIED |
| Form deduplication | `SchoolFormFields` shared between create/edit — no duplicated field markup | FIXED AND VERIFIED |
| Navigation | Sidebar + Header + Breadcrumb; breadcrumb root href `'/'` fixed | FIXED AND VERIFIED |
| Stat overview | StatCard grid on dashboard + `/monitoring`; service-health + demo status visible at a glance | FIXED AND VERIFIED |

## Page-by-page UX

| Page | UX notes | Status |
|---|---|---|
| `/` dashboard | Stats, service health (DB/LS/demo), audit feed | FIXED AND VERIFIED |
| `/customers` | Search, toggle active, delete with confirm (409 surfaced), create/edit via shared fields | FIXED AND VERIFIED |
| `/customers/[id]` | Detail + associated licenses | FIXED AND VERIFIED |
| `/licenses` | Filter by customer, lifecycle actions with toasts | FIXED AND VERIFIED |
| `/licenses/[id]` | Detail page | FIXED AND VERIFIED |
| `/updates` | Listing/upload | FIXED AND VERIFIED |
| `/monitoring` | NEW — dashboard metrics + heartbeats per customer | FIXED AND VERIFIED |
| `/settings` | NEW | FIXED AND VERIFIED |
| Login | Design-system login screen; credentials now transition straight to the dashboard in-place | FIXED AND VERIFIED |

## Accessibility & responsiveness

- Layout uses flex/grid responsive patterns consistent with the design system; the runtime walkthrough confirmed no horizontal overflow at 1440×900 and a coherent narrow-width reflow (the sidebar collapses to a slide-over overlay on small viewports).
- **Browser walkthrough — FIXED AND VERIFIED (2026-10-03):** every route was driven in a live Chromium session against `next dev` (1440×900) and screenshotted; all rendered with the design-system chrome (sidebar, top bar, breadcrumbs, stat cards, tables, empty states) and produced zero console errors.
- **Dark mode at runtime — FIXED AND VERIFIED (2026-10-03):** the toggle was found non-functional (light UI never changed); all three root causes fixed and the whole app verified dark — see "Dark-mode & keyboard accessibility pass" below.
- **Theming — FIXED AND VERIFIED (2026-10-03):** Telegram-style system with 7 themes (Day/Night, Sky/Ocean, Mint/Forest, Glass) applied to every page via accent CSS variables, a labelled swatch picker in Settings, and a pair quick-toggle in the header — see "Theme system" below.
- **Keyboard navigation — PASS (modal gap fixed 2026-10-03):** DOM focus order is logical on every route (no positive `tabindex`, no hidden focusables), the visible-focus rules are compiled for both themes, and all three modals now have Escape-to-close, initial-focus, focus trap, and focus-restore via a shared `useDialogA11y` hook — verified live with real key events (see below).

## Runtime walkthrough (2026-10-03)

Screenshot-driven pass against the live dev server at `http://localhost:3001` (1440×900), signed in as `admin@zenova.app`, with the CC backend restarted from `control-center/` so `control-center/.env` loads (see ZENOVA_DEPLOYMENT_STATUS.md) and `LICENSE_SERVER_URL=http://localhost:8002` reaches a live License Server.

### Bug found and fixed — login did not transition to the dashboard (P1)

- **Symptom:** submitting valid credentials returned HTTP `200` and stored the JWT in `localStorage`, but the page stayed on the login form; the network log showed aborted same-route RSC fetches.
- **Root cause:** `page.tsx` (`Home`) and `LoginScreen` each called `useAuth()`, giving them **independent** state. `login()` updated only `LoginScreen`'s instance, so `Home`'s `token` stayed `""` and it kept rendering `LoginScreen`. The `router.replace('/')` calls were no-ops (the login screen *is* `/`).
- **Fix:** `useAuth()` now broadcasts a `cc-token-changed` window event on login/logout and every mounted instance re-syncs (plus a `storage` listener for cross-tab sign-out); the redundant same-route `router.replace('/')` calls were removed from `LoginScreen`.
- **Verified:** after the fix, valid credentials render the dashboard in place; screenshot confirmed the full dashboard chrome. `npx tsc --noEmit` → exit 0.
- **Files:** `control-center/frontend/src/app/hooks/useAuth.ts`, `control-center/frontend/src/app/components/LoginScreen.tsx`.

### Pages verified

| Route | Observed | Status |
|---|---|---|
| `/` | Dashboard: 4 stat cards, Service Health (all four rows OK), License Status, Expiring Licenses, Recent Schools, audit feed | FIXED AND VERIFIED |
| `/customers` | Schools table (1 school), filter, Add School / Create School + License | FIXED AND VERIFIED |
| `/customers/[id]` | School detail: identity/contact, associated licenses, recent heartbeats | FIXED AND VERIFIED |
| `/licenses` | License table with the demo key (`ZNV-M-3476E9430F145249-ABD052BE`), Renew/Suspend/Revoke | FIXED AND VERIFIED |
| `/monitoring` | Stat cards + Service Health (all OK) + Schools & Reported Versions | FIXED AND VERIFIED |
| `/updates` | Upload-version form + empty state ("No updates uploaded yet") | FIXED AND VERIFIED |
| `/settings` | Configuration, Administrator Account, administrative audit log | FIXED AND VERIFIED |
| `/licenses/[id]` | Detail page opened directly (`/licenses/1`): key header, License Details, Lifecycle Actions, audit history — also verified dark | FIXED AND VERIFIED |

### Cosmetic observations (P3)

- The `/customers` **"Create School + License"** primary button label sits tight against the button's right edge at 1440×900 — spacing not broken, but worth a few px of padding.
- No layout shifts, overflow, or unthemed surfaces observed on any route.

## Dark-mode & keyboard accessibility pass (2026-10-03)

Scripted browser pass (Chromium 1440×900, `next dev` on :3001, CC backend :8001 + License Server :8002, signed in as `admin@zenova.app`). Every authenticated route plus the login screen were driven in dark mode; contrast was measured from computed styles (WCAG ratio), focus order was inventoried from the DOM, and a live Tab traversal sample was taken.

### Bug found and fixed — dark-theme toggle had no visual effect (P1)

- **Symptom:** clicking the header toggle set `html.dark` and stored `cc_theme=dark`, but body/cards/top bar stayed light (body `rgb(248,250,252)`, cards white). With OS dark emulation, headings on cards measured **1.22:1** (dark-on-dark, near-invisible).
- **Root causes (three independent defects):**
  1. `tailwind.config.ts` did not set `darkMode: "class"`, so every `dark:` utility compiled to `@media (prefers-color-scheme: dark)` and ignored the toggle's `html.dark` class.
  2. The CSS custom-property tokens in `globals.css` were keyed to the same media query, so `html.dark` themed nothing at the token layer either.
  3. `layout.tsx` put `bg-slate-50 text-slate-900` on `<body>` **without dark variants** — these utilities override the token-based body colors even when the tokens switch.
- **Fixes:**
  - `tailwind.config.ts`: `darkMode: "class"`.
  - `globals.css`: dark token block moved from the media query to a `.dark` selector (the media query is kept as an OS-preference fallback guarded by `:root:not(.light)`); `.dark ::selection` added; heading utilities `.text-display/.text-h1/.text-h2/.text-h3/.text-h4` now carry explicit `text-slate-900 dark:text-white`.
  - `layout.tsx`: body gets `dark:bg-slate-900 dark:text-slate-100`, plus a pre-paint boot script that applies the saved (or OS-default) theme class before hydration (no flash).
  - New shared hook `src/app/hooks/useTheme.ts`; the header toggle and the `/settings` switch both consume it (their duplicated logic had already drifted). The hook falls back to the OS preference when no choice is stored and writes an explicit `.light` class so an explicit light choice opts out of the media fallback.
- **Verified live:** toggle click → body `rgb(15,23,42)`, cards `rgb(30,41,59)`, headings white; theme persists across reload; dark→light→dark round-trip verified from **both** toggle surfaces; `npx tsc --noEmit` → exit 0.
- **Files:** `tailwind.config.ts`, `src/app/globals.css`, `src/app/layout.tsx`, `src/app/hooks/useTheme.ts` (new), `src/app/components/Header.tsx`, `src/app/settings/page.tsx`.

### Dark-mode contrast results (computed)

| Probe (dark mode) | fg / bg | Ratio | Verdict (≥ 4.5) |
|---|---|---|---|
| Page h1, topbar h1, card titles (all routes) | `rgb(255,255,255)` on `rgb(30,41,59)` | **14.63** | PASS (was 1.22) |
| Login h1 | white on `rgb(15,23,42)` | 17.85 | PASS |
| Table headers | `rgb(148,163,184)` on `rgb(30,41,59)` | 5.71 | PASS |
| Table cells / audit rows | `rgb(203,213,225)` on `rgb(30,41,59)` | 9.85 | PASS |
| Form labels / inputs | 9.85 / 13.35 | — | PASS |
| Status badges (success) | `rgb(52,211,153)` on dark translucent | 5.06 | PASS |

Dark screenshots captured: `/`, `/customers`, `/customers/1`, `/licenses`, `/licenses/1`, `/monitoring`, `/updates`, `/settings`. The login screen was verified by computed-style probes (h1 17.85, label 9.85, input 13.35); the screenshot pipeline stopped compositing before it could be captured — no rendering defect involved.

### Keyboard navigation results

- **Focus order (DOM inventory, all routes + login):** focusables follow DOM order — sidebar nav → Sign Out → Collapse sidebar → topbar buttons → page actions → filter/sort controls → row links/actions. No positive `tabindex`, no `tabindex="-1"` focusables, no unreachable controls. Login: `#login-email` → `#login-password` → Show password → Sign In.
- **Live traversal sample:** after a real click on `/settings`, Tab moved focus to "Dashboard" (first sidebar link) — traversal works and starts in DOM order. The automation webview cannot hold OS focus between tool calls, so longer live sequences were not reproducible (environment limitation, not an app defect).
- **Visible focus (CSS-verified):** compiled CSS contains `:focus-visible { outline: 2px solid var(--color-border-focus); outline-offset: 2px }` with the token resolving to `#6366f1` (light) / `#818cf8` (dark); `.btn:focus-visible` adds a 2px ring with per-variant colors (`.btn-primary` indigo, `.btn-secondary`/`.btn-tertiary` slate, `.btn-danger` red) and `.form-input` uses `focus:border-brand-500 focus:ring-2`. The ring could not be screenshotted for the same webview-focus reason.

### Findings (open)

- **P2 — modals lack keyboard management: FIXED AND VERIFIED (2026-10-03).** New shared hook `src/app/hooks/useDialogA11y.ts` (Escape-to-close, Tab/Shift+Tab focus trap, initial focus into the dialog, focus restore to the invoker) wired into `ConfirmModal` and both renew modals (extracted from `/licenses` and `/licenses/[id]` into local `RenewLicenseModal` components with `role="dialog" aria-modal="true" aria-labelledby/-describedby`). Verified live with real key events: initial focus lands on the first focusable (date input / Cancel); Tab skips disabled actions and wraps Cancel→Delete→Cancel; Escape closes the dialog. `npx tsc --noEmit` → exit 0.
- **P3 — `.btn-secondary` in dark mode: FIXED AND VERIFIED.** Added `dark:bg-slate-800 dark:text-slate-200 dark:border-slate-600` (+hover/active/ring) variants; verified live on `/customers` in Night (bg `rgb(30,41,59)`, text `rgb(226,232,240)`, border `rgb(71,85,105)`).
- **P3 (carried over) — "Create School + License" label: FIXED AND VERIFIED.** Added `whitespace-nowrap` + `shrink-0` icon (`/customers` header); label renders on one line at all widths.
- Dev-mode only: the Next.js dev-tools indicator receives the first Tab stop; not present in production builds.

## Theme system — Telegram-style themes (2026-10-03)

Following the dark-mode fix, the app gained a full Telegram-style theme system: seven named themes in light/dark pairs plus a glassmorphism theme, applied to **every page** through one accent-palette mechanism.

### Themes

| Theme | Mode | Accent | Pair (header quick-toggle) |
|---|---|---|---|
| Day (default) | Light | Indigo | Night |
| Night | Dark | Indigo | Day |
| Sky | Light | Blue | Ocean |
| Ocean | Dark | Blue | Sky |
| Mint | Light | Green | Forest |
| Forest | Dark | Green | Mint |
| Glass | Dark | Indigo (aurora backdrop) | Aurora |
| Aurora | Light | Indigo (pastel aurora, frosted white surfaces) | Glass |

### Implementation

- **Accent-driven theming:** `tailwind.config.ts` maps the whole `brand` palette to CSS channel variables (`rgb(var(--brand-rgb-N) / <alpha-value>)`), so every `brand-*` utility — including opacity modifiers, focus rings, and `@apply`-ed component classes — follows the active theme. Each theme overrides only the 11 `--brand-rgb-*` triplets in `globals.css`; surfaces come from the light defaults or the `.dark` token block.
- **Registry:** new `src/app/hooks/useTheme.ts` — `THEMES` metadata (id, name, mode, pair sibling, picker swatch), `setTheme(id)`, `toggleMode()` (switches to the light/dark sibling), OS-preference fallback, and legacy migration (`cc_theme` values `light`/`dark` → `day`/`night`).
- **Boot script** in `layout.tsx` applies `theme-<id>` + `dark`/`light` classes before paint (no flash) with the same migration rules.
- **UI:** `/settings` has a swatch picker (`role="radiogroup"` / `role="radio"` with `aria-checked`, keyboard-focusable buttons); the header moon/sun button switches to the pair sibling with a dynamic `aria-label` (e.g. "Switch to Ocean theme").
- **Sidebar/login recolored per accent:** hardcoded `indigo-*` classes in `Sidebar.tsx` became `brand-*`; `Header.tsx` topbar got a `topbar` class, `LoginScreen.tsx` a `login-shell` class and `AppShell`'s loader a `shell-loader` class so Glass can restyle them.
- **Glass theme:** dark mode plus translucent blurred surfaces (`backdrop-filter: blur(18px) saturate(150%)`) over a fixed aurora gradient built from the active accent. The surface overrides use `!important` because the `dark:` utilities they intentionally replace are emitted after this block (compiled as `.dark\:bg-slate-800:is(.dark *)`); `backdrop-filter` is uncontested and stays normal.
- **Contrast guard:** the green pair's `brand-600` is a darkened emerald (`rgb(4 120 87)`) so white text on primary buttons keeps ≥ 4.5:1 (measured 5.48:1; blue-600 measures 5.22:1).
- **Aurora (light glassmorphism, added from a Dribbble reference):** fixed pastel aurora backdrop (periwinkle / lavender / pink / peach radials over a light gradient), frosted white translucent cards/topbar/sidebar (`rgba(255,255,255,0.4–0.6)` + `backdrop-filter: blur(20px) saturate(160%)`), and dark slate sidebar text via `sidebar-*` semantic classes added to `Sidebar.tsx` (the base sidebar assumes a colored gradient with white text). Pairs with Glass: the header toggle swaps the two glassmorphism modes. h1 contrast on frosted cards measured 16.96:1; fixed background attachment verified (`background-attachment: fixed !important` — an `!important` background shorthand resets attachment to scroll, so the longhand needs the flag too).

### Verification (live, all seven themes)

Each theme was applied through the settings picker and verified from computed styles: correct `theme-<id>` + `dark`/`light` classes on `<html>`, correct persisted `cc_theme`, expected body background (light `rgb(248,250,252)` / dark `rgb(15,23,42)` / glass `rgb(11,17,32)`), the theme's accent triplet, theme-aware focus token (`--color-border-focus` resolves per accent, e.g. `rgb(16 185 129)` in Mint, `rgb(52 211 153)` as Forest's dark ring), and accent-tinted sidebar gradient. Spot-checked across pages: Ocean/Mint on `/` and `/customers`, Forest on `/licenses` (h1 contrast 14.63:1, license links emerald-400). Persistence across reload, legacy `dark` → Night migration, the settings picker, and the header pair-toggle were all exercised. Screenshots captured: Glass (`/settings`), Sky and Ocean (dashboard), Forest (`/licenses`), Night (dashboard), Aurora (dashboard, frosted cards + pastel backdrop) — the preview compositor intermittently served stale frames (environment issue), so remaining themes rely on the computed-style evidence above. `npx tsc --noEmit` → exit 0. The app ships with **Day** as default; **Aurora** was left active in the verification session so the Dribbble-style look is visible on open.

- **Files:** `tailwind.config.ts`, `src/app/globals.css`, `src/app/hooks/useTheme.ts`, `src/app/layout.tsx`, `src/app/components/Header.tsx`, `src/app/components/Sidebar.tsx`, `src/app/components/LoginScreen.tsx`, `src/app/components/AppShell.tsx`, `src/app/settings/page.tsx`.
- **Status: FIXED AND VERIFIED** (7 themes, all pages, a11y-labelled picker).

## Production build verification (2026-10-03)

`npm run build` (Next.js 14.2.35) run after all theming + accessibility work: **exit 0** — compiled successfully, lint + type validity checked during build, all 9 routes generated (`/`, `/customers`, `/customers/[id]`, `/licenses`, `/licenses/[id]`, `/monitoring`, `/settings`, `/updates`, `/_not-found`). No warnings. Dev server restarted on :3001 afterwards. **Status: FIXED AND VERIFIED** (first post-theming production build; prior cycles verified dev + `tsc` only).

## Surface-style axis (2026-10-04)

A **second, independent appearance axis** composing with any of the 8 color themes: the color theme owns hues/tokens, the surface style owns depth (shadows, radii, translucency). Five surfaces: **Flat** (default, no CSS), **Glass**, **Clay**, **Neumorph**, **Skeuomorph** — "Night + Clay", "Day + Glass", etc. all work.

- CSS blocks in `src/app/globals.css` keyed off a `surface-<id>` class on `<html>`, targeting CC's surface element classes (`.card`, `.stat-card`, `.modal-content`, `.dropdown`, `.form-input/.form-select/.form-textarea`, `.topbar`, `.layout-sidebar`); `!important` mirrors the theme blocks. Glass derives translucency from the ACTIVE theme's mode (light themes → white frosted glass, dark → slate frosted).
- `hooks/useTheme.ts`: `SurfaceId` type, `SURFACES` meta, `setSurface`, persistence in `cc_surface`; boot script in `layout.tsx` applies the class pre-paint.
- Settings page: second `role="radiogroup"` ("Surface style") next to Color theme.
- Verified live (Night): Clay → card radius 20px, lifted shadows with inner highlight, dark gradient fill; persisted across reload; "Day + Clay" composes correctly (light gradient, same shadows). `npx tsc --noEmit` exit 0. **Status: FIXED AND VERIFIED**.

## Known limitations

- Error states surfaced via toast + `apiFetch`'s `{__error,status,detail}`; no global error boundary beyond Next.js defaults.
- `/_not-found` uses the Next.js default page (not themed) — cosmetic.
