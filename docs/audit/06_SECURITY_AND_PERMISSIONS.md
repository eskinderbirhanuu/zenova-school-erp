# 06 — Security and Permissions

**Method:** source review of the authentication stack, dependency-tree inspection of all **426**
routes (424 HTTP + 2 WebSocket), targeted offline experiments (in-process, no server, no data),
and the executed test suites. No exploitation was attempted against a running system; no production data was touched.

---

## 1. Public attack surface (measured)

Routes were classified by walking FastAPI's dependency tree (`route.dependant`), not by grep.
A route is **public** if
`get_current_user` / `get_auth_context` appears nowhere in it.

- **377 of 426 routes require an authenticated user.** Nearly all go through
  `require_permission(...)`; **10** additionally require a licence feature via
  `require_licensed_feature(...)` — 7 NFC routes (`assign`, `bulk-assign`, `validate`,
  `student/staff/parent/employee/assign`), `POST /qr/generate`, `POST /students/bulk-import`,
  `POST /students/import-excel`.
- **47 HTTP routes are public** (49 if the two WebSocket routes `/ws/notifications` and
  `/ws/nfc-scans` are counted — they authenticate by cookie/token *inside* the handler, so they
  have no auth dependency). Five of the 47 carry **no auth or rate-limit dependency at all**
  (their dependency tree contains only the handler itself): `GET /health/live`,
  `GET /auth/csrf-token`, `GET /installer/whoami`, `GET /config/features`, `GET /license/ping`.
  The other 42 are rate-limited and/or secret-gated. Every one of the 47 is listed below (the
  five named above appear inside these groups; `/auth/csrf-token` is the only one not repeated):
  - health: `GET /health/`, `/health/live`, `/health/ready`
  - auth: `POST /auth/{login,register,refresh,forgot-password,reset-password}`,
    `POST /auth/mfa/{login,bootstrap/setup,bootstrap/verify}`,
    `POST /auth/verify-super-admin-contact`, `POST /auth/webauthn/auth/{challenge,verify}`,
    `POST /auth/recovery/{initiate,apply,emergency/apply}`, `POST /auth/recovery/codes/verify`
  - licensing: `POST /licenses/verify`, `GET /license/ping`, `POST /license/school-verify`,
    `POST /heartbeat`
  - activation: `GET /activate/status`; `POST /activate/{validate,validate-type,initialize,
    initialize-main,initialize-branch,recovery/reset}`
  - setup: `GET /setup/{status,school-branding}`; `POST /setup/{validate,initialize}`
  - installer: `GET /installer/{status,whoami}`;
    `POST /installer/{verify-license,initialize-super-admin,initialize-main,initialize-branch,connect-vps}`
  - webhooks: `POST /parent-payments/chapa/webhook`, `POST /platform/invoice/webhook`,
    `POST /telegram/webhook/{school_id}`, `POST /sync/receive`
  - misc: `GET /config/features`, `GET /nfc/public/lookup`

Sensitive public endpoints and their actual protection:

| Route | Protection found |
|---|---|
| `/installer/initialize-super-admin` | `MASTER_SETUP_KEY` compared with `hmac.compare_digest`, plus 409 if the server is already registered, plus rate limit 3/h; `/installer/initialize-*` run `license_service.verify_license` |
| `/setup/initialize` | Requires two valid licence keys and rejects when a school is already set up; rate limit 3/h |
| `/setup/admin` | **Authenticated** — `require_permission(SCHOOL_MANAGE)` (verified in dependency tree) |
| `/sync/receive` | HMAC signature contract (`sync_signature.py`, `test_sync_signature_contract.py`) |
| `/heartbeat` | HMAC when `SYNC_SECRET` set (org side verifies) |
| `/auth/register` | Rate limit only — no school binding, invitation or email verification (ZEN-006) |
| `/parent-payments/chapa/webhook` | Chapa signature verification inside the handler (read; not exercised) |
| `/telegram/webhook/{school_id}` | Per-school webhook secret (`school_telegram_webhook_secret`) |
| `/nfc/public/lookup` | None — unauthenticated existence oracle (known, ZEN-020) |

