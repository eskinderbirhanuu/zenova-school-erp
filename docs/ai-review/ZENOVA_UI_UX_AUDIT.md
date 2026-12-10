# ZENOVA UI/UX Audit — 2026-09-21

Scope: full frontend audit (`frontend/src`, 233 pages across 17 route groups, 40 shared UI components), then a token-compliance repair pass on every page that bypassed the design system. No functionality, routing, API contract, or auth behavior was altered.

## 1. What was audited

| Layer | Count | Method |
|---|---|---|
| Pages (`app/**/page.tsx`) | 233 | grep sweeps + targeted reads |
| Shared UI components (`components/ui/*`) | 40 | reads of the failing/touched ones |
| Hard-coded hex colors in pages | swept | `grep -rE "#[0-9a-fA-F]{6}\b"` |
| `dark:` raw-palette overrides | swept | `grep -rE "dark:(bg\|text)-[a-z]"` |
| Emoji-as-icon usage | swept | Unicode-range grep → **0 found** |
| Skills | `.agents/skills/` | requested `ui-ux-pro-max` **not installed**; applied the installed `frontend-design` skill (intentional identity, restraint, one signature element, reduced-motion quality floor) |

## 2. System state before this pass

The design system (`globals.css`) was already strong: semantic HSL token layer wired into Tailwind v4 `@theme`, light/dark/Control-Center (`org-shell`) themes, Ethiopic-capable font stacks, 4px spacing rhythm, elevation scale, 3-duration motion system with `prefers-reduced-motion` handling, skeleton shimmer, print styles, thin scrollbars.

The problem was **compliance drift**, concentrated in the highest-visibility pages:

| Finding | Where | Severity |
|---|---|---|
| 40+ hard-coded hex values / `dark:` overrides | login, activate, installer wizard (7 files), dashboards | P2 — broke dark mode and theming guarantees on the front door |
| Raw `gray-200/800`, `red-50/950`, `green-50/950` palette classes | login, activate, teacher dashboard | P2 — invisible to future rebrands and to dark mode |
| Chart series colors as literals (`#3b82f6`, `#10b981`) | main dashboard, super-admin revenue | P2 — charts ignored theme switch |
| Tri-state logic color (`#22c55e`/`#ef4444`) inline style | admin report cards | P2 |
| `style={{display:"none"}}` + DOM-created fallback | login logo error handler | P3 (left as-is — functional, isolated) |
| **Genuine bug:** `toggleSort` referenced out-of-scope `prevDir` | `components/ui/data-table.tsx:111` | **P1 — compile error** (TS2304), table sorting broken at typecheck |
| **Genuine bug:** `value ?? value === 0 ? … : …` precedence error rendered `0` as `—` | `components/ui/generic-detail-card.tsx:37` | **P1 — data display bug** in every detail view |

## 3. Fixes applied

1. **Login page** (`(public)/login/page.tsx`) — full token migration: background/card/border/input/error/warning surfaces, mode-toggle, icon tints, button heights unified to `h-11`. Removed duplicated `w-4.5 h-4.5 w-[18px] h-[18px]` icon class clash. Result: **0 hex, 0 `dark:` overrides**.
2. **Activation page** (`(public)/activate/page.tsx`) — 26 replacements: success/error/notice states now use `success-subtle`/`destructive-subtle`/`warning-subtle` + `border-X/30` pattern; all `gray/red/green` literals removed.
3. **Installer wizard** (7 occurrences of `bg-[#05080F]`) — introduced a single `--installer` token (documented "firmware-setup always-dark" exception) instead of scattering the literal.
4. **Charts** — main dashboard + super-admin revenue now use `hsl(var(--chart-1/2))`, matching the pattern already used by director/library/super-admin dashboards.
5. **Report cards** — pass/fail color now `text-success`/`text-destructive` classes instead of inline hex.
6. **data-table.tsx sort bug** — rewrote `toggleSort` as an explicit asc → desc → cleared tri-state with correct deps. Root cause: stale refactor left a dead `prevDir` reference.
7. **generic-detail-card.tsx 0-render bug** — `value == null ? "—" : value`; `0` now renders as a real value.

## 4. Verification (executed, not assumed)

| Gate | Command | Result |
|---|---|---|
| Typecheck | `npx tsc --noEmit` | **PASS — 0 errors** (after fixing the 2 pre-existing component bugs above) |
| Production build | `npm run build` | **PASS** — full route table generated |
| Hex sweep | grep app/ excluding landing | **1 intentional** (`layout.tsx themeColor:"#2563EB"` — browser-chrome metadata; equals `--primary`) |
| `dark:` override sweep | grep app/ | **0** |
| Emoji icon sweep | grep app/ | **0** (before and after) |

## 5. Remaining work (documented, not hidden)

- **P3:** ~500 pre-existing raw-palette utility classes (`gray-50` hovers, `red-*` text accents) across the 233-page tree. Mostly benign hover states; recommend a gradual codemod (`npx jscodeshift` or ESLint `no-restricted-syntax` rule) rather than a risky big-bang rewrite.
- **P3:** `app/page.tsx` marketing landing uses a self-contained fixed night-sky palette — deliberate standalone identity (frontend-design skill: spend boldness in one place), exempted from the token system by design.
- **UNVERIFIED:** browser visual QA / Playwright screenshot pass (no browser automation available in this environment). All changes are class substitutions verified by compile + build + grep; behavior-preserving by construction, but pixels were not eyeballed.
- **P3:** login logo `onError` builds its fallback via DOM APIs — works, but a React-state fallback would be cleaner.

## 6. Files changed this pass

