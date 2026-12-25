# ZENOVA — Security Audit, 2026-12-25

**Scope:** whole repository (backend, frontend, control-center, license-server, release,
Docker build contexts, backup, payments, auth, configuration, dependencies, source protection).
**Method:** line-by-line review of the paths an attacker would use. Each finding was checked in
code, and where possible reproduced by a unit test or against a live server.
**Date:** 2026-12-25. **Branch:** `arena/849b259d-zenova-school-erp`.

This audit complements, and does not replace, the existing reports:
`AUDIT_REPORT.md` (license enforcement, NFC/QR, finance, backup phases),
`docs/ANTI_PIRACY_AUDIT.md` (defense layers and source protection),
`docs/BACKUP_AUDIT.md`, `docs/DEPENDENCY_AUDIT.md`, `docs/DEVOPS_AUDIT.md`.

---

## 1. Summary

| Status | Count | Meaning |
|---|---|---|
| **Fixed & pushed** | 31 | Patched in place, one commit per fix, with regression tests. Includes the owner-approved auth, tenant, licensing, payment and config items. |
| **Open — approval or decision needed** | 11 | Documented with a proposed fix. Not changed. Three are held for business decisions (A-17, A-18, A-23). See section 3. |
| **Accepted / info** | 3 | Reviewed, low risk, no action now. See section 4. |

### Top priorities for the owner

1. **A-12b (licensing, open):** the license server's own heartbeat receiver still uses the old school_code-only HMAC. School heartbeats to the public license server are rejected today, before and after the A-12 change. Upgrade the license server and the school servers together.
2. **Owner decisions still open:**
   - A-10 role mapping: ADMIN and SUPER_ADMIN hold `SETTINGS_MANAGE`. Confirm.
   - A-01 scope: the control-center backend pins were included under the A-01 approval. This was my reading of the approval. Confirm.
   - A-05: two-person approval for emergency tokens (not implemented).
   - A-06b: `RECOVERY_HIERARCHY` has no SUPER_ADMIN entry (not decided).
   - A-07: maker-checker for payroll, purchases and refunds (not implemented).
3. **Held for business or legal decisions:** A-17 (Telegram token storage), A-18 (release protection and licence text), A-23 (platform fee billing rule).
4. **Operational changes that need coordination:**
   - The emergency token format changed (A-05). Tokens minted before the change are rejected. The offline `zenova-reset-password` CLI is not in this repo and must be updated to the new format.
   - The heartbeat wire format changed (A-12). Upgrade the school servers and the license authority together.
   - Set `ENVIRONMENT=development` in a local `.env` to get `/docs` or to run the dev compose.

---

## 2. Fixed findings

Each fix has a regression test in `backend/tests/test_security_audit_20261225.py`.

### F-01 — CRITICAL — Unauthenticated account takeover via recovery
- **Where:** `backend/app/services/password_recovery_service.py` → `apply_recovery_password`.
- **What:** `POST /auth/recovery/initiate` is public. It returns `request_id` to the caller. `POST /auth/recovery/apply` accepted requests in status `pending` as well as `approved`. Anyone who knew a user's email or employee id could set that user's password, including a SUPER_ADMIN, with no approval.
- **Fix:** Only `status == "approved"` with a recorded `approved_by` is accepted. A request is single-use.
- **Verified:** The unit test failed before the fix ("DID NOT RAISE"). After the fix it passes. Live on a copy DB (`:8001`): a pending request returns 400 `REQ_001`, and login with the attacker's password returns 401.
- **Commit:** `ccb3de9` (2026-12-25).
- **Note:** This is an auth-path change. It was committed as a critical hotfix under the audit instruction to patch gaps in place. It only narrows access. If the owner prefers every auth change to be approval-gated, this commit can be reverted, but the hole then stays open until approved.

### F-02 — HIGH — Zero and negative parent payment sessions
- **Where:** `parent_payment_service.create_payment_session`.
- **What:** The amount was not bounded when no invoice was given. A negative session would later be booked as a `Payment`, reducing the balance instead of collecting cash.
- **Fix:** Reject amounts that are not finite or are ≤ 0, before any DB access.
- **Commit:** `67e2a68` (2026-12-25). Tests: `TestParentPaymentAmountBounds`.

### F-03 — CRITICAL — Excel payment import bypassed every payment control

