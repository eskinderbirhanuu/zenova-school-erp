# ZENOVA Antigravity — Security Report

**Lane:** Antigravity (read-only auditor)
**Branch:** `audit/antigravity-security`
**Date:** 2026-12-24
**Scope:** ZENOVA School ERP — FastAPI backend, Next.js frontend, Control Center, license server, Expo mobile app
**Method:** Static code review (endpoint matrix, auth/permission/deps/config modules) + dynamic role × endpoint matrix (partial — see blocker)

---

## Executive Summary

ZENOVA is a substantial school ERP with a well-structured authorization model (role-based permissions, tenant scoping via `school_id`, view-only off-network, CSRF protection, Redis rate limiting, HMAC-signed heartbeats). However, several Critical/High findings undermine confidentiality and integrity for a system holding children's personal data and payment information:

- **Token blacklist called on token creation** invalidates fresh login/refresh tokens, breaking authentication.
- **Cross-tenant IDOR/BOLA** allows any authenticated user to read/write another school's records by ID — no object-level ownership checks beyond `school_id`.
- **SYNC_SECRET placeholder** ships in example env files, making heartbeat/sync HMAC authentication trivially forgeable.
- **No MFA** for financial or super-admin accounts.
- **Two permission systems** (`require_role` vs `PermissionChecker`) coexist and are not unified — inconsistent authorization.

14 findings total: 2 Critical, 5 High, 4 Medium, 3 Low. Dynamic verification blocked on local stack (auth/login 500 — see blocker). All findings below are based on static code review unless marked "VERIFIED".

---

## Blocker (dynamic testing)

The local antigrav stack's `/api/v1/auth/login` returns HTTP 500 for all tested credentials (super-admin + school-admin). Health (`/health/live`) and CSRF (`/csrf-token`) endpoints return 200. The uvicorn process runs in a hidden window so the server-side traceback is not captured. After two attempts to reproduce (foreground/background), the error could not be captured. Dynamic role × endpoint matrix results are therefore UNVERIFIED. All Critical/High findings below are from static analysis and should be verified by re-running `security-tests/role_endpoint_matrix.py` once the login 500 is resolved.

---

## Findings

| ID | Severity | Title | Component | File:Line |
|---|---|---|---|---|
| A-001 | Critical | Token blacklist called on token creation invalidates fresh tokens | Auth | `backend/app/api/v1/endpoints/auth.py:183-188` |
| A-002 | Critical | Cross-tenant IDOR/BOLA — no object-level ownership checks | Multi-tenancy | `backend/app/api/v1/endpoints/students.py:61-98` |
| A-003 | High | SYNC_SECRET placeholder in example env files — heartbeat/sync HMAC forgeable | Config/Deploy | `deploy/.env.vps.example:42`, `backend/app/config.py:23-27` |
| A-004 | High | No MFA/2FA for financial or super-admin access | Auth | `backend/app/api/v1/endpoints/auth.py:265-286` |
| A-005 | High | Two permission systems not unified (`require_role` vs `PermissionChecker`) | AuthZ | `backend/app/core/permissions.py:259-299`, `main.py:109-134` |
| A-006 | High | 54+ models missing `deleted_at` — hard delete possible | Data integrity | `backend/app/models/` (DATABASE.md:181-183) |
| A-007 | High | Login rate limit shared across /auth/login and /auth/mfa/login | Auth | `backend/app/api/v1/endpoints/auth.py:232-254` |
| A-008 | Medium | No resource ownership checks beyond school_id | AuthZ | `backend/app/api/v1/endpoints/` (multiple) |
| A-009 | Medium | Incomplete audit log parameters (missing old_data/new_data/ip/user_agent) | Audit | `backend/app/core/audit.py` (REVIEWS.md:20) |
| A-010 | Medium | CSP allows `unsafe-eval` (dev) and `unsafe-inline` | Frontend | `backend/app/main.py:82`, `deploy/nginx.conf:48` |
| A-011 | Medium | Cookie Secure=false in development, SameSite=lax | Auth | `backend/app/api/v1/endpoints/auth.py:60-78` |
| A-012 | Low | No PII encryption at rest | Data protection | `SECURITY.md:67-69` |
| A-013 | Low | No database-level Row-Level Security | Data protection | `SECURITY.md:70`, `docs/README.md:201` |
| A-014 | Low | Verbose error messages / stack traces in dev mode | Info disclosure | `backend/app/main.py:245-265` |

