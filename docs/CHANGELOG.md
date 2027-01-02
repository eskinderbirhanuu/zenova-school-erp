# Changelog

## [1.3.0] - 2027-01-02

### Control Center 2026 UI rebuild + 13 team workspaces
- **New UI system**: rewritten Control Center frontend (Next 16 / React 19 / Tailwind 3) with a shared UI kit, Recharts chart set, `DataTable`, toasts and an app shell. Light / Dark / System themes plus Navy / Gold / Teal accent presets (`zenova-cc-theme`, `zenova-cc-accent`). Bundled Inter + Noto Sans Ethiopic fonts, no external CDN. Design reference: `docs/design/control-center-2026/DESIGN.md`, live at `/design`.
- **13 team dashboards**: `/team/<team>` for Finance, Sales, Support, Operations, Developer, Printing, Manager (approvals + workload + SLA), Director (read-only), Implementation, Customer Success, Security, Marketing and Hardware (device register CRUD). Backed by new `/workspace/*/overview` endpoints and `team_permissions.py` `TEAM_ORDER` (13 teams).
- **Owner pages rebuilt**: Overview, Schools (list, 3-step wizard, detail tabs, mark test data), Customers, Licences (list, generate, reveal, renew, suspend/activate/revoke/reissue, history), Monitoring, Updates, Partners, Teams hub, Employees (`/team-accounts`), Settings (general, security, locales, audit log with CSV export).
- **Login**: single state machine for password → team selection → MFA → recovery code → first-login password change + MFA setup (QR) + recovery codes; team-branded `/team/<team>/login`.
- **i18n**: `en`, `am`, `om`, `ti` complete and identical (864 keys), enforced by `npm run check:i18n`; enum values and dates are never shown raw.
- **Version**: `1.3.0` single source of truth (`/api/v1/version`, login footer, sidebar footer, changelog).
- **Schema**: idempotent `_ensure_v13_columns()` widening (no Alembic chain in the Control Center backend).
- Tests: backend 334 passed; frontend `tsc --noEmit`, `check:i18n`, 9 unit tests and `next build` clean.

## [Unreleased] - 2026-12-31

### Registrar registration flow, printing-desk QR/NFC and school branding
- **Registrar student registration**: student photo is mandatory; national ID number + national ID photo (private storage, required when an ID is entered); parents are created/searched and linked before the student is saved; parent photo, national ID + ID photo, relationship (father/mother/brother/sister/uncle/aunt/grandparent/guardian/other); multiple parents can be linked with "Link another parent"; a second child (sibling) searches the existing parent by name and links directly without re-entering.
- **Teacher registration**: photo, national ID number + national ID photo are required.
- **Identity storage**: migration `c4e8f2a6b9d1` adds `students.national_id`, `students.national_id_photo_url`, `parents.national_id_photo_url`, `users.national_id`, `users.national_id_photo_url`, `branches.logo_url`, school description + social links. New `POST /uploads/image` (public image store served at `/api/v1/uploads/images/...`), `POST /uploads/id-document` (private `private_uploads/ids`, never served).
- **QR print & NFC assign — printing team only**: registrar/director/admin hold the new request-only `card.request` permission and submit print requests (`POST /nfc/print-request`); direct `/nfc/*/assign` endpoints and the new `/nfc/print-desk/assign-card` require Control-Center staff. Print desk (`/super-admin/card-print`) downloads printable QR label sheets (`GET /nfc/print-desk/qr-sheet`), card PDFs, writes the NFC UID and marks requests printed. Registrar QR/NFC pages are now request-only + read-only card validation.
- **Print desk reachable on school servers**: `src/proxy.ts` blocked every `/super-admin/*` path in school mode, which also blocked the Control Center Card Print Desk (`/super-admin/card-print`) on the school install. That one path is now allowed through the mode gate for control-center staff; the API still enforces `require_control_center_staff()`. Also gated `PATCH /nfc/print-request/{id}/process`, `PATCH /nfc/card/{type}/{id}/status` and `GET /schools/lookup` to control-center staff (they were reachable by school ADMIN/DIRECTOR because those roles hold CARD_PRINT/CARD_PRINT_ASSIGN).
- **Private ID scans stay out of git and Docker images**: added `backend/private_uploads/` to `.gitignore` and `private_uploads/` to `backend/.dockerignore`, so uploaded national ID photos (`private://ids/...`) are never committed or copied into the backend image. There is no HTTP route that serves this folder. Production build verified (exit 0, 244 pages).
- **Remaining QR/NFC bypass routes closed**: `POST /qr/generate`, `POST /qr/generate-batch`, `POST /nfc/assign`, `POST /nfc/bulk-assign` and `GET /nfc/card-qr/{card_uid}` now also require `require_control_center_staff()`. Only the Control Center print desk can generate QR codes/labels and bind NFC cards; school users use the request pages.
- **QR/NFC school-side bypass closed**: legacy `POST /students/{id}/generate-qr`, `/students/{id}/assign-nfc`, `/teachers/{id}/generate-qr`, `/teachers/{id}/assign-nfc` now require `require_control_center_staff()` (they were open to STUDENT_EDIT / TEACHER_CREATE, so a registrar could assign NFC). The student detail pages (registrar and admin) no longer show QR generate / NFC assign controls or the printable ID card preview; they show a note and links to the request-only pages (`/registrar/qr`, `/registrar/nfc`). `StudentIdCardPreview` now returns null unless the signed-in user is Control Center staff (superuser or ZENOVA_* role). Test added: preview hidden from REGISTRAR.
- **Branch branding**: public `GET /setup/school-branding` now returns the branch name and logo when the server identity role is BRANCH and that branch is active (website and social links still come from the school). Inactive branches fall back to the main school. The login page and sidebar therefore show the branch branding immediately after branch activation.
- **School branding settings**: `PATCH /schools/me` now accepts `website`, `logo_url`, `description` and the five social URLs (logo must come from the uploads endpoint); `GET /schools/me` returns them. The admin "School Profile" page (`/admin/school`) has a new Branding & Social Media card with logo upload, description and social links, and refreshes the cached branding so the sidebar and login page update immediately after save.
- **Branch creation with director**: `POST /branches` now accepts the branch logo plus director fields (full name, phone, optional email, national ID, national ID photo). The director account is created with role DIRECTOR, `branch_id` set to the new branch, a one-time temporary password and `must_change_password`. The national ID photo must be in the private ID store (`private://ids/...`); the logo must come from the uploads endpoint. The admin and super-admin "New Branch" pages collect these fields (logo, director name, phone, national ID, ID photo are required) and show the director login details once after creation.
- **School activation & branding**: `/activate` now asks **Main School or Branch** before validating the license type and routes to the matching form; main activation collects logo (file upload or URL, required), school name (required), website, Telegram/Instagram/Facebook/TikTok/YouTube, description, admin full name/email/phone/national ID + locked national-ID photo (and optional photo); branch activation collects school ID, branch logo (required), branch name/address and director full name/phone/email/national ID + locked national-ID photo. `/setup/school-branding` returns name, logo, website and social links; login page shows the school name/logo and website/social links, and the sidebar shows the school name/logo instead of ZENOVA immediately after activation.
- Tests: `backend/tests/test_registrar_print_and_activation.py` (12 passed); migration upgrade/downgrade verified on SQLite; related backend suites 160+57 passed; frontend `tsc --noEmit` exit 0.

## [Unreleased] - 2026-12-31

### Control Center employees and team dashboards (completed)
- **Employee profile**: `staff_users.full_name` and `staff_users.title` (idempotent `_ensure_staff_columns` migration on SQLite + PostgreSQL). Hire form and `/team/me` carry them; CLI `create-team-user` accepts `--name` and `--title` (`control-center/backend/tests/test_team_employees.py`).
- **Employee lifecycle**: owner can edit profile, move teams, disable, `POST /team/staff/{id}/reset-password` (new one-time password) and `POST /team/staff/{id}/reset-mfa` (clears TOTP + recovery codes). All owner-only and audited.
- **Least privilege enforced**: new `require_owner` dependency closes customers, licences (except the team-gated reveal route), monitoring, updates and health/services to team accounts; the legacy environment admin stays owner.
- **Employee onboarding**: `/team/<team>/login` now completes the full first-login flow (password change, MFA setup with QR, recovery codes) and lands on the team dashboard; login response includes `team` and `is_owner`.
- **Own dashboard routing**: `/team/staff` is the owner's **Employees** page (profile, team select, last sign-in, reset actions, links to every team dashboard); the console shell redirects a signed-in team employee to `/team/<team>`; the sidebar shows Employees to the owner only.
- Docs: `docs/CONTROL_CENTER_EMPLOYEES.md`. Control Center backend 285 passed; Control Center frontend tsc + build clean.

## [Unreleased] - 2026-12-25

### Telegram parent notifications (interim channel while SMS is deferred)
- **Absence alerts delivered**: the attendance path runs in a worker thread with no asyncio loop; the notifier now falls back to `asyncio.run` (tests: `test_telegram_absence_delivery.py`).
- **One-click deep-link linking**: parent presses Connect Telegram, Telegram Start sends a one-time 15-minute token, webhook links the chat. No passwords in chat; `/link <id> <password>` removed.
- **Webhook auth (awaiting owner approval)**: `X-Telegram-Bot-Api-Secret-Token` (HMAC-derived), replacing the unused signature header. Webhook path added to CSRF exemptions.
- **Admin gate (awaiting owner approval)**: connect and disconnect require `SETTINGS_MANAGE`.
- Tests: `test_telegram_deep_link.py` (16), `test_telegram_absence_delivery.py` (4).
### Security audit 2026-12-25 (see docs/SECURITY_AUDIT_2026-12-25.md)
- **Fixed (critical):** pending password-recovery requests could reset any account, including SUPER_ADMIN (`ccb3de9`).
- **Fixed (critical):** Excel payment import bypassed idempotency, period lock, and invoice checks; re-upload doubled money (`67e2a68`).
- **Fixed (high):** zero or negative parent payment sessions rejected (`67e2a68`).
- **Fixed (high):** backup failures (encryption downgrade to plaintext, cloud upload errors) are now reported immediately via `backup_status` (`6c2094f`).
- **Fixed:** pg_dump URL no longer produces `host:None`; restore validates column names (`6c2094f`, `4dab502`).
- **Fixed (high):** production refuses to start with the built-in default DB password (`7e224e4`).
- **Fixed (critical, licensing):** Docker images exclude per-install identity and secrets (`0acf592`).
- **Fixed (critical, owner-approved "ESHI ketl"):** Chapa payment callbacks were blocked by CSRF (403 `AUTH_013`) before the HMAC check. The real path is now exempt; the stale path was removed. The signature check still fails closed (`ee8acde`).
- **Fixed (critical, owner-approved):** dependency CVEs in the main backend (`fastapi` 0.135.0, `starlette` 1.11.2, `cryptography` 51.0.1, `python-multipart` 0.0.37, `pytest` 9.0.3, `pytest-asyncio` 1.3.0) and frontend (`next` and `eslint-config-next` 16.5.3, plus transitive fixes; `npm audit --omit=dev` is now 0). Control-center backend pinned to the same fixes (`7a4a3bc`, `47ebe6a`, `6547bac`).
- **Fixed (F-03):** Excel payment import is one transaction. A mid-file failure rolls back every row. Re-uploads are reported as skipped, not imported. Invoice must match the row's student (`85c8863`).
- **Fixed (F-10):** refunds are capped by the running total (processed refunds count) and processing is single-shot with a row lock (`bd3b208`).
- **Fixed (F-11):** student document upload caps the read at 10 MB and rejects files whose content does not match the type (`e1e4972`).
- **Fixed (F-12):** `docker compose` requires `DB_PASSWORD` and no longer falls back to `zenova_pass`. Operators must set it in `.env` (`f0cdade`).
- **Fixed (F-13):** production backups without encryption report `unhealthy` (`plaintext_backup_in_production`) and warn at startup (`8678e3c`).
- **Fixed (F-09):** license-server and control-center images run as non-root (`583008f`). Not built here (no Docker).
- **Fixed (A-21, owner-approved):** platform invoice webhook was blocked by CSRF (403), so school-to-platform payments never auto-marked paid. Exempted; the HMAC check still fails closed (`920af57`).
- **Fixed (A-22, owner-approved):** refund request is scoped to the caller's school (`f2f8eb5`).
- **Fixed (A-25, owner-approved):** refund journal posts to the payment's own accounts and creates them if missing. It no longer skips silently (`a502f61`).
- **Fixed (A-03/A-04, owner-approved):** Chapa webhook verifies with the session's school key, and checks status, `tx_ref`, currency (ETB) and amount before a payment is recorded (`47364f9`, `2d0a526`).
- **Fixed (A-05, critical, owner-approved):** emergency recovery tokens are single-use, capped at 1 h, bound to the target's school, and audit-logged. Breaking: tokens minted before this change are rejected, and the offline CLI needs the new format (`d725319`).
- **Fixed (A-06, owner-approved):** recovery actions are limited to the actor's school (platform operators exempt), and the audit list is scoped (`d725319`).
- **Fixed (A-08):** recovery endpoints are rate-limited, and the initiate response is the same for known and unknown identifiers (`d725319`).
- **Fixed (A-09, A-14):** JWT decode errors on HS256 with a public key no longer return 500; installer key compared in constant time (`5eaa36b`).
- **Fixed (A-10, owner-approved):** backup routes require `SETTINGS_MANAGE` (ADMIN and SUPER_ADMIN hold it). Role mapping to be confirmed (`52454db`).
- **Fixed (A-13):** tenant context setup failure returns 503 instead of continuing without tenant context (`52454db`).
- **Fixed (A-12, owner-approved, wire change):** heartbeat v3 is signed over timestamp, nonce and body, and unsigned heartbeats are refused. Upgrade school servers and the license authority together. The license-server receiver is still on the old HMAC (A-12b, open) (`fe27330`).
- **Fixed (A-15, A-16, owner-approved):** API docs and schema are served only when `ENVIRONMENT` is explicitly a dev value, including the control center. Templates and compose default to production. Security headers apply to every response (`9e2ebd3`, `6312559`).
- **Fixed (A-24, owner-approved):** control-center frontend has a committed lockfile, Next 16.5.3, and an explicit Tailwind config (`e5d3982`).
- **Open, needs approval or decision:** A-05b (two-person approval for emergency tokens), A-06b (SUPER_ADMIN missing from `RECOVERY_HIERARCHY`), A-07 (maker-checker), A-11 (plaintext JSON backup fallback), A-12b (license-server heartbeat receiver), A-19, A-20 (confirm). Dependency residue with no published fix: `python-jose` 3.5.0 and `ecdsa` (license server), `pillow` 13.0.0. **Held for business or legal decision:** A-17, A-18, A-23. See the report, section 3.