- **Gaps (a), (b), (c) fixed in `85c8863`:** (a) the whole file is now one transaction, so a mid-file 400 rolls back every row. Before, each row committed. (b) Rows whose idempotency key already exists are reported as `skipped_duplicates`, not as imported. (c) `invoice_id` must belong to the school, and to the row's student when the row names one. Tests: `backend/tests/test_excel_import_atomic.py` (8, real SQLite). The response keeps `count` (newly imported) and adds `imported` and `skipped_duplicates`.
- **Where:** `finance.py` → `POST /payments/import-excel`.
- **What:** Rows were written directly as `Payment` objects. There was no amount check, no idempotency (re-uploading the same file doubled the money), no invoice balance check, no period lock, no journal entry, and no check that the student belonged to the school.
- **Fix:** `finance_service.plan_excel_payment_rows` validates the whole sheet first: amount > 0, reference required, ISO date. Any bad row rejects the whole file. Each row then goes through `record_payment`, with the key `xlsx:<school>:<reference>`, so the period lock, invoice balance, journal entry and idempotency all apply. Students are checked against the school.
- **Commit:** `67e2a68` (2026-12-25). Tests: `TestExcelPaymentImportPlanning` (plus the existing 138 finance/payment tests, all passing).

### F-04 — HIGH — Backup failures were silent
- **Where:** `backup_service.py`.
- **What:** (a) If encryption was requested but `age` and `gpg` were missing or failed, the backup was kept as **plaintext** and reported as a success. (b) A failed cloud upload was swallowed, so the admin could never see it. (c) Nothing recorded a failure. Detection came only from file age, after 24 hours.
- **Fix:** (a) Encryption that cannot be completed removes the plaintext file and fails the attempt. (b) The cloud result is stored per backup as `cloud_uploaded`. (c) Every attempt outcome is written to `data/backups/last_status.json`. `backup_status()` now reports `last_backup_failed` and `cloud_upload_failed` immediately, and includes `last_failure`. The heartbeat already sends `backup_status`, so the fleet sees it too.
- **Answer to "how would we know?":** Immediately, through `GET /backups/status`, the heartbeat, and the fleet alert. Previously it took up to 24 hours, and cloud or encryption failures were never reported.
- **Commit:** `6c2094f` (2026-12-25). Tests: `TestBackupFailsLoudly`.

### F-05 — MEDIUM — pg_dump URL built as `host:None`
- **Where:** `backup_service._pg_dump_url`.
- **What:** When the database URL had no explicit port, the dump command received `host:None`, so the backup failed with a confusing error. The password was already passed through `PGPASSWORD`, and that is kept.
- **Fix:** Build the URL without the password, and include the port only when it is present.
- **Commit:** `6c2094f`. Tests: `test_pg_url_without_port_does_not_become_none`.

### F-06 — MEDIUM — Restore used backup-file column names as SQL identifiers
- **Where:** `backup_service._restore_json_into_engine`.
- **What:** Column names from the backup file were placed directly into SQL. Restore is gated by `LICENSE_MANAGE`, so this is defense in depth. A tampered backup file could still inject SQL.
- **Fix:** A table is skipped unless every column in the file exists in the target table.
- **Commit:** `4dab502` (2026-12-25). Test: `TestRestoreIdentifierAllowlist`.

### F-07 — HIGH — Production could run on the known default DB password
- **Where:** `backend/app/config.py` → `validate()`.
- **What:** The default `DATABASE_URL` and the docker-compose fallback use `zenova_pass`, which is a known password. Nothing stopped a production deploy from using it.
- **Fix:** In production, `validate()` refuses to start if the URL contains `zenova_pass`. Development is unchanged. `docs/DEPLOY.md` already asks operators to change it.
- **Commit:** `7e224e4` (2026-12-25). Tests: `TestProductionRefusesDefaultDbPassword`.

### F-08 — CRITICAL (licensing / IP) — Images could carry per-install secrets
- **Where:** `backend/.dockerignore`, `backend/Dockerfile`, plus new `.dockerignore` files for `license-server`, `control-center/backend`, `control-center/frontend`.
- **What:** `backend/app/data/server_id.json` holds the install's `sync_secret` and identity in plaintext. `backend/data/` holds the demo database and plaintext backups. Neither was excluded from the image. `COPY . .` would bake them into every image built from a developer or operator machine, so every install from that image would share a secret and an identity. That is a direct licence-clone route.
- **Fix:** Exclude `app/data/`, `data/`, `*.db`, `tests/`, `.env.*` from the backend image. Create `/app/data` and `/app/app/data` owned by the `zenova` user, so the identity file and backups still work at runtime. The other build contexts now exclude env files and key material.
- **Commit:** `0acf592` (2026-12-25). Tests: the `Image` and context guards.
- **Not verified:** Docker is not installed in this sandbox, so the image build itself was not run. The owner should run `docker build ./backend` once and check the file list.

