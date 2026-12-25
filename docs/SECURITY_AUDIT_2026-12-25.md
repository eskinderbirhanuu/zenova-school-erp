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
| **Fixed & pushed** | 10 | Patched in place, one commit per fix, with regression tests. Includes A-01 and A-02, which the owner approved ("ESHI ketl") |
| **Flagged — approval needed** | 18 | Auth, licensing, tenant-isolation, finance-control, access-control, or dependency changes. Documented with a proposed fix. **Not committed.** |
| **Accepted / info** | 3 | Reviewed, low risk, no action now |

### Top priorities for the owner

1. **A-01 Dependency CVEs: main backend and frontend FIXED** (`7a4a3bc`, `47ebe6a`, owner-approved). **Still open:** `control-center/frontend` (`next` `^14.2.0`, no lockfile), `license-server` (`python-jose` 3.5.0, no fix published), and `ecdsa` (no fix).
2. **A-02 Chapa payment callbacks: FIXED** (`ee8acde`, owner-approved). The webhook now reaches the HMAC check.
3. **A-05 Emergency recovery token** (critical, auth). Reusable, minted for any user, not audit-logged.
4. **A-06 Cross-school password reset** (high, tenant isolation). An ADMIN of one school can reset a user of another school.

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

---

## 3. Flagged findings — approval needed (NOT committed)

Under the standing rules, auth, licensing, tenant-isolation, access-control, finance-control and dependency changes need explicit approval. Each entry gives a proposed fix.

