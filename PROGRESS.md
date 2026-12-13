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
- [ ] Expired → view-only, reads allowed, renew recovers.
- [x] Suspend through the Control Center → school locks at the next heartbeat (`server_identities.remote_suspend=true`).
- [x] Reactivate → lock released. Needed a new `/license/reactivate` on the licence server (see `docs/LICENSE_FIXES.md` #3).
- [ ] CC unreachable → grace period → view-only → recovers.
- [ ] Second machine / cloned volume detected.
- [ ] Clock change does not extend the licence.
- [ ] Limits enforced (students, branches, modules).
- [ ] Linux path enforces the licence (the old note said the compiled check is Windows-only).
- [ ] No demo/bypass key anywhere (grep + removal).
- [ ] BRANCH licence behaviour.
- [ ] TRIAL licence behaviour.
- [x] Heartbeat reaches the Control Center and the school appears in the fleet view.

## 4. Fixes
- [x] Fixes documented in `docs/LICENSE_FIXES.md` (5 entries).
- [x] Runbook in `docs/E2E_TEST_RUNBOOK.md`.
- [x] Automated journey: `scripts/e2e/license_e2e.py` — **15/15** checks.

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

## Test status (2026-12-13)
- school backend: **991 passed**
- Control Center backend: **123 passed**
- licence server: **39 passed**
- frontend `tsc --noEmit`: exit 0 (checked earlier this session)
- live licence journey: **15/15**

## Next (in priority order)
1. Expiry, grace period, tamper, clock, cloned disk, limits — extend `scripts/e2e/license_e2e.py` and fix what fails.
2. Signing-key check (private key must not exist in the school image).
3. Branch and trial licences.
4. Rebuild the school backend image so the Control-Center-URL memory ships.
5. Then section 5: every page, every role.