### F-09 — MEDIUM — Containers ran as root (license server, control center)

- **What:** `license-server/Dockerfile` had no `USER` and used `chmod 777` on its data directory. The control-center backend installed into `/root/.local` and ran as root. The control-center frontend ran as root.
- **Fix:** Each image now runs as a dedicated `zenova` user. Only the data, updates, or `.next/cache` directory is writable. The control-center backend venv moved from `/root/.local` to `/opt/venv`, because a non-root user cannot read `/root`.
- **Detection:** not a runtime signal. The image user is visible with `docker inspect`.
- **Operational note:** an existing root-owned named volume keeps root ownership, so it needs a one-time `chown`. Key files mounted at `/app/keys` must be readable by `zenova`.
- **Not verified:** Docker is not installed in the sandbox, so the images were not built or run. Commit `583008f`.

### F-10 — HIGH — Refunds could exceed the payment, and processing was not single-shot

- **What:** (1) `request_refund` blocked a second refund only while one was `pending` or `approved`. Once a refund was `processed`, the same payment could be refunded again without limit. (2) `approve_refund` and `process_refund` read the status without a lock. Two concurrent process calls could both decrement the invoice and post the reversal journal entry.
- **Fix:** (1) The refund total now sums `pending`, `approved` and `processed` refunds for the payment, and rejects a request that would exceed `payment.amount`. (2) Both functions lock and re-read the refund row (`refresh(..., with_for_update=True)`) before checking status. The `process_refund` endpoint returns 400, not 500, for \"must be approved\".
- **Tests:** `TestRefundControls` in `backend/tests/test_finance_flows.py` (3). The race in (2) can only be shown on PostgreSQL. SQLite ignores `FOR UPDATE`, so the test covers the single-shot behaviour only. Commit `bd3b208`.

### F-11 — MEDIUM — Student document upload: unbounded read and type spoofing

- **What:** (1) `file.file.read()` had no limit, so the whole upload was loaded into memory before the 10 MB check. (2) The type was checked only by extension and the client-supplied MIME type, so an HTML or executable file named `.pdf` was accepted.
- **Fix:** (1) The read is capped at 10 MB + 1 byte. (2) The first bytes must match the claimed type (PDF, JPEG, PNG, GIF, WEBP, OLE2 for doc/xls, OOXML zip for docx/xlsx, no NUL bytes for csv/txt). Otherwise the upload is rejected with 400 before anything is written. Helper: `backend/app/utils/file_signature.py`.
- **Tests:** `backend/tests/test_upload_signature.py` (28), including endpoint-level checks that nothing is written on rejection and that the read size is capped. Commit `e1e4972`.

### F-12 — HIGH — docker compose fell back to the known database password

- **What:** `docker-compose.yml` and `backend/docker-compose.yml` used `${DB_PASSWORD:-zenova_pass}`, so the database could start on a publicly known password. The F-07 runtime check covers only `ENVIRONMENT=production`.
- **Fix:** `${DB_PASSWORD:?...}` makes compose fail when the variable is unset or empty. The README quick start and `docs/DEPLOY.md` now set `DB_PASSWORD`.
- **Behaviour change:** `docker compose up` needs `DB_PASSWORD` in `.env`. This is intended.
- **Not verified:** Docker is not installed, so compose was not run. Both files parse as YAML. Commit `f0cdade`.

### F-13 — MEDIUM — Production backups were plaintext by default (B-4)

- **What:** `backup_encrypt_enabled` defaults to `False` and the key to `""`, so backups were written unencrypted unless an operator changed both settings. Nothing reported it.
- **Fix:** Not a startup refusal, because that would stop installs that have no key yet. Instead, in production without encryption configured, `backup_status()` returns `healthy: false` with reason `plaintext_backup_in_production`. The admin page and the fleet heartbeat both receive it. `config.validate()` also emits a `RuntimeWarning` at startup. Development is unchanged.
- **Reviewed, no change:** the f-strings in `backup_service` build SQL only from table and column names read from the live database and checked against it. The filename path is guarded by `_safe_path` in the endpoints (regex and `realpath` containment).
- **Tests:** `backend/tests/test_backup_plaintext_production.py` (4). Commit `8678e3c`.

### A-21 — HIGH — Platform invoice webhook blocked by CSRF (owner-approved, fixed)