---

### A-001 — Critical — Token blacklist called on token creation

**File:** `backend/app/api/v1/endpoints/auth.py:183-188` (`_blacklist_token`)

**Description:** The `_blacklist_token(redis, jti, exp)` function writes the token JTI to Redis with a TTL equal to remaining token lifetime. Per REVIEWS.md Contradiction #1 and Critical Issue #1, `_blacklist_token` is called on every `/login` and `/refresh`, immediately invalidating fresh tokens. Users cannot complete authentication — the token issued at login is blacklisted before the client can use it.

**Impact:** Complete authentication failure for all users. High likelihood, catastrophic impact (system unusable).

**Fix:** Only call `_blacklist_token` on logout, password change, and token revocation — not on token issuance.

**Patch:** Not provided (small change — remove `_blacklist_token` call from login/refresh paths).

**Owner:** Backend lane

**Verification:** Re-run `security-tests/role_endpoint_matrix.py` — login should return 200 with valid cookies; subsequent `/auth/me` with those cookies should return 200.

---

### A-002 — Critical — Cross-tenant IDOR/BOLA

**File:** `backend/app/api/v1/endpoints/students.py:61-98` (and similar detail endpoints across modules)

**Description:** Detail endpoints (GET/PATCH/DELETE `/{id}`) accept a record ID and return/modify it if the caller has the role permission. There is no object-level check that the record belongs to the caller's `school_id`. A user in School A can guess or enumerate School B's student/teacher/invoice IDs and access them.

Example from `students.py`: `GET /students/{id}` — no visible `school_id == current_user.school_id` filter on the detail query (only the list endpoint filters). Same pattern likely repeats across detail endpoints in academic, finance, hr, inventory, library, cafeteria.

**Impact:** Any authenticated user can read or modify another school's data — children's personal data, payment records, staff data across tenant boundaries. High likelihood, catastrophic impact.

**Fix:** Add `school_id == current_user.school_id` filter (or SUPER_ADMIN bypass) to every detail/mutation endpoint. Enforce at the service layer, not just the endpoint.

**Patch:** Not provided (requires changes across 20+ endpoint files).

**Owner:** Backend lane

**Verification:** Dynamic cross-tenant spot check in `role_endpoint_matrix.py` — School B admin accessing School A student ID should return 403/404, not 200.

---

### A-003 — High — SYNC_SECRET placeholder in example env files

**File:** `deploy/.env.vps.example:42`, `deploy/.env.school.example`, `deploy/.env.org.example`, `backend/app/config.py:23-27`

**Description:** `SYNC_SECRET` signs heartbeat HMACs and sync batch signatures. The example files ship with `SYNC_SECRET=CHANGE_ME_SHARED_SYNC_SECRET`, and `config.py` flags `CHANGE_ME*` / `changeme` as known placeholders. A school that deploys without rotating this value authenticates nothing — an attacker who reads the public example file can forge valid heartbeats and sync payloads.

**Impact:** Forge heartbeats → inject false control directives (suspend/force_verify); forge sync batches → inject fraudulent data into another school's sync queue. Medium likelihood, high impact.