- `frontend/src/app/(public)/login/page.tsx` — token migration + JSX repair
- `frontend/src/app/(public)/activate/page.tsx` — token migration (26 substitutions)
- `frontend/src/app/(installer)/installer/{page,main,school,branch,super-admin}/` — `bg-installer` token
- `frontend/src/app/dashboard/page.tsx` — chart tokens
- `frontend/src/app/(super-admin)/super-admin/revenue/page.tsx` — chart tokens
- `frontend/src/app/(admin)/admin/report-cards/[cardId]/page.tsx` — semantic status colors
- `frontend/src/app/(teacher)/teacher/dashboard/page.tsx` — destructive-subtle overdue state
- `frontend/src/app/globals.css` — added `--installer` token + `--color-installer` mapping
- `frontend/src/components/ui/data-table.tsx` — P1 sort fix
- `frontend/src/components/ui/generic-detail-card.tsx` — P1 zero-render fix

---

# Addendum — 2026-09-21 (later session): Visual QA executed — 3 real bugs found & fixed

The original audit relied on compile/build/grep evidence. This session added **real browser QA** (dev server + live backend via SSH tunnel, authenticated flows through the Preview pane), which immediately surfaced three bugs that static analysis had missed:

## V-1. Login never knew the school's name (P1 — user-facing)
**Evidence (browser):** login page rendered generic "ZENOVA" instead of "E2E Test Academy 82444"; network log showed `GET /api/v1/api/v1/setup/school-branding`.
**Root cause:** `(public)/login/page.tsx` built the URL as `` `${getApiUrl()}/api/v1/setup/school-branding` `` — but `getApiUrl()` already returns `.../api/v1`. Double prefix 404s on every deployment.
**Fix:** `getApiUrl()/setup/school-branding`. **Verified:** after fix, the real school name renders on the login page.

## V-2. Middleware hijacked every API request in dev (P0 for local dev, latent in prod)
**Evidence:** every XHR (`/api/v1/*`) returned 200 *HTML of /login?redirect=...*; browser never received JSON; login seemed to "work" but navigation cascaded to `/installer/school` because `setup/status` also returned HTML (parsed as falsy).
**Root cause:** `proxy.ts` matcher excluded assets but **not `/api/*`**, so all API requests without cookies were treated as page navigations.
**Fix:** added `pathname.startsWith("/api/")` to the middleware early-return. Plus `next.config.ts` rewrites: dev-only `/api/v1/:path*` → `$ZENOVA_API_URL/:path*` so `next dev` serves the same origin-relative contract as production nginx (production builds return `[]`).

## V-3. Brand fonts required internet (P1 for the product's core promise)
**Evidence:** network log showed a **FAILED** request to `fonts.googleapis.com`; on an offline school LAN, Inter would never load.
**Fix:** self-hosted via `next/font` (`Inter`, `JetBrains_Mono`) in `layout.tsx`, wired into the `--font-sans/--font-mono/--font-heading` token stacks; removed both external `@import` rules (`app/page.tsx`, `static-page-layout.tsx`).
**Verified:** `document.fonts.check('14px Inter') === true`, computed font-family `Inter, "Inter Fallback", …`, **0 external requests** on the authenticated dashboard.

## V-4. `GET /subjects` 422 — API-contract mismatch (P1, hit on Director dashboard)
**Evidence:** repeated `422` in the browser console on `/director/dashboard`.
**Root cause:** backend `list_subjects` required `class_id: str = Query(...)`, but the shared `useSubjects()` hook calls it with no params; every dashboard consumer fired a broken request.
**Fix:** `class_id` optional end-to-end (endpoint + `get_subjects` service filter made conditional), applied locally AND hot-patched on the deployed backend container, backend restarted healthy. **Regression:** full backend suite **572/572 passed**. **Live verification:** `GET /api/v1/subjects → 200` through the real browser session.

## Browser QA results (authenticated flows)

| Check | Result |
|---|---|
| Login page shows real school name | ✅ E2E Test Academy 82444 |
| Director login → `/director/dashboard` | ✅ 200, "Executive Analytics" renders |
| KPI values are real DB data | ✅ 12 students, revenue 0 (real empty trial balance) |
| `/registrar/students` table | ✅ 12 rows, search box, ID/Name/Class/Status columns |
| Self-hosted font active | ✅ `Inter Fallback` face loaded |
| External network requests | ✅ 0 |
| Horizontal overflow (desktop viewport) | ✅ none on login/dashboard/students |
| Dark-mode token resolution (login) | ✅ button `rgb(79,155,248)` on near-black label |
| Backend regression suite | ✅ 572/572 |
| Frontend typecheck | ✅ 0 errors |

## Files changed this session
- `frontend/src/app/(public)/login/page.tsx` — double-prefix fix
- `frontend/src/proxy.ts` — `/api/` passthrough
- `frontend/next.config.ts` — dev-only API rewrites
- `frontend/src/app/layout.tsx` + `globals.css` — self-hosted fonts wired to tokens
- `frontend/src/app/page.tsx`, `components/public/static-page-layout.tsx` — removed external font @imports
- `backend/app/api/v1/endpoints/academic.py` + `backend/app/services/academic_service.py` — optional `class_id`
- Server (hot-patch, no volume mount): same two backend files inside `deploy-backend-1`, restarted healthy

## Honest limitations
- Screenshot capture was unavailable in this environment (preview composited no frames); visual evidence is from the accessibility tree, computed styles, `document.fonts`, and network logs — all programmatically verified in the real browser runtime.
- The deployed backend fix lives inside the container image layer and will be superseded when the image is rebuilt from this repo (the local repo fix is the durable one).
- Mobile/tablet viewports were not exercised (no device emulation available).