- **What:** `POST /api/v1/platform/invoice/webhook` returned 403 `AUTH_013` before its HMAC check, the same class as A-02. School-to-platform invoice payments were never marked paid automatically. Verified live on `:8000`.
- **Fix:** The path is in `CSRF_EXEMPT_PATHS`. The handler still verifies `X-Chapa-Signature` and fails closed (400). Commit `920af57`. Tests: `TestPlatformInvoiceWebhookNotBlockedByCsrf` (2).
- **Still open:** the platform webhook also marks the invoice paid without comparing the amount. That is part of A-03/A-04.

### A-22 — MEDIUM — Refund request was not scoped to the caller's school (owner-approved, fixed)

- **What:** `request_refund_endpoint` looked up the payment by id only, and did not pass `school_id` to `request_refund`. The parent-link check limited this in practice, but the lookup was not tenant-scoped.
- **Fix:** The payment lookup filters on `current_user.school_id`, and the caller's school is passed to `request_refund`. Commit `f2f8eb5`. Tests: `TestRefundTenantScope` (2).

### A-25 — LOW/MEDIUM — Refund journal skipped silently; wrong account match (owner-approved, fixed)

- **What:** `_create_refund_journal_entry` found accounts with `ilike '%cash%'` and `'%receivable%'`, and returned `None` when they were missing. The refund was processed with no book entry. The `ilike` match could also hit an unrelated account such as "Petty Cash".
- **Fix:** The refund uses the exact accounts the payment posts to (`Cash on Hand` 1001, `Student Fees Receivable` 1201), and creates them if they are missing, the same way the payment path does. Commit `a502f61`. Tests: `TestRefundJournalAccounts` (2).

### A-03 — HIGH — Chapa webhook checked against the wrong school key (owner-approved, fixed)

- **What:** The webhook checked the signature with the global Chapa key and did not pass a school. A school with its own Chapa key could never pass verification.
- **Fix:** The handler looks up the `PaymentSession` by `tx_ref` first, then verifies the signature and the Chapa verify call with that session's school key. The global key is the fallback. An unknown `tx_ref` returns 400 after the signature check. Commit `2d0a526`.
- **Also:** the amount check ran only when a session was found. It now always runs, with no skip path.
- **Tests:** `test_chapa_school_key_routing.py` (5). Three of them fail on the pre-fix code (school-signed webhook refused, global-key signature accepted, unknown reference handled wrongly), and all five pass after the fix.

### A-04 — HIGH — Chapa amount and currency never checked against what was charged (owner-approved, fixed)

- **What:** Only `data.status` from the verify response was used. The recorded amount was the school's own number, whatever Chapa actually charged. The reference came from the webhook body.
- **Fix:** Before a payment is recorded (parent webhook) or an invoice is marked paid (platform webhook), the verify response must show `status = success`, `tx_ref` equal to our reference, currency `ETB`, and amount equal to ours (2 decimal places). Any mismatch or missing field returns 400, and nothing is recorded. Commit `47364f9`.
- **Also:** the webhook catch-all turned `HTTPException` into 500. It now re-raises it.
- **Limit:** the field names come from Chapa's public docs. No live sandbox call was made.
- **Tests:** `test_chapa_amount_verification.py` (16), including an endpoint test that a mismatched verify returns 400 and records nothing.

### A-05 — CRITICAL — Emergency recovery token reusable, unaudited and unbound (owner-approved, fixed)

- **What:** Any holder of `LICENSE_MANAGE` could mint a token for any user id. The token was valid for up to 24 h, could be used more than once, was not audit-logged, and was not bound to a school.
- **Fix:** Generation is audit-logged (`emergency_token_generated`, with the jti and TTL). TTL is capped at 1 h. Each token has a jti. Apply writes an `emergency_token_consumed` marker before the reset, so a second apply is refused. The token is bound to the target's school, and apply is refused if the user has moved. The token format changed to five parts (`user.exp.jti.school.sig`). Commit `d725319`.
- **Breaking:** tokens minted before this change are rejected. They are at most 1 h old. The offline CLI (`sudo zenova-reset-password`) is not in this repo and needs the new format.
- **Not done:** two-person approval. It is a process decision for the owner.
- **Tests:** `test_recovery_hardening_20261225.py` (17, shared with A-06 and A-08).

### A-06 — HIGH — Cross-school password reset and audit exposure (owner-approved, fixed)