## 2. Authentication (verified)

| Control | Status |
|---|---|
| Session transport | `access_token` + `refresh_token` in **HttpOnly, SameSite=strict** cookies; `secure` forced true in production (`auth.py:59-90`, `config.py:127-130`) |
| Token type separation | `access` / `refresh` / `mfa_step_up` claims checked before use |
| Access lifetime | 30 min; refresh 7 days; MFA step-up 5 min |
| Refresh rotation | Previous `jti` blacklisted; presenting a rotated token invalidates the whole family (reuse detection, `auth.py:406-440`) |
| Revocation | Redis blacklist checked in `get_current_user` (`auth_deps.py:47-52`) |
| Password storage | passlib bcrypt, 12 rounds, history of 5, `must_change_password` flag |
| Brute force | per-IP 20 / per-identifier 5, 900 s lockout (`_check_brute_force`) |
| Login rate limit | 5 per 300 s per source IP (configurable) |
| MFA | TOTP + 10 single-use backup codes; bootstrap flow for privileged roles without MFA |
| WebAuthn | challenge/verify endpoints present (`webauthn.py`, 6 routes) |
| Password recovery | offline-first chain (initiate → approve → temp password / recovery codes / emergency token) |
| CSRF | double-submit middleware on **every** non-GET `/api/` request, with an explicit exempt list in `core/constants.py` |
| Security headers | HSTS, nosniff, DENY, Referrer-Policy, Permissions-Policy, CSP on `/api` + `/docs` responses |

**Algorithm-confusion check (empirical).** `decode_token` tries RS256 with `jwt_public_key` using
`algorithms=["RS256","HS256"]`, which is the classic confusion-prone shape. It was reproduced
in-process: an HS256 token HMAC-signatured with the RSA **public** key is **rejected** by
python-jose (`JWKError: … asymmetric key … should not be used as an HMAC secret`).
**Conclusion: not exploitable as an auth bypass on this library version.** Two residual issues
remain (ZEN-014): the mixed algorithm list is unnecessary, and `JWKError` is not caught, so a
crafted `alg` header yields a 500 instead of a 401.

## 3. Authorisation findings

| # | Finding | Evidence | Severity | Confidence |
|---|---|---|---|---|
| **ZEN-007** | The documented control "local staff become **view-only outside the school network**" is **not wired**. `require_inside_network()` is defined (`core/auth_deps.py:119`) and re-exported (`api/v1/deps.py:45`) but attached to **no route**, so `TRUSTED_NETWORKS` currently changes nothing. `has_permission` does implement the view-only semantics if the flag were ever set. | `grep -rn require_inside_network backend/app` → definition + re-export only | HIGH (documented control absent) | CONFIRMED |
| **ZEN-008** | Next.js middleware authorises pages from **unsigned cookies** (`user_role`, `user_roles`) that JavaScript can write (`auth-context.tsx:setActiveRole` → `document.cookie`). An attacker with any valid low-privilege session can set `user_role=ADMIN` and render admin **screens**; API calls still return 403, so no data is exposed — a defence-in-depth/theatre issue, not a data breach. | `frontend/src/proxy.ts:96-99`, `services/auth-context.tsx:160-165`, backend sets these cookies `httponly=False` (`auth.py:467-481`) | MEDIUM | CONFIRMED |
| **ZEN-018** | Corporate departments/employees have no `school_id`; access is role-gated only. Any future permission regression exposes data across tenants. | `models/corporate_department.py`, `corporate_employee.py`; `docs/KNOWN_LIMITATIONS.md` §1 | MEDIUM | CONFIRMED |
| — | Object-level checks on `PATCH /users/{id}`, `GET /students/{id}`, payments (foreign invoice → 404) are **present and correct** | `users.py:129-152`, `students.py:112-131`, `finance_service.py:402-406` | — | CONFIRMED (source) |

