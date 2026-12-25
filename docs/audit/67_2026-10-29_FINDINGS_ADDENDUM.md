# ZENOVA Audit Findings Addendum — 2026-10-29

**Status:** Additive source-level findings  
**Canonical ID sequence:** Continues after ZEN-035  
**Verification mode:** Static source/test inspection only; no runtime reproduction

This file adds findings without editing the existing bug register. Severity describes
the evidenced impact, not a claim that exploitation was demonstrated.

## ZEN-036 — Hash-only Control Center production configuration cannot satisfy startup validation

- **Severity / confidence:** LOW / HIGH
- **Status:** OPEN — production settings behavior not tested
- **Evidence:**
  - `control-center/backend/app/config.py:19-20` documents
    `SUPER_ADMIN_PASSWORD_HASH` as an alternative that causes the plaintext password
    to be ignored.
  - `control-center/backend/app/config.py:55-60` unconditionally exits in production
    when `SUPER_ADMIN_PASSWORD` is shorter than 12 characters. It does not exempt a
    configured hash.
  - `control-center/backend/app/api/v1/endpoints/auth.py:50-67` confirms that a
    configured hash is the credential source used for login.
  - `control-center/backend/tests/test_login_security.py:65-85` verifies hash-based
    login, but not hash-only production startup.
- **Impact:** A production deployment following the documented hash-only mode can
  fail during settings initialization when the plaintext password is omitted or left
  at its default. Operators may work around it by supplying an unused plaintext
  value, but that defeats the configuration’s stated hash-only contract and can
  cause avoidable deployment failure.
- **Recommendation:** Require a 12-character plaintext password only when no
  `SUPER_ADMIN_PASSWORD_HASH` is configured. Add isolated settings tests for
  production hash-only, plaintext-only, and invalid/short credential combinations.
- **Verification needed:** Exercise `Settings` initialization in a subprocess with
  production environment variables; do not rely only on login tests that monkeypatch
  settings after module import.

## ZEN-037 — Deprecated heartbeat HMAC does not authenticate request fields

- **Severity / confidence:** MEDIUM / HIGH
- **Status:** OPEN — compatibility window and accepted legacy fleet not measured
- **Evidence:**
  - `backend/app/api/v1/endpoints/license_authority.py:79-85` describes the preferred
    timestamped scheme as signing timestamp, server ID, and canonical body.
  - `backend/app/api/v1/endpoints/license_authority.py:93-103` accepts a legacy
    `HMAC(school_code)` and returns success before validating the request server ID,
    timestamp, or body.
  - `backend/app/api/v1/endpoints/license_authority.py:262-278` persists heartbeat
    fields from the accepted payload.
  - `backend/app/services/license_authority_client.py:68-96` implements the current
    sender scheme; no sender using the legacy scheme was located in the reviewed
    paths.
  - `docs/audit/08_LICENSE_CONTROL_CENTER_OFFLINE.md:45-50` already notes that the
    legacy signature is accepted with a warning. This addendum records its precise
    integrity consequence; it does not duplicate ZEN-033’s shared-secret
    configuration finding.
- **Impact:** Anyone who obtains a valid legacy signature for a school code can
  replay it and alter other unsigned heartbeat fields while retaining that same
  school code. This permits forged heartbeat telemetry and server-identity/license
  metadata for that school. The signature itself does not directly set license
  status; arbitrary remote suspension or license mutation was **not** established.
  The normal deployment’s TLS reduces passive capture risk but does not make the
  signed message bind the omitted fields.
- **Recommendation:** Measure remaining old clients, communicate a cutoff, then
  remove the fallback. If compatibility must continue, isolate it behind an explicit
  time-bounded migration policy and constrain/validate every field it accepts.
- **Verification needed:** Add a receiver test showing that a captured legacy
  signature cannot authorize changed `server_id`, `license_key`, timestamp, or
  version fields once compatibility is retired. Confirm no deployed clients require
  the legacy format before removing it.

## ZEN-038 — Heartbeat freshness check accepts arbitrarily future timestamps

- **Severity / confidence:** LOW / HIGH
- **Status:** OPEN — source predicate verified; no runtime test performed
- **Evidence:**
  - `backend/app/api/v1/endpoints/license_authority.py:75-76` defines a five-minute
    maximum clock skew and a ten-minute replay window.
  - `backend/app/api/v1/endpoints/license_authority.py:112-120` parses the signed
    payload timestamp but rejects only when
    `abs(now - ts) > HEARTBEAT_MAX_CLOCK_SKEW` **and**
    `(now - ts) > HEARTBEAT_REPLAY_WINDOW`.
  - For a timestamp in the future, `(now - ts)` is negative, so the second condition
    is false and the request is accepted regardless of how far ahead the timestamp
    is.
  - `backend/tests/test_license_authority.py` covers current, tampered, stale, and
    wrong-server-ID cases; no far-future timestamp case was found in the inspected
    test range.
- **Impact:** A valid signature whose timestamp is far in the future can pass the
  intended freshness check. If such a request is captured, the same signed request
  can remain acceptable until the receiver’s clock catches up and the timestamp
  ages beyond the past replay window. Possession of a valid HMAC remains a
  prerequisite; no secret bypass is implied.
- **Recommendation:** Define the intended bounds explicitly and reject either
  `ts > now + allowed_future_skew` or `ts < now - replay_window`. Prefer a direct,
  easily reviewed predicate over combining these bounds with `and`.
- **Verification needed:** Add tests for just-inside and just-outside future/past
  boundaries, including a timestamp days ahead, and assert rejected requests do not
  persist `SchoolHeartbeat` rows.

## Non-finding security observations

These observations have not been promoted to canonical vulnerability IDs because
this review did not establish an exploitable injection path or runtime consequence:

- `control-center/frontend/src/app/hooks/useAuth.ts:11,45,55-69` reads, writes, and
  clears the Control Center bearer token in `localStorage`. A same-origin script
  injection could read it; the default token lifetime is 60 minutes
  (`control-center/backend/app/config.py:12`). No XSS was demonstrated.
- `deploy/nginx.cc.conf:32-35` sets HSTS, frame, and content-type headers but no CSP
  header in that file. The school/org nginx configurations do set CSP. No deployed
  response headers were checked.
- The heartbeat receiver’s control directives are derived from org-side school and
  license records. The review did not prove that ZEN-037 allows an attacker to
  directly change those records or force an arbitrary directive.

## Existing findings not reassigned

- Historical ZEN-034 in
  `docs/audit/27_BUG_REGISTER_ADDENDUM.md:164-181` says rejected staff-token
  verification does not proactively clear SecureStore. Current mobile call sites
  do clear it on cold-start rejection and dashboard 401/403 responses
  (`mobile-app/App.tsx:146-149`,
  `mobile-app/src/screens/StaffDashboardScreen.tsx:48-53`). Treat that residual
  claim as stale unless a separate unhandled rejection path is demonstrated.
- Student school-reference validation remains D-4 in
  `docs/audit/05_DATABASE_AND_TENANT_ISOLATION.md`.
- ZEN-005’s upstream-license-password mitigation exists only in the current
  uncommitted `control-center/backend/app/config.py` change; it has not been tested
  or merged.
- ZEN-033’s missing/placeholder `SYNC_SECRET` hardening is present in the current
  uncommitted backend changes. It remains distinct from heartbeat signature parsing
  and freshness validation.
- The server-to-server sync receiver’s reference-only behavior is documented in
  `docs/APU_SYNC_ARCHITECTURE.md:70` and is not reported as a defect here.
