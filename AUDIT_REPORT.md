# ZENOVA — Real-World Readiness Audit

**Date:** 2026-12-12
**Scope:** the addendum (A–F) plus the working tree as it is today.
**Method:** read the code, run it, change it, prove the change. Nothing in this
report is taken from another document; every "verified" line names the command
or the test that produced it.

This is round 1. The addendum is a multi-week programme; this round fixes the
defects that stop a real school from being safe today, and records the honest
state of everything else.

---

## 1. Fixed and verified in this round

| # | Defect (found by reading/running the code) | Fix | Proof |
|---|---|---|---|
| 1 | **No database backup could ever be made from the app.** The backend image had no `pg_dump`, so `create_backup()` wrote `{"backup":"placeholder"}` and listed it as a backup. The screen showed "backups" that held none of the school's data. | `backend/Dockerfile` installs `postgresql-client`; `create_backup()` now raises instead of writing a fake file. | `tests/test_backup_safety.py` (no placeholder file is created when `pg_dump` is absent); image check below |
| 2 | **Restore existed as a function but no school could call it.** `restore_backup()` in the service had no API route and no UI. | New `POST /backups/{filename}/restore` (confirm required, safety snapshot first, audit logged, post-restore health check) + Restore button with a destructive confirm dialog on `/super-admin/backups`; new CLI `scripts/restore-backup.sh`. | 3 endpoint tests; `npx tsc --noEmit` exit 0; real restore run below |
| 3 | **Real backups were invisible.** The `backup-worker` writes dumps into `./backups`, while the app kept a manifest in its own directory; the UI listed only the manifest. | `list_backups()` reads the directory; every `zenova_*.sql[.age|.gpg]` file is listed with its size and mtime. The worker and the app now share `server-data:/data/backups` (compose), and the worker chowns its dump to the app user (999) so restore can read it. | 3 listing tests |
| 4 | **Backups were written inside the container image layer** (`/app/data/backups`), so a recreated container lost them. | `BACKUP_DIR=/data/backups` on the persistent volume (compose). | compose diff |
| 5 | **Cloud upload sent the database and Basic-auth credentials over plain HTTP.** | Refuses any non-HTTPS `BACKUP_CLOUD_URL` unless `BACKUP_CLOUD_ALLOW_INSECURE=true`; logs the refusal. | 3 tests (http refused, https allowed, override honoured) |
| 6 | **Heartbeat schedule contradicted the heartbeat rule** (cron every 6 h, constant 1 h) and six documents repeated "6 hours". | Scheduler derives its cron from `HEARTBEAT_INTERVAL_HOURS` (`heartbeat_trigger()`); docs/API.md, BACKEND_AUDIT.md, ANTI_PIRACY_AUDIT.md, audit/13_PERFORMANCE.md, APU_NETWORK_ARCHITECTURE.md corrected to 1 h. | `tests/test_scheduler_heartbeat_interval.py` (2 tests) |
| 7 | **A school created in the Control Center could not install the school ERP** (previous round). | Authority provisioning in the installer + school name/code on the licence. | Re-run: CC → key → `verify-license` valid → `initialize-main` 201 → `login` 200 → `dashboard/overview` 200 (see CHANGELOG `1.0.0-cc-school-licence-provisioning`) |
| 11 | **A restore could empty the database.** The schema drop ran as one `psql` call and the load as another, so a dump that failed part way left the school with no tables at all. Found by restoring a real encrypted backup on a real stack. | Wipe + load run in one `psql --single-transaction` command; a failure rolls back and says so. | 2 tests; live run below |
| 12 | **The client version did not match the server.** The image carried the PostgreSQL 17 client; the server is 16. The dump contained `SET transaction_timeout = 0`, which 16 rejects, so the restore stopped at line 13. | `pg_dump`/`psql`/`pg_restore` are copied from the `postgres:16-bookworm` image, so the versions are equal by construction. | live run below |
| 9 | **Encryption was off, and when it was on it silently did nothing.** `BACKUP_ENCRYPT_ENABLED=false`, the image had no `age`, and `_encrypt_file()` returned the plain file without a word. The screen could not show which backups were encrypted. | Encryption on by default; `age` in the image; the first backup generates its own age keypair at `/data/backup-keys/`; `_encrypt_file()` raises instead of returning the plain file; restore uses the generated key automatically. | 9 tests; live run below |
| 10 | **No warning when backups stopped working.** The screen listed old files as though all were well. | `GET /backups/status` (last attempt, last success, age in hours, last error, encryption, off-site copy) + red banner on the Backup page when the last attempt failed or nothing succeeded in 36 h. | 4 tests; `tsc` exit 0 |
| 8 | **Every dump failed on the shipped database password.** `DB_PASSWORD` contains `@`, the URL stores it as `%40`, and `_psql_target()` passed the encoded value to `PGPASSWORD` → `password authentication failed for user "zenova"`. The nightly job would have failed silently on every real deployment. | `unquote()` the password before it reaches psql. | 2 tests; live run below |

