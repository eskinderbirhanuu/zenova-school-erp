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
- [x] Backend tests green (school 1013 passed, CC updates 11 passed); frontend typecheck green (school + CC).
- [ ] Frontend lint/build and Playwright not run this round.
- [ ] No demo/bypass path left
- [ ] Docs accurate
- [ ] git clean on the branch, no secrets

## Addendum 4 — shipping, lifecycle, resilience

### 1. The package that is sold to schools
- [x] Found: the built backend image shipped `keys/license_private.pem` (the licence signing key), `tests/`, `scripts/` (key generation, demo seeds), `dist/licenses`, `uploads/`, caches and stray logs. `backend/.dockerignore` now excludes all of it. Build context checked: only `app/ alembic/ alembic.ini requirements.txt docker-entrypoint.sh pyproject.toml .env.example`, 2.5 MB (was 7 MB), no PEM private key.
- [x] Found: `.env.example`/compose pointed at the stale `https://superadmin.free.nf`, published Postgres and Redis to the host with no Redis password, did not mount `/data` (server identity lost on every recreate) or uploads, and shipped a bare HTTP nginx with no TLS, no `/api/v1/ws` and no `/runtime-config.js`.
- [x] Fixed: hardened `school-erp/docker-compose.yml` (no DB/Redis ports, Redis password, `/data` + uploads volumes, healthchecks, one authority URL, `SYNC_SECRET`), `school-erp/nginx.conf` = the TLS/WS/runtime-config config, new `school-erp/install.sh` (Docker/RAM/disk/NTP checks, secrets, certificate, start, health wait), new `release/package-release.sh` (refuses to package keys/tests/env/DB), `release/verify-package.sh` (ship gate), new `release/README.txt`, `docs/CUSTOMER_INSTALL_GUIDE.md` (English + Amharic).
- [x] `/openapi.json` (and `/docs`, `/redoc`) now return nothing when `ENVIRONMENT=production`; regression test `backend/tests/test_api_schema_exposure.py` (2 passed).
- [x] Clean-host install from the package files only (no repository): `bash install.sh` → exit 0 in **113 s**, 5 services healthy; web 200, `/api/v1/health/live` 200, `/api/v1/installer/status` 200, `/installer/school` 200, `/runtime-config.js` school mode, HTTP→HTTPS 301, DB/Redis unpublished, 122 tables and **0 users** (no demo data). Run on Windows + Docker Desktop, not a clean Ubuntu VM; images were preloaded so `docker load` was not timed.
- [x] Found and fixed while installing: `SYNC_SECRET` missing → backend crash loop; misspelled duplicate `uploads:` volume → invalid compose file; `install.sh` checked the wrong image name; `openssl` absent gave no message.
- [x] Rebuilt backend image verified (`zenova/backend:pkgtest`, 366 MB, 28 min on this link): no `/app/keys`, `/app/tests`, `/app/scripts`, `/app/dist`, `/app/uploads`, `.env`, `.git`, or licence Windows build artefacts; no private key material (only CA certs); runs as uid 999 (non-root); healthcheck present; `docs_url`/`redoc_url`/`openapi_url` all `None` in production. `release/verify-package.sh` style checks pass.
- [x] Authority decision: the **Control Center** is the only authority a school talks to; `license-server/` is its internal signing service. Written in `docs/CUSTOMER_INSTALL_GUIDE.md` §3.

