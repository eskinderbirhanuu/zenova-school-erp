# ZENOVA License Lifecycle

**Date:** 2026-10-03 · **Scope:** Control Center ↔ License Server ↔ School ERP · **Status legend:** PASS / FAIL / FIXED AND VERIFIED / PARTIALLY VERIFIED / BLOCKED / UNVERIFIED / NOT APPLICABLE

## Overall verdict: FIXED AND VERIFIED

## States

Control Center `LicenseStatus`: `PENDING → ACTIVE / SUSPENDED / REVOKED / EXPIRED / INACTIVE`
License Server `LicenseStatus`: `active / suspended / revoked` (+ expiry-based invalidation)

## State machine

```
                 POST /licenses/'' (local, PENDING)
                          │
        POST /licenses/generate-key ───► LS POST /license/generate ───► ACTIVE (local + remote)
                          │
        ┌─────────────────┼──────────────────┬────────────────────┐
        ▼                 ▼                  ▼                    ▼
   POST /{id}/activate  /suspend         /revoke              /renew
        │                 │                  │                    │
        ▼                 ▼                  ▼                    ▼
   LS /activate      LS /suspend        LS /revoke          LS /renew (valid_until)
   (fingerprint)     state propagation  state propagation   extends expiry
        │
   /{id}/deactivate ──► INACTIVE (local)
```

- `EXPIRED` is derived: `expires_at < now` (display + validation-time check).
- Every transition writes an audit event (`record_audit`) visible via `GET /api/v1/licenses/audit` (newest-first `{events, total}`) — verified live: `license.issue` event for `customer_id=1`.

## Cross-service propagation (verified)

| Transition | CC endpoint | LS call | Status |
|---|---|---|---|
| Issue | `POST /api/v1/licenses/generate-key` | `POST /api/v1/license/generate` (school_id, type, valid_until, max_users, max_branches) | FIXED AND VERIFIED (live E2E: key `ZNV-M-…` returned 201 ACTIVE in CC; present in LS `GET /license/school/1`; LS `/verify` → `valid:true`) |
| Activate | `POST /licenses/{id}/activate` | `POST /api/v1/license/activate` (key, machine_fingerprint) | PASS (tests) |
| Suspend | `POST /licenses/{id}/suspend` | `POST /api/v1/license/suspend` (key, reason) | PASS (tests) |
| Revoke | `POST /licenses/{id}/revoke` | `POST /api/v1/license/revoke` (key, reason) | PASS (tests) |
| Renew | `POST /licenses/{id}/renew` | `POST /api/v1/license/renew` (key, valid_until) | PASS (tests) |
| Validate | `POST /licenses/validate` + `/validate-public` | `POST /api/v1/license/verify` (key, fingerprint, school_code) | PASS (tests; LS `/verify` verified live) |
| Deactivate | `POST /licenses/{id}/deactivate` | local only (no remote call) | PASS (tests) |

## Client behavior

- `license_server_service.get_license_server_token()`: caches LS admin JWT for 55 min; automatic `force_refresh` + single retry on 401 — PASS.
- `ping_license_server()`: never raises; returns `{reachable, authenticated, detail}` with no secrets — PASS (verified live in `/health/services`).
- `verify_license_on_server_public()`: transport errors and non-200 / malformed responses degrade to `{"valid": false, "message": ...}` (fail-closed) — PASS.

## Test evidence

- CC: `test_audit_and_lifecycle.py`, `test_license_validation.py`, `test_integration_license_server.py` within the **59 passed** suite.
- LS: lifecycle endpoints within the **20 passed** suite.

## Known limitations

- Expiry is not auto-swept: `EXPIRED` status is computed at read/validate time, not persisted by a background job (documented; NOT APPLICABLE to single-node design).
- LS token cache is in-memory (single-process CC) — resets on restart.