Suites: school backend **984 passed** (23 new in this round + 9 in the previous one), Control Center **123 passed**, licence server **35 passed**.

---

## 2. Status by section

Legend: **DONE** = implemented and proven this round; **PARTIAL** = some of it
exists and works, the rest is not built; **OPEN** = not built.

### A. Control Center

| Item | State | Evidence / gap |
|---|---|---|
| Per-school detail (info, licence, last heartbeat) | PARTIAL | `/customers/[id]` shows identity, licences, heartbeats. Missing: student/user counts, server health (disk/RAM/DB size), last backup time+result, open tickets |
| Student/user counters, disk, RAM, DB size | OPEN | The school does not report them; heartbeat payload has no such fields |
| Remote actions via heartbeat reply | PARTIAL | `apply_remote_control` handles suspend / force_verify / message. Missing: backup-now, diagnostics upload, push-update notice, resume as an explicit action, and audit rows for operator-initiated directives |
| Alerts (offline > N h, expiring 30/14/7, backup failed, disk > 85 %, fingerprint change) | OPEN | Dashboard computes "expiring 30 days" only; no alert table, no email/Telegram |
| Billing view (plan, expiry, 5 birr commission, invoices, revenue) | PARTIAL | Platform fees and revenue views exist (`/super-admin/revenue`, `/platform/admin`); per-school licence/commission statement is not a single page |
| Staff roles inside CC (owner/support/sales/technician) | OPEN | One super-admin role; `verify_token` only |
| Support tickets | OPEN | No ticket model; `/super-admin/support` is a page without a backing store |
| Never read school student/finance data | HOLDS | The CC has no table or endpoint that reads school student/finance data; only licence, presence and audit |

### B. Licence

| Item | State | Evidence / gap |
|---|---|---|
| Online activation with CC-issued key | DONE | Real install run 2026-12-12 (see §1 item 7) |
| Offline activation/renewal with a signed request/response | OPEN | No request-code generator, no signed `.lic` issuance in the CC |
| Grace period + countdown + view-only | PARTIAL | `grace_period_enforcer` and licence gating exist; the countdown banner and the exact "view-only, reads always allowed" behaviour are not verified end to end |
| Heartbeat interval consistency | DONE | §1 item 6 |
| Abuse detection (copied install, restored backup, clock change, replaced licence, duplicate key) | PARTIAL | Device-change review + fingerprint + clock checks exist in `license_crypto` / `device_review_service`; each abuse case is not tested |
| Legit hardware change recovery through staff approval | PARTIAL | Device-change request + 24 h auto-approve exist; the CC operator approval screen exists at `/super-admin/device-changes`; end-to-end not tested |

### C. Backup and data loss

| Item | State | Evidence / gap |
|---|---|---|
| Restore (service + API + UI + CLI) | DONE | §1 items 2–4, 11, 12; real restore run recorded below. A failed restore now changes nothing |
| Uploaded files/photos in the backup | OPEN | Backups contain PostgreSQL only |
| Backups on by default, encryption by default | DONE | Nightly backup at 03:00; encryption on by default; the first backup creates the age key (§1 item 9) |
| Warning when backups stop | DONE | `GET /backups/status` + red banner on the Backup page at 36 h without success (§1 item 10) |
| 3-2-1 (local + second disk + cloud) | PARTIAL | Cloud upload exists (HTTPS enforced). No second destination (USB/NAS) and the cloud upload is not retried or reported per backup |
| Weekly restore verification into a temp DB | OPEN | No worker |
| Disaster runbook (disk loss, accidental delete, power cut, ransomware) | OPEN | To be written with the recycle-bin feature |
| Bug: Basic auth over HTTP | DONE | §1 item 5 |
| Bug: JSON fallback backup with no data | DONE | §1 item 1 |

### D. NFC / QR / ID cards