- **What:** An ADMIN of school A could reset or approve recovery for a user of school B. `GET /auth/recovery/audit` listed every school's entries.
- **Fix:** `admin_generate_temp_password`, `approve_recovery_request` and `issue_emergency_token` require the actor to be a platform operator or to belong to the target's school. The audit list is scoped to the actor's school for non-platform users. An actor with no school sees nothing. Commit `d725319`.
- **Open:** `RECOVERY_HIERARCHY` has no SUPER_ADMIN entry, so a platform operator's role does not satisfy the role check for TEACHER targets. This is a usability limit, not a bypass. It needs an owner decision (A-06b).

### A-08 — MEDIUM — Public recovery endpoints unthrottled; initiate revealed identity (owner-approved, fixed)

- **What:** `codes/verify` allowed unlimited guessing. `initiate` revealed the user's full name and approver role for any known identifier, and it could create unlimited pending requests.
- **Fix:** `AUTH_RATE_LIMIT` on `initiate`, `codes/verify`, `apply` and `emergency/apply`. `initiate` returns the same shape and message for known and unknown identifiers, and `target_user_name` is removed. Commit `d725319`.
- **Tests:** `test_recovery_hardening_20261225.py` (17). The `test_password_recovery.py` assertion for unknown identifiers was updated to the uniform response.

### A-09 — MEDIUM — JWT decode error on HS256 with a public key (owner-approved, fixed)

- **What:** `decode_token` caught `JWTError` only. For an HS256 token checked against the public key, python-jose raised `JWKError`, which escaped as a 500. No bypass existed (a forged token was rejected in testing).
- **Fix:** the RS256 branch accepts RS256 only. Errors are caught as `JOSEError`, the base class. Commit `5eaa36b`.
- **Tests:** `test_jwt_hardening_20261225.py` (4).

### A-10 — MEDIUM — Any logged-in user could start a backup and list backup files (owner-approved, fixed)

- **What:** `GET /backups`, `POST /backups` and `GET /backups/status` accepted any authenticated user. A parent or student could start a backup (disk and CPU load) and list backup file names.
- **Fix:** all three require `SETTINGS_MANAGE`. ADMIN and SUPER_ADMIN hold it, so the school admin backup card still works. Restore, download, delete and verify already required `LICENSE_MANAGE` and are unchanged. Commit `52454db`.
- **Owner to confirm:** the role mapping. DIRECTOR and other roles do not get `SETTINGS_MANAGE`.
- **Tests:** `test_tenant_backup_hardening_20261225.py` (8).

### A-12 — HIGH — Heartbeat replay and unsigned heartbeats (owner-approved, fixed on the school side and in the authority receiver)

- **What:** The legacy HMAC covered only `school_code`, so a captured heartbeat could be replayed. The v2 signature covered identity but not time or body. Unsigned heartbeats were accepted when `sync_secret` was unset.
- **Fix:** signature v3 is HMAC-SHA256 over `school_code.server_id.license_key.timestamp.nonce.sha256(body)`, sent in `X-HMAC-Signature`, `X-Heartbeat-Timestamp` and `X-Heartbeat-Nonce`. Skew is 300 s. Nonces are kept for 600 s, in Redis when available. Unsigned heartbeats are refused even when no secret is set. Refused heartbeats are still recorded with status `rejected`. Legacy and v2 signatures are no longer accepted. Commit `fe27330`.
- **Wire change:** upgrade the school servers and the license authority together. Until then, their heartbeats show as `rejected`.
- **Not covered (A-12b):** `license-server/app/main.py` has its own receiver with the old school_code-only HMAC. It was not changed (see section 3).
- **Tests:** `test_heartbeat_signing_20261225.py` (14), including a client-to-server interop test that feeds the real `send_heartbeat` output into the server verifier. Two older tests that sent unsigned heartbeats now sign them. `5eaa8b1` gives them a fresh nonce per run.

### A-13 — HIGH — Tenant setup failures were silent (owner-approved, fixed)

- **What:** `TenantMiddleware` swallowed every exception and continued with no tenant context. `require_school_access` allows requests with no context, so a failure was a silent tenant-isolation bypass for an authenticated request.
- **Fix:** an error while setting up tenant context returns 503 and logs the exception. Unauthenticated requests are unchanged. Commit `52454db`.
- **Tests:** `test_tenant_backup_hardening_20261225.py` (8).

### A-14 — LOW–MEDIUM — Installer key compared non-constant-time (owner-approved, fixed)

- **Fix:** `master_setup_key` is compared with `hmac.compare_digest`. Commit `5eaa36b`.

### A-15 — MEDIUM — Development defaults turned on API docs and traces (owner-approved, fixed)