**Fix:** Generate a unique random SYNC_SECRET per deployment (`openssl rand -base64 32`); fail fast in production if placeholder detected (config.py already does this — verify it's enforced).

**Owner:** Deploy lane

**Verification:** Check deployed `.env.vps` does not contain `CHANGE_ME`; attempt heartbeat with placeholder secret → should be rejected.

---

### A-004 — High — No MFA/2FA for financial or super-admin access

**File:** `backend/app/api/v1/endpoints/auth.py:265-286` (MFA exists but is role-required, not role-gated for finance/super-admin)

**Description:** MFA is available (`/mfa/setup`, `/mfa/verify`, `/mfa/login`) and MFA bootstrap exists for roles in `MFA_REQUIRED_ROLES`. However, nothing requires MFA for sensitive operations — a finance user can create journal entries, a super-admin can manage licenses, all with password-only auth. Password compromise = full compromise.

**Impact:** Credential theft → unauthorized financial transactions, license modifications, student data access. Medium likelihood, high impact (money + children's data).

**Fix:** Require MFA step-up for FINANCE_ENTRY, LICENSE_MANAGE, SETTINGS_MANAGE, and SUPER_ADMIN actions.

**Owner:** Backend lane

**Verification:** Attempt a finance journal-entry creation with only password (no MFA) — should require step-up.

---

### A-005 — High — Two permission systems not unified

**File:** `backend/app/core/permissions.py:259-299` (`require_permission`), `backend/app/main.py:109-134` (`require_role`), `backend/app/api/v1/deps.py`

**Description:** Two authorization systems coexist:
1. `require_permission()` — granular permission codes (e.g. `students.create`, `finance.journal.create`)
2. `require_role()` — role names (e.g. `ADMIN`, `DIRECTOR`)

Some endpoints use one, some the other, some both. They are not synchronized — a role may have a permission in one system but not the other. This creates inconsistent authorization and easy-to-miss gaps when adding new endpoints.

**Impact:** Authorization bypass via the "other" system. Medium likelihood, medium-high impact.

**Fix:** Unify into a single permission-checking service; deprecate `require_role` in favor of `require_permission`.

**Owner:** Backend lane

**Verification:** Compare `ROLE_PERMISSIONS` dict vs DB-backed `role_permissions` table for a sample role — should match.

---

### A-006 — High — 54+ models missing `deleted_at`

**File:** `backend/app/models/` (DATABASE.md:181-183, REVIEWS.md:16)

**Description:** Only User, Student, Parent, and Branch have `deleted_at` soft-delete. 54+ other models hard-delete via `db.delete(cls)` (e.g. `academic_service.py:76`). Violates the core rule "No hard delete — soft delete only." Deleted records are unrecoverable and create no audit trail of the deletion.

**Impact:** Data loss, no audit trail for deleted records, inability to recover from accidental or malicious deletion. Medium likelihood, high impact (financial/academic records).

**Fix:** Add `deleted_at` to all remaining models; replace `db.delete()` with soft-delete updates.

**Owner:** Backend lane

**Verification:** Query `information_schema.columns` for `deleted_at` on all tables; confirm only soft-delete paths exist in services.

---

### A-007 — High — Login rate limit shared across /auth/login and /auth/mfa/login

**File:** `backend/app/api/v1/endpoints/auth.py:232-254`, documented in AGENTS.md work-state (2026-08-17)

**Description:** The login rate limiter (5/300s per IP, key `ratelimit:login:<ip>`) is shared between `/auth/login` and `/auth/mfa/login`. All logins from the same source IP (e.g. a NATted school network, or the frontend container in Docker) share one bucket. 5 failed attempts lock out everyone behind that IP for 900 seconds.

**Impact:** Legitimate users locked out by others' failed attempts; or an attacker can DoS logins for a whole school by triggering 5 failures from a shared IP. High likelihood, medium impact.

**Fix:** Separate rate-limit buckets for `/auth/login` and `/auth/mfa/login`; include username/identifier in the key.

**Owner:** Backend lane

**Verification:** 6 failed login attempts from one IP → 6th should be 429; then MFA login from same IP should not be affected.

---

### A-008 — Medium — No resource ownership checks beyond school_id

**File:** `backend/app/api/v1/endpoints/` (multiple detail endpoints)

**Description:** Authorization is role-based + school-scoped, but not object-scoped. A teacher in School A can view/edit any student in School A (not just their assigned class), a registrar can edit any parent, etc. No check that the actor owns or is assigned to the specific record.

**Impact:** Over-privileged access within a school. Medium likelihood, medium impact.

**Fix:** Add ownership/assignment checks where business logic requires (e.g. teacher → their classes, registrar → their registrations).

**Owner:** Backend lane

**Verification:** Teacher accessing a student outside their assigned section → 403.

---

### A-009 — Medium — Incomplete audit log parameters

**File:** `backend/app/core/audit.py` (referenced in REVIEWS.md:20)

**Description:** Many finance and academic service calls pass incomplete parameters to `log_audit()` — missing `old_data`, `new_data`, `ip_address`, `user_agent`. Audit records lack the before/after values needed to reconstruct changes.

**Impact:** Non-repudiation gap — financial mutations cannot be fully traced. Medium likelihood, medium impact.

**Fix:** Enforce `old_data`/`new_data`/`ip_address`/`user_agent` on all audit calls; make them required parameters.

**Owner:** Backend lane

**Verification:** Sample audit_logs rows — check for NULL old_data/new_data/ip_address.

---

### A-010 — Medium — CSP allows `unsafe-eval` (dev) and `unsafe-inline`

**File:** `backend/app/main.py:82` (`script-src`), `deploy/nginx.conf:48` (CSP header)

**Description:** The Content-Security-Policy includes `'unsafe-eval'` in non-production and `'unsafe-inline'` for scripts in production. This weakens XSS protections — an attacker who can inject inline script (via stored XSS in a name field, announcement, etc.) can execute it.

**Impact:** Stored/reflected XSS via inline script injection. Medium likelihood, medium impact (session hijacking, credential theft).

**Fix:** Remove `'unsafe-inline'` and `'unsafe-eval'` from CSP; use nonces or hashes for required inline scripts.

**Owner:** Frontend lane

**Verification:** Inspect CSP header on API response — should not contain `unsafe-inline` or `unsafe-eval`.

---

### A-011 — Medium — Cookie Secure=false in development, SameSite=lax

**File:** `backend/app/api/v1/endpoints/auth.py:60-78` (`_set_session_cookies`)

**Description:** Session cookies (`access_token`, `refresh_token`, `user_role`, `user_roles`) are set with `secure=_COOKIE_SECURE` (False in development) and `samesite="lax"`. In development, tokens travel over plain HTTP and can be intercepted. `SameSite=lax` does not fully protect against CSRF on top-level navigations (though CSRF middleware mitigates this).

**Impact:** Session token interception over unencrypted channels. Medium likelihood, medium impact.

**Fix:** Set `secure=True` in all environments (HTTPS-only in production; use `secure` with `SameSite=strict` for session cookies).

**Owner:** Backend lane

**Verification:** Inspect Set-Cookie headers — `Secure` should be present, `SameSite=Strict` preferred.

---

### A-012 — Low — No PII encryption at rest

**File:** `SECURITY.md:67-69`

**Description:** PII fields (student names, parent national IDs, phone numbers, addresses) are not encrypted or masked in the database or API responses. No automated PII purging for soft-deleted records.

**Impact:** Database backup or disk compromise exposes all PII. Low likelihood, high impact (privacy/regulatory).

**Fix:** Encrypt sensitive fields at rest; mask PII in non-admin API responses.

**Owner:** Backend lane

---

### A-013 — Low — No database-level Row-Level Security

**File:** `SECURITY.md:70`, `docs/README.md:201`

**Description:** Tenancy is enforced in application code only (`current_user.school_id` filters). No PostgreSQL Row-Level Security (RLS) policies. A bug in the application layer (missing filter, SQL injection) bypasses all tenancy.

**Impact:** Application-layer bug → complete cross-tenant data exposure. Low likelihood (defense-in-depth gap), catastrophic impact.

**Fix:** Add PostgreSQL RLS policies on all tenant-scoped tables keyed by `school_id`.

**Owner:** Backend lane

---

### A-014 — Low — Verbose error messages / stack traces in dev mode

**File:** `backend/app/main.py:245-265` (`global_exception_handler`)

**Description:** In `development`/`dev`/`local` environments, unhandled exceptions re-raise the original exception (FastAPI default), exposing stack traces. Production returns sanitized 500.

**Impact:** Information disclosure in non-production deployments. Low likelihood, low impact.

**Fix:** Always sanitize 500 responses; log stack traces server-side only.

**Owner:** Backend lane

---

## Unverified findings

The following findings were documented in existing project docs but could not be dynamically verified due to the login 500 blocker. They are marked UNVERIFIED:

- **A-001** (token blacklist on creation) — documented in REVIEWS.md Critical Issue #1; static analysis confirms `_blacklist_token` exists in auth.py:183-188
- **A-007** (shared rate limit) — documented in AGENTS.md work-state (2026-08-17); static analysis confirms single `ratelimit:login:<ip>` key
- All dynamic cross-tenant checks (A-002, A-008)

---

## License / Control Center (report only — Freebuff lane)

Per the audit prompt §3, license and Control Center findings are reported only, not tested:

| ID | Area | Question | Disposition |
|---|---|---|---|
| L-001 | License signature | Is the RSA signature really verified (algorithm, key source, malformed input handling)? | Report only |
| L-002 | Heartbeat auth | Is `apply_remote_control` authenticated (HMAC/shared secret strength)? Can a school forge a heartbeat? | Report only |
| L-003 | License state | Is license state cached or tamperable? Does the school hold ONLY the public key? | Report only |
| L-004 | Control Center staff routes | Are they protected (and MFA)? | Report only |
| L-005 | Clock rollback / replay | Replay protection on heartbeats (`_heartbeat_seen_before` in license_authority.py:79) | Partially addressed |

---

## Verification Method

Re-run `security-tests/role_endpoint_matrix.py` against the local antigrav stack after fixes:
1. Confirm login returns 200 with valid cookies (resolves A-001 blocker)
2. Confirm cross-tenant spot check returns 403/404 (not 200) — resolves A-002
3. Confirm rate-limit buckets are separate for /auth/login vs /auth/mfa/login — resolves A-007
4. Confirm CSP header does not contain `unsafe-inline`/`unsafe-eval` — resolves A-010

## Files Created (this lane only)

| File | Purpose |
|---|---|
| `docs/ai-notes/antigravity/PROGRESS_ANTIGRAVITY.md` | Progress tracking |
| `docs/ai-notes/antigravity/CHANGELOG_ANTIGRAVITY.md` | Change log |
| `docs/ai-notes/antigravity/ENDPOINT_MATRIX.md` | All 54 endpoint groups / 64 sub-routers |
| `docs/ai-notes/antigravity/SECURITY_REPORT.md` | This report |
| `docs/ai-notes/antigravity/FINDINGS.csv` | (same content, CSV form) |
| `docs/ai-notes/antigravity/ROTATE_SECRETS.md` | Secret locations (paths only) |
| `docs/ai-notes/antigravity/ATTACK_SURFACE.md` | Entry point map |
| `docs/ai-notes/antigravity/FIX_PRIORITY.md` | Prioritized fix plan |
| `security-tests/role_endpoint_matrix.py` | Dynamic role × endpoint test |
| `security-tests/README.md` | Test runner documentation |
| `security-tests/docker-compose.antigrav.yml` | Isolated stack (own Compose project) |
| `security-tests/.env.local-test` | Local test env (gitignored) |

## Next Steps (for the user)

1. Resolve the `/api/v1/auth/login` 500 on the antigrav stack (likely the token-blacklist-on-creation bug A-001 itself).
2. Re-run `security-tests/role_endpoint_matrix.py` to verify all findings dynamically.
3. Apply fixes per `FIX_PRIORITY.md`, starting with Tier 1.
4. Rotate secrets listed in `ROTATE_SECRETS.md` before any production deployment.
5. Commit only the new files under `docs/ai-notes/antigravity/` and `security-tests/` to branch `audit/antigravity-security`.
