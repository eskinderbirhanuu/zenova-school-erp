# PROGRESS — end-to-end licence test and role-by-role page verification

Branch: `feature/e2e-license-verification`
Rule: tick a box only after the result is seen. One line per step: what was done,
result, files changed.

## 0. Progress file
- [x] PROGRESS.md created and committed. Files: `PROGRESS.md`.

## 1. Start both stacks for real
- [x] Control Center stack up (backend + frontend + DB). `control-center/docker-compose.yml`, API :8001, UI :3001, **200**.
- [x] School ERP stack up (backend + frontend + DB + Redis). `deploy/docker-compose.vps.yml`, HTTPS via nginx; throwaway test school on :8100/:3100.
- [x] Both healthy: school `/health/live` 200, `/ready` 200, `/` 307→login, migrations at head `c7f2a9e4b1d6`; CC backend 200, UI 200; licence server `/api/v1/license/ping` 200.
- [x] Real CC admin created with a freshly generated password (kept in `.local-test-credentials.txt`, git-ignored). `control-center/.env` must use `CC_ADMIN_EMAIL` / `CC_ADMIN_PASSWORD` — `SUPER_ADMIN_*` is not read by the compose file.
- [x] `docs/E2E_TEST_RUNBOOK.md` records the working commands.

## 2. School + licence in the Control Center
- [x] School "Test School Real 01" created (customer id 25, code `TSR-001`).
- [x] MAIN licence issued with limits (500 seats, expiry 2027-12-31). Licence id 16.
- [ ] Signing check: which key signs a licence, and that the school holds only the public key.
- [ ] BRANCH licence and TRIAL licence issued.

## 3. Activate and prove the licence is real
- [x] Activation through the installer: `verify-license` → valid, `initialize-main` → 201, `server_id` returned; admin login 200, `/auth/me` 200, `/dashboard/overview` 200.
- [x] Rejection cases: unknown key, malformed key, empty key, key bound to another school — all rejected with a clear message.
- [x] Expired → view-only, reads allowed, renew recovers. Live: authority expiry, `is_expired`, reads 200, NFC 403; after `POST /licenses/{id}/renew` the school adopts the new date and NFC answers 200. Fixed two bugs (row already `EXPIRED` was never revisited; renewal never reached the school).
- [x] Suspend through the Control Center → school locks at the next heartbeat (`server_identities.remote_suspend=true`).
- [x] Reactivate → lock released. Needed a new `/license/reactivate` on the licence server (see `docs/LICENSE_FIXES.md` #3).
- [x] CC unreachable → grace period → view-only → recovers. Live: valid with "offline grace" inside the limit, invalid past it (docker limit 15 days).
- [x] Second machine / cloned volume detected. Live: changed `hardware_id` → licence locked and a device change request filed.
- [x] Clock change does not extend the licence. New 24h high-water guard on `last_online_validation`; live: refused with the clock message.
- [x] Limits enforced. Seats: `app/services/seat_limit.py` + `409` on `POST /staff` when full (live). Licence-gated modules (NFC/QR/import/ID card) already refuse without a valid licence (live 403).
- [ ] Linux path enforces the licence (the old note said the compiled check is Windows-only).
- [ ] No demo/bypass key anywhere (grep + removal).
- [ ] BRANCH licence behaviour.
- [ ] TRIAL licence behaviour.
- [x] Heartbeat reaches the Control Center and the school appears in the fleet view.

## 4. Fixes
- [x] Fixes documented in `docs/LICENSE_FIXES.md` (5 entries).
- [x] Runbook in `docs/E2E_TEST_RUNBOOK.md`.
- [x] Automated journey: `scripts/e2e/license_e2e.py` — **34/34** checks (15 original + expiry, renewal, grace, grace limit, tamper ×2, clock, clone ×2, seats ×2, SQL applied).
- [x] Extra fixes this round: #6 renewal never reached an expired school, #7 stable wire fingerprint (school was rejected after every restart), #8 clock rollback guard, #9 seat enforcement, #10 NFC 500 on an unknown card. See `docs/LICENSE_FIXES.md`.

## 5. Every page, every role
- [ ] Users for each role created through the UI/API
- [ ] Director pages and workflow
- [ ] Admin pages and workflow
- [ ] Registrar pages (incl. CSV/XLSX import, NFC/QR, ID card print)
- [ ] Teacher pages (attendance, marks, assignments, timetable, messages)
- [ ] Finance pages (fees, invoice, payment, receipt, ledger)
- [ ] Student pages
- [ ] Parent pages
- [ ] Permission checks (other roles' URLs, other school's IDs)
- [ ] Playwright tests per role

## 6. Missing pages
- [ ] Gap list per role vs. daily jobs
- [ ] Missing pages built on real endpoints
- [ ] Earlier broken/half-finished code fixed

## 7. Security hygiene
- [ ] Secrets removed from docs, rotation list in AUDIT_REPORT.md
- [ ] Tenant isolation re-checked

## 8. Final gate
- [ ] Fresh start from scratch with the runbook
- [ ] Licence scenarios green (automated)
- [ ] Backend tests, frontend typecheck/lint/build, Playwright green
- [ ] No demo/bypass path left
- [ ] Docs accurate
- [ ] git clean on the branch, no secrets

## Test status (2026-12-13, after this round)
- school backend: **1011 passed** (991 + 20 new licence-scenario tests)
- Control Center backend: **123 passed**
- licence server: **39 passed**
- frontend `tsc --noEmit`: exit 0 (checked earlier this session)
- live licence journey: **34/34**

## Next (in priority order)
1. Signing-key check (private key must not exist in the school image). Note: `app/licensing/private_key.py` ships with the school backend and only raises unless a key is supplied; the live image has no key (the forged-`.lic` check proves a foreign key is refused).
3. Branch and trial licences.
4. Rebuild the school backend image so the Control-Center-URL memory ships.
5. Then section 5: every page, every role.
