# Security Audit

## Authentication
`auth.py` and `auth_service.py` support password authentication, HTTP-only access/refresh cookies, JWT type checks, blacklisting, refresh handling, brute-force counters, concurrent-session tracking, MFA bootstrap/login, recovery flows, and optional WebAuthn. Password history and strength checks are present. Token issuer/audience claims were not observed in the inspected token creation path; adding them is **RECOMMENDED**.

## Authorization and RBAC
`core/permissions.py` aggregates multi-role permissions and can read database role permissions with code fallback. Endpoint dependencies use `require_permission` in many places. Frontend route middleware uses role cookies for navigation protection. UI protection is not a substitute for backend checks; every mutation still needs endpoint/service authorization. A complete endpoint-by-endpoint authorization proof is **UNVERIFIED — requires runtime verification**.

## Confirmed Findings
1. **P1 SEC-001:** `rate_limit()` catches Redis errors and continues, so auth/API limits fail open when Redis is unavailable; the initial `GET`/`SETEX`/`INCR` sequence is also non-atomic.
2. **P1 SEC-002:** sync queue list/retry/purge/stats lack visible school filtering.
3. **P1 SYNC-002:** sync HMAC validates a shared secret/signature/timestamp but does not visibly authorize the sender ID to a particular school.
4. **P1 SEC-003:** outbound sync rejects private/loopback DNS results but allows non-HTTPS URLs.
5. **P2 API-001:** upload protections are path-limited and primarily trust headers; student document upload reads all bytes into memory.

## Other Controls Reviewed
CORS uses explicit origins and credentials; production settings reject weak secrets and enable secure cookies. CSRF compares cookie/header values and has explicit machine endpoint exemptions. Security headers and sanitized production exception handling exist. Chapa and Telegram webhook code uses constant-time HMAC comparison. License files use RSA verification and hardware/environment binding logic.

## Threats Requiring Runtime Tests
IDOR across every module, reverse-proxy header trust, cookie behavior behind HTTPS, secret rotation, upload content sniffing, webhook replay, rate-limit behavior during Redis outage, SSRF through all configurable URLs, and production CORS are **UNVERIFIED — requires runtime verification**.

## Recommendations
Add negative authorization tests for every object endpoint, tenant-bound repository APIs, sender registration for sync, HTTPS enforcement, atomic rate limiting, upload quarantine/storage isolation, structured security events, secret rotation drills, and dependency/security scanning in CI.