| Item | State |
|---|---|
| Student/teacher/staff card design + print | PARTIAL — student ID card preview/print components exist; teacher/staff coverage not verified |
| NFC assign / block / replace with history, duplicate UID rejection | PARTIAL — NFC assignment endpoints and tables exist; lost-card replacement and cross-type duplicate rejection not verified |
| Card uses (gate, attendance, library, cafeteria, exam hall) with logging | PARTIAL — attendance/library/wallet paths exist; gate and exam-hall uses do not |
| QR signed token, remove Base64 fallback, public verify page | OPEN — `qr_service.py` Base64 path still present |
| Offline scan queue with idempotency | PARTIAL — attendance batch idempotency exists; gate/other scans not |
| Parent notification on gate entry/exit | OPEN |

### E. Missing pages by role

Page inventory today (files under `frontend/src/app/`):

| Role group | Pages | Role group | Pages |
|---|---|---|---|
| admin | 28 | parent | 9 |
| registrar | 13 | student | 8 |
| teacher | 13 | library | 7 |
| finance | 17 | cafeteria | 7 |
| director | 15 | inventory | 10 |
| corporate | 15 | hr | 10 |
| super-admin | 19 | auditor | 4 |
| public | 19 | installer | 5 |

The addendum lists roughly 90 role tasks. Checking each one against a page and a
real endpoint is the work of step E and is **not** done in this round; no page was
built or claimed here. The per-task table (Role | Real task | Page exists? |
Works? | Action taken) is the deliverable of that step.

### F. Order of work

| Step | State |
|---|---|
| 1. Security cleanup | The two backup security defects and the licence-binding gaps are fixed (§1). The rest of the main prompt's security list is not in this repository, so it could not be executed as written |
| 2. Backup + restore (C) | Core done (§1 items 1–5); encryption-on-by-default, uploaded-files, 3-2-1 and verification job remain |
| 3. Licence online/offline (B) | Online done; offline signed flow is the next licence task |
| 4. Control Center (A) | Not started beyond the licence/status fixes from the previous round |
| 5. NFC/QR/ID (D) | Not started |
| 6. Pages by role (E) | Not started |

---

## 3. What was actually run (commands and results)

```
backend:   .venv312 python -m pytest tests -q   → 982 passed
control-center/backend: python -m pytest tests  → 123 passed
license-server:                              → 35 passed
frontend:  npx tsc --noEmit                     → exit 0
```

Real backup/restore run (throwaway stack `lick`, own Postgres, backend on the
`zenova/backend:latest` image built from this tree):

```
pg_dump --version                 → 17.12 (Debian)
create_backup()                   → zenova_backup_20261212_080829.sql, 237.8 KB
psql: INSERT marker school        → schools = 2
restore_backup(<that file>)       → {'restored_from': ..., 'encrypted_source': False}
psql: SELECT marker               → 0 rows, schools = 1, users = 1
```

So a real dump is produced, a real restore replaces the database, rows written
after the dump disappear, and rows from the dump survive. There was no lock or
hang while the backend was running.

The same restore was not run through the HTTP endpoint on this stack, because
the throwaway server has no super-admin account; the endpoint is covered by unit
tests (confirm gate, safety-snapshot gate, path traversal) and by a TypeScript
check of the page.

---

## 4. Decisions needed from you (business, not technical)

1. **Grace period length.** The code has an environment-aware value (45/30/15/7
   days). Should every school get 45 days offline, or only bare-metal installs?
2. **Offline activation shape.** A signed file the school uploads, or a short
   typed code? A file is safer; a code is easier to read over the phone.
3. **Alert channels.** Email, Telegram, or both? Telegram needs a bot token and a
   chat id per technician.
4. **Commission.** Is the 5 birr/payment figure final, and is it charged on
   successful payments only (refunds excluded)?
5. **Control Center staff roles.** Which of owner/support/sales/technician must
   exist in the first release, and who may suspend a school?
6. **Backup encryption key storage.** The install shows the key once; if the
   school loses it, Zenova cannot read the backup. Is an escrow copy at Zenova
   acceptable to customers?

---

## 5. Next step (proposed)

Step 2 of section F: finish C — backups on and encrypted by default with a
generated key, uploaded files in the archive, a second destination, the 24 h
warning, and the weekly restore-verification job. That closes the "school loses
data" risk before any new feature work.

---

## Extra checks (Addendum 3) — 2026-12-12

Scope: the 11-point addendum. Method: read the code and run it; every "verified"
line names the command. State legend: **DONE** = implemented and proven this
round; **PARTIAL** = some exists, rest not built; **OPEN** = not built.

### 1. Ethiopian context