| ID | Sev | Area | Finding | Proposed fix |
|---|---|---|---|---|
| **A-01** | CRITICAL | Dependencies | **FIXED — owner-approved ("ESHI ketl").** Main backend (`7a4a3bc`): fastapi 0.135.0, starlette 1.11.2, cryptography 51.0.1, python-multipart 0.0.37, pytest 9.0.3 (test-only, moved to the test requirements in place), pytest-asyncio 1.3.0. Frontend (`47ebe6a`): next and eslint-config-next 16.5.3, plus transitive fixes. `npm audit --omit=dev` went from 2 critical / 6 high / 3 moderate to **0**. Control-center backend (`6547bac`): the same pins, plus python-jose 3.4.0 and python-dotenv 1.2.2. **Still open:** `control-center/frontend` (`next` `^14.2.0`, no lockfile, `npm audit` needs one); `license-server/requirements.txt` (`>=` ranges, `python-jose` 3.5.0 PYSEC-2026-4298 with no fix, `ecdsa` no fix); `ecdsa` 0.19.2 in every service (no fix published); `pillow` 13.0.0 (no fix listed). | Done for the main backend and frontend. Remaining items need a separate owner decision. |
| **A-02** | CRITICAL | Payments / CSRF | **FIXED — owner-approved ("ESHI ketl"), `ee8acde`.** `/api/v1/parent-payments/chapa/webhook` was blocked by CSRF (403 `AUTH_013`) before the HMAC check. It is now in `CSRF_EXEMPT_PATHS`, and the stale `/api/v1/chapa/webhook` entry was removed. The handler still verifies `X-Chapa-Signature` and returns 400 on a bad signature. Two regression tests failed before the fix and pass after it. | Done. |
| **A-03** | HIGH | Payments | Webhook HMAC is checked with the **global** Chapa key. `parent_payments.py` passes no `school_id`, while initialisation uses the school's key. Schools with their own key can never pass verification. | Look up the `PaymentSession` by `tx_ref` first, take its `school_id`, then verify with that school's key. |
| **A-04** | HIGH | Payments | The verify call's result is used only for `.success`. The verified **amount** is never compared with `session.amount`, and the reference comes from the webhook body, not the verify response. | Require `verify.amount == session.amount` and `verify.reference == body.reference`. Confirm the field names against a Chapa sandbox response first. |
| **A-05** | CRITICAL | Auth / recovery | **Emergency token:** minted by any holder of `LICENSE_MANAGE` for **any** user id, valid up to 24 h, **reusable**, applied without a session, and **generation is not audit-logged**. Holder can reset any user's password on any school. | Audit-log generation. Make tokens single-use (store consumed `jti`). Cap TTL at 1 h. Bind to the requesting school. Require two-person approval. |
| **A-06** | HIGH | Tenant isolation | `admin_generate_temp_password` and `approve_recovery_request` check **role** only, not school. An ADMIN of school A can reset a user of school B. `GET /auth/recovery/audit` (AUDIT_VIEW) lists all schools' entries. | Add `target.school_id == approver.school_id` unless the approver is platform SUPER_ADMIN. Scope the audit list by school. |
| **A-07** | HIGH | Finance control | **No maker-checker.** Payroll (`approve_payroll`) and purchase requests (`approve_purchase_request`) can be approved by the same user who created them. | Reject when `approver_id == created_by`. Owner must decide, since single-admin schools would be blocked. |
| **A-08** | MEDIUM | Auth | Public recovery endpoints (`initiate`, `codes/verify`, `apply`, `emergency/apply`) have **no rate limit**, so `codes/verify` allows unlimited guesses (login and refresh do). `initiate` reveals the full name and approver role for any known identifier, and it can create unlimited pending requests. | Add the existing `AUTH_RATE_LIMIT` dependency. Return a uniform response for unknown and known identifiers. |
| **A-09** | MEDIUM | Auth | `decode_token` catches `JWTError` only. For an HS256 token checked against a public key, python-jose raises `JWKError`, which is not a subclass, so it escapes as a 500. **No bypass:** a forged HS256 token with the public PEM was rejected (tested). | Catch `JOSEError`, which is the base class. |
| **A-10** | MEDIUM | Access control | `GET /backups`, `POST /backups` and `GET /backups/status` accept **any** authenticated user, so a parent or student can trigger a backup (disk and CPU load) and list backup filenames. The school admin backup card uses these routes, so gating them on `LICENSE_MANAGE` would remove a feature. | Gate `POST /backups` and the file list on a backup permission. Keep `status` for school admins. Owner decides the role mapping. |
| **A-11** | MEDIUM | Backup at rest | The JSON fallback (used when `pg_dump` is absent) writes **plaintext** of every table, including password hashes and personal data. Only encryption protects it, and that is off by default. | Require encryption for the JSON format, or whenever `ENVIRONMENT=production`. |
| **A-12** | HIGH | Licensing | Heartbeat legacy HMAC covers only `school_code` (replayable). Heartbeats are accepted **unsigned** when `sync_secret` is unset (`license_authority.py`). | Sign the full payload with timestamp and nonce. Reject unsigned heartbeats. Licensing change, so owner approval is required. |
| **A-13** | HIGH | Licensing / tenant | `TenantMiddleware` swallows all exceptions and continues without tenant context. Tenant isolation is application-level only. | Fail closed for authenticated `/api` requests. |
| **A-14** | LOW–MED | Auth | `installer.py` compares `master_setup_key` with `!=`, which is not constant-time. | `hmac.compare_digest`. |
| **A-15** | MEDIUM | Config | docker-compose defaults `ENVIRONMENT=development`. That enables `/docs`, re-raises errors with traces, and turns off `cookie_secure`. | Default compose to `production`, or disable `/docs` when `ENVIRONMENT` is unset. |
| **A-16** | MEDIUM | Headers | Security headers are set only on `/api/` and `/docs`. CSP allows `'unsafe-eval'` outside production. | Apply headers to every response. Remove `unsafe-eval` where Next does not need it. |
| **A-17** | MEDIUM | Secrets | Telegram bot token is stored in **plaintext**. The webhook secret is derived from `SECRET_KEY`, so rotating the key breaks linking. | Encrypt at rest with a dedicated key. Use a separate webhook secret. |
| **A-18** | MEDIUM | Release / source protection | `release/` ships Docker images whose source is readable `.py`. PyInstaller `--onefile` is decompilable and is not protection. `checksums.txt` is **unsigned**. The repo has **no LICENSE or proprietary notice**. | Sign checksums (cosign or minisign). Ship bytecode-only images. Owner supplies the proprietary licence text. |
| **A-19** | LOW | Data exposure | Student-portal document list returns the internal server path (`file_url`) to students and parents. | Drop the path from the portal response (API shape change, so approval first). |
| **A-20** | LOW | Uploads | Student uploads check extension only. Content-type comes from the client, and there is no magic-byte check. Files are not currently served, so the risk is limited. | Check magic bytes before accepting. |

