# VERIFICATION (Task 5) — claims checked against the code, not against reports

Measured on `integration/2026-12-26` @ b88db0c and on this branch. Commands ran
on 2026-12-27 (Windows, Python 3.14.3; the server image is 3.12 — annotation
bugs were checked with `tests/test_annotation_names_resolve.py`).

| claim | source | verdict | evidence |
|-------|--------|---------|----------|
| Heartbeat signature covers timestamp+nonce+body (A-12); tampered body, stale timestamp and reused nonce rejected | audit doc / commit msgs | **DONE** | `tests/test_heartbeat_signing_20261225.py` 14 passed; `_verify_hmac_v3` reads timestamp, nonce and `sha256(body)` and rejects skew > 300 s; `_nonce_seen_before` blocks a reused nonce |
| Unsigned heartbeat refused | same | **DONE** | `test_unsigned_heartbeat_is_rejected` + the dev-without-secret test now asserts `rejected` (the contract changed from 401 to 200+rejected) |
| Sender acts on a refused heartbeat | commit d6a249b | **was NOT DONE** | `heartbeat_service.send_heartbeat` ignored `status="rejected"` (set last_seen, cleared the error). Fixed on `review/particle1-2026-12-27` (`313bc93`) with `tests/test_review_fixes_20261227.py` |
| School side holds only the public key; no skip/bypass flags | rules | **DONE** | `grep -rn "verify=False\|SKIP_LICENSE\|BYPASS\|DEBUG_LICENSE\|ALLOW_ALL" backend/app` → nothing; `require_licensed_feature` used 27 times |
| One Alembic head; fresh upgrade; downgrade | task list | **DONE** | `alembic heads` → `b7c9d1e5a2f4` only; on PostgreSQL 16: `upgrade head` from empty OK, `downgrade -1` → `d8a3b1c5e7f2`, re-upgrade OK |
| Backend tests | task list | **DONE** | `pytest tests -q` → **1384 passed, 5 skipped, 0 failed** (5 skips = bash-guard tests on Windows) |
| Control Center backend tests | task list | **DONE** | **178 passed** on the integration branch; **197 passed** on this branch after the team portals (tests/test_team_portals.py 19) |
| Frontend typecheck + vitest | task list | **DONE** | tsc clean; `vitest run` → **290 passed / 39 files** |
| Task 1 — the restored login renders like the old one | task list | **DONE (browser)** | production build (`next build`, 244 pages) served by `node .next/standalone/server.js`; Playwright 1440x900 and 360x780: heading "Welcome Back", Email/Employee ID tabs, Email, Password, Sign In, Passkey, "Forgot your password?". Evidence: `docs/ai-notes/capy/EVIDENCE/login/login-en-1440.png`, `login-am-360.png` |
| Task 3 — the language switch actually switches the login copy | task list | **DONE (browser)** | same run: clicking አማርኛ gives heading "እንደገና በደህና መጡ" + label "የኢሜይል አድራሻ", survives a reload; Afaan Oromoo gives "Baga nagaan deebitan" + "Teessoo Imeelii". Evidence: `login-am-1440.png`, `login-om-1440.png`. Found and fixed in this pass: the welcome subtitle under the heading was hardcoded English |
| Mobile app | task list | **PARTIAL** | `tsc` failed with 16 missing token exports (merge defect); fixed here → tsc clean, `npm test` **438 passed**. Device/emulator flows NOT run |
| "24 pre-existing vitest failures were fixed" — how? | previous AI report | **DONE, mixed (code + tests)** | commit `7b4a7d7`: (1) `notification-bell.tsx` — real code fix (aria-label, paginated fetch, mark-read, role-gated navigation); (2) `backups/page.tsx` — real code fix (ConfirmDialog naming the file); (3) `super-admin/settings/page.tsx` — real code fix (14 label/control pairs). Two test files were rewritten to match the pages (`SuperAdminDashboard.test.tsx`, `FinanceDashboard.test.tsx`), keeping equivalent assertions on the same derived numbers |
| No test deleted or weakened vs the two source lines | task list | **DONE (no deletion)** | `git diff --diff-filter=D --name-only e542c15 HEAD -- 'backend/tests/*' ...` → empty; merges only added tests. The licence-authority tests changed expectations 401→`status="rejected"` because the contract changed (still asserting a refusal) |
| Secrets scan of tree and history | task list | **FAIL (owner action)** | `docs/ai-engineering/CURRENT_STATUS.md:139-145` holds real-looking `DB_PASSWORD`, `REDIS_PASSWORD`, `SECRET_KEY`, `MASTER_SETUP_KEY` (values not printed). Names only: rotate all four |
| `.gitignore` covers `.env*`, `*.pem`, `*.key` | task list | **DONE** | `git ls-files` shows only `*.env.example`; `.gitattributes` forces LF for `*.sh` (all `*.sh` blobs are LF) |
| Backup + restore script run, row counts compared | task list | **DONE after a fix** | JSON backup restore crashed on PostgreSQL (`PRAGMA foreign_keys=OFF`); fixed (`313bc93`); then backup → delete → restore on PG16 → `after restore: 1` row |
| Compose publishes only the front door | audit | **DONE** | school compose: nginx 80/443; CC compose: Caddy 443 + loopback 3001/8001; no DB/Redis/Docker socket |
| B1…B6 known open bugs | owner list | **NOT CHECKED** | need a running stack; list kept in TODO_NEXT.md |
| First-login flow end to end (CC creates school → licence → owner password → director forced change) | owner list | **NOT VERIFIED** | needs the local stack |
| Photos mandatory for staff/teachers/students | owner list | **NOT VERIFIED** | needs the local stack |
| Public exposure / default passwords in docs | audit | **PARTIAL** | `docs/ZENOVA_DEPLOYMENT_STATUS.md` still shows `ChangeMe123!` as a local bootstrap example (no production value) |