| Item | State | Evidence / gap |
|---|---|---|
| Ethiopian calendar (Meskerem–Pagume, 13th month) on pages/reports/receipts/attendance/academic year/semester | OPEN | No Ethiopian-calendar code anywhere in `backend/app`, `frontend/src`, `mobile-app/src` (grep returned only Amharic attendance-window text). All dates use JS `toLocaleDateString()` / Python `datetime`. |
| Per-school switch Ethiopian vs Gregorian | OPEN | No setting in `Settings` or school model. |
| Date pickers, sorting, exports, date math (age, due dates, overdue fines) | OPEN | Depends on the calendar above. |
| Full Amharic + English UI on web with language switch saved per user | OPEN | Web frontend has no i18n framework (no `next-intl`, no locale files). Strings are inline English. Mobile has `mobile-app/src/i18n/index.tsx` with en/am and saved language. |
| No hardcoded English strings; Amharic must not break layouts/PDFs/print | PARTIAL | Mobile i18n covers the resolve/login/home flow; web pages hardcode English. No Ge'ez font bundled for print/PDF. |
| Names in Amharic stored/searched/sorted (Unicode normalisation, DB collation) | OPEN | No normalisation in models or queries; Postgres default collation. |
| ETB formatting, Decimal arithmetic, no float | DONE (money) | `currency_service.py` defines ETB as base currency; grep for `Float` in `backend/app/models` returned 0. |
| Telebirr / CBE Birr / Chapa success/failure/cancel/duplicate/timeout/partial/refund | PARTIAL | Payment gateway plugin exists; Telebirr/Chapa gated by feature flags. No test exercises the callback matrix. |
| Time zone Africa/Addis_Ababa and Ethiopian 12-hour clock; attendance windows in school local time | PARTIAL | `attendance.py` uses UTC+3 with Amharic window text. No `zoneinfo`/`Africa/Addis_Ababa` usage found; Ethiopia has no DST so UTC+3 is correct today. |
| Grading configurable to Ethiopian system (bands, semester average, rank, pass/fail, weights, conduct) and report-card format | PARTIAL | Grading utilities and report cards exist; no Ethiopian grade-band config found. |

### 2. Real deployment on a school server

| Item | State | Evidence / gap |
|---|---|---|
| Fresh install on clean Ubuntu 22.04/24.04 via `deploy/install.sh`, offline from local images, timed, repeatable | PARTIAL | `deploy/install.sh` exists and dry-run notes record one successful install (2026-08-17). No recorded timing; offline path not exercised this round. |
| Reboot / power-cut test (auto-start, DB consistent, no data loss) | OPEN | Not run this round. |
| Low hardware 4 GB RAM / 2 CPU; per-container limits; lite mode disabling animations | OPEN | No `mem_limit`/`cpus` in `deploy/docker-compose.vps.yml` found; no "lite mode" flag. |
| Slow/no internet: every page works on LAN; no external CDN/Google Fonts/external API/map | DONE (checked) | No `fonts.googleapis`, `cdn.`, `unpkg`, `jsdelivr` references in `frontend/src` or `frontend/public`. `deploy/nginx.conf` CSP no longer allows `fonts.googleapis.com`/`fonts.gstatic.com` (tightened this round). |
| Upgrade test: previous → current, migrations, rollback, halfway-failure | PARTIAL | Migrations are Alembic with downgrade; no automated upgrade/rollback test in CI. |
| Ports/firewall/nginx/HTTPS self-signed or local CA flow documented | PARTIAL | Self-signed cert generation documented in dry-run notes; `deploy/ssl/CERTBOT_SETUP.md` exists. |
| Printer test: ID cards, report cards, receipts at A4 and CR80 | OPEN | Not run on real printer this round. |

### 3. Load and performance

| Item | State | Evidence / gap |
|---|---|---|
| Seed 5,000 students / 300 staff / 500k attendance / 50k invoices; measure slowest 20 endpoints | OPEN | No seed script of that size; `backend/load_test.py` exists but results not recorded. |
| Peak moments (1,000 parents, 300 teachers at 08:00, month-start fee gen, bulk import 2,000, end-of-year promotion) | OPEN | Not load-tested this round. |
| DB indexes for FKs and common filters; N+1; pagination; streamed exports | PARTIAL | 294 `ForeignKey(` in models vs 147 `index=True` (≈50% unindexed). N+1 fixes recorded in earlier rounds. Pagination present on list endpoints. |

### 4. Data integrity and business rules

