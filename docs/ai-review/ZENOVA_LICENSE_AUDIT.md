# ZENOVA — License Audit (GLM-5.3 Session)

**Date:** 2026-09-21
Every statement below is traced in code or backed by an executed test. No claims are made beyond that.

---

## 1. Architecture

Three independent implementations with distinct roles:

| System | Role | Authoritative? |
|---|---|---|
| **License Server** (`license-server/`, SQLite) | Issues keys, owns license lifecycle state, validates school tokens | **Yes — source of truth for key validity** |
| **Control Center** (`control-center/`) | Org-level customer/school management; delegates key generation to License Server (`generate_license_on_server`); keeps a mirrored license record | Mirror + business owner |
| **School ERP backend** | Enforces license at runtime; verifies against `.lic` file (offline) and License Server (online); caches status in Redis (30 min) | Enforcement point only |

## 2. License lifecycle (traced)

**Creation:** LS generates 256-bit keys (`ZNV-{M|B|O|T}-{base58}-{CRC32}`) bound to a school; CC triggers generation via `generate_license_on_server` inside `POST /customers/school-with-license` (atomic customer+license creation).

**School identification:** LS keys carry school binding; school tokens (`role='school'` JWT) scope every `/school-verify` call; CC matches license→customer by `customer_id`/`school_code`.

**School ERP validation (runtime):**
1. Startup: `validate_lic_file()` — RSA-2048 PSS signature via Python (`verify_license_file`) and C extension (`coreval`) as anti-monkey-patch pre-check; expiry check; hardware/hostname binding (8-component fingerprint, 75% match tolerance; environment-reduced sets for vm/docker).
2. Fallback/continuous: `validate_license_at_startup()` — DB license record + expiry + hardware binding + optional TPM unseal + cloud verify (`/api/v1/license/school-verify`) with circuit breaker.
3. Cache: Redis `license:status`, 30-min TTL, invalidated on activation.

**Activation:** `activate_license` links key→school, sets ACTIVE, binds hardware (`bind_license_to_hardware`), invalidates cache, audits.

**Expiration:** lazy auto-expiry in `verify_license` and startup validation; grace-period enforcer expires licenses past offline grace.

**Revocation / remote control:** CC/LS suspend or revoke → next heartbeat returns `ControlDirective(suspend=True)` → school writes locked Redis state (300s TTL) → `require_licensed_feature` fails fast. Heartbeat interval: `HEARTBEAT_INTERVAL_HOURS` (scheduler `_heartbeat_check`).

## 3. Enforcement points (backend, not frontend)

`require_licensed_feature()` from `core/auth_deps.py` guards:
- `nfc.py` (2 endpoints), `nfc_v2.py` (6), `qr.py` (1), `students.py` imports (2)
- Restriction flags per feature: `restrict_nfc`, `restrict_qr`, `restrict_import`, `restrict_id_card`

Modifying frontend code/config cannot bypass these. No license bypass found in the frontend.

## 4. Test matrix — actual results

| Test | Scenario | Status | Evidence |
|---|---|---|---|
| A | Valid school + valid license | ✅ VERIFIED WORKING | `test_verify_returns_valid`, `test_school_verify_valid_key`, `test_activate_success` |
| B | Invalid key | ✅ | `test_verify_key_not_found`, `test_school_verify_invalid_key`, `test_unknown_key_invalid` |
| C | Expired license | ✅ | `test_verify_expired_license` (auto-expires + rejects) |
| D | Suspended/revoked | ✅ | `test_verify_suspended_license`; heartbeat suspend directive tested |
| E | School A license on School B | ✅ | LS `test_school_verify_rejects_license_bound_to_another_school`, `test_school_cannot_claim_another_schools_unbound_license`, `test_school_verify_requires_matching_school_token` |
| F | Missing license | ✅ | `test_get_license_status_no_license_returns_none`; activation wizard endpoints exist & matched to frontend; `validate_license_at_startup` returns "No active license found" + all restrictions |
| G | License Server offline | ✅ (logic level) | Offline grace: env-aware (bare_metal 45d/vm 30d/docker 15d/unknown 7d), `TestGracePeriodEnforcer` 3/3, circuit breaker on cloud calls |
| H | Tampered `.lic` data | ✅ | **NEW this session** `TestTamperedLicenseFile` 3/3: modified expiry rejected, signature from different payload rejected, garbage rejected |

**Totals this session:** backend license suite 77/77 · license-authority 6/6 · LS 11/11 · CC 34/34 (includes license validation tests).

## 5. Remaining gaps

1. **Live end-to-end drill not performed:** starting all three services and watching a revoke propagate through heartbeat → Redis lock → 403s. Logic is unit-tested; propagation is not integration-tested.
2. **Heartbeat HMAC replay** (static signed value) — see security audit SEC-02.
3. **CC mirrored license state** can drift from LS state (CC has its own is_active/status); LS remains authoritative, but a reconciliation job would harden the mirror.
4. No alerting hook when a school enters DEVICE_LOCKED beyond email notification (tested) — monitoring integration pending.