- **What:** the compose default `ENVIRONMENT=development` enabled `/docs`, showed tracebacks and turned off `cookie_secure`. Unset `ENVIRONMENT` also counted as development. The control center's `/docs`, `/redoc` and `/openapi.json` were always on.
- **Fix:**
  - School backend (`9e2ebd3`): docs and schema are served only when `ENVIRONMENT` is set explicitly to a dev value. The config default no longer sets development.
  - Follow-up (`6312559`): the control center uses the same gate. The school backend also gates `/openapi.json`, which had stayed available after `/docs` was hidden. Root and backend `.env.example`, `backend/docker-compose.yml` and `control-center/docker-compose.yml` now default to `production`.
  - Production refuses to start with the template placeholder or `dev-secret-key` as `SECRET_KEY` (known-default check).
- **Local impact:** developers set `ENVIRONMENT=development` in their `.env` to get docs, or to run the dev compose.
- **Tests:** `test_headers_docs_20261225.py` (9) and `control-center/backend/tests/test_docs_gate_20261225.py` (5).

### A-16 — MEDIUM — Security headers missing on most responses; CSP allowed unsafe-eval (owner-approved, fixed)

- **Fix:** `SecurityHeadersMiddleware` applies to every response. `'unsafe-eval'` is allowed in the CSP only on the docs pages, and only outside production. Commit `9e2ebd3`.
- **Tests:** `test_headers_docs_20261225.py` (9).

### A-24 — LOW — Control-center frontend not reproducible; Next 14 range (owner-approved, fixed)

- **Fix:** a `package-lock.json` is committed. `next` and `eslint-config-next` are pinned to 16.5.3, and React to 19.2.4. An explicit `postcss.config.js` is added, because Next 16 silently skips Tailwind without it. The Dockerfile uses `npm ci`. Commit `e5d3982`.
- **Verified:** `tsc --noEmit` and `npm run build` pass. Smoke test returns 200. `npm audit --omit=dev` reports 0.
- **Not verified:** the Docker image was not built (no Docker in the sandbox).

---

## 3. Open findings — approval or decision needed (NOT changed)

Fixed items are in section 2. The items below are the ones still open. Each has a proposed fix.

| ID | Sev | Area | Finding | Proposed fix / decision |
|---|---|---|---|---|
| **A-12b** | HIGH | Licensing | `license-server/app/main.py` (~lines 96–104) still verifies the old school_code-only HMAC. School heartbeats to the public license server are rejected today, before and after A-12. Predates this audit (`0102c2c`). | Port the v3 verifier (`app/core/heartbeat_auth.py`) to the license server. Deploy it together with the school servers. Licensing change, so owner approval is needed. |
| **A-01 (residual)** | CRITICAL (open residual) | Dependencies | No fix is published for `python-jose` 3.5.0 in `license-server` (PYSEC-2026-4298), for `ecdsa` 0.19.2 in every service, or for `pillow` 13.0.0. The control-center backend has 2 pre-existing test failures that predate the upgrade. | Owner approved "no fix published, document." Revisit when upstream ships a fix, or replace the library in a separate approved change. |
| **A-06b** | MEDIUM | Tenant / access | `RECOVERY_HIERARCHY` has no SUPER_ADMIN entry, so a platform operator's role does not satisfy the role check for TEACHER targets. | Owner decides: add a SUPER_ADMIN entry, or document that platform operators use another path. |
| **A-05b** | MEDIUM | Auth | Emergency tokens still need only one person to mint and apply them. | Two-person approval (process decision for the owner). |
| **A-07** | HIGH | Finance control | **No maker-checker.** Payroll (`approve_payroll`), purchase requests (`approve_purchase_request`) and refunds (`approve_refund`) can be approved by the same user who created them. | Reject when `approver_id == created_by`. Owner decides, since single-admin schools would be blocked. |
| **A-11** | MEDIUM | Backup at rest | The JSON fallback (used when `pg_dump` is absent) writes plaintext of every table, including password hashes and personal data. Encryption is off by default (B-4). `backup_status` reports plaintext in production as unhealthy, but the file is still written. | Require encryption for the JSON format, or whenever `ENVIRONMENT=production`. |
| **A-17** | MEDIUM | Secrets | **Held (owner decision).** Telegram bot token is stored in plaintext. The webhook secret is derived from `SECRET_KEY`, so rotating the key breaks linking. | Encrypt at rest with a dedicated key. Use a separate webhook secret. |
| **A-18** | MEDIUM | Release / source protection | **Held (owner decision).** `release/` ships Docker images whose source is readable `.py`. PyInstaller `--onefile` is decompilable and is not protection. `checksums.txt` is unsigned. The repo has no LICENSE or proprietary notice. | Sign checksums (cosign or minisign). Ship bytecode-only images. Owner supplies the licence text. |
| **A-19** | LOW | Data exposure | Student-portal document list returns the internal server path (`file_url`) to students and parents. | Drop the path from the portal response. This changes the API shape, so approval first. |
| **A-20** | LOW | Uploads | Originally: student uploads checked the extension only, with no magic-byte check. F-11 (`e1e4972`) added the 10 MB cap and the magic-byte check to `upload_student_document`, so this is largely addressed. Files are not currently served. | Confirm that no other upload path skips the magic-byte check, then close. |
| **A-23** | MEDIUM | Finance (business decision) | **Held (owner decision).** `run_daily_fee_calculation` charges the platform fee only on payments dated today. Back-dated Excel imports, and entries recorded after the 23:30 job, never get a fee. Refunded payments are still charged. | Owner decides the billing rule (catch-up, and whether refunds reverse the fee). Not changed, because it changes what schools are billed. |