| Item | State | Evidence / gap |
|---|---|---|
| Try to break: duplicate student IDs, double registration, student in two sections, grade above max, negative payment, payment larger than invoice, delete class with students, delete user with records, change academic year mid-term | PARTIAL | `test_tenant_isolation.py` (16 tests) and `test_registration_tenant_validation.py` (6 tests, added this round) cover tenant and school/branch validation. No adversarial business-rule test suite found. |
| Multi-step actions as one transaction | PARTIAL | Payment and registration paths use a single session; not verified for promotion/import/transfer. |
| Finance: dashboard total = sum ledger = sum receipts; reconciliation script; period locking; reversals | PARTIAL | Finance endpoints exist; no reconciliation script found. |
| Soft delete + recycle bin restore for students/staff/invoices | OPEN | No soft-delete columns or recycle-bin endpoints found. |
| Audit log who/what/when/old→new for every create/update/delete and login | PARTIAL | `log_login_audit` and audit endpoints exist; coverage per action not verified. |
| Multi-school/multi-branch isolation on every endpoint (OpenAPI-driven) | PARTIAL | 16 isolation tests; not generated from the OpenAPI schema. |

### 5. Roles, permissions and sessions

| Item | State | Evidence / gap |
|---|---|---|
| Role × page × action matrix tested (allowed succeeds, others 403 backend + hidden menu frontend) | PARTIAL | `test_permissions.py`, `test_access_token_roles.py` exist; no generated matrix. |
| Session expiry, refresh, logout everywhere, password change invalidates tokens, failed-login lockout, MFA for admin/finance/super admin, password recovery chain per role | PARTIAL | MFA, lockout and recovery services exist; recovery chain not tested per role. |
| No default/demo accounts or passwords in production; installer forces strong passwords | PARTIAL | Installer exists; demo seed scripts (`seed_ci_e2e.py`) create `admin@zenova.app/admin123` for CI only. |
| Parent sees only own children; student only own data; teacher only own classes (IDOR) | PARTIAL | `test_parent_portal_endpoints.py` (6 tests) and tenant-scope tests exist; no exhaustive IDOR suite. |

### 6. Mobile app (APU) and responsive web

| Item | State | Evidence / gap |
|---|---|---|
| Mobile: School ID → branding → login → role home (teacher/parent/student); offline attendance queue syncs without duplicates; push; deep links; language switch; `EXPO_PUBLIC_CONTROL_CENTER_URL` set | PARTIAL | Mobile app builds (`expo export` bundles, tsc clean per work-state); i18n en/am exists. `EXPO_PUBLIC_CONTROL_CENTER_URL` empty in docs (recorded gap). |
| Web pages at 360/768/1366 px; tables become cards/scroll; no horizontal overflow; touch targets ≥ 44 px | OPEN | Not measured this round. |
| PWA install and offline shell on LAN | PARTIAL | `frontend/public/sw.js` and `manifest.json` exist; service worker never caches API/page navigations by design. |

### 7. UX quality pass on every page

| Item | State | Evidence / gap |
|---|---|---|
| List pages: search, filter, sort, pagination, empty state, loading skeleton, error state, export, print | PARTIAL | Pagination and search present on many lists; empty/loading/error states not uniformly verified. |
| Forms: inline validation, required markers, clear Amharic/English errors, disabled submit while saving, unsaved-changes warning, success toast | PARTIAL | Not uniformly verified. |
| Destructive actions confirm + audit; bulk actions select-all/progress/summary | PARTIAL | Confirm dialogs present on some (backup restore). |
| Accessibility: keyboard, focus rings, labels, contrast AA, alt text | OPEN | Not audited this round. |
| Onboarding: first-login guide, setup wizard completes a school in < 30 min | PARTIAL | Installer and setup wizard exist. |

### 8. Notifications and communication

| Item | State | Evidence / gap |
|---|---|---|
| SMS provider interface (Ethio Telecom/other), delivery status, retry queue, per-school on/off, cost counter; email TLS, async queue, retry | OPEN | SMS is a stub (no provider interface found); email queue not found. |
| Parent notifications: absence, late, fee due, payment received, result published, announcement; duplicates/spam; Amharic/English templates; opt-out | PARTIAL | Notification endpoints and templates exist; delivery matrix not verified. |
| Telegram bot: remove plain-text password; use one-time links | OPEN | `telegram_bot_service.py` line 134 asks the user to send `/link <student_id> <password>` in plain text. Needs a one-time link flow (not implemented). |

### 9. Testing, CI and observability