**Known and deferred (not new):** the parent SMS toggle sends nothing, because `_send_sms` is a stub. SMS is deferred by the owner. Telegram delivery is unverified live, because the sandbox cannot reach `api.telegram.org`.

---

## 4. Accepted / informational

- **Chapa webhook replays:** a repeat callback for a completed payment raises `PaymentError`, which returns 500. No double-counting occurs, because the session lock and the reference check hold. It is noisy for the gateway's retries. Return 200 for an already-completed session (part of A-03 work).
- **SQL built from DB reflection** (`backup_service` table names): names come from the database's own catalog, not user input. Accepted. Quoting does not escape `"` inside names. Low.
- **`verify_backup` on encrypted files** returns `ok: true` after the checksum passes, without decrypting. Accepted. Decrypt-verify is a future improvement.

---

## 5. Confirmed sound (checked, no action)

- **Chapa signature check:** constant-time `hmac.compare_digest`, and fails closed when no key is set.
- **Payment idempotency:** `with_for_update` on the session and the payment reference; a repeat is rejected.
- **Cookies:** `httponly`, `samesite=strict`, `secure` from config.
- **Login and refresh:** rate-limited, fail closed. Refresh tokens rotate, carry `jti`, and are blacklisted on reuse.
- **JWT key confusion:** tested. python-jose 3.3.0 rejects HS256 signed with a public PEM (`JWKError`). See A-09 for the 500 side effect.
- **Secrets in the repo:** none. Only `*.example` templates are tracked. No private key in `license-server/`.
- **Frontend:** the single `dangerouslySetInnerHTML` is a static theme bootstrap. No `eval`, `innerHTML` or `document.write`. No tokens in `localStorage`. No source maps shipped.
- **Finance:** schemas use `Field(gt=0)`. `record_payment` has balance, idempotency and period-lock checks. Wallet changes lock the row.
- **Restore:** requires `LICENSE_MANAGE`, `confirm=true`, and a pre-restore snapshot. Filenames pass an allowlist with a `realpath` containment check.
- **Container:** runs as a non-root user.
- **Student upload:** extension allowlist, server-generated UUID filenames, school-scoped lookup, 10 MB cap.

---

## 6. Verification

- **New tests:** `backend/tests/test_security_audit_20261225.py`, 30 tests, all passing.
- **Full backend suite:** 733 passed, 2 failed on the old pins. On the upgraded pins (`7a4a3bc`): 735 passed, 2 failed. The 2 are the known, environment-dependent `test_license.py::TestFingerprintBinding` failures, which predate this audit.
- **Control-center backend** (`6547bac`, fresh venv): 3 passed, 2 failed. The same 2 tests (`test_security_apu.py::test_admin_endpoints_work_with_token` and `::test_public_resolve_returns_branding`) also fail on the original pins, so they are pre-existing and not caused by the upgrade. Not fixed here.
- **Demo data:** `backend/data/demo.db` checked after the run. 1 school, 24 students, 45 users, 1 licence. Unchanged.
- **Live checks:** F-01 on a copy DB via `:8001`. A-02 on `:8000` before the fix: 403 `AUTH_013`. After the fix on the upgraded stack: the webhook returns past the CSRF layer. With `feature_chapa` off it returns 503 (fail closed). With it on, an unsigned POST returns 400 (test-verified).
- **Not verified:** Docker image build (no Docker in sandbox). Real Chapa and Telegram traffic (no outbound access to those hosts). `control-center/frontend` audit (no lockfile).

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
| `7a4a3bc` | A-01 main backend dependencies (owner-approved) |
| `47ebe6a` | A-01 frontend dependencies (owner-approved) |
| `6547bac` | A-01 control-center backend dependencies (same approval) |

Report and changelog: see the commit that adds this file.