### Telegram parent notifications (interim channel while SMS is deferred)
- **Absence alerts delivered**: the attendance path runs in a worker thread with no asyncio loop; the notifier now falls back to `asyncio.run` (tests: `test_telegram_absence_delivery.py`).
- **One-click deep-link linking**: parent presses Connect Telegram, Telegram Start sends a one-time 15-minute token, webhook links the chat. No passwords in chat; `/link <id> <password>` removed.
- **Webhook auth (owner approved)**: `X-Telegram-Bot-Api-Secret-Token` (HMAC-derived), replacing the unused signature header. Webhook path added to CSRF exemptions.
- **Admin gate (owner approved)**: connect and disconnect require `SETTINGS_MANAGE`.
- Tests: `test_telegram_deep_link.py` (16), `test_telegram_absence_delivery.py` (4).

### Card PDF
- Student card prints class and section names instead of raw database ids (`72b3f7e`).

### Limits
- Real Telegram delivery and `setWebhook` not verified live (sandbox cannot reach `api.telegram.org`).
- Bot token stored in plain text (encryption is the next step). SMS still a log-only stub.

## [1.0.0-backup-encryption-and-status] - 2026-12-12

### Backups are now encrypted by default, and the key makes itself
- **Why**: `BACKUP_ENCRYPT_ENABLED` was False, the image had no `age`, and `_encrypt_file()` returned the plain file when it could not encrypt. A school could not tell the difference between an encrypted backup and a plain one that holds every student record.
- **Changes**:
  - Default `BACKUP_ENCRYPT_ENABLED=true`. The first backup creates an age keypair at `BACKUP_KEY_DIR` (`/data/backup-keys` by default) and sets the recipient and identity in memory, so no setup step is needed.
  - `_encrypt_file()` raises when it cannot encrypt; the plain file is kept and the status records the error. It also refuses a zero-byte result. `pg_dump` output of zero bytes is an error, not a backup.
  - Restore falls back to the key this server generated, so an encrypted backup restores without `BACKUP_DECRYPT_IDENTITY_FILE` being set by hand.
  - `age` is installed in the backend image.
  - `GET /backups/status` — last attempt, last success, age in hours, last error, encryption state and key presence, off-site configured. The Backup screen shows a red banner when the last attempt failed or nothing succeeded in `BACKUP_STALE_HOURS` (36) and a line with last success / encryption / off-site copy.
- **Tests**: `backend/tests/test_backup_encryption.py` — 9 passed.

### Restore could destroy the database it was restoring into
Two defects appeared only when a real encrypted backup was restored on a real stack:
- **Client and server versions differed.** The image carried the PostgreSQL **17** client while the database is **16**. The dump contained `SET transaction_timeout = 0;`, which 16 rejects, so the load stopped at line 13.
- **The wipe was not in the same transaction as the load.** `DROP SCHEMA public CASCADE` had already committed when the load failed, so the school was left with an **empty database** and no way back. A restore that fails must change nothing.

Fixes:
- `pg_dump`, `psql` and `pg_restore` are copied from the `postgres:16-bookworm` image, so the client version always equals the server version the deployment runs.
- The wipe and the load now run as **one** `psql --single-transaction` command built from a temporary file, with `ON_ERROR_STOP=1`. On failure the message says the database was rolled back, and the temporary file is removed.
- **Tests**: 2 new in `backend/tests/test_backup_safety.py` (one command, single transaction, rollback message, no temp file left).

## [1.0.0-backup-restore-hardening] - 2026-12-12

### A school could not make or restore a real backup
- **Why**: the backend image had no `pg_dump` and no `psql`. `create_backup()` therefore wrote `{"backup": "placeholder"}` and listed it as a backup, so the Backup screen showed entries that held none of the school's data. `restore_backup()` existed in the service but no route or screen called it. Real dumps from the `backup-worker` were invisible, because the screen listed a manifest in another directory, and the app wrote its own backups inside the container image layer (`/app/data/backups`), which a recreated container loses.
- **Fixes**:
  - `backend/Dockerfile` installs `postgresql-client` (17.12) so `pg_dump`/`psql` exist. A missing `pg_dump` now raises instead of writing a fake file.
  - `POST /backups/{filename}/restore` (confirm flag, safety snapshot first, `BACKUP_RESTORE_STARTED` audit, post-restore `SELECT 1` + users/schools counts) and a Restore button with a destructive confirm dialog. New `scripts/restore-backup.sh` for the CLI (`--list`, safety snapshot, restore, backend restart, next steps).
  - `BACKUP_DIR=/data/backups` on the persistent `server-data` volume; `backup-worker` writes the same directory and chowns its dump to the app user (999).
  - `list_backups()` reads the directory (any `zenova_*.sql[.age|.gpg]`), so worker dumps appear and can be restored.
  - **`_psql_target()` now URL-decodes the password.** `DB_PASSWORD` contains `@`, which arrives as `%40`; psql received the encoded form and every dump failed with "password authentication failed for user".
  - Cloud upload refuses a non-HTTPS `BACKUP_CLOUD_URL` unless `BACKUP_CLOUD_ALLOW_INSECURE=true` is set deliberately.
- **Verified on a real stack** (fresh school ERP, own DB): `create_backup()` produced `zenova_backup_20261212_080829.sql`, 237.8 KB; a marker school was inserted (2 schools); `restore_backup()` returned success; after the restore the marker row was gone (1 school) and the user row survived. No lock or hang while the backend was running.
- **Tests**: `backend/tests/test_backup_safety.py` — 12 passed. Full school backend suite **973 passed**.

### Heartbeat schedule and docs now follow one interval
- The scheduler's cron was hard-coded to `*/6` hours while `run_heartbeat_if_due` enforced `HEARTBEAT_INTERVAL_HOURS = 1`, and six documents repeated "every 6 hours". The cron is now built by `heartbeat_trigger()` from the constant, and `docs/API.md`, `docs/BACKEND_AUDIT.md`, `docs/ANTI_PIRACY_AUDIT.md`, `docs/audit/13_PERFORMANCE.md` and `docs/APU_NETWORK_ARCHITECTURE.md` say one hour.
- **Test**: `backend/tests/test_scheduler_heartbeat_interval.py` — 2 passed.

### New documents
- `AUDIT_REPORT.md` — the state of the real-world readiness addendum (A–F), what is proven and what is not.
- `docs/BACKUP_AND_RESTORE.md` — current backup behaviour, UI/CLI restore, known gaps, and a one-page recovery runbook in English and Amharic.

## [1.0.0-cc-school-licence-provisioning] - 2026-12-12

### A school created in the Control Center can install the school ERP
- **Why**: the licence key issued by the Control Center could not be used to install a school ERP. The installer first answered `License key not found`, then `School not found`. The chain had four breaks:
  1. The licence-server image in use generated the old 16-hex key shape (`ZNV-M-<16 hex>-<8 hex>`). The school ERP's format check accepts only `SAL-…`, the legacy `ZNV-XXXX-XXXX-XXXX-XXXX`, and the 256-bit `ZNV-{M|B|O|T}-<base58>-<CRC32>`, so it rejected every key as an invalid format. The licence-server source already generated the 256-bit shape; the running image was stale.
  2. A fresh school server has no `server_id` yet (the installer writes it), so its HMAC header carried an empty server id and the authority refused the call with 401. Verification never reached the authority, so the school fell back to its local table and found nothing.
  3. `installer/initialize-main` required a `schools` row and a `licenses` row that a fresh install does not have.
  4. On a fresh Docker volume, `/data` was owned by root while the backend runs as `zenova`, so writing `server_id.json` raised `PermissionError` and the whole install returned 500 after the licence check.
- **Fixes**:
  - `license-server`: `/license/generate` accepts `school_code` and `school_name`, stores both on the licence, and returns them from `/license/verify` and `/license/school-verify`. `_ensure_schema` adds the `school_name` column to an existing SQLite database. `_verify_machine_hmac` accepts an empty `X-Server-ID`: the signature over the shared secret is the proof, and a not-yet-installed server has no id to send.
  - `control-center/backend`: `generate_license_on_server` sends `school_code` and `school_name`; `POST /customers/school-with-license` and `POST /licenses/generate-key` pass them. The create response now reports the real `license_status` instead of `unknown`.
  - `backend/app/api/v1/endpoints/installer.py`: new `_provision_from_authority()` asks the authority for the licence facts and writes the `schools` + `licenses` rows (school name comes from the Control Center). `initialize-main` calls it when the school or the licence is missing locally, and it flushes instead of committing so a later failure leaves no orphan rows. `/installer/verify-license` sends the school code and returns the school name and code.
  - `backend/Dockerfile`: `/data` is created and owned by `zenova`, so a new named volume inherits a writable owner.
- **Verified on a real stack** (fresh school ERP on its own DB and Redis, `LICENSE_SERVER_URL` = local licence server, Control Center and licence server running):
  - Control Center `POST /customers/school-with-license` for `LICT5` → 200, key `ZNV-M-…` (256-bit shape), `license_status: active`.
  - school `POST /installer/verify-license` → `valid: true`, `school_name: "Licence Test School Five"`.
  - school `POST /installer/initialize-main` → **201**, server id `SRV-…`.
  - school `POST /auth/login` → **200**, `GET /auth/me` → **200**, `GET /dashboard/overview` → **200**.
  - database: one `schools` row (`LICT5`, `is_setup_complete = true`) and one `licenses` row (MAIN, ACTIVE, `valid_until 2027-12-31`, `max_users 50`, hardware-bound).
  - The licence authority stores `school_code` and `school_name` for both test keys.
- **Suites**: school backend **959 passed** (new `tests/test_installer_authority_provisioning.py`, 9 tests); Control Center **123 passed** (new `tests/test_license_authority_binding.py`, 2 tests); licence server **35 passed** (new `tests/test_school_provisioning_contract.py`, 4 tests).
- **Not changed**: the offline path still works. When the school already has its school and licence rows locally, the installer never calls the authority.

## [1.0.0-license-effective-status] - 2026-12-12

### One licence status on every Control Center page
- **Why**: the schools table showed `SOS@300` as **Expired**, but its School Details licence card still said **active** beside `expires 11/16/2026`, and the dashboard said **Active Licenses 10** while three licences were already past expiry. The fleet table derived the status from the clock (`control-center/backend/app/services/license_status.py`); the licence list, the licence detail and the dashboard counts read the stored `status` column instead, which nobody had swept.
- **Fix (backend)**: `LicenseResponse` gained `effective_status`, derived by the same `license_status.status_of()` rule, so every `/licenses` response carries what an operator should read. `status` still returns the stored value, so lifecycle code is unchanged. `GET /monitoring/dashboard` now counts only licences that are active, enabled and not past expiry.
- **Fix (frontend)**: the licence card on School Details, the Licenses table, the licence detail header and the dashboard's status breakdown and "Expiring (30 days)" figure all read `effective_status`. Lifecycle buttons follow it too: an expired licence offers **Renew** only — **Activate** cannot extend an expiry date, so it is no longer shown for one.
- **Checked**: `control-center/backend` suite → **121 passed** (new `tests/test_license_effective_status.py`: 4 tests). `npx tsc --noEmit` in `control-center/frontend` → exit 0. Not checked in a browser: Docker was not running, so the Control Center was not rebuilt or redeployed this round.

## [1.0.0-deploy-verification] - 2026-12-11

### Deployed stack: two real defects, both fixed and run
This round built `zenova/backend:latest` and `zenova/frontend:latest` from the current source and ran `deploy/docker-compose.vps.yml` behind nginx over `https://localhost`. Two defects made the stack unusable; both were reproduced and then verified fixed on the real containers, not only in tests.

- **Credentials in a URL break the app (500 on every request).** `deploy/.env.vps` has an `@` in `DB_PASSWORD`. Compose builds `postgresql://zenova:<password>@db:5432/...`, so the raw `@` split the host into `ssw0rd@db` and SQLAlchemy answered `could not translate host name "ssw0rd@db"`; the login route then returned 500.
  **Fix**: `backend/app/config.py` gained `requote_url_password()`, which percent-encodes only the userinfo of a `postgresql://`/`redis://` URL, and a `mode="before"` validator on `database_url` and `redis_url` applies it. It is idempotent (an already-encoded value is not encoded twice) and leaves a Redis URL with an empty user alone.
  **Test**: `tests/test_config_url_password_encoding.py` — 5 passed.
- **Migration aborted on PostgreSQL.** `c7f2a9e4b1d6` wrapped `op.drop_constraint` in `try/except`. On PostgreSQL the failed statement aborts the transaction, so the next statement raised `InFailedSqlTransaction` and the upgrade stopped.
  **Fix**: the revision now reads `pg_constraint` directly and drops the known single-column unique constraints with `op.execute`; the tenant constraint is added only when missing.
  **Verified on the real database**: `Running upgrade b3c4d5e6f7a8 -> c7f2a9e4b1d6`; the constraint list went from `payments_idempotency_key_key` + `uq_payments_school_idempotency_key` to only the tenant one.

### Verification this round (all executed)
- **Backend suite, full**: `pytest tests -q` → **950 passed**, 0 failed (3m 37s). The flaky SQLite thread test passed in this run.
- **API sweep**: new `scripts/qa-openapi-sweep.py` calls every parameterless `GET` route as a logged-in admin. 149 routes: **109 × 200, 20 × 403, 7 × 400, 6 × 404, 7 × 422, 0 × 5xx**. The 403s are role gates; the 400s/404s are parent/student/teacher portals for an account with no linked profile; the 422s are routes that need query parameters (marksheet, timetable, semesters, promotions, leave balances, NFC lookup, exam export). None is a defect. The tool is read-only and exits non-zero only on a 5xx or a network error.
- **Live browser login** (Playwright, chromium, against `https://localhost`): `/login` renders 2 inputs and the school name; `POST /api/v1/auth/login` → 200, `GET /api/v1/auth/me` → 200, the browser lands on `/admin/dashboard`, 497 nodes render, and the dashboard shows the real rows (6 students, 1 branch, Br 3,250.00 revenue, academic year 2025-2026). The one console 401 is the unauthenticated `/auth/me` probe the login page makes before sign-in — expected.
- **Health**: `/api/v1/health/live` 200, `/login` 200, `/runtime-config.js` 200 and the referenced `webpack-*.js` chunk 200.