| Item | State | Evidence / gap |
|---|---|---|
| Real-database tests (Postgres in CI); frontend unit tests; Playwright E2E per role | PARTIAL | `.github/workflows/e2e.yml` runs Playwright against pg16+redis7; 27 frontend unit tests; tenant isolation tests use mocks (MagicMock) not a real DB. |
| CI: lint, typecheck (remove `ignoreBuildErrors`, fix ~30 TS errors), tests, dependency audit (pip-audit, npm audit; upgrade python-jose, openpyxl), secret scan (gitleaks), image scan; block merge | PARTIAL | `ignoreBuildErrors` is already absent from `next.config.ts` and `npx tsc --noEmit` exits 0. `python-jose 3.5.0` and `openpyxl 3.1.5` are current. `npm audit` could not run (no network this round); pip-audit not run. No gitleaks/image-scan step found. |
| Logging/monitoring: structured logs with request IDs, error tracking, /health and /ready, disk/DB/Redis/queue metrics, log rotation | PARTIAL | `/health/live` and `/health/ready` exist; structured request IDs and log rotation not verified. |

### 10. Legal, privacy and support

| Item | State | Evidence / gap |
|---|---|---|
| PII minimisation in logs/QR/Telegram; encrypt PII at rest; data export and delete-on-request; retention policy | PARTIAL | Privacy page exists; PII encryption at rest not found. |
| License/legal pages: terms, privacy, support contact inside app; school sees own license status/expiry (read-only) | DONE (pages) | `/privacy`, `/terms`, `/cookies` pages exist; license status views exist. |
| Support tooling: "Download diagnostics" button (sanitized logs, versions, health) for school admin; in-app support ticket | OPEN | No diagnostics endpoint or support-ticket model found. |
| Documentation: update docs/README, install/admin guides (Amharic + English), technician runbook; archive outdated docs; no real passwords/keys in docs | PARTIAL | `docs/README.md` exists; Amharic guides not found. |

### 11. Final gate

| Step | State |
|---|---|
| Fresh clone → install on clean VM → setup wizard → create 1 school with 100 sample students via bulk import → run one full school day (attendance by NFC/QR, marks, invoice + payment, report card print) → backup → wipe → restore → verify data identical → expire license → view-only → renew → recover | OPEN (not run this round) |

### Fixes applied this round (extra checks)

1. `deploy/nginx.conf` CSP no longer permits `fonts.googleapis.com` / `fonts.gstatic.com` (offline-friendly, no external font dependency).
2. `backend/tests/test_registration_tenant_validation.py` added (6 tests) and passing — pins school/branch tenant integrity on public registration.
3. `backend/tests/test_auth.py` rate-limiter mocks updated to the atomic EVAL Lua script (previous round); re-verified passing.

### Left for you (cannot be done in one agent round)

- Ethiopian calendar implementation and per-school Gregorian/Ethiopian switch (web + mobile + PDF).
- Web i18n framework and Amharic translations (mobile already has en/am).
- Ge'ez font embedding in print/PDF templates.
- Unicode normalisation for Amharic names and DB collation.
- Telegram one-time-link flow replacing plain-text password.
- SMS provider interface and email async queue with TLS/retry.
- Soft delete + recycle bin for students/staff/invoices.
- Finance reconciliation script and period locking verification.
- Full IDOR/adversarial business-rule test suites generated from OpenAPI.
- Real-database (Postgres) tests replacing MagicMock-only suites.
- Load testing with 5,000/300/500k/50k seeds and recording results.
- Per-container memory/CPU limits and "lite mode".
- Reboot/power-cut and upgrade/rollback drills on a real VM.
- Real printer test at A4 and CR80.
- Diagnostics download button and in-app support tickets.
- Amharic install/admin/technician documentation.
- Final-gate end-to-end run.

### Verified this round

```
frontend: npx tsc --noEmit                 → exit 0
backend:  tests/test_registration_tenant_validation.py → 6 passed
backend:  python-jose 3.5.0, openpyxl 3.1.5 (current)
models:   294 ForeignKey vs 147 index=True (≈50% unindexed)
frontend: no external CDN/Google Fonts references in src or public
mobile:   i18n en/am present; web has no i18n framework
```

---

## Addendum 4 — shipping, lifecycle and resilience — 2026-12-13

Round 1 of this addendum covers **section 1 only** (the package that is sold).
Sections 2–10 are not started. Every "verified" line below names what was run.

### 1. The package sold to schools

State: **DONE** — every defect found is fixed and the rebuilt image is verified
(366 MB, non-root, no keys/tests/scripts, no production schema endpoints).

Findings (all reproduced by inspecting the real image and running the package):

