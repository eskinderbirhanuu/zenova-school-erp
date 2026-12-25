# Phase 9 — Security Audit (2026-10-29)

**Approach:** OWASP-aligned static review of auth, session, authorization, secrets, transport, and input handling. **No intrusive testing, no credential changes, no live exploitation** (mandate §1). Historical P0/P1 findings from the security audit round (23 findings: 7 P0, 7 P1, 9 P2 — all 8 P0 fixed) are preserved in prior reports; this report records the current state + what remains open.

## 1. Authentication & session (INSPECTED, current code)

| Control | State | Evidence |
|---|---|---|
| Password hashing | bcrypt with pinned `<4.1` on LS; backend `get_password_hash` shared by seeds | `core/security.py`, LS requirements |
| Session transport | HTTP-only cookies; `/auth/login` returns no token in body (curl needs cookie jar) | `auth.py` `_set_session_cookies` |
| CSRF | token endpoint + `X-CSRF-Token` on mutations; exemptions only for machine-to-machine license/heartbeat paths | `constants.py` |
| MFA | TOTP required for `MFA_REQUIRED_ROLES`; bootstrap setup/verify for fresh privileged users; voluntary MFA for all roles; backup codes (10) | `mfa.py` flows, `SecurityScreen` |
| Rate limiting | login 5/300s per IP shared between `/auth/login` and `/auth/mfa/login` (env-tunable `LOGIN_RATE_LIMIT`/`MFA_LOGIN_RATE_LIMIT`) | `config.py`, limiter |
| WS auth | cookie-based token accepted; query token fallback | `ws.py` |
| WebAuthn | credentials present (sign_count Integer fixed) | `webauthn.py` |

## 2. Authorization

- Central permission matrix (`permissions.py`, 314 lines) + per-route deps; middleware `ROLE_PREFIXES` mirrors client access (no server-trusts-client gap).
- Verified enforcement examples: corporate dashboard 403 to ADMIN (PERM_001), report-card ownership gate (self/linked-parent only for non-staff), notification reads scoped by recipient (`AUTHENTICATED` + user-scoped queries).
- **Structural risk (repeat from 09):** tenancy isolation is application-layer only. Verified controls reduce likelihood; recommendation stands (scoped-query test harness).

## 3. Secrets & credentials

- No secrets found in source during this chain (config reads env; `.env` files never opened by policy).
- License crypto artifacts (`coreval.so/.exp`, DLL) are binaries — cannot audit contents; noted as trust boundary (they gate license checks locally).
- Heartbeat HMAC: org accepts heartbeat **without** HMAC when `SYNC_SECRET` unset (compat fallback). In production configs with the secret set, requests without valid HMAC are rejected — correct, but the unset-secret mode is a deployment footgun; enforce presence in prod validation (`config.py` already validates secrets at startup for known-critical ones; add `SYNC_SECRET` to that set — recommendation, 17).
- Render LS URL + master setup keys appear in work-state/docs history — treat as rotated/ephemeral dry-run material; recommend rotation policy note (17).

## 4. Transport & headers

- nginx: HSTS, nosniff, X-Frame-Options, CSP `script-src 'self' 'unsafe-inline'`, fonts allowed, `connect-src ws: wss:` (the CSP+black-screen incident is closed); `/api/v1/ws` Upgrade handling present; license/heartbeat proxied plain-HTTP on port 80 internally for self-signed-cert environments (documented trade-off; TLS termination is at nginx).
- Sanitized 500 responses; security headers verified in `main.py` + nginx.

## 5. Current open security items (severity-ordered)

| ID | Severity | Item |
|---|---|---|
| SEC-1 | MEDIUM | No RLS / no automated scoping harness — cross-tenant leak risk is one forgotten filter away (09 DB-1) |
| SEC-2 | MEDIUM | A11y-adjacent: no automated secret-scanning or dependency-audit step in CI (pip-audit/npm audit not configured) — supply-chain blind spot |
| SEC-3 | LOW | Heartbeat HMAC optional when `SYNC_SECRET` unset — add prod-environment validation |
| SEC-4 | LOW | License/heartbeat proxied over internal HTTP behind nginx — acceptable on trusted LAN; document + pin to loopback/inter-container network only |
| SEC-5 | LOW | Shared login rate-limit bucket enables one-IP lockout of all logins during CI/testing; consider per-route buckets in prod tuning |
| SEC-6 | INFO | `coreval` binaries unauditable — pin provenance (hashes) in release notes |

## 6. Historical fixes confirmed present in current code (spot-verified)

CORS localhost default; startup secret validation; auth-protected schools endpoints on LS; school-login token role (`school`, not `super_admin`); shadowed duplicate license routes removed; licenses.py search actually filters; `func` import in `schools.py`; `LicenseResponse.max_users` Integer; `motto` column reference removed. Prior-stage P0 set (8/8) remains fixed — no regressions found in those areas this chain.