## 4. Secrets and configuration

| Item | Finding |
|---|---|
| `.env` / key material in git | **None tracked** — `git ls-files` shows only `*.env.example` templates; no `.pem/.key/.jks/.p12` files tracked; root `.gitignore` covers `.env*`, `deploy/ssl/`, `deploy/.env.vps` |
| Backend `SECRET_KEY` | Fail-fast in production; known weak values and `<32` chars rejected (`config.py:115-140`) |
| Backend `MASTER_SETUP_KEY` | Not defaulted; installer returns 501 when unset; comparison constant-time |
| **Control Center → License Server password** | **`license_server_admin_password: str = "ChangeMe123!"`** is a source-level default that production validation does **not** check (only `secret_key` and `super_admin_password` are validated). It is sent as the LS login password (`services/license_server_service.py:28`). **ZEN-005** |
| Control Center `SUPER_ADMIN_PASSWORD` | Production requires ≥12 chars; bcrypt hash variant supported |
| License Server admin auth | Defaults start with `dev-` and are rejected in production; but comparison is plain `==` (`license-server/app/api/v1/endpoints/auth.py:30-33`) — timing-safe comparison recommended |
| Password hashing parameters | bcrypt 4.0.1 pinned (passlib 1.7.4 incompatibility with bcrypt ≥4.1) |
| `LOGIN_RATE_LIMIT` etc. | Tunable via env (used by CI to avoid shared-IP lockouts) |

## 5. Dependency risk

- `python-jose==3.3.0` is the version with the published algorithm-confusion and JWE
  decompression advisories fixed in **3.4.0** (CVE-2024-33663 / CVE-2024-33664 — confirm with
  `pip-audit` before acting, since no advisory lookup service was reachable in this
  environment). The concrete confusion attack is blocked by jose's key-type check (verified
  above), but the upgrade is still the right call. **ZEN-014.**
- `cryptography==44.0.0`, `passlib==1.7.4`, `bcrypt==4.0.1` — no immediate red flag found from
  source review; no `pip-audit` run was performed (not installed, and installing is out of scope).
- No frontend `npm audit` was run (network-dependent).

## 6. Data-protection / logging

- Audit logging (`core/audit.py`) writes actor, action, entity, detail and school on mutations;
  `audit_logs.py` exposes filtered reads behind a permission.
- PII is stored unencrypted at rest (documented). No field-level encryption for `phone`,
  `medical_notes`, etc.
- Logging redaction: `core/logging_config.py` configures logging; no secret values were found in
  log statements during spot reads, but a systematic log-secret scan was not performed.

## 7. Security findings summary (full detail in `09_BUG_REGISTER.md`)

| ID | Severity | One line |
|---|---|---|
| ZEN-005 | HIGH | Control Center ships a default License-Server admin password, unvalidated in production |
| ZEN-006 | MEDIUM | Public `/auth/register` lets anyone create PARENT/STUDENT accounts in any school id, no verification |
| ZEN-007 | HIGH | View-only-outside-LAN control defined but never attached to a route |
| ZEN-008 | MEDIUM | Page-level authorisation trusts forgeable role cookies |
| ZEN-014 | LOW | `python-jose` 3.3.0 advisories; mixed `algorithms` list; uncaught `JWKError` → 500 |
| ZEN-017 | MEDIUM | Installer creates `is_superuser` with an unvalidated password |
| ZEN-018 | MEDIUM | Corporate models have no tenant column |
| ZEN-019 | LOW | `/settings` PUT stores arbitrary JSON |
| ZEN-020 | LOW | `/nfc/public/lookup` enumerates card UIDs unauthenticated |

## 8. Not verified

- No penetration test, fuzzing, or live request suite was run.
- Webhook signature verification for Chapa/Telegram was read, not exercised.
- WebAuthn ceremony was not executed.
- `pip-audit` / `npm audit` were not run (offline, and installation is out of scope).