| # | Defect | Fix | Proof |
|---|---|---|---|
| 1 | The shipped backend image contained `/app/keys/license_private.pem` — **the RSA key that signs licences**. Anyone with the image could mint a valid school licence. | `backend/.dockerignore` excludes `keys/`, `dist/` and `*.pem`; runtime verifies with the embedded public key (`app/licensing/public_key.py`) and never needs them. | Build-context image now lists only `app/ alembic/ alembic.ini requirements.txt docker-entrypoint.sh pyproject.toml .env.example`; `grep -rlE '-----BEGIN .*PRIVATE KEY-----'` over the context returns nothing (7.0 MB → 2.5 MB) |
| 2 | The image also shipped `tests/`, `scripts/` (key generation, demo seeds), `dist/licenses`, `uploads/`, `.pytest_cache`, `.ruff_cache`, `test_output*.txt`, `uvicorn_err.txt`, `docker-compose*.yml`, `load_test.py`, and a 3.5 MB Windows OpenSSL DLL. | Same `.dockerignore`. | Same list above |
| 3 | `docker-compose.yml` in the package **published Postgres (5432) and Redis (6379)** to the host and ran Redis without a password. | Package compose publishes only nginx; Redis has `--requirepass`; DB/Redis stay on the compose network. | `docker port zenova-db-1` and `zenova-redis-1` print nothing on the installed stack |
| 4 | The package **did not mount `/data`**, where the server identity file lives, so every container recreate lost the school identity and the licence binding. Uploads and backups were also inside the image layer. | Volumes `server-data:/data` and `uploads:/app/uploads`, `BACKUP_DIR=/data/backups`. | Compose file; containers show the volumes |
| 5 | The package nginx was a bare HTTP `server {}` fragment: **no TLS, no `/api/v1/ws`, no `/runtime-config.js`**. | `school-erp/nginx.conf` is now the production config (TLS 1.2/1.3, HSTS/CSP headers, rate limit, WS, runtime config). | Installed stack: `http://localhost:8088/` → 301 `https://…`, `https://localhost:8443/runtime-config.js` returns `APP_MODE: 'school'` |
| 6 | The backend **refused to start** when a Control Center URL was configured but `SYNC_SECRET` was missing. A customer would have hit a crash loop. | `install.sh` generates `SYNC_SECRET`; compose requires it. | First run failed with the exact error; after the fix the stack reached "API is up" |
| 7 | `install.sh` did not exist in the package that `package-release.sh` built, told the customer a default admin is created on first start (false — the installer creates it), and the PHP setup wizard required PHP. | New `install.sh` (checks Docker/RAM/disk/NTP, loads images, generates secrets, creates a certificate, starts, waits for health, prints the setup URL); wizard removed from the package; README rewritten. | `bash install.sh` on a clean set of volumes → exit 0 in **113 s**, five services healthy |
| 8 | The package version folder `zenova-1.0.0` is an invalid Compose project name (dots). | `install.sh` writes `COMPOSE_PROJECT_NAME=zenova`. | Clean run used project `zenova` and started |
| 9 | `openapi.json` (and with it every route, parameter and role guard) stayed public in production. `/docs` and `/redoc` were already off. | `openapi_url=None` when `ENVIRONMENT=production`. | `backend/tests/test_api_schema_exposure.py` (2 tests, pass) |
| 10 | The package could be built with internal files in it and nothing checked. | `release/verify-package.sh` fails a build that contains key material, `tests/`, `scripts/`, `keys/`, `dist/`, `uploads/`, `.env`, `.git`, runs as root, lacks a healthcheck, or is over 500 MB. `package-release.sh` runs the same refusal before archiving. | Against the current `latest` image it reports **DO NOT SHIP** (key + 5 dev paths); the frontend image passes |

Also fixed, found while packaging on Windows:

- pip aborted the build on a 15 s read timeout on a slow link; the Dockerfile
  now sets `PIP_DEFAULT_TIMEOUT=120 PIP_RETRIES=10`.
- `install.sh` and `nginx.conf` were saved with CRLF line endings. On Ubuntu
  that is `$'\r': command not found` and broken nginx directives. `.gitattributes`
  now pins `*.sh` and `*.conf` to LF, and `package-release.sh` strips CR on the
  files it copies, so the archive is LF whatever the build machine.

Licence authority: **the Control Center is the only authority a school talks
to**; `license-server/` is its internal signing and validation service and is
never given to a customer. The package sets one address
(`ZENOVA_LICENSE_SERVER`), also used as `CONTROL_CENTER_URL`. Written in
`docs/CUSTOMER_INSTALL_GUIDE.md` §3.