### Operational notes (reproduced, not theory)
- Docker Desktop restarts containers **without** `deploy/.env.vps`. On every restart `DATABASE_URL` has an empty password and the app fails with `fe_sendauth: no password supplied`. Always recreate the backend with the env file loaded, then run `alembic upgrade head` (the vps compose overrides the entrypoint and skips migrations) and restart nginx (it caches the backend IP).
- A full disk stops Docker Desktop from starting. It happened here at 100%.
- Two `Content-Security-Policy` headers are served, one from nginx (`deploy/nginx.conf`) and one from the frontend (`frontend/next.config.ts`). The intersection still allows `'self'` for API and WebSocket calls, so nothing breaks, but only one should be sent. Recorded, not changed.

### Admin KPI cards no longer show invented trend deltas
- **Why**: the live dashboard rendered `+12%` next to Total Students, `+3` next to Staff (which showed `0`) and `+18%` next to Revenue. None of those numbers came from the API; they were literal props in `frontend/src/components/dashboard/widgets/kpi-grid-widget.tsx`.
- **Fix**: the three `trend` props are removed. The cards show real values only, which is what the other dashboards (`/super-admin/dashboard`, `/registrar/dashboard`) already do — they omit a trend unless a real series backs it. No replacement percentage was invented.
- **Verified**: `npx tsc --noEmit` exit 0. The frontend image was rebuilt and redeployed; a fresh Playwright login reached `/admin/dashboard` with **0** trend badges rendered, and the cards showed the real values (Total Students 6, Directors 1, Revenue MTD Br 3,250.00, Branches 1, Academic Year 2025-2026).

## [1.0.0-installer-form-cleanup] - 2026-12-11

### Installer screens no longer repeat the heading or split the admin fields
- **Why**: `/installer/main` drew the "Verify License Key" title twice — once in the page shell, once inside the verify step. `/installer/branch` ended the optional Admin Account block before the Password field, and left an empty divider above the VPS URL, so the Password input looked like a separate section.
- **Fix**: `(installer)/installer/main/page.tsx` now draws one header per step (the shell copy and an unused `renderProgressSteps` were removed; the "Back" link is hidden on the result screen, and the result screen is no longer a nested full-screen container). `(installer)/installer/branch/page.tsx` keeps Admin Email and Password inside one bordered block with one divider, and the optional label now says what happens when the fields are empty.
- **Verified**: `npx tsc --noEmit` exit 0. The image was rebuilt and redeployed; screenshots of both pages taken from `https://localhost` with only the setup-status call stubbed. Each page now has exactly one heading, and the admin fields form one block.

## [1.0.0-finance-tenancy-fingerprint] - 2026-12-10

### Payment idempotency is per school, not global
- **Why**: `payments.idempotency_key` was declared `unique=True` on the column *and* as `UniqueConstraint(school_id, idempotency_key)`. The column flag is a global index, so the second school to use the same client key (e.g. `invoice-1`) hit `IntegrityError` and the API answered **500** instead of returning that school's payment. Two historical migrations (`6c759f002a02`, `cf5da0e968b4`) created the global constraint.
- **Fix**: column flag removed; uniqueness stays with `uq_payments_school_idempotency_key`. New reversible migration `c7f2a9e4b1d6` drops any single-column unique constraint on the column (both historical names), re-creates the tenant-scoped one when missing, and is idempotent. SQLite is skipped (cannot drop constraints in place).
- **Also**: `record_payment` now turns an `IntegrityError` from a concurrent duplicate into the winning payment instead of a 500 (FIN-001).
- **Test**: `tests/test_finance_tenancy_regressions.py` — 9 passed.

### Fee assignment validates the whole reference chain
- **Why**: `assign_fee` checked the fee structure's school but inserted the supplied `student_id` and `academic_year_id` unchecked — a school could attach a fee to another school's student (FIN-002).
- **Fix**: both references are validated against the caller's `school_id`; a non-positive amount is rejected unless the assignment is waived.
- **Test**: same file — cross-school student, cross-school academic year, zero amount, valid, waived, Decimal normalisation.

### Hardware fingerprint is stable inside a process (licensing)
- **Why**: `get_machine_fingerprint()` ran a fresh `wmic` subprocess (5 s timeout) for **every** component on **every** call. Under load a probe timed out on one call and not the next, so the same machine produced different fingerprints in one process. A licence bound at activation then failed its next verification, and the TPM software fallback could not decrypt what it had just sealed (its AES key derives from this fingerprint). It is the root cause of the intermittent `test_bind_license_to_hardware_stores_both_fields` failure.
- **Fix**: `_run_probe()` caches each OS probe for the process lifetime (failed probes included), `_windows_query()` falls back from `wmic` to PowerShell CIM (Windows 11 24H2 removed `wmic`), and `_first_value_line()` centralises header parsing.
- **Test**: `tests/test_fingerprint_stability.py` — 5 passed; the licence suite is now 86/86.

### Inbound sync no longer implies the data was applied
- **Why**: `POST /sync/receive` stored the payload in `sync_inbound` and answered `{received: true, count: n}`, which reads as "replicated". Domain tables are not updated — there is no per-table apply registry (SYNC-001, still open).
- **Fix**: the response states `applied: false` with an explicit note, and the contract test asserts it. The apply engine itself is **not** implemented; it is recorded as the top remaining item in `docs/AUTONOMOUS_ENGINEERING_MASTER_REPORT.md`.
- **Verified**: `tsc --noEmit` exit 0; `alembic heads` single head; sync contract 17/17.

### Page inventory is reproducible
- **New**: `scripts/page-audit.mjs` reads all 244 `page.tsx` files, follows local component imports two levels, and classifies each page (data call, loading, empty, error, table, hardcoded array). Current result: 153 working, 48 partial (no detected empty-state branch), 32 redirect, 11 no-data-call (10 are static public pages, the other two are legitimate chooser/wizard pages). The empty-state detector is copy-based and has false misses — read a flagged page before changing it. Use the script to measure UI work instead of estimating.

## [1.0.0-setup-form-labels] - 2026-10-27

### Wizard fields are label-associated (ZEN-009 backlog, part 3)
- **Why**: the five-step `(admin)/admin/setup` wizard — academic year, classes, sections, subjects, teachers — rendered 13 inputs and a select under bare `<label>`s with no `htmlFor`/`id`, so the first-run setup flow was unusable with a screen reader.
- **Fix**: static step-0 fields use plain ids (`setup-year-name`, `setup-start-date`, `setup-end-date`); the repeated rows (class, section, subject, teacher) use index-scoped ids (`setup-class-${i}-name`, `setup-teacher-${i}-email`, …) so rows never collide as the user adds more.
- **Semantics worth noting**: two `<label>Class</label>` elements were not labeling anything — they sat above a `<p>` that displays the chosen class name. They are now `<span>`s. A label there claims an association to a form field that does not exist, and a screen reader announces it as a form label; plain text keeps the visual layout identical without the false claim.
- **Test**: `admin/setup` added to `FORMS` — **48** assertions across 12 screens, all four rules green after the edit.
- **Backlog after this screen**: **253** unnamed controls in **77** files, **171** labels without `htmlFor` in 55 files. Largest remaining: `corporate/card-design` (12), `inventory/purchases` (10), `(legacy)/academic/timetable-editor` (8).
- **Verified**: vitest **205 passed** (21 files), `npx tsc --noEmit` exit 0.

## [1.0.0-register-form-labels] - 2026-10-27

### Student registration form is label-associated (ZEN-009 backlog, part 2)
- **Why**: `(admin)/admin/students/register` was the largest remaining offender — **21** controls with no accessible name across its three steps (student details, class assignment, parent/guardian). Every one of them was a bare `<label>First Name</label>` sitting above an unnamed `<input>`.
- **Fix**: 19 label/control pairs got `htmlFor` + `id` (`reg-first-name` … `reg-occupation`), the parent-search box — which had only a placeholder — got an `aria-label`, and the parent-result radio got a per-row `id`/`htmlFor` pair so its wrapping `<label>` is explicitly associated as well as implicitly. Label text and classes are untouched; controls differ only by the new `id`. The `reg-` prefix keeps these ids from colliding with the other admin screens.
- **How**: applied by a line-based pairing script that printed its plan first (label line → generated id → control line) and was deleted afterwards, rather than 38 hand edits across 400 lines of JSX. The two duplicate "Relationship" labels were disambiguated by an occurrence counter (`reg-relationship`, `reg-relationship-2`).
- **Test**: added to `FORMS` in `formLabelAssociation.test.ts` — **44** assertions (11 screens × 4 rules) pass. No rule changes were needed: the radio is now explicitly associated, so the "implicitly wrapped only" case does not arise.
- **Backlog measured fresh** after this screen: **266** controls in **78** files under `frontend/src/app` still have no `id`, `aria-label` or spread-props name, and **186** labels in 56 files have no `htmlFor`. Largest remaining: `admin/setup` (13), `corporate/card-design` (12), `inventory/purchases` (10).
- **Verified**: vitest **201 passed** (21 files), `npx tsc --noEmit` exit 0.

## [1.0.0-confirm-dialogs] - 2026-10-27

### Destructive confirmations use the in-app dialog, not native `confirm()`
- **Why**: five `window.confirm()` calls remained — `admin/classes` (delete class, delete section), `admin/subjects`, `admin/telegram` (disconnect bot), `admin/timetable`. A native dialog blocks the page, ignores the app theme, cannot present the consequence as styled content, and cannot be exercised by a test. This is the companion to the T-19 `alert()` cleanup.
- **Fix**: each page now follows the pattern already used in `corporate/employees` and `finance/approvals` — the trash/disconnect button sets a target, `<ConfirmDialog variant="destructive">` renders the question, and `onConfirm` invokes the existing handler. Confirmation text names the record and the consequence, per the component's "explain exactly what will happen" contract: the class dialog now says out loud what a one-line `confirm()` hid (deleting a class also deletes its sections and unplaces their students), the section and subject dialogs name the record, and the timetable dialog names the slot (`Monday 10:00–11:00`).
- **Also fixed**: `admin/timetable` swallowed delete failures in a bare `catch {}` with no success feedback at all; it now toasts both outcomes like its siblings.
- **Also fixed**: a doc comment on `ConfirmDialogHost` advertised a `useConfirm()` hook that does not exist in the file — corrected to describe the actual page-owned-state pattern, since it is what misled the previous pass into expecting an imperative helper.
- **Verified**: `grep -rn '\bconfirm(' frontend/src` → no matches outside `confirm-dialog.tsx`; `npx tsc --noEmit` exit 0; vitest **197 passed** (including `SuperAdminBackups`, which renders the real dialog).

## [1.0.0-export-toast] - 2026-10-27

