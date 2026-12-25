# Phase 10 — Security checks (K)

## B15 — Mobile logout did not revoke anything (P0, fixed)

- **Symptom (live, before fix):** log in, call `POST /api/v1/auth/logout` the way the APU
  mobile app does — `Authorization: Bearer <access>` plus `{"refresh_token": ...}` in the
  body, no cookies — get `200 {"message":"Logged out successfully"}`, and then keep using
  the same bearer token: `/auth/me` still returned **200**, and `/auth/refresh` happily
  minted a new session from the "logged out" refresh token.
- **Cause:** `logout()` only walked `request.cookies` for `access_token`/`refresh_token`
  and blacklisted those. A mobile client holds no cookies, so the revocation loop ran zero
  times while the endpoint still reported success. The repository's own
  `tests/test_mobile_logout_e2e.py` was already failing on exactly this (2 failures:
  `assert 200 == 401`) — the failing tests were right and the endpoint was wrong.
- **Fix (`backend/app/api/v1/endpoints/auth.py`):** logout now collects every token the
  request presents — the two cookies, the `Authorization: Bearer` token, and
  `refresh_token` from an optional JSON body — deduplicates them, blacklists each `jti`
  for its remaining lifetime, and unregisters the session.
- **Live verification after redeploy:**

  | Step | Before fix | After fix |
  |---|---|---|
  | `GET /auth/me` with bearer (before logout) | 200 | 200 |
  | `POST /auth/logout` (bearer + body refresh) | 200 | 200 |
  | `GET /auth/me` with the same bearer | **200** | **401 `"Token has been revoked"`** |
  | `POST /auth/refresh` with the same refresh token | **200 (new session)** | **401 `"Token has been revoked — possible token reuse detected."`** |

- **Regression tests:** the existing `tests/test_mobile_logout_e2e.py` (3 tests, now green)
  covers bearer revocation, refresh-token reuse detection and cookie expiry in one pass.

## Transport and headers

| Check | Result |
|---|---|
| Session cookies | `access_token`, `refresh_token`, `user_role`, `user_roles` — all `HttpOnly`, `Secure`, `SameSite=lax`, `Path=/` |
| CSRF on mutations | `POST /api/v1/students` without `X-CSRF-Token` → **403**; logout without it → **403 AUTH_013** |
| Login rate limit | 6 rapid wrong-password attempts → `401 401 401 401 429 429` |
| HTTPS | `https://localhost/` → 200 (self-signed cert on this QA host) |
| HSTS | `Strict-Transport-Security: max-age=31536000; includeSubDomains; preload` |
| CSP | `default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; …` |
| MIME sniffing | `X-Content-Type-Options: nosniff` |
| Referrer | `Referrer-Policy: strict-origin-when-cross-origin` |
| Secrets in served JS | `grep` for `postgresql://`, `SECRET_KEY=`, `BEGIN PRIVATE KEY` in `.next/static` → **0 matches** |
| OpenAPI exposure | not reachable through nginx (307/404); only inside the backend container — good |

## Findings left open

**F3 — conflicting `X-Frame-Options` headers (P2).** The same response carries
`X-Frame-Options: DENY` (nginx) and `X-Frame-Options: SAMEORIGIN` (Next.js). Browsers
generally apply the most restrictive value, so clickjacking is still blocked, but the
duplicate is ambiguous and some scanners flag it. Recommendation: let nginx own the header
and strip it from the Next.js response (`add_header … always` plus removing it in the app
config). Not changed here because touching frame policy can break embedded previews and it
is not a live vulnerability.

**F4 — `'unsafe-eval'` in the CSP `script-src`.** Present on the HTTPS responses. It widens
XSS blast radius; usually needed by dev tooling or a library. Worth removing once verified
that production does not need it. Not changed here: a CSP tightening that breaks a page is
worse than a documented finding.

**B12** (staff directory readable by any authenticated user) is documented in report 05;
fixed and verified (student 403, admin 200).