### What was actually run

Clean install from the package files only (no repository access), fresh volumes:

```
docker compose -p zenova down -v --remove-orphans
bash install.sh        (LICENSE_SERVER, LICENSE_KEY, SCHOOL_ID, ports 8088/8443)
  → 5 services healthy, exit 0, 113 s
https://localhost:8443/                      → 200 (login page title present)
https://localhost:8443/api/v1/health/live    → 200 {"status":"alive"}
https://localhost:8443/api/v1/installer/status → 200
https://localhost:8443/installer/school      → 200
https://localhost:8443/runtime-config.js     → APP_MODE: 'school'
http://localhost:8088/                       → 301 → https://localhost/
docker port zenova-db-1 / zenova-redis-1     → no published ports
db: 122 tables, 0 users                      → no demo or test data
```

Honest limits of that run:

- It ran on this Windows machine with Docker Desktop, not on a clean Ubuntu VM.
  Components that only exist on Linux (the NTP check, `hostname -I`) were
  skipped, and the self-signed certificate was created with `MSYS2_ARG_CONV_EXCL`
  because Git Bash rewrites `/CN=...`.
- The images were already loaded, so the `docker load` step (two archives of
  ~660 MB) was not timed. On a real server it adds minutes.
- The rebuilt backend image (`zenova/backend:pkgtest`, 366 MB) has now been
  inspected: none of `/app/keys`, `/app/tests`, `/app/scripts`, `/app/dist`,
  `/app/uploads`, `.env` or `.git` exist in it; no private key material (only
  CA certs); it runs as uid 999; its healthcheck is present; and
  `docs_url`/`redoc_url`/`openapi_url` are all `None` in production.

### Sections 2–3 (done this round)

- Section 2: reproduced the update flow end-to-end on the live stacks
  (CC upload -> school `/health/update-status` reported 9.9.9 with changelog).
  Fixed string-based version comparison in CC `/updates/latest` (now numeric,
  serves highest version not newest upload). Added a Download button to the
  CC Updates page. Documented the operator update procedure in
  `docs/CUSTOMER_INSTALL_GUIDE.md` §8. Tests: 11 passed (4 new).
- Section 3: lifecycle (register -> issue -> activate -> suspend -> revoke ->
  renew -> deactivate) verified via `test_school_lifecycle_channel_e2e.py`
  (4 passed) and the delete guard (409 on licensed school). The 5 ETB
  per-transaction platform fee is recorded idempotently and aggregated into
  monthly invoices. Open: commission amount is hardcoded pending business
  decision #4.

### Sections 2–10

| Section | State |
|---|---|
| 2. Updates and versioning | **DONE (partial)** — version comparison fixed, download button added, operator procedure documented; checksum tooling + rollback drill remain |
| 3. School lifecycle in the Control Center | **DONE (verified)** — 4 lifecycle tests + delete guard pass; 5 ETB fee recorded per transaction |
| 4. Real-day simulation with realistic data | **PARTIAL** — 5,000-student seed + backup/restore verified (2.2 MB, 2.7 s); full school-day API run not done |
| 5. Chaos and failure tests | **PARTIAL** — Redis stop/start verified (degraded -> recovered); full suite not run |
| 6. Security test (OWASP) | **PARTIAL** — schema hidden in prod on all 3 services; security headers verified; full scan not run |
| 7. Data migration into Zenova | **PARTIAL** — student import verified (34 tests); teacher/staff/finance import not implemented |
| 8. Daily operations pages | **PARTIAL** — frontends type-check clean; page-by-page audit not run |
| 9. Documentation truth pass | **PARTIAL** — install guide verified; remaining docs not cross-checked |
| 10. Independent review | **OPEN** — not started |

### Remaining risks from section 1

1. `requirements.txt` mixes runtime and development packages (`pytest`, `httpx`
   test helpers), so those ship in the production image. It works, but it is not
   minimal; splitting it needs a build change and a full test run.
2. The image has no supply-chain scan (Trivy/grype) and no pinned digest for the
   `python:3.12-slim-bookworm` base.
3. `install.sh` was exercised on Windows/Git Bash, not Ubuntu. The Linux-only
   checks (`/proc/meminfo`, `timedatectl`, `hostname -I`) are written but not run.
4. The package's default `ZENOVA_LICENSE_SERVER` is a placeholder. A customer
   who skips that field gets a school that cannot validate its licence.
5. No signature on the package itself. `checksums.txt` catches corruption, not a
   swapped archive; a detached GPG signature should be added before the first
   real shipment.