Measured again on 2026-12-27 19:50 UTC (capy/portals-i18n-2026-12-27):

- Control Center backend: **197 passed, 0 failed** (`pytest tests -q`).
- Control Center frontend: `tsc --noEmit` clean. `next build` was NOT run for the Control Center.
- School frontend: `tsc --noEmit` clean; `next build` → 244 pages, compiled in 83 s;
  login-page test 3 passed.
- The local `next dev` server on this Windows box does not hydrate any page
  (`/login`, `/offline`, 404 all have zero React handlers) — an environment
  problem, not the page: the production build hydrates and the language switch
  works. Screenshots are therefore from the production server.
- Control Center frontend `next build` now runs clean (Next 14.2.35, all routes
  including /team/[team], /team/[team]/login, /team/staff). Its login screen was
  driven in a browser: English -> አማርኛ -> reload (still Amharic) -> Afaan Oromoo.
  Evidence: `docs/ai-notes/capy/EVIDENCE/cc-login/`.

- Final i18n pass (after every batch merged): `node scripts/i18n_audit.mjs` ->
  frontend 12, control-center 0, mobile-app 0. School frontend `npx tsc --noEmit`
  clean, `npx vitest run` 290/290 (39 files), `npx next build` green. Control
  Center `npx tsc --noEmit` clean and `NEXT_PUBLIC_API_URL=/api/v1 npx next build`
  green. Mobile app `npx tsc --noEmit` clean, `npm test` 438/438 (its Afaan Oromoo
  dictionary and language cycle added in this pass).

- Tigrinya pass: `node scripts/i18n_ti_coverage.mjs` -> 285/285 files have a `ti` block.
  School frontend `npx tsc --noEmit` clean, `npx vitest run` 290/290, `npx next build`
  244 pages. Mobile app `npx tsc --noEmit` clean, `npm test` 438/438. Audit unchanged
  (frontend 12, control-center 0, mobile 0). REVIEW_TI.csv exported (3741 rows).
- Tigrinya in a real browser (production build, `next start` on :21502): the language switch
  shows English | አማርኛ | Afaan Oromoo | ትግርኛ; clicking ትግርኛ changes the login copy
  (heading "እንደገና እንቋዕ ብደሓን መጻእካ", label "ኣድራሻ ኢመይል", submit "ኣእቱ") and survives a reload.
  Screenshot: `docs/ai-notes/capy/EVIDENCE/login/login-ti-1440.png`. Mobile `npm test`
  438/438 and `npx tsc --noEmit` clean after the Tigrinya dictionary merge.
