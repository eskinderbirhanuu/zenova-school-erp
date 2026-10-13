# ZENOVA Control Center — Audit

**Date:** 2026-10-03 · **Scope:** `control-center/backend` (FastAPI, port 8001) · **Status legend:** PASS / FAIL / FIXED AND VERIFIED / PARTIALLY VERIFIED / BLOCKED / UNVERIFIED / NOT APPLICABLE

## Overall verdict: FIXED AND VERIFIED

## Environment (verified live)

| Item | Value | Status |
|---|---|---|
| Database | `postgresql://zenova_cc:zenova_cc@localhost:5433/zenova_control` (Postgres 18.4, role + DB provisioned locally this session) | PASS |
| Auth | Single-admin JWT (HS256), `admin@zenova.app`, constant-time credential check, per-IP login rate limit (10 / 5 min) | PASS |
| License Server URL | default `http://localhost:8002`; deployment config (`control-center/.env`) overrides to `http://host.docker.internal:8002` for Docker | PASS |
| Admin password modes | `SUPER_ADMIN_PASSWORD_HASH` (bcrypt) preferred; plaintext `SUPER_ADMIN_PASSWORD` legacy/dev, compared in constant time | PASS |

## Component audit

| Component | Finding | Status |
|---|---|---|
| `app/api/v1/endpoints/auth.py` | Login rate limiting (per-IP, in-memory), constant-time verification, malformed hash cannot authenticate, `sub=admin` enforced on all tokens | PASS |
| `app/api/v1/endpoints/customers.py` | GET list (?search), POST create, POST `/school-with-license`, GET/PUT/DELETE `/ {id}`; DELETE returns **409** when licenses exist (preserved fix) | PASS |
| `app/api/v1/endpoints/licenses.py` | GET `''` (?customer_id), POST `''` (creates PENDING), POST `/generate-key` (issues ACTIVE **via license server**), GET/PATCH `/{id}`, POST `/{id}/{activate,suspend,revoke,renew,deactivate}`, POST `/validate` + `/validate-public` (preserved fixes) | PASS |
| `app/api/v1/endpoints/health.py` | `/live`, `/ready`, `/services` returning `{status, database, license_server:{reachable,authenticated,detail}, demo:{configured,school_name,active}}` — demo via `Customer.school_code == 'ETA-DEMO'`; no secrets exposed | FIXED AND VERIFIED |
| `app/api/v1/endpoints/monitoring.py` | `/monitoring/dashboard` `{total_customers, active_licenses, online_now}`; `/monitoring/heartbeats/{customer_id}`; heartbeat recording endpoint | PASS |
| `app/api/v1/endpoints/updates.py` | List + upload endpoints behind admin auth | PASS |
| `app/services/license_server_service.py` | Token cache w/ 55-min expiry + force refresh on 401; `ping_license_server()` never raises; state-change propagation (suspend/revoke/renew) | PASS |
| `app/services/audit.py` + `/licenses/audit` | Audit log recorded on license create/issue/state changes; `/licenses/audit` newest-first `{events, total}` | FIXED AND VERIFIED |
| `/staff` POST 500 | Preserved prior fix; staff endpoints verified by test suite | FIXED AND VERIFIED |
| Staff password handling | Preserved prior backend staff-password fix | FIXED AND VERIFIED |
| Card QR / `card_qr` | Preserved prior fix (CardDesign `school_id` unique, card_uid unique per holder type) | FIXED AND VERIFIED |
| FCM relay | Preserved prior `fcm_relay` fix | FIXED AND VERIFIED |
| Production guard | `SECRET_KEY` < 32 chars or known-default ⇒ fail-fast exit(1); `SUPER_ADMIN_PASSWORD` ≥ 12 chars required in production | PASS |

## Test evidence

- `cd control-center/backend && ../../.venv312/Scripts/python.exe -m pytest tests/ -q` → **59 passed** (test_login_security, test_security_apu, test_license_validation, test_audit_and_lifecycle, test_directorate_workflow, test_updates_and_delete, test_integration_license_server, test_dependency_regressions).

## Known limitations (documented, not defects)

- Control Center is single-process: login rate limiting and LS token cache are in-memory (reset on restart) — acceptable for a single-admin app.
- `control-center/.env` is the two-IP deployment config and points the License Server URL at `host.docker.internal:8002`; when Docker is down, `/health/services` reports `license_server.unreachable` (correct behavior, verified).
- The CC-side demo check inspects CC's own `customers` table; a `Customer` row with `school_code='ETA-DEMO'` must exist for the demo section to report "configured" (seeded this session; see ZENOVA_DEMO_INTEGRATION_REPORT.md).
