# APU Authentication

> **Status:** Implemented for the mobile client, using the school backend as the authoritative identity and authorization source. This document describes the current implementation and records known limitations; it is not a design-only plan.

## 1. WHAT is implemented?

A shared mobile login for supported school roles against the school's own ZENOVA backend. The backend remains authoritative for authentication, role, permissions, and data ownership. The mobile app handles token extraction, secure storage, request authorization, session refresh, and local sign-out.

## 2. WHY

- One login flow across supported roles avoids a second authentication system.
- Reusing backend authentication keeps authorization decisions on the server.

## 3. HOW it works (verified against the mobile client and `backend/app/api/v1/endpoints/auth.py`)

### 3.1 Login and token cookies

```text
POST {school}/api/v1/auth/login
Body: { email | employee_id, password }
```

- `email` or `employee_id` identifies the user. Parents/students normally use email; staff may use an employee ID.
- On a login that completes without MFA, the backend returns the access and refresh JWTs in `Set-Cookie` headers. Its JSON response deliberately contains `access_token: null` and `refresh_token: null` (along with role/MFA metadata).
- The backend sets `access_token` (30 minutes) and `refresh_token` (7 days) as `HttpOnly`, `SameSite=Lax`, `Path=/` cookies; `Secure` follows `cookie_secure`, which production configuration forces on. It also sets `user_role` and `user_roles` cookies. Login sets those role cookies `HttpOnly`, but the refresh handler currently sets them non-`HttpOnly`; the mobile app ignores them for authorization, and this flag inconsistency should be unified.
- The app reads `access_token` and `refresh_token` from the response `Set-Cookie` headers, calls `GET /auth/me` with a bearer access token to verify the account identity, then stores the tokens and school/user scope through `expo-secure-store` on native iOS/Android. It sends `Authorization: Bearer <access_token>` on authenticated API calls; it does not rely on a persistent native cookie jar for session authentication.
- If MFA is required, login returns a short-lived `mfa_token` in the response body and does not establish the normal stored session yet. The app completes MFA before storing the resulting session cookies/tokens.

### 3.2 MFA (TOTP)

- The backend requires MFA for `SUPER_ADMIN` and `FINANCE`; other accounts use MFA when it is enabled for that account.
- A login requiring MFA returns `mfa_required` and a short-lived `mfa_token` (`type: "mfa_step_up"`). The app submits that token and the TOTP code to `POST /api/v1/auth/mfa/login`; successful completion sets the normal session cookies, which the app extracts and stores as described above.
- **Bootstrap path:** an eligible account without MFA can use `POST /auth/mfa/bootstrap/setup` and `POST /auth/mfa/bootstrap/verify`. Verification enables MFA and returns single-use backup codes. The app implements this setup flow in `MFAScreen.tsx`.

### 3.3 Refresh and 401 retry

```text
POST {school}/api/v1/auth/refresh
Body: { refresh_token }
```

- The mobile client sends its stored refresh token in the JSON body. The backend rotates the refresh token when Redis is available, blacklists the prior token, and detects reuse; a detected reuse can revoke the current refresh-token family.
- The backend returns the new access/refresh values in `Set-Cookie` headers, not in the JSON body. The mobile client extracts those values and atomically updates its stored session when the session generation is still current.
- `apiGet` and the shared write-request path (`POST`, `PATCH`, and `DELETE`) attempt refresh after a 401 and retry the original API request once. If refresh or the retry fails, the request surfaces an expired-session error for the app to handle.
- **Known limitation:** refresh calls are not single-flight/coalesced. Multiple requests that receive 401 together may submit the same rotating refresh token concurrently. The client should coordinate concurrent refreshes; until then, an affected user may need to sign in again. Backend refresh-family protection depends on Redis being available.

### 3.4 Logout

```text
POST {school}/api/v1/auth/logout
```

- The mobile client sends the bearer access token and, when available, the CSRF pair described in §5. The request is best-effort: local session clearing proceeds even when the backend is unreachable or the request fails.
- **Do not assume remote token revocation is confirmed by mobile sign-out.** The backend logout handler blacklists access/refresh tokens when those token values are present in request cookies. The mobile client explicitly sends the bearer token and CSRF cookie, but does not explicitly send the access/refresh token cookies. Verify and align server-side revocation behavior if logout must invalidate the mobile bearer/refresh tokens immediately.

### 3.5 Authoritative profile and boot validation

```text
GET {school}/api/v1/auth/me
```

- After login, the app calls `/auth/me` with the access bearer to verify the account identity before storing the session.
- On app boot, `validateSession` calls `/auth/me`, binds the returned user ID and role to the stored school-scoped session, and rejects an invalid or mismatched identity.
- A 401 can trigger the normal refresh-and-retry path. If the session is rejected, the app clears it and routes to login. If the backend is unreachable, the app currently retains the cached session and opens the home screen for offline-first behavior; protected data operations still require their normal server authorization when connectivity returns.

## 4. Token and server-side controls (verified)

| Item | Current behavior |
|---|---|
| Access token | JWT, 30 minutes by default; sent by the mobile app as `Authorization: Bearer ...` |
| Refresh token | JWT, 7 days by default; sent to `/auth/refresh` in the JSON body and rotated in the response cookies |
| Signing | RS256 when configured with JWT key material; otherwise HS256 |
| Cookie transport | Access/refresh cookies are `HttpOnly`, `SameSite=Lax`, `Path=/`; production forces `Secure` |
| Token storage | `expo-secure-store` on native iOS/Android; session data is scoped to the normalized school URL and user ID |
| Refresh reuse protection | Redis-backed blacklist/family handling; protection is unavailable when Redis is unavailable |
| Concurrent sessions | Backend defines a five-session limit and registers sessions in Redis; login logs and continues if the Redis session check fails, so this is best-effort rather than an unconditional guarantee |
| Brute-force controls | Redis-backed lockout: up to 20 failed attempts per IP and 5 per identifier per 900 seconds, subject to Redis availability |
| Rate limits | Login: 5 requests per 300 seconds; MFA login: 10 per 300 seconds (configured defaults; rate-limit dependency behavior applies) |
| Device fingerprint | Optional login field can create/update a `DeviceFingerprint` record and trigger a new-device notification |

