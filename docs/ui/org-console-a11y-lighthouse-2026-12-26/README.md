# Super-admin console — axe + Lighthouse check (2026-12-26)

Failures found here are listed in `docs/UI_REVIEW/BACKLOG.md`; the check record is in
`docs/UI_REVIEW/BASELINE.md`.

## Setup

- Production build served by `node .next/standalone/server.js` (`ZENOVA_APP_MODE=org`) on
  `127.0.0.1:3111`, behind the local nginx-like proxy (`nginx-proxy-lh.mjs`) on `127.0.0.1:3110`.
- Real local backend (`backend/`, uvicorn on `127.0.0.1:8011`) on a fresh temp SQLite demo DB
  (`scripts/rebuild_demo_db.py`), local fakeredis on `127.0.0.1:6390` for login rate limits.
  Temp DB seed for these checks: SUPER_ADMIN `mfa_enabled=1` with a known test TOTP secret,
  school and user names in Amharic (`ባሕር ዳር ሞዴል አካዳሚ`, `ኤስክንደር ብርሃኑ`).
- No product source was changed. Temp DB, servers and tools were removed after the run.

## Axe

`axe-superadmin.mjs` (Playwright Chromium + axe-core 4.12 from `frontend/node_modules`):
52 runs = 6 pages (`/super-admin/login`, `/dashboard`, `/schools`, `/licenses`, `/card-print`,
`/settings`) × widths 360/768 × themes light/dark × languages English/Amharic, plus a 4-run
`axe-login-am.mjs` supplement (the login page has no English strings in the map). Tags:
`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`, `best-practice`. Axe runs as logged-in
for the 5 console pages and anonymous for `/super-admin/login`. Each run also measures Amharic
clipping: document horizontal overflow, elements with clipped text (`scrollWidth > clientWidth`),
and Amharic text outside the viewport.

The console has no Amharic UI strings, so the "Amharic" pass replaces visible English labels
with sampled Amharic labels in the page DOM (plus Amharic school/user data from the DB). It tests
glyph rendering and layout width only — not translation quality.

## Lighthouse

`lighthouse-superadmin.mjs` (Lighthouse 13.9.1 via `tmp-ui/tools`, system Chrome 159):
24 runs = same 6 pages × 360/768 × light/dark, mobile form factor, simulated throttling
(`--throttling-method=simulate`), screen emulation 360×800 and 768×1024, DPR 2, categories
performance / accessibility / best-practices / seo.

- `/super-admin/login` is audited anonymously through the plain proxy (`:3110`).
- The 5 logged-in pages go through a second proxy (`:3112`) started by the script. It adds the
  real login session cookie to each request, kept in memory (env), never written to disk.
  (Lighthouse's `--extra-headers` Cookie was in the config but Chrome did not send it to the
  page request, which caused a first run to audit the login redirect page. That run was
  discarded; the results here are from the corrected run.)
- The theme is passed to Lighthouse with `?__lh_theme=dark|light`; the proxy injects a small
  script right after `<head>` that writes `localStorage["zenova-theme"]` (Lighthouse clears
  localStorage on each run). Preflight verified `data-theme` is `dark` / `light` before the run.
- Both scripts redact nothing sensitive in output: no cookies, passwords or tokens are stored in
  the JSON files here.

## Files

- `axe-results.json` — 48 main runs (violations, clipping/Amharic metrics, theme state, URLs).
- `axe-login-am.json` — 4 login-page Amharic-label runs.
- `lighthouse-results.json` — 24 runs: scores, metrics (LCP/FCP/CLS/TBT/SI), failing audits.
- `axe-*.png` — screenshots of the Amharic pass (360 dark, 768 light).
- `axe-superadmin.mjs`, `axe-login-am.mjs`, `lighthouse-superadmin.mjs`, `nginx-proxy-lh.mjs`
  — scripts used.

## How to re-run (from `ZENOVA-ui/frontend`)

Start fakeredis, backend, standalone (org mode) and the proxy, then:

```bash
PROXY_FRONT_PORT=3111 PROXY_BACK_PORT=8011 node ../tmp-ui/nginx-proxy-lh.mjs   # :3110
node ../tmp-ui/axe-superadmin.mjs
node ../tmp-ui/axe-login-am.mjs
BASE_URL=http://127.0.0.1:3110 AUTH_BASE_URL=http://127.0.0.1:3112 \
  PROXY_FRONT_PORT=3111 PROXY_BACK_PORT=8011 node ../tmp-ui/lighthouse-superadmin.mjs
```

Set `ZENOVA_TEST_PASSWORD` and the TOTP secret in the scripts for your temp DB.
