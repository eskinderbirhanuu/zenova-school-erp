# Baseline and after-integration checks (2026-12-26)

Worktree: `C:/Users/john/Pictures/ZENOVA-ui`, branch `feature/ui-integration-2026-12-26`.
Base commit: `632157b` (`merge/arena-uiux`, tag `fb-safe-2026-12-26-1`).
Tool versions: Node 24.17.0, npm 12.0.2, TypeScript 5.9.3, Vitest 4.1.10
(`frontend/node_modules` is a junction to the main folder's `frontend/node_modules`).
Logs: `tmp-ui/baseline-*.log`, `tmp-ui/after-*.log` (scratch folder, not committed).

## Baseline at `632157b` (before any change)

| Check | Command | Result |
|---|---|---|
| TypeScript | `./node_modules/.bin/tsc --noEmit` | exit 0, no errors |
| Unit tests | `./node_modules/.bin/vitest run` | exit 1 — 215 passed, 24 failed; 5 files failed, 24 files passed (29) |

### Pre-existing failing tests at the base (not caused by this work)

| File | Failing | Error kind |
|---|---|---|
| `src/test/FinanceDashboard.test.tsx` | 5 | UI text not found: "Payment received", "Open invoices: 2…", "Receivables by Age", data-scope note, "No invoices or payments yet" |
| `src/test/SuperAdminDashboard.test.tsx` | 9 | Real-data dashboard widgets and "no fabricated data" assertions fail against this page version |
| `src/test/SuperAdminBackups.test.tsx` | 3 | Delete confirmation button (`Delete <file>`) not found |
| `src/test/formLabelAssociation.test.ts` | 4 | `<Label>` not linked to controls in `(public)/login` (2) and `(super-admin)/super-admin/settings` (2) |
| `src/test/RouteReachability.test.ts` | 3 | `/design` reachable by no role / no inbound link; `/corporate` route group has no dashboard |

## After integration (HEAD of this branch)

| Check | Result |
|---|---|
| `tsc --noEmit` | exit 0, no errors |
| `vitest run` | exit 1 — 215 passed, 24 failed; 5 files failed, 24 files passed (29). Failing set is **identical** to the baseline (diff of `FAIL` lines is empty). |
| `git diff --stat 632157b HEAD` | 6 `design/` HTML, 7 `docs/` Markdown, 4 `frontend/` files (`globals.css`, `role-layout.tsx`, `card-print/page.tsx`, `admin/telegram/page.tsx`). No backend, migration, auth, license, Dockerfile or `control-center/` files. |

## Production build and org-mode console browser check (2026-12-26, second round)

### Production build

| Step | Command | Result |
|---|---|---|
| Build | `npm run build` in `frontend/` (Next.js 16.2.9, webpack) | exit 0 — "Compiled successfully in 53s", 243/243 static pages generated (251 route lines), standalone output + Proxy (Middleware) built. Log: `tmp-ui/build2.log`. |
| Run | `ZENOVA_APP_MODE=org ./node_modules/.bin/next start -H 127.0.0.1 -p 3100` | Ready; `/super-admin/card-print` returns 307 to `/super-admin/login?redirect=…` without a session cookie, 200 with a SUPER_ADMIN token cookie (org mode confirmed). |

Note: `next start` prints a warning that `output: standalone` wants `node .next/standalone/server.js`.
For this check `next start` served the real production build; the standalone path was not used.

### Browser check

Script: `docs/ui/org-console-2026-12-26/check.mjs` (Playwright Chromium, headless, 1440×900,
viewport only). Run from `frontend/`: `node ../docs/ui/org-console-2026-12-26/check.mjs`.
It uses `context.route("**/api/v1/**")` to answer API calls with synthetic JSON (user
`SUPER_ADMIN`, empty print queue, no schools) and a synthetic unsigned role cookie
`access_token` for the middleware. No real backend, no real account, no real data.
Evidence: `docs/ui/org-console-2026-12-26/` — `card-print-light.png`, `card-print-dark.png`,
`card-print-print-media-dark-theme.png`, `check-result.json`.

Checked on `/super-admin/card-print` (the SUPER_ADMIN shell = RoleLayout with `role="SUPER_ADMIN"`):

| Check | Result |
|---|---|
| `body.org-console` set while the CC shell is mounted | PASS |
| Light theme (saved `zenova-theme=light`): sidebar `.org-sidebar` background `rgb(10, 11, 16)` (token `230 24% 5%`), header `.org-sidebar.glass` `rgba(12, 13, 19, 0.92)` | PASS |
| Light theme: page content follows the user theme — body `rgb(245, 247, 250)`, cards white | PASS |
| Dark theme (saved `zenova-theme=dark`): `html.dark` + `data-theme="dark"`, content card dark (`oklab(0.214 …)`), text light `rgb(242, 245, 248)`, sidebar still dark | PASS |
| Print media with dark theme active: `:root --background` = `0 0% 100%` (`!important`), body background `rgb(255, 255, 255)`, body text `rgb(15, 23, 41)`, sidebar and header `display: none`, main still visible with `padding: 0` | PASS |
| Print media with light theme: same light tokens, chrome hidden | PASS |
| Card-print tiles: 4 tiles (Student / Parent / Teacher-Staff / ZENOVA Employee), each 258×209, each a distinct `linear-gradient(155deg, …)` from `--tier-student`, `--tier-parent`, `--tier-staff`, `--tier-employee`, white text `rgb(255, 255, 255)` | PASS |
| `--tier-*` tokens on `:root` | PASS |
| Browser console errors | 0 |

Result: **25/25 checks passed** after the CSS fix below (first run: 21/25 — 1 real CSS bug + 3
failures caused by bugs in the check script itself: an init script that reset the theme to light
on every reload, and a luminance parser that did not read `oklab()` colours).

### CSS bug found and fixed

- **Symptom (light theme):** plain text inside the dark CC chrome was illegible — the sidebar
  wordmark `ZENOVA`, the user name and "Sign Out", and the header's icon buttons inherited the
  light-theme body colour `rgb(24, 32, 42)` on the dark sidebar/header. Coloured classes
  (`text-muted-foreground`, `text-primary`) were correct; only inherited text was wrong.
- **Cause:** `.org-sidebar` (in `frontend/src/app/globals.css`) re-declared the colour tokens
  (`--foreground`, `--color-foreground`) for its subtree but did not set the CSS `color`
  property. Descendants inherit the computed `color` from `body` (light theme), not a fresh
  `hsl(var(--foreground))`.
- **Fix:** added `color: hsl(var(--foreground));` to the `.org-sidebar` rule in
  `frontend/src/app/globals.css`. No markup, logic or token values changed.
- **Verified:** production build repeated (exit 0, 243 pages), browser check re-run — 25/25 PASS;
  the light and dark screenshots show readable sidebar/header text.

### Still not run

- `axe` accessibility scan, Lighthouse, Playwright screenshot matrix at 360/768/1280 and Amharic
  text clipping checks — listed in `docs/UI_REVIEW/BACKLOG.md`.
- The standalone server path was exercised in the next round (see below).

## Standalone server + real backend login check (2026-12-26, third round)

No mocked API calls in this round. The built org-mode console was served by the standalone server
and signed in to a real local backend through the real login form.

### Setup

- Build: same production build (`npm run build`, exit 0, 243 pages).
- Standalone folder: copied `.next/static` and `public` into `.next/standalone/` (build output only,
  not tracked). In the standalone copy of `public/runtime-config.js` only, `APP_MODE` is `"org"`
  (`API_URL` stays `"/api/v1"`). Started with
  `PORT=3101 HOSTNAME=127.0.0.1 ZENOVA_APP_MODE=org node .next/standalone/server.js`
  — no "next start does not work with output standalone" warning; served in org mode
  (`/super-admin/card-print` → 307 to `/super-admin/login?redirect=…` without a session).
- nginx stand-in: a small local Node proxy on `127.0.0.1:3100` forwarded `/api/*` to the backend
  on `127.0.0.1:8010` and everything else to the standalone server on `127.0.0.1:3101`, the same
  split production nginx does. Reason: `api.ts` reads `getApiUrl()` once when the module loads and
  in the standalone page the runtime-config script ran after that, so the browser used
  same-origin `/api/v1` (not an absolute URL). No app code was changed for this.
- Real backend: `backend/` from this branch on W Python 3.14, `uvicorn app.main:app` on
  `127.0.0.1:8010`, against a fresh SQLite demo DB in a system temp folder built by
  `backend/scripts/rebuild_demo_db.py --target <temp>/org-console.db --no-backup`
  (schema from models, `alembic stamp head`, demo school/data, `SUPER001`, CC staff). Env:
  random `SECRET_KEY`, `ENVIRONMENT=development`, `ALLOWED_ORIGINS=http://127.0.0.1:3100`,
  `REDIS_URL=redis://127.0.0.1:6390/0` pointing at a local `fakeredis` TCP server (login rate
  limits fail closed without Redis), high rate limits for the run. No `.env` values were read.
  The temp DB and all local servers were stopped and deleted after the check.
- Login: real form on `/super-admin/login` with the seeded demo SUPER_ADMIN account
  (`SUPER001`, credential `<redacted>`). No cookies were pre-set and no routes were intercepted.

### Real login flow observed (all real HTTP responses)

| Step | Request | Status |
|---|---|---|
| Unauthenticated probe | `GET /api/v1/auth/me` | 401 |
| Password login | `POST /api/v1/auth/login` | 200 (MFA required, first-time setup) |
| MFA bootstrap setup | `POST /api/v1/auth/mfa/bootstrap/setup` | 200 (secret) |
| TOTP verify (code computed by the test script) | `POST /api/v1/auth/mfa/bootstrap/verify` | 200 (10 backup codes) |
| Complete sign-in | `POST /api/v1/auth/mfa/login` | 200 (session cookies set) |
| Session | `GET /api/v1/auth/me` | 200 |
| Page data | `GET /api/v1/nfc/print-requests`, `/schools/lookup`, `/notifications` | 200 each |

### Results — 29/29 checks passed

Script: `docs/ui/org-console-standalone-2026-12-26/check.mjs` (Playwright Chromium, headless,
1440×900). Evidence: `docs/ui/org-console-standalone-2026-12-26/` — `card-print-light.png`,
`card-print-dark.png`, `card-print-print-media-dark-theme.png`, `check-result.json`.

| Check | Result |
|---|---|
| Standalone org-mode redirect without a session | PASS |
| Real login + MFA setup + `/super-admin/dashboard` reached | PASS |
| `/super-admin/card-print` 200 with the real session; sidebar shows the signed-in `SUPER_ADMIN` | PASS |
| `body.org-console` present | PASS |
| Light theme: sidebar `rgb(10, 11, 16)`, header `rgba(12, 13, 19, 0.92)`, sidebar text `rgb(243, 244, 247)` | PASS |
| Light theme: content follows the user theme — body `rgb(245, 247, 250)`, cards white | PASS |
| Dark theme (real reload keeps the session): `html.dark` + `data-theme="dark"`, card dark (`oklab(0.214 …)`), text `rgb(242, 245, 248)`, sidebar still dark with light text | PASS |
| Print media with dark theme active: `:root --background` = `0 0% 100%`, body `rgb(255, 255, 255)`, text `rgb(15, 23, 41)`, sidebar/header `display: none`, main visible with `padding: 0` | PASS |
| Print media with light theme: same light tokens, chrome hidden | PASS |
| Card-print tiles: 4 tiles (258×209), 4 distinct `--tier-*` gradients, white text | PASS |
| `--tier-*` tokens on `:root` | PASS |
| Post-login API calls: 12 calls, all 200 (`/auth/me`, `/schools/lookup`, `/nfc/print-requests`, `/notifications`) | PASS |
| Uncaught page errors / console errors after login | 0 / 0 |

- The single console message in the whole run is the expected 401 from the unauthenticated
  `/auth/me` probe before login.
- No CSS problem was found in this round. First run scored 28/29 because the check script
  truncated the sidebar text before looking for `SUPER_ADMIN`; that was a script bug, fixed in the
  script (not product code). A second run showed 2 aborted dashboard requests when navigating
  away mid-load; the script now waits for network idle, and the final run has 0 failed requests.

### Still not checked

- Standalone behind real nginx/TLS on U; the production Control Center stack on U was not changed.
- `axe`, Lighthouse, 360/768/1280 matrix, Amharic clipping checks.

## Axe + Lighthouse check (2026-12-26, fourth round)

Same standalone org-mode build behind the local nginx-like proxy, with a real local backend
login on a fresh temp SQLite demo DB (fakeredis for rate limits). The temp DB used Amharic names
(school `ባሕር ዳር ሞዴል አካዳሚ`, SUPER_ADMIN `ኤስኪንደር ብርሃኑ`). No product source changed.

- **Axe 4.12:** 52 runs — 6 pages (`/super-admin/login`, `/super-admin/dashboard`,
  `/super-admin/schools`, `/super-admin/licenses`, `/super-admin/card-print`,
  `/super-admin/settings`) × 360/768 × light/dark × English UI + Amharic-text pass; tags WCAG
  2.0/2.1/2.2 A+AA and best-practice. 48 main runs + 4 login-Amharic runs; 0 page errors.
- **Lighthouse 13.9.1:** 24 runs — same 6 pages × 360/768 × light/dark, mobile form factor with
  simulated throttling, screen emulation 360×800 / 768×1024, DPR 2; login audited anonymously
  and the 5 console pages with a real session (a cookie-adding proxy kept the session in memory
  only). Scores: performance 43–83 (24/24 below 90), accessibility 83–98 (10/24 below 90),
  best-practices 96–100, SEO 91 on all pages. CLS ≤ 0.003 everywhere.
- **Amharic:** no clipped or overflowing text at 360/768 in either theme (0 document overflows,
  0 clipped elements, 0 off-screen Amharic elements across 52 runs). The console has no Amharic
  UI strings and keeps `html lang="en"`; the Amharic pass injected sampled Amharic labels in the
  page, so it verifies rendering/layout only.
- **Failures found are listed with page/width/theme and source pointers in
  `docs/UI_REVIEW/BACKLOG.md`** (A11Y-01..10, LH-01..04, I18N-01..03): unnamed icon buttons
  (Sign Out at 360, login password eye, Maintenance toggle), colour contrast on small primary
  buttons and status badges, unlinked settings labels, dashboard scroll region, heading order,
  login landmarks, schools empty table header, Lighthouse performance (LCP/TBT), robots.txt,
  401 console error on login.
- Evidence + scripts: `docs/ui/org-console-a11y-lighthouse-2026-12-26/` (`axe-results.json`,
  `axe-login-am.json`, `lighthouse-results.json`, 5 screenshots, 4 scripts, `README.md`).
  First Lighthouse attempt sent no session cookie and audited the login page for every URL; it
  was discarded and re-run with the cookie proxy (final URLs verified as the requested pages).

### Still not checked

- 1280 width, zoom 200%, keyboard-only and screen-reader passes; Lighthouse on a translated
  Amharic UI (none exists); standalone behind real nginx/TLS on U.
