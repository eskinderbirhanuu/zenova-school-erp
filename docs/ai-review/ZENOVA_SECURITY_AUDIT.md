# ZENOVA — Security Audit (GLM-5.3 Session)

**Date:** 2026-09-21
Evidence-based only; every finding includes file-level evidence and (where applied) test verification.

---

## SEC-01 — FIXED
- **Finding:** Control Center super-admin login compared plaintext password directly (`req.password != settings.super_admin_password`), no bcrypt hashing, no constant-time comparison, no rate limiting on the route.
- **Severity:** MEDIUM (single admin account, bearer-JWT downstream; production validation enforces ≥12-char passwords)
- **Component:** Control Center auth
- **Root Cause:** Config-stored credential used as-is.
- **Impact:** Timing side channel + no brute-force protection on the CC admin surface.
- **Evidence (original):** `control-center/backend/app/api/v1/endpoints/auth.py:37`.
- **Fix (applied 2026-09-21):** `hmac.compare_digest` for email+plaintext password; optional `SUPER_ADMIN_PASSWORD_HASH` (bcrypt, passlib) that takes priority over plaintext; per-IP rate limit (10 failures / 5 min, 429 response) with success-based reset; malformed stored hash never authenticates.
- **Files:** `control-center/backend/app/api/v1/endpoints/auth.py`, `control-center/backend/app/config.py`.
- **Verification:** NEW `control-center/backend/tests/test_login_security.py` — 5/5 pass (success+token works, wrong password 401, rate limit 429 after 12 failures even with correct password, bcrypt-hash mode accepts hash password & rejects stale plaintext, malformed hash 401). Full CC suite 39/39 pass.

## SEC-02 — FIXED
- **Finding:** Heartbeat HMAC signed only `school_code`; no timestamp or body in the signature → captured header replayable indefinitely while secret unchanged. Additionally fail-open on the org backend when no `sync_secret` configured.
- **Severity:** MEDIUM (heartbeat only issues suspend/verify directives; cannot corrupt data)
- **Component:** License authority / heartbeat (school sender + org receiver + standalone License Server receiver)
- **Root Cause:** HMAC covered a static value.
- **Impact:** On-path replay delays suspend/control directives; body tampering undetectable.
- **Evidence (original):** `backend/app/services/heartbeat_service.py:_generate_hmac`, `license_authority.py:license_heartbeat`, `license-server/app/main.py:heartbeat`.
- **Fix (applied 2026-09-21, coordinated across all three sides):** Signature now covers `timestamp|server_id|canonical_json(body)` (`json.dumps(sort_keys, separators)`); `X-Timestamp` header mirrors payload timestamp; receivers reject timestamps outside clock-skew (5 min) / replay (10 min) windows and mismatched `X-Server-ID`. Legacy school_code-only signatures accepted with deprecation warning for one release cycle (mixed-version fleets keep working). Sender fail-open behavior unchanged (secret unset → header omitted, both sides agree).
- **Files:** `backend/app/services/heartbeat_service.py` (sender), `backend/app/api/v1/endpoints/license_authority.py` (org receiver), `license-server/app/main.py` (standalone LS receiver).
- **Verification:** NEW tests `backend/tests/test_license_authority.py` — accepts valid timestamped sig, rejects tampered body, rejects stale timestamp (2h), rejects wrong server_id (10/10 suite pass). Sender↔receiver agreement check with real implementations: PASS. LIVE integration drill against running License Server: valid signed heartbeat 200, stale-timestamp 401, tampered-body 401, legacy 200 (deprecated). Full backend suite 572/572.

## SEC-05 (new, 2026-09-21)
- **Finding:** `license-server/zenova_cloud.db` (runtime data file) was committed to git; CC `_smoke.db` present in workspace.
- **Severity:** LOW
- **Component:** Repo hygiene
- **Fix (applied):** Added `*.db / *.sqlite / *.sqlite3` to `.gitignore`; `git rm --cached license-server/zenova_cloud.db` (file preserved on disk).
- **Verification:** `git ls-files | grep '\.db$'` → empty.

## SEC-03
- **Finding:** Tenant-context API (`require_school_access`, `get_current_school_id`) wired via TenantMiddleware but never consumed by services; isolation depends on each endpoint correctly passing `current_user.school_id`.
- **Severity:** LOW (verified pattern is applied consistently in sampled endpoints; 29 tests enforce signatures)
- **Component:** School ERP backend tenancy
- **Root Cause:** Defense-in-depth layer introduced but not adopted.
- **Impact:** A future endpoint that forgets to scope by school_id would not be caught by a secondary layer.
- **Evidence:** `core/tenant.py` zero call-sites outside tests; `main.py:116 TenantMiddleware`.
- **Fix:** Adopt contextvar checks in service read/write paths, or remove the unused layer to avoid false confidence. Not applied (architectural decision).
- **Verification:** Pending decision.

## SEC-04
- **Finding:** `.lic` files with `machine_fingerprint="*"` bind to the first machine that starts the app with the file present (documented owner auto-activation).
- **Severity:** LOW (requires ability to place the file on the target machine = physical/OS access; network exposure alone insufficient)
- **Component:** License validator
- **Root Cause:** Intentional first-activation design.
- **Impact:** None remotely; owner can delegate activation.
- **Evidence:** `license_validator.py:_bind_license`, `create-lic-file.py --hostname '*.example.com'`.
- **Fix:** None required (documented behavior). Physical-access source-code protection is explicitly out of scope per protocol §12.

## Verified Secure (evidence, no finding)

| Area | Evidence |
|---|---|
| License signing keys | RSA-2048 private key loaded from env var / gitignored `backend/keys/` (verified `git check-ignore` → IGNORED-OK; key present only in ignored file); public key embedded in app is public by design |
| Tampered `.lic` rejection | NEW tests: modified expiry, swapped signature, garbage → all rejected by PSS verification (3/3 pass) |
| Cross-school license use | License Server rejects license bound to another school (3 dedicated tests pass) |
| Tenant isolation from client input | school_id from JWT only; body-supplied school_id superuser-only (students, branches); card-design explicit 403; 29 isolation tests pass |
| Production secret hygiene | Backend compose requires `SECRET_KEY:?`; CC fails fast on weak secret/<32 chars; LS fails fast on `dev-*` secrets in production |
| Rate limiting | Backend license verify 20/5min; LS school-verify/login/register/monitoring rate-limited; backend auth brute-force protections (earlier sessions, tests passing) |
| Frontend transport | httpOnly cookie auth + CSRF double-submit + refresh rotation + 403 handling; `tsc` clean |
| Container posture | non-root user, no-new-privileges, internal-only db/redis, healthchecks, resource caps |

## Out of scope / explicitly not claimed
- Physical extraction of code or keys on customer-controlled hardware (protocol §12): not claimed as preventable.
- Live production TLS/reverse-proxy review: no deployment environment available locally.
- Mobile-app deep audit: not re-reviewed this session.