## 5. CSRF for mobile

The global `CSRFMiddleware` in `backend/app/main.py` checks every non-GET request under `/api/` except configured paths in `CSRF_EXEMPT_PATHS`. A protected mutation requires both the `csrf_token` cookie and a matching `X-CSRF-Token` header. Exemptions include login, refresh, MFA, recovery/password flows, registration, webhooks, installer/setup/activation, and the configured sync-pull path; use the backend exemption set as the source of truth.

The mobile client implements this flow:

1. Before a write, `getCsrfToken` calls `GET /api/v1/auth/csrf-token`. The backend returns the token in JSON and sets an `HttpOnly` cookie.
2. The client caches the token in memory per school URL for up to one hour. It does not persist the CSRF token across app restarts.
3. For `POST`, `PATCH`, and `DELETE`, the client sends both `X-CSRF-Token: <value>` and `Cookie: csrf_token=<value>`, together with the bearer access token.
4. Logout uses the same CSRF pair when a token can be fetched.

If the CSRF endpoint is unavailable, the current write helper still attempts the mutation without the pair; the backend should reject a protected mutation. The client currently reports the resulting request error rather than failing before the network call.

## 6. Secure token storage

- On native iOS and Android, `kv.ts` uses `expo-secure-store` (Keychain/Keystore) for session tokens and the other values stored through that abstraction. The current session record is `zenova.session.v2` and contains access/refresh tokens plus school/user scope; legacy token keys are read only as a migration fallback and deleted when a session is written.
- The mobile app does not store passwords. It does not use AsyncStorage or plain files for native session tokens.
- The web build uses an in-memory map in `kv.ts`, not SecureStore; that storage is ephemeral and is not equivalent to native secure storage.

## 7. Session expiry and restore

- Boot validates an available stored session with `/auth/me`; it does not blindly treat a stored token as authoritative.
- For authenticated API calls, a 401 triggers one refresh attempt and one replay. If that fails, callers receive `SessionExpiredError` and the app clears the local session/routes to login.
- When the backend is unreachable during boot, the app currently retains the cached session and shows the home screen as an offline-first fallback.
- The backend's five-session limit and Redis-backed refresh/session controls may not be enforced when Redis is unavailable. The app does not currently provide device/session management for signing out other devices.

## 8. Security requirements and transport boundary

1. Never store passwords in plaintext.
2. Never bypass backend authorization; permission and ownership checks remain server-side.
3. Never assume LAN access means trusted access; local mode still requires the same login.
4. Cloud connections must use validated TLS. LAN certificate trust and any explicit HTTP exception are governed by `APU_CERT_TRUST_POLICY.md`; that policy is currently design-only and the mobile endpoint selection does not yet enforce its warning/confirmation or pinning requirements.
5. Store native session tokens only through SecureStore.
6. WebSocket notifications use an access token, never a refresh token. The backend accepts cookie or query-token authentication; query-string tokens can be exposed through logs and should not be used where a safer authenticated transport is available.

## 9. WHAT it reuses

| Piece | Reused from |
|---|---|
| Login/refresh/MFA/logout endpoints | `backend/app/api/v1/endpoints/auth.py` |
| JWT sign/verify | `backend/app/services/auth_service.py` |
| MFA (TOTP + backup codes) | `backend/app/services/mfa_service.py` |
| Rate limit + brute force | `backend/app/core/rate_limit.py` and auth dependencies |
| Device fingerprint tracking | `DeviceFingerprint` model |
| CSRF token endpoint and middleware | `GET /api/v1/auth/csrf-token`, `backend/app/main.py` |
| Offline-first password recovery | `backend/app/api/v1/endpoints/password_recovery.py` |
| Native secure storage | `expo-secure-store` via `mobile-app/src/services/kv.ts` |

## 10. Dependencies, assumptions, and known limitations

- **Dependencies:** `expo-secure-store` on native platforms; `CONTROL_CENTER_URL` is used for school resolution, while authentication is performed against the selected school's backend.
- **Assumptions:** the backend continues to deliver access/refresh tokens in parseable `Set-Cookie` headers, and the CSRF exemption list remains aligned with actual backend routes.
- **Cookie handling:** React Native exposes `Set-Cookie` inconsistently across platforms; `auth.ts` has a parser for the response header, so platform behavior must remain covered by device-level tests. The app stores the JWT values in SecureStore rather than depending on cookie-jar persistence.
- **Open risks:** concurrent 401s can race refresh-token rotation; mobile logout may not deliver the token cookies that the backend handler uses for blacklisting; the certificate trust policy for LAN endpoints is not implemented; and Redis-dependent brute-force, session-limit, and refresh-reuse protections are unavailable during Redis failure.
- **Follow-up:** implement single-flight refresh; align logout revocation with bearer-token mobile clients and test revocation end-to-end; implement and test the LAN certificate/HTTP confirmation policy; retain device-level tests for `Set-Cookie` extraction on supported platforms.
- **MFA policy:** whether to require MFA for the three principal APU roles (TEACHER/PARENT/STUDENT) remains a product decision. Parent/student self-registration is deferred; the APU relies on admin-provisioned accounts as the enrollment control (see `APU_GAPS_AND_DEPENDENCIES.md` A5).