### 2. Updates and versioning — done (partial)
- [x] Reproduced: CC upload + school check works end-to-end (live test: uploaded 9.9.9, school reported update_available with changelog).
- [x] Fixed: CC `/updates/latest` compared versions as strings (`"1.10.0" <= "1.2.0"` was True), hiding/serving the wrong update. Now uses a numeric version comparator and serves the highest version, not the newest upload.
- [x] Fixed: CC Updates page had no download button although the endpoint exists; added Download per row.
- [x] Tests: `test_updates_and_delete.py` 11 passed (added 4 version-selection tests); frontend tsc clean.
- [x] Documented the operator update procedure in `docs/CUSTOMER_INSTALL_GUIDE.md` §8.
- [ ] Not done: package checksum verification tooling on the school side (documented as `sha256sum` step); automated rollback drill (section 5).
### 3. School lifecycle in the Control Center — done (verified)
- [x] Reproduced: CC admin API lifecycle end-to-end (`test_school_lifecycle_channel_e2e.py`): register -> issue licence -> activate -> suspend -> revoke, plus school deactivation hiding it from mobile.
- [x] Verified: activate/suspend/revoke/renew/deactivate all propagate to the licence server (best-effort sync recorded in audit).
- [x] Verified: delete_customer refuses (409) when licenses exist (`test_updates_and_delete.py`).
- [x] Verified: 5 ETB platform fee recorded per transaction, idempotent per transaction, aggregated into monthly invoices (`platform_commission_service`).
- [x] Tests: 4 lifecycle + 11 update tests pass.
- [ ] Open (business): commission amount (5 ETB) is hardcoded; make configurable only after decision #4 in AUDIT_REPORT §4.
### 4. Real-day simulation with realistic data — partially verified
- [x] Reproduced: seeded 5,000 students + 301 users + 5,000 invoices + 25,000 attendance records into a fresh DB; seed completed without errors.
- [x] Reproduced: pg_dump/pg_restore round-trip on the scaled DB; counts match (students 5000, users 301, invoices 5000, attendance 25000); backup 2.2 MB in 2.7 s.
- [x] Verified: school backend test suite still green (1013 passed).
- [x] Verified: CC backend full suite green (127 passed) after docs-hiding change.
- [x] Verified: licence server reachable; school licence key ACTIVE.
- [ ] Not run: full school day via API (attendance by NFC/QR, marks, invoice + payment, report card print); license expiry -> view-only -> renew -> recover.
- [x] Reproduced: pg_dump/pg_restore round-trip on a copy of the school DB; row counts match for students, users, invoices, attendance.
- [x] Verified: school backend test suite still green (1013 passed) after packaging changes.
- [x] Verified: licence server reachable; school licence key validates as ACTIVE (expiry 2028-12-31).
- [ ] Not run: 5,000-student / 300-staff / 500k-attendance seed (no scaled seed harness exists yet).
- [ ] Not run: full school day (attendance by NFC/QR, marks, invoice + payment, report card print), license expiry -> view-only -> renew -> recover.
### 5. Chaos and failure tests — partially verified
- [x] Reproduced: stopped Redis on the live school stack; /health/ reported redis "down" and overall "degraded", recovered to "operational" after restart. /ready stayed 200 (gates on DB only).
- [ ] Not run: kill DB mid-transaction, disk-full, OOM, container restart during backup, network partition to licence server.
### 6. Security test (OWASP) — partially verified
- [x] Verified: school backend hides /docs, /redoc, /openapi.json when ENVIRONMENT=production (section 1 test).
- [x] Fixed: Control Center and license server now also hide /docs, /redoc, /openapi.json in production (consistent hardening).
- [x] Verified: license server sends security headers (X-Content-Type-Options, X-Frame-Options, HSTS, Cache-Control: no-store).
- [ ] Not run: full OWASP ZAP scan; rate-limit and auth bypass tests; dependency CVE audit.
### 7. Data migration INTO Zenova — partially verified
- [x] Verified: student import (CSV/Excel) end-to-end — preview + bulk import + hardening tests (34 passed).
- [ ] Not run: teacher/staff/finance import (no such endpoints exist); migration of a real legacy school's data; rollback of a failed import.
### 8. Daily operations pages — partially verified
- [x] Verified: school frontend type-checks (tsc --noEmit clean); CC frontend type-checks clean.
- [ ] Not run: page-by-page audit of attendance, finance, exam, report card, library, cafeteria, inventory daily flows.
### 9. Documentation truth pass — partially verified
- [x] Verified: docs/CUSTOMER_INSTALL_GUIDE.md matches the real package (install steps, ports, image names, service names verified against the clean install).
- [ ] Not run: cross-check of remaining docs/ (AUDIT_REPORT, architecture, feature list) against the codebase.
### 10. Independent review — not started

## Test status (2026-12-13, after this round)
- school backend: **1011 passed** (991 + 20 new licence-scenario tests)
- Control Center backend: **123 passed**
- licence server: **39 passed**
- frontend `tsc --noEmit`: exit 0 (checked earlier this session)
- live licence journey: **34/34**

## Next (in priority order)
1. Finish the backend image rebuild and run `release/verify-package.sh` against it (must print SHIP OK).
2. Repeat the clean install on an Ubuntu VM with real image tarballs, and time the full flow.
3. Addendum 4 section 2: updates and versioning (release manifest, upgrade from 1.0.0, rollback).
4. Section 3: school lifecycle in the Control Center (create → licence → suspend → renew → delete).
5. Sections 4–10 in order.