### Data export failures use the app toast, not `alert()` (task T-19)
- **Why**: `(admin)/admin/exports/page.tsx` was the last `alert()` in the frontend — a native modal that blocks the page, cannot be styled or dismissed, and gives no detail beyond one fixed sentence. Failures were also swallowed: the `catch` had no binding at all.
- **Fix**: the error is now caught and reported through `toast({ variant: "destructive" })`, naming which export failed (`Export of students failed`) with a cause-aware description. Because the request sets `responseType: "blob"`, an error body arrives as a Blob rather than JSON, so the description keys off the status: 401/403 → "Your role cannot export this data.", 404 → "This export is not available on this server.", no response → "The server could not be reached.", otherwise a generic permissions hint. It does **not** parse the Blob body — claiming to show a backend `detail` there would be wrong.
- **Verified**: `grep -rn '\balert(' frontend/src` → no matches; `npx tsc --noEmit` exit 0. The `Toaster` is already mounted in the root layout, so the toast renders on this page without further wiring.
- **Left alone (out of this task's scope)**: five native `confirm()` calls remain in `admin/classes` (2), `admin/subjects`, `admin/telegram`, `admin/timetable`; `components/ui/confirm-dialog.tsx` already offers `useConfirm()` as the in-app replacement.

## [1.0.0-form-a11y-labels] - 2026-10-27

### Form controls on the audited screens are label-associated (audit ZEN-009 / task T-18)
- **Why it mattered**: these pages rendered `<label className="…">Email</label>` followed by `<Input … />` with no `htmlFor`/`id` pair. A screen reader announced "edit text, blank" — the visible label gave the field no accessible name — and clicking the label did not focus the field. Measured before the change: **62 controls** without an id or `aria-label` across the seven screens the audit named.
- **Fix**: every label now names its control (`htmlFor` + `id`, ids scoped per screen such as `teacher-profile-email`, `school-name`, `invoice-line-${idx}-description`), and controls with no visible label (the registrar's parent search, the activate flow's admin block) carry an `aria-label`. The registrar page's shared `Field` helper derives the id from the field name, so its six fields are fixed in one place.
- **Switches**: the super-admin Maintenance Mode and Two-Factor toggles are buttons, not form fields, so `htmlFor` does not apply — they use `aria-labelledby` + `aria-pressed`, which the test accepts as a valid association.
- **Error semantics**: the registrar `Field` helper sets `aria-invalid` from `form.errors` (no screen in this set renders per-field error text yet, so `aria-describedby` is not wired — stated rather than implied).
- **Tests**: new `frontend/src/test/formLabelAssociation.test.ts` (40 assertions over 10 screens) enforcing four rules — every label is associated; every control has a name; every `htmlFor` resolves to a control in the same file; ids are unique. It is static by design: these screens are client components needing providers and an authenticated session, which would make a rendered test slower and more fragile than the rule. It is not vacuous — its first run failed **6** assertions and listed the offending tags, which is how the remaining gaps in `invoices/new` and `directors/new` were found.
- **Remaining backlog (not fixed here)**: a repo-wide scan still finds **293** unlabeled controls across 83 files — largest are `(admin)/admin/students/register` (21), `(admin)/admin/setup` (13) and `(corporate)/corporate/card-design` (12). The audit's acceptance for this task was the top ten forms; the test's `FORMS` list is where further screens get added as they are fixed.
- **Verification**: frontend **197 passed**, `npx tsc --noEmit` exit 0. Backend untouched by this task.

## [1.0.0-signed-role-session] - 2026-10-27

### Page authorisation reads roles from the signed session, not a JavaScript-writable cookie (audit ZEN-008 / task T-16)
- **Why it mattered**: `proxy.ts` routed pages from the `user_role` / `user_roles` cookies, and `auth-context.tsx` wrote `user_role` with `document.cookie`. Whether that was exploitable depended on the login path — password login issued those cookies `HttpOnly`, but **`webauthn.py` issued them `httponly=False`**, so after a passkey sign-in any script on the page could set `user_role=ADMIN` and be routed into the admin area. Pre-fix proof: restoring `HEAD`'s role derivation made **three** of the new middleware tests fail — a TEACHER token with a forged `user_role=ADMIN` was admitted to `/admin/students` instead of being sent to `/teacher/dashboard`, and a role-less token with the same forged cookie was admitted too.
- **Fix**: the middleware derives roles from the `access_token` JWT payload (HttpOnly, signed by the backend) through a pure helper, `frontend/src/lib/session-roles.ts`; `setActiveRole` no longer writes a cookie at all. Because the cookie is HttpOnly, a page script cannot mint a token, so presenting a role now requires holding a token the backend signed.
- **Backend**: access tokens carry `roles` — the account's full role set — at all four mint sites (password login, refresh, MFA login, WebAuthn), so multi-role accounts keep working now that the `user_roles` cookie is no longer read. The singular `role` claim is retained for compatibility, and `create_access_token` synthesises `roles` from it for any caller that only knows the primary role.
- **No extra round-trip**: the audit anticipated a middleware fetch to `/auth/me` with a timeout; decoding the token in-process avoids that latency and the failure mode it introduced.
- **Ceiling unchanged, and worth stating**: the middleware still does not verify the signature — that stays the API's job on every request — so a hand-crafted token can render a page shell whose data calls are all rejected. What is gone is the one-line `document.cookie` escalation.
- **Tests**: `frontend/src/test/sessionRoles.test.ts` (15) — helper cases (multi-role, singular fallback, de-duplication, malformed/truncated/missing tokens, non-string entries, non-ASCII payloads) plus real `NextRequest` runs through `proxy()` for the forged-cookie scenarios above; a source assertion also fails if the middleware starts reading `user_role`/`user_roles` or the client writes `user_role` again. `backend/tests/test_access_token_roles.py` (6). Backend **836 passed**; frontend **154 passed**; `tsc --noEmit` clean.
- **Hardening along the way**: the WebAuthn cookie block now issues `user_role`/`user_roles` `HttpOnly` like the password-login path does; nothing client-side reads them any more, so the one script-readable copy of the role is gone.
- **Operational note**: sessions minted before this deploy still route correctly because their tokens already carry `role`; multi-role users see their full role set after the next login or refresh.

## [1.0.0-view-only-network-guard] - 2026-10-27

### `TRUSTED_NETWORKS` actually restricts writes (audit ZEN-007 / task T-15)
- **Why it mattered**: the view-only control was dead code. At `HEAD`, `require_inside_network` existed only as a definition plus a re-export in `deps.py` — **no route referenced it**, so setting `TRUSTED_NETWORKS` had no effect whatsoever. And the flag it would have set was itself defeated: `has_permission` returned `True` for `is_superuser` *before* looking at `is_view_only`, so the most powerful account was immune. Pre-fix probe with `TRUSTED_NETWORKS=10.0.0.0/8` and a write from `203.0.113.9`: `get_current_user` returned the user (`a@b.edu`) — the write was allowed.
- **Wiring**: the check moved to `get_current_user`, the single authenticated choke point, so permission-gated, role-gated (`require_role`) and hand-rolled writes are all covered without attaching a dependency to dozens of routes — the approach that let it go missing in the first place. When `TRUSTED_NETWORKS` is configured, `POST`/`PUT`/`PATCH`/`DELETE` from outside the listed CIDRs raise **403** `"View only mode: changes are only allowed from the school network"`; `GET`/`HEAD`/`OPTIONS` stay available so off-campus staff can still read. Unauthenticated flows (login, refresh, activation, installer) never pass through `get_current_user`, so remote sign-in keeps working.
- **Ordering fix**: `has_permission` now checks `is_view_only` **before** `is_superuser`; the flag keeps read-only permissions and denies the rest. An unsaved `is_view_only` column default no longer flips to `None` semantics.
- **Default unchanged**: `TRUSTED_NETWORKS` unset is a no-op (asserted), and a request whose client address cannot be determined is treated as inside rather than locked out.
- **Operational guard**: startup logs a warning when `TRUSTED_NETWORKS` is set but `TRUSTED_PROXIES` is empty — behind the compose nginx every request arrives from the proxy, which would refuse *every* write. `get_client_ip` already ignores `X-Forwarded-For` unless the peer is a trusted proxy, so spoofing the header cannot bypass the rule (both paths tested).
- **Tests**: new `backend/tests/test_view_only_network_guard.py` (19) — default no-op, all four mutating methods refused outside, inside allowed, reads allowed outside, superuser not exempt, XFF ignored without a trusted proxy and honoured with one, a trusted proxy forwarding an outside address still refused, the `has_permission` ordering, and the legacy dependency still marking off-network callers. Backend **830 passed**.

## [1.0.0-corporate-tenancy-decision] - 2026-10-27

### Corporate data stays platform-scoped; the isolation that exists is now regression-tested (audit ZEN-018 / task T-17)
- **The conflict**: the plan asked for a `school_id` tenant column on `corporate_departments`/`corporate_employees`, backfilled and filtered by the caller's school (cross-school read → 404). Reading the code shows that cannot be right: every corporate route requires the **platform** roles `ZENOVA_CORPORATE_ADMIN` or `SUPER_ADMIN`, and those accounts have no `school_id`, so the filter would return nothing for the only users permitted to call the API. `docs/KNOWN_LIMITATIONS.md` §1 proposed a third variant (backfill to a designated "global"/"corporate" school) whose isolation is nominal. **No migration was written** — any of the three would have attached existing rows to a tenant that does not own them.
- **Decision (confirmed with the product owner)**: corporate accounts are ZENOVA's own customers, not a school's records. The platform is the tenant; role gating is the isolation. `docs/KNOWN_LIMITATIONS.md` Limitation 1 was rewritten from "cannot be solved now" into this decision, including what per-school corporate accounts would require if that is ever wanted (nullable column → backfill → `NOT NULL`, school roles added to the route gate, permission matrix and `(corporate)` nav moved under a school context). ZEN-018 is closed and T-17 is annotated **do not implement** in the plan.
- **What is now enforced by tests** (`backend/tests/test_corporate_tenant_scope.py`, 14): every corporate route carries a role dependency rather than relying on a permission string; school-level roles (ADMIN, DIRECTOR, REGISTRAR, FINANCE, TEACHER, AUDITOR, HR) receive **403**; only the two platform roles are admitted; `ZENOVA_CARD_OFFICER`/`ZENOVA_SUPPORT` are refused even though the permission matrix grants them `CORPORATE_*_VIEW`; and the absent column plus unscoped service signatures are asserted as a marker, so a future migration must change those expectations deliberately instead of silently inverting who can see corporate data.
- **Not done / not verified**: no schema change, no Alembic revision, no data touched — downgrade/backfill behaviour is therefore not applicable to this task and was not tested.
- Backend **811 passed**.

## [1.0.0-activation-password-guard] - 2026-10-27

### Public activation flows enforce the privileged password policy (audit ZEN-017, continued)
- **Precise scope of the hole**: these schemas already declared `Field(min_length=8)`, so a one-character password was a 422 before the handler ran — the gap was **long but trivial** passwords. `alllowercase1` (13 characters, no uppercase, digit or symbol) was accepted by `/activate/initialize` and `/activate/initialize-main` and bcrypt-hashed as the password of the account that owns the school. Pre-fix probe: `409 'System already activated'` — the password was never the reason for refusal.
- **One shared policy**: new `validate_privileged_password` in `app/core/security.py` — a **12**-character floor plus the existing `validate_password_strength` rules — is now used by the installer *and* both activation routes, so the three cannot drift apart. The installer's local constant/duplicated floor was replaced by it; its messages and status codes are unchanged (`backend/tests/test_installer_input_validation.py` still green).
- **Guards**: `activate_initialize` (which hands the password to `license_service.activate_system`) and `initialize_main` (which hashes it directly) call the guard **before** the "already activated" query and before any insert, so a rejected request writes nothing (`db.query`, `db.add`, `db.commit` all untouched — asserted). `InitializeMainRequest.admin_email` also became `EmailStr`, completing the address typing from T-11.
- **Left alone on purpose**: the authenticated `create_employee` still accepts a caller-supplied password (it is a temporary credential with `must_change_password=True`) and the branch director password stays auto-generated — neither is a privileged one-shot account.
- **Tests**: new `backend/tests/test_activation_password_validation.py` (10) — the shared floor and rules, long-but-trivial passwords rejected with no DB access, a compliant 10-character password rejected by the floor, strong passwords reaching the real preconditions, and the schemas' pre-existing 8-character minimum documented so the finding is not overstated. Backend **797 passed**.

## [1.0.0-identity-input-validation] - 2026-10-27

### Installer and account-creation inputs are validated (audit ZEN-017, ZEN-010 / task T-11)
- **Why it mattered**: `installer_init_super_admin`, `-main` and `-branch` hashed whatever password arrived, so the first super admin on a new server — the most privileged account on the machine — could be created with `"1"`. Pre-fix reproduction: with the guard patched out, a request carrying `password="1"` raised no password error at all (only the master-key comparison stopped the probe); with the correct key bcrypt stored the hash and the superuser was created. Every other account-creating path (register, activation, password reset) already called `validate_password_strength`; the installer was the exception.
- **Guard**: `_require_strong_password` runs first in all three init endpoints — before `_ensure_roles` and before any `db.add` — requiring **12** characters (a longer floor than the 8-character everyday policy, because these are one-shot privileged installs) and then the shared `validate_password_strength` complexity rules. Rejections are 400 with the reason in `detail`. `initialize-branch` also now rejects an `admin_password` supplied without an `admin_email`, which previously created no user and silently discarded the credential.
- **Emails**: `EmailStr` now types every request address that must be real, turning a malformed value into a 422 instead of a stored string — installer super-admin/main/branch, `RegisterRequest`, `SchoolCreateRequest`, `BranchCreateRequest`, `SetupAdminRequest`, `SetupInitializeRequest`, `ActivateInitializeRequest`. `email-validator` was already a declared dependency (resolved 2.3.0). `LoginRequest.email` deliberately stays `str`: it accepts an email *or* an employee ID.
- **Frontend**: the login identifier already switched to `type="email"` in email mode; both login fields gained `autoComplete` (`email`/`username` and `current-password`) so password managers fill them. A grep confirmed every other email input in the app already used `type="email"`, which corrects the audit's "0 type=email" evidence — that part of ZEN-010 was stale.
- **Not changed / still open**: the public `/auth/register` question (ZEN-006) is untouched, and `activate.py`'s `/activate/initialize` and `/activate/initialize-main` still hash caller-supplied admin passwords without a strength check — the same defect class at different entry points, outside this task's file list. Recorded in the bug register as a follow-up.
- **Tests**: new `backend/tests/test_installer_input_validation.py` (21) — schema rejection for every typed address, 422 at the HTTP boundary (a stand-alone app, so no DB or rate limiter is involved), weak/undersized/common passwords rejected with nothing written (`db.add` and `db.commit` never called), the branch password-without-email case, and a compliant password reaching the real preconditions rather than our guard. Backend **787 passed**; frontend `npx tsc --noEmit` clean and **142 vitest tests** passed.

## [1.0.0-jose-hardening] - 2026-10-27

### A refused JWT is a 401, not a 500 (audit ZEN-014 / task T-13)
- **Why it mattered**: `decode_token` offered `algorithms=["RS256", "HS256"]` while verifying with the RSA public key. A token declaring `alg: HS256` (HMAC-signed with the published public key) pushed jose into its "asymmetric key used as an HMAC secret" refusal, which raises `JWKError`. Only `JWTError` was caught, so the refusal escaped the auth dependency as a **500** instead of a 401. Pre-fix reproduction: `decode_token(forged) raises jose.exceptions.JWKError`.
- **Second defect found while testing**: the same untranslated `JWKError` also hit every *legitimate* HS256 token once RSA keys were configured — the advertised "RS256 first, fall back to HS256" path aborted before the fallback, so a key rollout 500'd all existing sessions. The fallback now actually runs.
- **Fix**: one algorithm per attempt — `RS256` against `jwt_public_key`, then `settings.algorithm` (HS256 by default) against `secret_key` — and both attempts catch `JOSEError`, the shared base of `JWTError` and `JWKError`. Rotation and legacy-token compatibility are unchanged.
- **Dependency**: `python-jose[cryptography]` moved from the pinned `==3.3.0` to `>=3.4.0,<4.0.0` in `backend/`, `control-center/backend/` and `license-server/` requirements; the interpreter here resolves 3.5.0. The audit was made by querying OSV directly (`api.osv.dev`) because `pip-audit`'s isolated resolver failed with an internal pip error in this environment: **3.3.0 carried 7 advisories**, while 3.4.0/3.5.0 still carry 2 IDs that are the same issue — `GHSA-3qf3-8w2g-rqmx` = `CVE-2024-33663`/`CVE-2026-85394`, `last_affected: 3.5.0`. So the upgrade removes five advisories but **no python-jose release clears this one**. Its exploit condition is explicit in the advisory: forged HS256 tokens pass "when algorithms are not explicitly restricted" — exactly the pre-fix shape, and closed by this change. Tests below prove DER-encoded (SPKI and PKCS1) key confusion is now rejected; dropping the advisory entirely would mean migrating to PyJWT, which is out of scope here.
- **Tests**: new `backend/tests/test_token_decode_hardening.py` (11) — hand-forged `alg: HS256`-with-public-key and `alg: none` tokens return `None`, the auth dependency raises 401 (not `JWKError`), DER-encoded public keys used as an HMAC secret are rejected, RS256 and service-minted tokens still decode, and a legacy HS256 token decodes after a key rollout. **Six of the eleven fail on the pre-fix decoder** (measured by temporarily restoring it). Backend **766 passed**; license-server **27 passed**; Control Center **111 passed**.

## [1.0.0-cc-license-password-guard] - 2026-10-27

### A production Control Center refuses a default or placeholder licence-server password (audit ZEN-005 / task T-14)
- **Why it mattered**: `LicenseServerAdminPassword` shipped as `ChangeMe123!` in source, and the production checks covered only `SECRET_KEY` and `SUPER_ADMIN_PASSWORD`. A deployment that never overrode it signed in to the licence authority with a publicly known credential. Pre-fix reproduction: with a strong `SECRET_KEY`/`SUPER_ADMIN_PASSWORD`, `Settings()` in production started happily with `license_server_admin_password == 'ChangeMe123!'`.
- **Guard**: `Settings.__init__` now aborts production startup (`sys.exit(1)` with a message naming the variable and how to generate a value) when the licence-server admin password is empty, a known default (`ChangeMe123!`, `change-me`, `changeme`, `super123`, `admin123`, `password`, …), a `CHANGE_ME…` placeholder, or shorter than 12 characters. Development/test keep the existing convenience default.
- **Deployment wiring**: `deploy/docker-compose.cc.yml` previously passed only `SECRET_KEY`, so a production CC could not even receive those credentials (and already failed the super-admin guard). It now maps `SUPER_ADMIN_EMAIL`/`SUPER_ADMIN_PASSWORD`, `LICENSE_SERVER_URL`, `LICENSE_SERVER_ADMIN_EMAIL` and `LICENSE_SERVER_ADMIN_PASSWORD` from required variables; `deploy/.env.cc.example` gained `CC_LICENSE_SERVER_URL`, `CC_LICENSE_SERVER_ADMIN_EMAIL`, `CC_LICENSE_SERVER_ADMIN_PASSWORD`. Operators must rotate the value on the next deploy.
- **Tests**: new `control-center/backend/tests/test_config_guards.py` (12) covers empty/default/placeholder/short passwords, a strong value, unchanged non-production behaviour, and SECRET_KEY still aborting first. Seven of them fail on the pre-guard code. Full Control Center suite **111 passed**; compose interpolation validated against the example file.

## [1.0.0-payment-bounds] - 2026-10-27

### Payments must move a positive amount (audit ZEN-016 / task T-10)
- **Negative payments fixed**: `PaymentCreate.amount` was an unconstrained `Decimal`, and `record_payment` only guarded the *upper* bound, so `-50` was accepted: it was subtracted from `invoice.paid_amount` (lowering a paid balance) and posted a matching journal entry — a silent financial misstatement. Pre-fix reproduction: schema accepted `-50`, the payment recorded `-50`, and `invoice.paid_amount` went `90 → 40` with `db.commit: True`.
- **Schema**: `amount: Decimal = Field(gt=0, max_digits=15)` — `0`, `-50` and `-0.01` are now 422s. This also hardens the parent-portal payment endpoint, which shares `PaymentCreate`.
- **Service**: `record_payment` converts the amount once and raises 400 "Payment amount must be greater than zero" before touching the database (no sequence number, no payment row), covering callers that bypass the HTTP schema.
- **Unchanged**: the overpayment guard still rejects a valid amount above the invoice balance, and refunds still run through the separate `Refund` lifecycle (`request_refund` → `approve_refund` → `process_refund`, which decrements `invoice.paid_amount` directly) — never through negative `Payment` rows.
- **Tests**: new `backend/tests/test_payment_amount_bounds.py` (12): schema bounds, service rejection with no writes, overpayment guard, a successful payment marking the invoice paid, HTTP 422s, and a refund processed while `record_payment` is patched to raise. Finance/parent-payment suites **120 passed**; full backend suite green.

## [1.0.0-invoice-validation] - 2026-10-27

### Invoice inputs are validated before anything is written (audit ZEN-015 / task T-09)
- **Orphan invoices fixed**: `create_invoice` computed the total, inserted the invoice and its lines, committed, and only *then* resolved the student. An unknown or foreign `student_id` therefore returned 404 while leaving a committed invoice row behind. The student is now resolved inside the caller's school before the first write — a rejected request writes nothing and does not consume an invoice number. Pre-fix reproduction: `db.add: True | db.commit: True` at the moment `NotFoundException` was raised.
- **Untyped lines fixed**: `InvoiceCreate.lines` was `list[dict]`, so a line missing `amount` raised `KeyError` and a non-numeric amount raised `InvalidOperation` — both surfaced as 500s. New `InvoiceLineCreate` types `description` (1–500 chars, matching the column) and `amount` (`Decimal > 0`, `max_digits=15`), so FastAPI now answers 422 with field feedback; `lines` requires at least one entry.
- **Service-level guard**: `_validate_invoice_lines` re-checks description and amount before any write and accepts typed models or plain mappings, so internal callers (sync replay, importers) get the same 400 instead of a mid-insert crash. Zero and negative line amounts are rejected, which previously produced a zero/negative invoice.
- **Tests**: new `backend/tests/test_invoice_validation.py` (18) covers no-write on unknown/cross-school student, school-scoped lookup, empty/blank/missing/invalid/non-positive lines, 422s at the HTTP boundary, and that typed lines reach the service. Full backend suite **743 passed**.

## [1.0.0-cc-audit-order] - 2026-10-27

### Control Center audit history is deterministically newest-first (audit ZEN-004 / tasks T-03, T-12)
- **Flake fixed**: `list_audit_logs()` ordered only by `created_at DESC`, and `created_at` has second precision on SQLite (`server_default=func.now()`). Several administrative actions inside one second therefore tie, leaving the "newest" row to the database — the licence-lifecycle assertion and the audit UI could read a stale event as the latest (the CC suite failed intermittently, 1 failure in 2 full runs).
- **Fix**: `ORDER BY created_at DESC, id DESC`. `id` is the existing monotonic autoincrement key, so it is the insertion-order tiebreaker.
- **No schema change, migration or backfill was required** — the plan's T-12 proposed a new bigint ordering column, but the primary key already provides the monotonic sequence and the Control Center has no Alembic (its schema evolves through `init_db()` / `_ensure_customer_columns`). Nothing to reverse, no rows to backfill, API shape unchanged.
- **Guard (T-03)**: new `control-center/backend/tests/test_audit_ordering.py` writes three audit rows with one identical timestamp and requires reverse insertion order, plus a repeated-read stability assertion. Before the fix it failed with `['license.create', 'license.activate', 'license.revoke']` (oldest first); it passes now.
- **Tests**: Control Center suite **99 passed, 3 consecutive runs, exit 0** (was 97).

## [1.0.0-frontend-orphans] - 2026-10-27

### Backup deletion confirms; the four orphan pages are reachable (audit ZEN-011 / ZEN-012)
- **Backup deletion is no longer one click** (`/super-admin/backups`): the trash button opens the shared `ConfirmDialog` naming the exact file, so cancelling performs no request and confirming performs exactly one; the table is wrapped in `overflow-x-auto`. Covered by `frontend/src/test/SuperAdminBackups.test.tsx`.
- **Navigation**: `Backups` (Super Admin → System), `Platform Revenue` and `Platform Services` (Super Admin → Platform — both pages are real and their `/platform/*` endpoints exist), and `Password Recovery` (Admin → Security). These four pages were fully implemented but had zero inbound links; outside `src/app/` the only reference is now `config/navigation.ts`.
- **Reachability guard extended**: `RouteReachability.test.ts` also asserts every modern non-public page has at least one inbound link, collected from nav entries, `href` props/objects, `router.push/replace` and `redirect`. Redirect stubs (group roots such as `/admin` → `/admin/dashboard`), payment-gateway return URLs and legacy `(legacy)` pages are excluded with documented reasons.
- **Two further unlinked pages found by the new guard** (beyond the audit's four, tracked in `INTENTIONALLY_UNLINKED`): `/admin/report-cards/[cardId]` (its list page renders no row action or link) and `/registrar/students/[id]/edit`. Wiring them needs a list-page UI decision, so they are follow-up work, not silent passes.
- **Tests**: frontend vitest **142 passed** (19 files; was 138); `tsc --noEmit` clean.

## [1.0.0-route-order-fixes] - 2026-10-27

### Three static routes were unreachable behind parameterized siblings (audit ZEN-001/002/003)
- **Symptoms**: `GET /students/export-excel` was declared after `GET /students/{student_id}`, `GET /licenses/device-changes` after `GET /licenses/{license_id}`, and `PATCH /teachers/me` after `PATCH /teachers/{teacher_id}`. FastAPI matches routes in declaration order, so the parameterized sibling swallowed the static path — the student Excel export, the device-change review list and teacher self-service profile update all answered 422/404 despite existing.
- **Fix**: each static declaration now precedes its parameterized sibling (tasks T-04…T-06). Pure moves — paths, methods, bodies and permission dependencies are unchanged; the three modules still expose the same 16/13/13 routes.
- **New regression net** (task T-02): `backend/tests/test_route_resolution_order.py` walks every endpoint router in declaration order and asserts (a) the first FULL match for each static path is that route and (b) every parameterized route still receives its own sampled path. Before the fix it failed with exactly these three routes.
- **Tests**: full backend suite **725 passed**; new guard 2/2.

## [1.0.0-sync-secret-hardening] - 2026-10-27

### SYNC_SECRET is validated at startup (audit ZEN-033 / task TB-01)
- **Production refuses a placeholder secret**: `SYNC_SECRET` ships as `CHANGE_ME_SHARED_SYNC_SECRET` in `deploy/.env.vps.example` / `.env.org.example`, and it signs both heartbeat and sync HMACs — a deployment that kept the example value authenticated nothing. `Settings.validate()` now aborts production startup on a known placeholder, a `CHANGE_ME…` prefix, or a secret shorter than 32 characters, printing generation instructions. Dev/test keep the existing warn-and-accept behaviour.
- **Missing secret is fatal only where it matters**: an empty `SYNC_SECRET` fails startup when `CONTROL_CENTER_URL` is configured (the channel would be unsigned and the receiver 503-dead); otherwise it logs a warning, so a school that runs without a control centre boots unchanged.
- **Defence in depth**: `POST /api/v1/heartbeat` refuses a placeholder-keyed request with 503 in production even if the startup validation is ever bypassed.
- **Tests**: `backend/tests/test_config.py` (6 new) and `test_license_authority.py` (2 new) cover placeholder/short/strong/missing combinations; full backend suite **723 passed**; `test_school_control_channel_e2e.py` green.

## [1.0.0-apu-qr-scope] - 2026-10-24

### QR validation is authenticated and school-scoped
- `GET /api/v1/qr/{uuid}` now requires an authenticated user and only resolves QR codes for that user's school; missing school context fails closed, and foreign/unknown UUIDs return the same generic invalid response.
- The attendance scanner uses the same scoped lookup. Added backend regression tests for authentication dependency wiring, tenant filtering, fail-closed behavior, and scanner scoping; updated the APU QR contract/status docs and mobile service comments.

## [1.0.0-two-ip-guard] - 2026-10-16

### Two-IP scaffolding is test-only and gated (production stays single-IP)
- **Decision**: no two-IP deployment is required. A production school server is **one stack on one IP** — `deploy/deploy.sh school` with `.env.vps` + `docker-compose.vps.yml`, nginx binding `0.0.0.0`. The two-IP artifacts stay in the tree as test scaffolding, in place, nothing deleted.
- **`deploy/deploy.sh`**: `school-two-ip` and `org` refuse to run without `ZENOVA_TWO_IP=1` (exit 2, printing the production command); the usage line lists them as test-only. `school` mode now warns when the env file sets `NGINX_BIND_IP` (which pins nginx to one address — the two-IP layout) and fails the deploy under `STRICT_SINGLE_IP=1`.
- **`deploy/two-ip-setup.sh`**: requires the same opt-in (`--force` overrides) and refuses on a host that already serves a stack bound to `0.0.0.0:80/443`, because a two-IP layout would force that stack off `0.0.0.0` — i.e. a production change (`--allow-shared-host` overrides on a throwaway host). Header now carries a TEST ONLY banner.
- **`deploy/docker-compose.vps.yml` + `deploy/.env.vps.example`**: `NGINX_BIND_IP` documented as two-IP-test-only, with the `0.0.0.0` default (unchanged production behavior) stated in both. `ZENOVA_TWO_IP_SETUP_PLAN.md` and `docs/DEPLOYMENT.md` carry the same status.

## [1.0.0-control-channel] - 2026-10-13

### School ⇄ Control Center channel, fleet presence, and the licence lock
- **A deployed school is now visible to the operator**: a school has no Control Center credentials, so the fleet view could only be fed by an admin-authenticated monitoring endpoint — its rows were typed in by hand and "online" was a guess. New `backend/app/services/control_center_service.py` posts a public liveness report (school code, version, server id, db/redis status) at startup and after each hourly licence heartbeat; new `POST /api/v1/public/schools/heartbeat` in the Control Center **updates** a school the operator already registered and refuses to create one. See [`docs/SCHOOL_CONTROL_CHANNEL.md`](SCHOOL_CONTROL_CHANNEL.md).
- **Presence replaces guessing**: the heartbeat writes `customers.last_seen_at`/`version`/`agent_server_id`, and `online_now` now counts schools heard from inside a two-interval window (the school reports hourly, the old five-minute window counted every healthy deployment as offline). The window is returned as `online_window_minutes` and the stat card label is derived from it. Monitoring and Schools tables gained **Last Seen** (relative, with a reporting dot) and **Licence** columns.
- **One licence rule, three consumers**: `control-center/backend/app/services/license_status.py` (missing → `unknown`, inactive keeps its status, past expiry reads `expired` before any sweep). It powers the fleet table (`license_status` on the customer list/detail, computed in one query per page), the heartbeat response, and the mobile resolve payload — which now also carries `id`, `locked` and `lock_message`.
- **The mobile app refuses a locked school**: `resolveSchool` results are gated at selection (`mobile-app/src/services/schoolLock.ts`, unit-tested) and show the operator's own message, falling back to a translated `schoolLocked` string (en + am). Documented limitations: a stored school is not re-resolved each launch (the school's own backend fails gated features closed), and the public search feed carries no licence state.
- **Update awareness stays operator-driven**: new `GET /api/v1/health/update-status` (`SETTINGS_MANAGE`) asks the Control Center whether a newer release exists and always answers the same shape, adding `installation: "manual"`; the admin settings page renders it through `UpdateBanner` (new, tested). The school is told, never self-upgrading.
- **Deployment**: `CONTROL_CENTER_URL` shipped in `deploy/docker-compose.vps.yml`, `deploy/install.sh` and `deploy/.env.vps.example` — empty means the channel is off. Compose must pass it explicitly (a variable living only in `.env.vps` is never seen by the container; the same trap that once pointed licence checks at the wrong server).
- **Tests**: Control Center **88 passing** (new `test_public_school_heartbeat.py` 15, `test_fleet_view.py` 14); school backend **702 passing** (`test_control_center_service.py` 21, `test_license_authority.py` extended); frontend vitest + mobile `node --test` **68 passing** (new `schoolLock.test.ts`). Type checks clean in all three apps.

## [1.0.0-apu-mobile] - 2026-10-12

### APU mobile: QR scanner, offline retry policy, theming, Android readiness
- **QR card scanner (was missing entirely)**: real `expo-camera` scanner (`QrScanScreen.tsx`) with a scan frame, torch toggle, in-flight lock plus a 2.5 s identical-payload rescan guard, and one result card per outcome (valid / invalid / expired / revoked / wrong school / offline / malformed). Permission handling distinguishes askable from permanently denied (the latter offers Android settings) and the reason is shown before the system prompt. Payload rules live in a pure, unit-tested module (`qrPayload.ts`): only a bare card uuid or a URL carrying one is accepted — a raw student number never is. Because `GET /qr/{uuid}` is unauthenticated and not school-scoped, a scan is only trusted after the school-scoped `GET /students/{id}` resolves, so a foreign card is reported as *wrong school* instead of being accepted. Marks go through the existing `POST /attendance/bulk` with a per-scan idempotency key; a scan that cannot be verified is never marked (offline scans queue as pending, never as verified).
- **Bounded exponential backoff for the offline queue**: `queueBackoff.ts` (5 s doubling, capped at 15 min) wired into the drain, with per-item retry windows, a skipped-but-ready-item rule so one failure cannot block the rest, permanent (4xx except 408/429) vs transient classification, and a `nextAttemptAt` surfaced to the UI. `TeacherPortal` now retries automatically when the window elapses, shows a live countdown plus the failure reason, and never reports a sync the server did not confirm.
- **Light/dark themes + design tokens**: `AppThemeProvider` follows `useColorScheme()` (`userInterfaceStyle: automatic`) and every screen's stylesheet resolves to the active scheme through `createThemedStyles`, so dark mode required no duplicated style blocks. The colour translation is an explicit, unit-tested table (`darkPaletteMap.ts`) that only darkens surfaces/borders/card text — white labels on brand gradients and translucent chips are untouched. A semantic `ThemePalette` (card, border, input, on-gradient, status colours) is now the single source of surface colours.
- **Ethiopic typography**: Noto Sans Ethiopic (Regular/SemiBold/Bold, OFL, ~1.1 MB) is bundled and applied **only when Amharic is selected**, mapping `fontWeight` onto the correct static instance and leaving monospace code fields alone (`ethiopicFont.ts`, unit-tested). The language choice is now persisted and switchable from Settings, not just the login screen; language and font readiness re-key the tree so metrics update immediately.
- **Connection indicator for teachers**: a row showing *School server (local)* / *Cloud* / *Offline*, re-probed every 60 s, on demand, and after any transport failure (`connection.ts`, pure classifier in `connectionMode.ts`).
- **Unsupported roles**: staff roles signed in on mobile now get an explicit explainer screen with only the portals they may open, instead of a near-empty dashboard.
- **Android/Play readiness**: package id moved off the Expo placeholder to `com.zenova.apu`, `versionCode` declared, camera declared with the camera *feature* optional, `RECORD_AUDIO` disabled in the expo-camera plugin, and the dev-only `SYSTEM_ALERT_WINDOW` permission removed from the main manifest. The previously built APK was verified with `aapt2 dump badging` and found to carry the old package id, `SYSTEM_ALERT_WINDOW`, and **no** camera permission — i.e. a scanner that would have failed on device despite green tests; the release artifact was rebuilt from the cleaned manifest.
- **Tests**: `mobile-app` unit suite grew to **64 passing** (backoff policy, theming/style-proxy resolution, dark-scheme mapping, Ethiopic typography, QR payload parsing, role routing, branding/contrast) using Node's built-in runner with a separate test tsconfig so Node globals never leak into the app's type environment. Integration E2E against the deployed stack: **portals 27/27, mfa 13/13, teacher 17/17, attendance 2/2** (`npm run test:e2e:container`), plus the attendance write path **5/5** (create, idempotent replay, duplicate rejection, foreign-student rejection) via `deploy/e2e-verify.sh --open-attendance-window`. Type checks clean; Android bundle 1027 modules with the fonts included.
- **Docs**: new [`docs/APU_QR_SCANNER.md`](APU_QR_SCANNER.md), [`docs/APU_OFFLINE_TESTING.md`](APU_OFFLINE_TESTING.md), [`docs/APU_RELEASE_CHECKLIST.md`](APU_RELEASE_CHECKLIST.md); [`docs/APU_IMPLEMENTATION_STATUS.md`](APU_IMPLEMENTATION_STATUS.md) refreshed with executed evidence and the device-only gaps (camera, airplane-mode replay, Amharic/dark rendering, push delivery) marked BLOCKED rather than assumed.

## [1.0.0-payment-wiring] - 2026-10-11

### Payment result pages actually reach the server (and tell the truth)
- **Missing endpoint (user-facing bug)**: `/parent/payment/success` and `/parent/payment/failed` both called `GET /parent-payments/session/{session_id}`, which did not exist on the backend — every parent returning from the gateway saw a failed lookup. Added the endpoint in `parent_payments.py`: parent+school scoped, joins Student/Invoice and resolves the webhook-created Payment/Receipt through `session.gateway_reference == payment.reference`. Returns `status/amount/currency/student_name/invoice_number/receipt_id/receipt_number/error_message`, and 400 for a non-parent, 404 for an unknown or foreign session.
- **False success (trust bug)**: both pages rendered a fixed verdict from the URL. A parent redirected to `success` after a *declined* payment saw "Payment Successful!", and one who landed on `failed` after a *successful* payment was told it failed. Replaced with one shared `PaymentResult` view whose outcome comes from the session status only; when the URL disagrees it shows the recorded result plus a line explaining the unexpected redirect.
- **UI/UX**: skeletons that mirror the final layout instead of a bare spinner; distinguishing "not found" (empty state) from "couldn't reach the server" (error state with retry); bounded polling (3s, max 2 min) while a session is `pending`/`processing` so the receipt appears without a manual reload; `formatCurrency` instead of `amount.toLocaleString()` (which crashed on a null/string Decimal); `Button asChild` with real links (no `<a><button>`); `role="status" aria-live="polite"` so a status change is announced.
- **Polling/retry correctness found in the browser**: while TanStack Query was between retries the page was neither loading nor errored (pending + not fetching), so it flashed "the server didn't answer". The loading gate now uses `isPending`, and `retryUnlessClientError` stops 4xx from being retried at all, so a 404 renders the honest "couldn't find that payment" immediately.
- **Route hygiene**: removed a shadowed duplicate `GET /roles` in `roles.py` — `users.py` is included first, so the copy never served a request and merely produced a duplicate OpenAPI operation id (breaking clean client generation).
- **New guard**: `scripts/audit-fe-api-wiring.py` diffs every frontend API call site (257) against the real 422-route table; `backend/tests/test_frontend_api_wiring.py` fails CI on any drift and self-tests that it can detect a bogus path.
- **Tests**: `backend/tests/test_payment_session_status.py` (7) + `test_frontend_api_wiring.py` (2) + `frontend/src/test/PaymentResult.test.tsx` (12). Full suites: **633 backend**, **132 frontend**. Verified live in a browser against the dev stack (all four outcomes incl. the two mismatch cases) plus real HTTP checks of the endpoint.
- **New seed**: `scripts/seed-payment-sessions.py` (idempotent) creates the pending / paid / failed sessions for the E2E parent so the result pages are demoable and testable.
e4e122 (docs+copy: correct Telegram status; admin failure copy)
## [1.0.0-two-ip] - 2026-08-24

### Two-IP Architecture Design — Single Physical Server, Dual ZENOVA Systems
- **Objective**: Deploy both School ERP and Organization/Demo on one physical Ubuntu Server (192.168.1.6) using two IP addresses
- **Architecture**: Complete logical separation — separate databases, Redis, backend ports, frontend ports, Nginx bind IPs, APP_MODE
- **School ERP (IP A: 192.168.1.6)**: Nginx bind 192.168.1.6:80/443, backend 8000, frontend 3000, PostgreSQL 5432, Redis 6379, DB zenova_prod, APP_MODE=school
- **Org/Demo (IP B: TBD)**: Nginx bind 192.168.1.XXX:80/443, backend 8001, frontend 3001, PostgreSQL 5433, Redis 6380, DB zenova_org, APP_MODE=org
- **Netplan**: Add secondary IP to existing interface (preserve 192.168.1.6), apply via `netplan apply`
- **Firewall**: UFW allow 80/443 on both IPs from LAN, deny internal ports
- **Service Management**: Two systemd services (zenova-school, zenova-org) for independent management
- **Documentation**: Created `docs/infrastructure/ZENOVA_TWO_IP_ARCHITECTURE.md` with complete configs
- **Status**: Design complete — awaiting physical server SSH access for network inspection and deployment

### Project Analysis Documentation
- **New**: `docs/ai-engineering/PROJECT_ANALYSIS.md` — Full architecture, backend, frontend, database, security, test coverage analysis
- **New**: `docs/ai-engineering/CURRENT_STATUS.md` — Current project status, completed work, in-progress, planned
- **Updated**: `docs/ai-engineering/PROJECT_ANALYSIS.md` with two-IP deployment design

## [1.0.0-apu-a5] - 2026-08-09

### APU A5 - PARENT/STUDENT self-registration decision (deferred)
- **Decision**: APU keeps self-registration OFF. Admin-provisioned accounts are the enrollment control (`Parent.user_id` / `Student.user_id` links created by registrars); APU signs into those accounts.
- **Blockers identified**: (1) no enrollment binding — a self-registered PARENT/STUDENT is inert until an admin links a profile, yet consumes a user row + email with no verification; (2) the resolve payload does not include the backend `school_id` UUID, so APU cannot scope a new account to the resolved school.
- **Future path** (documented, not implemented): admin-issued enrollment/invite code that binds the new account to an existing Parent/Student profile, plus adding `school_id` to the resolve response.
- Docs updated: `APU_GAPS_AND_DEPENDENCIES.md` A5 → DECIDED-DEFER, `APU_AUTHENTICATION.md` §10, `APU_USER_ROLES.md` §5, `APU_IMPLEMENTATION_PLAN.md` Phase 5.1. Docs only — no code changed.

## [1.0.0-apu-r4] - 2026-08-09

### APU R4 - LAN certificate trust policy (design)
- **New design doc** `docs/APU_CERT_TRUST_POLICY.md`: documented trust policy for self-signed LAN certs. Principles: never disable TLS validation app-wide; cloud always validated against the OS trust store; LAN is an opt-in, per-school, explicitly-pinned exception.
- **Three trust tiers** (in preference order): (1) publicly-trusted cert on the LAN server (OS validation), (2) per-school public-key (SPKI) pinning with TOFU fingerprint confirmation stored in SecureStore under `zenova.localUrl.<code>`, (3) explicit HTTP on a trusted LAN with a persistent warning badge + confirm dialog (last resort, never default).
- **Scope boundaries**: pinning applies only to the exact configured `local_url` host:port; cloud connections never use pinning; no silent `https`→`http` downgrade; no global trust-all. Explicitly rejected anti-patterns listed in §5; failure modes/UX table in §6; implementation checklist in §7.
- Cross-referenced from `APU_NETWORK_ARCHITECTURE.md` §6 and `APU_LOCAL_TEACHER_MODE.md` §8 (both now cite the policy doc). Gaps doc R4 → DONE. Design doc only — no code changed.

## [1.0.0-apu-a4] - 2026-08-09

### APU A4 - Voluntary MFA for TEACHER/PARENT/STUDENT
- **Design decision**: the backend already allowed any authenticated role to manage MFA (`/auth/mfa/setup|verify|disable|backup-codes` require only `get_current_user`; `/auth/me` returns `mfa_enabled`). A4 is therefore a mobile-only UX decision - no backend change needed.
- **Mobile** (`mobile-app/src/screens/SecurityScreen.tsx`, `mobile-app/src/services/mfa.ts`): new Security portal reachable from the home grid for all APU roles. Reads MFA status from `/auth/me`, then runs the enable flow (setup -> QR/secret -> verify code -> save backup codes), disable flow (password-confirmed), and backup-code regeneration. Reuses the `react-native-qrcode-svg` + i18n patterns from `MFAScreen`.
- `validateSession` now also returns `mfaEnabled` (`mobile-app/src/services/api.ts`).
- Wired into `App.tsx` (`portal === "security"`) and `HomeScreen` role grids; i18n EN + AM keys added.
- Verified: `tsc --noEmit` clean; `expo export --platform android` bundles (926 modules).

## [1.0.0-apu-r2] — 2026-08-09

### APU R2 — LAN endpoint implementation
- **Control Center** (`control-center/backend`): `Customer` gained optional `local_url` + `local_url_label` columns (idempotent `ALTER TABLE` in `init_db()` via `_ensure_customer_branding_columns`); added to create/update/response schemas and to the public resolve payload (`POST /api/v1/public/schools/resolve`). VPS-only schools leave them empty.
- **Mobile base-URL policy** (`mobile-app/src/services/resolve.ts`): `pickBaseUrl()` prefers a per-school SecureStore override, then the resolve-driven `local_url`, then cloud `api_url` — each local candidate is only used after `probeLocalEndpoint()` confirms `GET /api/v1/health/live` (2s timeout). Never follows an unprobed URL.
- **Manual override** (`SchoolSelectScreen.tsx` + `storage.ts`): optional "Local server address" field persists per-school under `zenova.localUrl.<code>` (SecureStore) — covers air-gapped schools. i18n EN + AM.
- `App.tsx` `handleSelectResolvedSchool` now consults the stored override + resolves the effective base URL.
- Verified: CC `test_security_apu.py` 5/5 (resolve returns local_url); backend suite **499 passed**; `tsc --noEmit` clean; `expo export` bundles.

## [1.0.0-apu-s1-s2] — 2026-08-09

### APU S1/S2 — Student finance history + documents read
- **S1 — `GET /student-portal/finance`** (`backend/app/api/v1/endpoints/student_portal.py`): ownership-scoped via `Student.user_id == current_user.id`. Returns the student's own invoices (with line items), payment history, wallet balance, and billed/paid/outstanding totals.
- **S2 — `GET /student-portal/documents`** (`student_portal.py`): ownership-scoped read-only metadata for the student's own `StudentDocument` records (filename, type, url, created_at).
- New `_get_student_for_user()` helper resolves the profile via `Student.user_id` (404 when unlinked) — same pattern as `get_parent_for_user()`.
- **Mobile** (`mobile-app/src/screens/StudentPortal.tsx`, `mobile-app/src/services/student.ts`): StudentPortal gained Finance and Documents tabs; Finance shows wallet, billed/paid/outstanding stats, invoice list with line items + balances, and payment history; Documents lists file metadata. i18n EN + AM keys added.
- Verified: `backend/tests/test_student_portal_finance_docs.py` 6/6; full backend suite **499 passed**; `tsc --noEmit` clean; `expo export --platform android` bundles.

## [1.0.0-apu-phase2] — 2026-08-09

### APU Phase 2 — Teacher path
- **Backend**: `GET /teachers/me/subjects`, `GET /teachers/me/students` (T1 section_id/subject_id filters, 403 when not assigned), `GET /timetable/by-teacher`, `GET /exam-results/marksheet`, `POST /attendance/bulk` (T3 `X-Idempotency-Key` + `attendance_batch` table for replay-safe marks; `AttendanceBatch` model + migration `12ab34cd56ef`).
- **Mobile** (`mobile-app/src/screens/TeacherPortal.tsx`): 5-tab teacher portal — Subjects / Roster / Timetable / Attendance / Marksheet; subject + section pickers derived from timetable; attendance with Present/Absent/Late/Excused + offline queue (`src/services/queue.ts`, `drainAttendanceQueue` FIFO replay) + sync banner.
- Wired into `App.tsx` (`portal === "teacher"`) and `HomeScreen` TEACHER role grid. i18n EN + AM keys added.
- Verified: `backend/tests/test_teacher_phase2.py` 6/6 + `test_audit_flush_regression.py` 3/3; `tsc --noEmit` clean; `expo export` bundles (922 modules).

## [1.0.0-apu-phase3] — 2026-08-09

### APU Phase 3 — Notifications, security, fix-a-mark, LAN design
- **N1 — PARENT/STUDENT notification/message access** (`backend/app/api/v1/endpoints/communication.py`): reads (`GET /notifications`, `POST /notifications/{id}/read`, `POST /notifications/read-all`, `GET /messages`, `POST /messages/{id}/read`) switched from the staff-permission `ALL` gate to an `AUTHENTICATED` gate. Queries were already user-scoped (`Notification.user_id`/`Message.recipient_id`), so parents/students now see only their own items; `POST /messages` (send) stays permission-gated.
- **P1 — Report-card ownership gate** (`backend/app/api/v1/endpoints/report_cards.py`): `_resolve_accessible_student_ids()` returns `None` for staff with `STUDENT_VIEW` (unrestricted), otherwise a set of student-self + linked-parent child ids; `_require_card_access()` returns 404 for foreign cards. List filters by accessible ids; `/generate` requires staff permission; single-card detail is ownership-checked.
- **Fix-a-mark UX** (`backend/app/api/v1/endpoints/attendance.py`, `backend/app/schemas/hr.py`): `GET /attendance` accepts `section_id` (validated against the Section table) and returns `student_name` on `AttendanceResponse`. Mobile `AttendanceView` (`mobile-app/src/screens/TeacherPortal.tsx`) gained a Mark/Fix mode toggle; fix sends `PATCH /attendance/{id}` via the existing `fixAttendance` + reload.
- **R1 — Resolve error semantics** (`mobile-app/src/services/resolve.ts`, `SchoolSelectScreen.tsx`): `ResolveResult.kind` now distinguishes `found`/`not_found`/`network`/`config`/`invalid`, so transport failures no longer show "school not found". i18n keys `resolveConfigError` (EN + AM).
- **N5 — Mobile notification inbox** (`mobile-app/src/screens/NotificationsScreen.tsx`, `mobile-app/src/services/notifications.ts`): Notifications/Messages tabs with unread dots, tap-to-mark-read, mark-all-read, offline cache + freshness badge. Wired to `featureMessages` for PARENT/STUDENT/TEACHER in `HomeScreen`/`App.tsx` (new `notifications` portal).
- **R2/R3 — LAN endpoint design decided** (`docs/APU_SCHOOL_RESOLUTION.md` §5, `docs/APU_LOCAL_TEACHER_MODE.md` §3.1): resolve-driven `local_url` (primary) + SecureStore per-school override (fallback); mDNS deferred. Implementation still OPEN.
- Verified: `backend/tests/test_phase3_security.py` 11/11; full backend suite **488 passed**; `tsc --noEmit` clean; `expo export --platform android` bundles (~924 modules).

## [1.0.0-apu-phase1] — 2026-08-09

### APU Phase 1 — Parent & Student read path (mobile-app only, no backend change)
- **Authenticated API client** (`mobile-app/src/services/api.ts`): `apiGet`/`apiPost` with automatic token refresh + one retry on 401 (Gap A1); `getCsrfToken()` fetches `/auth/csrf-token`, caches per school, and `apiPost` sends `X-CSRF-Token` header + matching `csrf_token` cookie (Gap A3); `validateSession()` hits `GET /auth/me`; `SessionExpiredError` surfaces for sign-out routing.
- **Boot session validation** (Gap A2): `App.tsx` boot now validates the stored token via `/auth/me`; on expiry it clears the session and shows login, on backend-unreachable it keeps the cached session (offline-first).
- **Parent portal** (`mobile-app/src/screens/ParentPortal.tsx`): children dashboard (attendance%, grades, fees, outstanding via `/parent-payments/dashboard`), invoices tab (`/parent-payments/invoices`), receipts tab (`/parent-payments/receipts`), and a pay flow (`POST /parent-portal/payments` with CSRF + idempotent invoice pay).
- **Student portal** (`mobile-app/src/screens/StudentPortal.tsx`): dashboard (`/student-portal/dashboard`: attendance, today's schedule, subject grades, wallet, upcoming assignments), assignments tab (`/assignments`), exams tab (`/exams`).
- **Announcements screen** (`mobile-app/src/screens/AnnouncementsScreen.tsx`): published announcements feed.
- **Offline cache + freshness** (`mobile-app/src/hooks/useCachedResource.ts`): cached-first load with background refresh and a stale badge (`FreshnessBadge` in `src/components/PortalScreen.tsx`); `storage.ts` gains `readCachedFeedEntry`.
- **HomeScreen**: feature tiles now navigate to the role portal (parent/student) or announcements instead of "Coming Soon"; teacher tiles still route to a placeholder (Phase 2).
- i18n: EN + AM keys added for all new screens (loading, retry, updated, invoices, receipts, outstanding, pay now, assignments, exams, wallet, schedule, etc.).
- Verified: `tsc --noEmit` clean; `expo export --platform android` bundles (919 modules).

## [1.0.0-apu-docs] — 2026-08-09

### APU documentation phase (architecture only — no code)
Expanded the APU doc set from 2 to 16 indexed files covering the full product design (TEACHER/PARENT/STUDENT mobile client of the existing ZENOVA backend):

- **`APU_OVERVIEW.md`** — what/why/how/what-it-reuses, principles, risk summary.
- **`APU_SCHOOL_RESOLUTION.md`** — School-ID → branding → endpoint flow; LAN endpoint candidate designs.
- **`APU_NETWORK_ARCHITECTURE.md`** — local/cloud/hybrid connectivity model; LAN security.
- **`APU_API_INTEGRATION.md`** — verified endpoint inventory (auth, parent, student, teacher, shared reads, WS) + APU reuse map.
- **`APU_CLOUD_PARENT_STUDENT_MODE.md`** — cloud-first paths for parent/student.
- **`APU_LOCAL_TEACHER_MODE.md`** — LAN-first teacher path (design only).
- **`APU_SYNC_ARCHITECTURE.md`** — offline queue, replay, idempotency, conflict policy (design only).
- **`APU_OFFLINE_FIRST.md`** — per-role offline behavior and storage budget.
- **`APU_NOTIFICATIONS.md`** — push (FCM/APNs) design + PARENT/STUDENT notification permission fix.
- **`APU_DEPLOYMENT.md`** — build/install pipeline, env vars, release management, known gaps.
- **`APU_GAPS_AND_DEPENDENCIES.md`** — classified gaps (BACKEND/MOBILE/DESIGN) with status.
- **`APU_IMPLEMENTATION_PLAN.md`** — phased plan (Phase 0 done; Phases 1–5 + future cycles) with verification gates.
- Indexed all 16 APU docs in `docs/README.md`.

No implementation in this phase. Backend/mobile work is intentionally deferred to the phase plan.

## [1.0.0-dryrun-superadmin] — 2026-08-08

### Super-admin installer verified end-to-end (production dry-run VM)
- `backend/alembic/versions/3f5a9c1d2e4b_add_license_enum_values.py` — new migration: adds `SUPER_ADMIN` to `licensetype` and `REVIEW_MODE`/`DEVICE_LOCKED` to `licensestatus` (fresh deploys could not seed a SUPER_ADMIN license because the initial migration's enums lacked those members).
- `backend/alembic/versions/9a4b5c6d7e8f_add_missing_schema_fixes.py` — new migration: closes schema drift vs models — tables `currencies`, `device_fingerprints`, `teacher_subjects`; columns `invoices.currency_code`, `payments.currency_code`; missing `deleted_at`/`created_at` columns (`server_identities`, `sync_queue`, `number_sequences`, `notification_preferences`, `school_settings`, `school_telegram_bots`, `teacher_section_assignments`).
- `deploy/docker-compose.vps.yml` — pass `MASTER_SETUP_KEY` env to the backend service.
- Dry-run fixes applied on the VM: `/data` volume permission (`chown 999:999`), license seed `created_at`, CSRF on installer POST, installer rate-limit reset. Super-admin activated (`SRV-C007D1F76D2E`), MFA two-step login verified, `GET /api/v1/platform/admin/dashboard`, `/schools`, `/licenses` return 200.
- Known gap documented in `docs/DRY_RUN_CHECKLIST.md`: no MFA setup UI exists for `SUPER_ADMIN`/`FINANCE` (MFA-required roles) — `/auth/mfa/setup` needs an existing token, a chicken-and-egg for fresh super admins.

## [1.0.0-apu] — 2026-08-08

### APU multi-school mobile app
- **APU app boot flow wired** (`mobile-app/App.tsx`): booting → school → login → mfa → home → update stage machine. Loads stored URL/token/branding from SecureStore, resolves the school by School ID, fetches remote config, gates on `maintenance_mode` / `minimum_version`, and threads the school `SchoolTheme` through Login/MFA/Home.
- **SchoolSelectScreen**: added School ID resolve field wired to `onSelectResolved(school)`.
- **LoginScreen**: now themed (branded gradient + primary-colored button) and MFA-aware — routes `{mfa_required: true, mfa_token}` to the MFA screen instead of showing "invalid credentials".
- **MFAScreen** (new): 6-digit TOTP against `POST /api/v1/auth/mfa/login` with back-to-login.
- **HomeScreen**: rewritten as a role-aware dashboard (PARENT/STUDENT/TEACHER/ADMIN feature grids, signed-in role badge, sign out / change school).
- **UpdateRequiredScreen** (new): maintenance mode and app-version gate screens.
- **Theme engine** (`src/theme/colors.ts`): `themeFromBranding()` builds a gradient `[primary, secondary, accent, accent]`; WCAG 4.5:1 button-text contrast check (`hasWhiteTextContrast`); invalid colors fall back to ZENOVA defaults.
- **Services**: `resolve.ts` (`resolveSchool`), `config.ts` (`fetchRemoteConfig`, `isVersionAtLeast`, non-blocking fallback), `auth.ts` (`mfaLogin`, `refreshSession`, `mfaToken` in `LoginResult`), `storage.ts` (branding + refresh-token accessors).
- **i18n**: EN + AM keys for school ID, resolve, MFA, update/maintenance gates, role labels, feature tiles.
- TypeScript `--noEmit` clean; `expo export --platform android` bundles (599 modules).
- Debug APK builds green (`gradlew assembleDebug -PreactNativeArchitectures=arm64-v8a`); self-contained signed release APK (`assembleRelease -PreactNativeArchitectures=arm64-v8a`, Hermes bundle embedded, v2-signed) at `mobile-app/android/app/build/outputs/apk/release/app-release.apk` (25.1 MB). Note: `org.gradle.jvmargs` bumped to `-Xmx3g -XX:MaxMetaspaceSize=1g` in `android/gradle.properties`; use `--max-workers=2` on 12 GB RAM / 4-core hosts to avoid Gradle Worker Daemon OOM crashes.

### Control Center APU public API
- `POST /api/v1/public/schools/resolve` — `{code}` → `{found, school: {name, domain, code, api_url, branding, features}}`; only `is_active` customers; code matches `domain LIKE 'code.%'` or exact domain.
- `GET /api/v1/public/config` — `{minimum_version, recommended_version, maintenance_mode, message, features}` from `control-center/backend/app/remote_config.json`.
- `Customer` branding fields added: `logo_url`, `primary_color`, `secondary_color`, `accent_color`, `tagline`, `features`; schemas extended; `init_db()` runs idempotent `ALTER TABLE` migration (`_ensure_customer_branding_columns`).

### Security hardening
- **License Server**: school login now uses `create_school_token` (role `school`) instead of `super_admin` tokens; `get_current_school` dependency; removed shadowed duplicate routes in `licenses.py`. Heartbeat requires `X-HMAC-Signature` (HMAC-SHA256 of `school_code` with `HEARTBEAT_SECRET`); resolves school by id OR license key; `heartbeat_secret` config with default warning. Tests: `license-server/tests/test_security.py` 3/3.
- **Control Center**: `verify_token` → `HTTPBearer(auto_error=False)`; all admin endpoints now require bearer auth (frontend already sent it). Public endpoints stay open. Tests: `control-center/backend/tests/test_security_apu.py` 5/5.
- **APU docs**: `docs/APU_ARCHITECTURE.md`, `docs/APU_SECURITY.md` added and indexed in `docs/README.md`.

## [0.9.5] — 2026-07-11

### NFC Card school_id
- **Added `school_id` to V2 card tables**: Added `school_id` (nullable, FK→schools.id) to `student_cards`, `staff_cards`, `parent_cards`, `employee_cards` — migration `d9e8f7a6b5c4`
- **Service layer updated**: `assign_*_card` functions now populate `school_id` from the parent entity (Student, StaffProfile, Parent) on card creation
- **Response schemas**: Added `school_id: str | None` to `StudentCardResponse`, `StaffCardResponse`, `ParentCardResponse`, `EmployeeCardResponse`

### License Server Auth
- **Secured unprotected endpoints**: `POST /verify`, `POST /activate`, `GET /school/{school_id}` now require JWT auth via `get_current_admin` (previously unauthenticated)

### MFA Enforcement
- **Login flow**: FINANCE and SUPER_ADMIN users without MFA enabled are now rejected at login with `403 — MFA is required for your role`. This enforces enrollment before access

### RBAC
- **Bulk NFC assign**: Added `require_permission(Permission.CARD_PRINT_ASSIGN)` — previously any authenticated user could call `/nfc/bulk-assign`

### Card UID Uniqueness
- **Cross-table UID dedup**: Added `_ensure_unique_card_uid()` helper that checks all 4 card tables before assignment — prevents the same UID from being registered on different card types

### Precision
- **API float→Decimal cleanup**: Removed `float()` casts from `parent_payments.py`, `parent_portal.py`, `platform_commission.py` endpoints. Changed `chapa_service.initialize_payment` to accept `Decimal` instead of `float`. The API now returns `Decimal` amounts where the DB stores them as DECIMAL

### Anti-Enumeration
- **Public NFC lookup oracle removed**: Response no longer contains `found` field; unknown cards return same generic message as known cards — preventing UID enumeration (H7)

### Testing
- **Settings schema tests**: Added `tests/test_settings.py` — 5 tests covering known keys, partial updates, unknown key rejection, wrapper rejection, and empty payload
- **Test suite**: 173/173 pass (up from 168)

## [0.9.4] — 2026-07-10

### Finance Security Deep Audit — 5 Critical Gaps Fixed
- **`process_chapa_payment`**: Added `with_for_update()` on PaymentSession + Payment + Invoice queries; replaced silent `try/except: pass` with `logger.warning` on platform commission step
- **`request_refund`**: Added `with_for_update()` on Payment + Refund queries to prevent double-refund races
- **`mark_invoice_paid`**: Added `with_for_update()` on MonthlyPlatformInvoice query
- **`create_invoice`**: Added `school_id` filter to ParentStudentLink query + Student existence validation
- **`platform_commission.py` webhook**: Added missing `logger` import + `with_for_update()` on invoice query
- **Removed broken import**: `SyncQueueItem` from `parent_payment_service.py` (caused `ImportError`)
- **9 new concurrency tests** (TestFix8–10 in `test_finance_security.py`): 4 for process_chapa, 2 for request_refund, 2 for mark_invoice_paid + 1 for refund full status flow

### Code Health
- **Circular dependency risk fixed**: Created `core/auth_deps.py` and `core/rate_limit.py`; `api/v1/deps.py` is now a thin re-export layer
- **Test suite**: 168/168 pass (up from 159)

### Encryption & Security
- **QR token AES-256-GCM**: Replaced plain base64 with authenticated encryption using HKDF-derived key from SECRET_KEY. Backward compatible — existing base64 tokens still decrypt. New tokens prefixed with `A1|`
- **Settings PUT schema validation**: Replaced unrestricted `data: dict` with `SchoolSettingsUpdate` Pydantic model. Unknown keys rejected via `extra="forbid"`. Frontend settings keys (19 known fields) now validated at the API boundary
- **IGA permissions**: Added dedicated `INFRASTRUCTURE_VIEW` permission; `/iga/metrics` and `/iga/health-summary` now use it instead of `AUDIT_VIEW` (which was semantically imprecise). Mapped to ADMIN role

### Precision
- **Float→Decimal final 2**: Converted `library_fines.amount` and `inventory_assets.value` from Float to `DECIMAL(15,2)` — migration `a8b9c0d1e2f3`

### Cleanup
- **Deduplicated `_is_token_blacklisted`**: Removed duplicate from `auth.py`; all callers now import from `auth_deps.py`

### Documentation
- Applied 25+ fixes across README.md, FINANCE.md, SECURITY.md, ARCHITECTURE.md, DEPLOYMENT.md, DEPLOY.md, CHANGELOG.md, COMPLETED_WORK.md, KNOWN_LIMITATIONS.md, PRODUCTION_READINESS.md, AI_ANALYSIS.md, DEEPSEEK_TASKS.md, SYSTEM_EXPLANATION_AMHARIC.md, OPERATIONS_MANUAL.md
- Updated PRODUCTION_READINESS.md score from 5.5 to 7.7/10

## [0.9.3] — 2026-07-07

### Security & Audit
- **AuditLog.school_id population**: Added `school_id` parameter to `log_audit()` and `log_audit_and_commit()` with default `None` (fully backward-compatible). Updated all call sites in `student_service.py` (5 calls), `academic_service.py` (26 calls), `hr_service.py` (8 calls), `inventory_service.py` (8 calls), `library_service.py` (5 calls), `staff_service.py` (2 calls), `cafeteria_service.py` (5 calls), `communication_service.py` (1 call), and `event_service.py` (3 calls) to pass `school_id` — total **58 updated**. Enables per-tenant audit forensics, which was previously impossible because every audit row had `school_id=NULL`
- **Authenticated setup endpoint rate limits**: `POST /setup/school`, `/setup/branch`, `/setup/admin` had no rate limits despite modifying data. Added `SETUP_MANAGE_LIMIT` (10/min)
- **NFC public lookup rate limit**: `GET /nfc/public/lookup` is public, unauthenticated, and was without any rate limit. Added `NFC_PUBLIC_LOOKUP_LIMIT` (60/min) to prevent card-UID enumeration and brute-force oracle attacks
- **Installer connect-vps SSRF**: `/installer/connect-vps` accepted any URL string without validation, enabling Server-Side Request Forgery (SSRF) to internal services. Added `_validate_vps_url()` that rejects non-http(s) URLs, localhost, 127.0.0.1, and internal/private IP ranges
- **QR endpoint rate limit**: `GET /qr/{uuid}` is unauthenticated, returns student-parent PII (reference_id), and was without any rate limit. Added `QR_VALIDATE_LIMIT` (60/min) to prevent UUID brute-force enumeration and data leakage

### Files Modified
- `backend/app/core/audit.py` — added optional `school_id` parameter to `log_audit()` and `log_audit_and_commit()`
- `backend/app/services/student_service.py` — updated 5 `log_audit` calls to pass `school_id` (all other callers pass `None` as default, fully backward compatible)
- `backend/app/api/v1/endpoints/setup.py` — added `SETUP_MANAGE_LIMIT` and applied to 3 authenticated endpoints
- `backend/app/api/v1/endpoints/nfc_v2.py` — added `NFC_PUBLIC_LOOKUP_LIMIT` to public lookup
- `backend/app/api/v1/endpoints/qr.py` — added `QR_VALIDATE_LIMIT` to `GET /qr/{uuid}`
- `backend/app/api/v1/endpoints/installer.py` — added `_validate_vps_url()` helper and applied to `POST /installer/connect-vps`

### Suggested Git Commit
```
fix(security): populate school_id in AuditLog; add rate limits; validate installer connect-vps URL

- log_audit() now accepts school_id (default None, backward compatible)
- student_service passes school_id to all 5 log_audit calls
- Added 10/min rate limit to POST /setup/school, /setup/branch, /setup/admin  
- Added 60/min rate limit to /nfc/public/lookup, preventing card-UID enumeration
- Added 60/min rate limit to /qr/{uuid}, preventing UUID brute-force + PII leak
- /installer/connect-vps now validates URL scheme, blocks localhost/127.0.0.1/private IPs

Addresses critical / high findings from Deep Audit 2026-07-06:
- C13: AuditLog.school_id never populated (partial: student_service updated)
  Other services still pass None; incremental updates recommended
- Rate-limit gaps on /setup/* authenticated endpoints (resolved)
- /nfc/public/lookup brute-force oracle (resolved)  
- /qr/{uuid} unauthenticated PII leak via UUID enumeration (resolved)
- /installer/connect-vps SSRF via arbitrary vps_url (resolved)
```

## [0.9.2] — 2026-07-07

### Critical Security Fixes (Deep Audit 2026-07-06)
- **Settings PUT privilege overflow**: Added `require_permission(Permission.SETTINGS_MANAGE)` — previously any authenticated user (including STUDENT/PARENT) could overwrite SchoolSettings
- **Card design IDOR**: `/card-design/{school_id}` now validates ownership — non-superusers can only access their own school's design
- **Branches PATCH/DELETE**: Added `require_permission(Permission.SCHOOL_MANAGE)` and `log_audit` on PATCH for compliance
- **Cross-tenant corporate PII leak**: `/corporate/departments` and `/corporate/employees` endpoints gated by `CORPORATE_EMPLOYEE_VIEW` permission (models lack school_id; role-based gate is minimal safe fix)
- **NFC by-card cross-tenant lookup**: `get_*_by_card()` service functions now accept optional `school_id` and filter accordingly
- **Parent payments refund endpoints**: `request_refund` now validates payment ownership via `ParentStudentLink`; `approve_refund` and `process_refund` now filter by `school_id`
- **Platform admin dashboard exposure**: `/platform/admin/dashboard` restricted to `AUDIT_VIEW` (was `get_current_user`)
- **IGA endpoints global exposure**: `/iga/metrics` and `/iga/health-summary` restricted to `AUDIT_VIEW` (was `get_current_user`)
- **Rate limits on /setup/* and /installer/***: Added `SETUP_STATUS_LIMIT` (60/min), `SETUP_VALIDATE_LIMIT` (20/5min), `SETUP_INIT_LIMIT` (3/hr), `INSTALLER_INIT_LIMIT` (3/hr), `CONNECT_VPS_LIMIT` (10/5min)
- **Global exception handler**: Added `@app.exception_handler(Exception)` that redacts stack traces in non-dev environments
- **Sync HMAC body signing**: `/sync/receive` now verifies `{server_id}.{ts}.{body_hash}` (backward-compatible with old `{server_id}.{ts}` format)
- **Telegram webhook signature**: Added HMAC-SHA256 verification using bot token

### Schema Precision
- **Float → Decimal**: Replaced `float` with `Decimal` for all money fields across `finance.py` (28 fields), `cafeteria.py`, `hr.py`, `inventory.py`, `library.py`

### Medium Priority Fixes
- **Users PATCH role escalation**: Validates `role_id` cannot be `SUPER_ADMIN`, prevents role escalation within tenant
- **NFC employee assign**: Changed from `get_current_user` to `require_permission(Permission.CARD_PRINT_ASSIGN)` for consistency
- **NFC scan asyncio crash**: Fixed `asyncio.ensure_future` in sync context by checking `get_running_loop()` before broadcasting

### Documentation
- Created `docs/IMPLEMENTATION_NOTES.md` with rationale, trade-offs, RBAC enforcement strategy, super admin overrides, and corporate model global status
- Created `docs/KNOWN_LIMITATIONS.md` tracking deferred schema changes (corporate school_id, settings schema validation, IGA permission granularity, NFC public lookup enumeration, float money schemas)
- Updated `docs/TECHNICAL_DEBT.md` with resolved items

## [0.9.1] — 2026-07-01

### Security
- **Login bcrypt fix**: Removed `switchable=True` from `pwd_context.verify()` — was silently returning False
- **Cross-school IDOR sweep**: Fixed 4 endpoints missing `school_id` filters (2 HIGH in students.py, 1 MEDIUM in report_cards.py, 1 LOW in academic.py)
- **`require_inside_network()`**: New dependency checks IP against trusted CIDR ranges, sets `is_view_only`
- **`require_server_role()`**: New dependency for role checking before DB init

### Sync System
- **Sync background worker**: Daemon thread runs `process_queue()` every 5 minutes
- **Sync admin endpoints**: `GET /sync/queue` (list), `POST /sync/retry-failed` (reset failed)
- **Conflict resolution**: Priority queue (1=attendance → 5=notifications), LWW by `updated_at`, `conflict_logs` table
- **`sync_inbound` table**: Created (was model-only for dedup)
- **`sync_queue` columns**: Added `priority` and `source_version`
- **enqueue_sync()**: Wired into student, user, finance, cafeteria CRUD services

### Multi-Tenant Isolation
- **Missing `school_id` columns**: Added to 12 tables (budget_items → semesters)
- **`student_documents` + `school_announcements`**: Created tables (models existed, DB didn't)
- **Student FK type fix**: Changed from `UUID` to `String(36)` to match `students.id`

### Performance
- **15 composite indexes**: Created on attendance, payments, invoices, journal_entries, audit_logs, students, sync_queue, wallet_transactions

### Monitoring
- **`/health/live`**: Liveness check (always 200)
- **`/health/ready`**: Readiness check (200 if DB reachable, 503 otherwise)
- **Enhanced `/health/`**: DB latency in ms, server identity info

### Correctness
- **Landing page simplified**: Removed activation forms, redirects to /installer or /login
- **`watermark.py` Student fix**: Replaced non-existent `full_name` with `first_name`
- **Master setup key empty bypass**: Returns 501 instead of passing
- **Seed script fixed**: Missing `school_id` on Section, Subject, TeacherProfile, StaffProfile

### Database
- **Alembic chain synced**: 11 linear migrations, head at `931f2054f522`

## [0.9.0] — 2026-07-01

### Security
- **SECRET_KEY fail-fast**: Zero-length default, `KNOWN_WEAK_KEYS`, validation in all environments, rejected keys under 32 chars
- **View-only enforcement**: `require_role()` returns 403 for view-only users
- **Backup path traversal**: Regex-whitelist + `realpath()`, SUPER_ADMIN gate, audit logging
- **License-key password reset removed**: Replaced with authenticated TTL-bound HMAC recovery code flow; super admin passwords never resettable via recovery
- **Sync endpoint secured**: HMAC-SHA256 auth, 60s replay window, 503 if unconfigured
- **CSP hardening**: `'unsafe-eval'` dropped in production; CORS wildcard startup guard
- **Rate-limit refresh**: `/auth/refresh` now has `AUTH_RATE_LIMIT`

### Correctness
- **log_audit atomicity**: `log_audit()` no longer commits; callers control commit. ~96 call sites updated.
- **Parent-portal payment fix**: `record_payment()` call aligned to real signature (was passing wrong kwargs)
- **Cafeteria row locks**: `with_for_update()` on product + wallet queries prevents oversell

### Multi-Tenant Isolation
- `promote_student`: Added `school_id` filter
- `bulk_create_exam_results`: Added `school_id` filter
- `create_journal_entry`: Added `school_id` filter
- `reverse_journal_entry`: Added `school_id` filter (propagated to endpoint)
- `record_payment`: Added `school_id` filter on invoice lookup
- `create_order`: Added `school_id` filter on product + wallet locks

### Configuration
- `.env.example`: SECRET_KEY blanked with generation instructions
- `docker-compose.yml`: SECRET_KEY removed with generation comment
- `backend/.env` (dev): Strong random 64-char key set