**Known and deferred:** the parent SMS toggle sends nothing, because `_send_sms` is a stub. SMS is deferred by the owner. Telegram delivery is unverified live, because the sandbox cannot reach `api.telegram.org`.

---

## 4. Accepted / informational

- **Chapa webhook replays:** a repeat callback for a completed payment raises `PaymentError`, which returns 500. No double-counting occurs, because the session lock and the reference check hold. It is noisy for the gateway's retries. Returning 200 for an already-completed session is **not done** (the A-03 and A-04 work did not change it). Low priority.
- **SQL built from DB reflection** (`backup_service` table names): names come from the database's own catalog, not user input. Accepted. Quoting does not escape `"` inside names. Low.
- **`verify_backup` on encrypted files** returns `ok: true` after the checksum passes, without decrypting. Accepted. Decrypt-verify is a future improvement.
- **`approve_refund` / A-07:** the same maker-checker gap as payroll, listed in section 3.

---

## 5. Confirmed sound (checked, no action)

- **Chapa signature check:** constant-time `hmac.compare_digest`, and fails closed when no key is set.
- **Payment idempotency:** `with_for_update` on the session and the payment reference; a repeat is rejected.
- **Cookies:** `httponly`, `samesite=strict`, `secure` from config.
- **Login and refresh:** rate-limited, fail closed. Refresh tokens rotate, carry `jti`, and are blacklisted on reuse.
- **JWT key confusion:** tested. python-jose 3.3.0 rejects HS256 signed with a public PEM (`JWKError`). The 500 side effect was fixed in A-09 (`5eaa36b`).
- **Secrets in the repo:** none. Only `*.example` templates are tracked. No private key in `license-server/`.
- **Frontend:** the single `dangerouslySetInnerHTML` is a static theme bootstrap. No `eval`, `innerHTML` or `document.write`. No tokens in `localStorage`. No source maps shipped.
- **Finance:** schemas use `Field(gt=0)`. `record_payment` has balance, idempotency and period-lock checks. Wallet changes lock the row.
- **Restore:** requires `LICENSE_MANAGE`, `confirm=true`, and a pre-restore snapshot. Filenames pass an allowlist with a `realpath` containment check.
- **Container:** runs as a non-root user.
- **Student upload:** extension allowlist, server-generated UUID filenames, school-scoped lookup, 10 MB cap.

---

## 6. Verification

Counts below are from `pytest --collect-only` and from the final runs on the current tree (`6312559`).

- **New audit tests (collected):** `test_security_audit_20261225.py` 34, `test_chapa_amount_verification.py` 16, `test_chapa_school_key_routing.py` 5, `test_recovery_hardening_20261225.py` 17, `test_headers_docs_20261225.py` 9, `test_jwt_hardening_20261225.py` 4, `test_heartbeat_signing_20261225.py` 14, `test_tenant_backup_hardening_20261225.py` 8, `test_upload_signature.py` 28, `test_excel_import_atomic.py` 8, `test_backup_plaintext_production.py` 4. Control center: `test_docs_gate_20261225.py` 5.
- **Commit message count error:** the `d725319` message says "23 new" recovery tests. The file has 17. The commit is pushed, so it is not amended. Use 17.
- **Full school backend suite (`6312559`):** 857 passed, 2 failed. The 2 are the pre-existing, environment-dependent `test_license.py::TestFingerprintBinding` tests. Not caused by this audit.
- **Control center backend (`6312559`):** 8 passed, 2 failed. The 2 failures are the pre-existing `test_security_apu.py::test_admin_endpoints_work_with_token` and `::test_public_resolve_returns_branding`. They also fail on the original pins.
- **Recovery and auth suites (`d725319` and later):** 115 passed across recovery, security-audit, auth, headers and JWT tests.
- **Live `:8000`** (restarted on the final code; demo DB; `ENVIRONMENT` unset):
  - `/docs`, `/redoc`, `/openapi.json`: 404.
  - `/api/v1/health/live`: 200 with HSTS, `nosniff`, `X-Frame-Options: DENY` and CSP.
  - `/api/v1/backups` and `/api/v1/backups/status`: 401 without auth.
  - Unsigned heartbeat: `rejected`.
  - Unsigned Chapa webhook: 503 (`feature_chapa` off, fails closed).
  - Platform invoice webhook: 503 (CSRF layer passed, signature check fails closed).
- **Demo data:** `backend/data/demo.db` checked after the runs. 1 school, 24 students, 45 users, 1 licence. Unchanged.
- **Not verified:**
  - Docker image builds (no Docker in the sandbox): F-08, F-09 and the A-24 image.
  - Real Chapa and Telegram traffic. The sandbox cannot reach those hosts. A-03 and A-04 were checked against Chapa's public docs and mocked responses only.
  - The license server accepting heartbeats (A-12b is not done).
  - The refund race on PostgreSQL (R-2). SQLite ignores `FOR UPDATE`.
  - The offline emergency CLI (not in this repo).
  - A post-change `pip-audit` of the control-center backend.
  - The control-center backend after the A-24 frontend change (only the frontend was rebuilt).
  - HTTP JWT forgery against a running server (tested at unit level only).

---

## 7. Commits (this audit)

| Commit | Fix |
|---|---|
| `ccb3de9` | F-01 recovery takeover |
| `67e2a68` | F-02 / F-03 payment bounds and Excel import |
| `6c2094f` | F-04 / F-05 backup failures and pg URL |
| `4dab502` | F-06 restore identifier allowlist |
| `7e224e4` | F-07 production default DB password |
| `0acf592` | F-08 images exclude per-install secrets |
| `ee8acde` | A-02 Chapa webhook CSRF exemption (owner-approved) |
| `85c8863` | F-03 (a)(b)(c) atomic Excel import, duplicates, invoice-student match |
| `8678e3c` | F-13 (B-4) plaintext production backups unhealthy |
| `583008f` | F-09 non-root containers |
| `bd3b208` | F-10 refund cap and single-shot processing |
| `e1e4972` | F-11 upload read cap and signature check |
| `f0cdade` | F-12 compose requires DB_PASSWORD |
| `920af57` | A-21 platform invoice webhook CSRF exemption (owner-approved) |
| `f2f8eb5` | A-22 refund request tenant scope (owner-approved) |
| `a502f61` | A-25 refund journal accounts, never silent (owner-approved) |
| `7a4a3bc` | A-01 main backend dependencies (owner-approved) |
| `47ebe6a` | A-01 frontend dependencies (owner-approved) |
| `6547bac` | A-01 control-center backend dependencies (same approval) |
| `47364f9` | A-03 / A-04 Chapa amount, currency and tx_ref checks; A-21 amount check (owner-approved) |
| `2d0a526` | A-03 Chapa webhook uses the session's school key; amount check always runs (owner-approved) |
| `5eaa36b` | A-09 JWT decode errors; A-14 installer constant-time compare (owner-approved) |
| `52454db` | A-10 backup route permissions; A-13 tenant setup fails closed (owner-approved) |
| `fe27330` | A-12 heartbeat v3 (school side and authority receiver; A-12b open) (owner-approved) |
| `d725319` | A-05 emergency token single-use, bound and audited; A-06 cross-school scope; A-08 rate limits (owner-approved) |
| `9e2ebd3` | A-15 docs off unless ENVIRONMENT is explicit dev; A-16 headers on every response (owner-approved) |
| `e5d3982` | A-24 control-center frontend lockfile, Next 16.5.3, Tailwind config (owner-approved) |
| `5eaa8b1` | Test fix: heartbeat tests use a fresh nonce per run |
| `6312559` | A-15 follow-up: control-center docs gate, `/openapi.json` gated, production defaults in templates and compose |

Report and changelog: updated in the commit that touches these files.
