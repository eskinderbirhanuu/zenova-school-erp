# ZENOVA Control Center — Permission Matrix

**Date:** 2026-10-03 · **Scope:** `control-center/backend` API + frontend route guard · **Status legend:** PASS / FAIL / FIXED AND VERIFIED / PARTIALLY VERIFIED / BLOCKED / UNVERIFIED / NOT APPLICABLE

## Overall verdict: PASS

## Model

The Control Center is a **single-admin** application. All admin endpoints are protected by the `verify_token` dependency (`app/api/v1/endpoints/auth.py`):

- Requires `Authorization: Bearer <JWT>`.
- JWT (HS256, `settings.secret_key`) must decode and carry `sub == "admin"` — any other subject is rejected with 401.
- Tokens are issued only by `POST /api/v1/auth/login` after constant-time credential verification of the single super-admin identity.
- Production fail-fast: default/low-entropy `SECRET_KEY` (< 32 chars) refuses to boot; `SUPER_ADMIN_PASSWORD` must be ≥ 12 chars in production.

## Endpoint × permission matrix

| Endpoint group | Methods | Auth required | Notes | Status |
|---|---|---|---|---|
| `/api/v1/auth/login` | POST | No | Rate-limited 10 failed attempts / 5 min per IP → 429 | PASS |
| `/api/v1/auth/verify` | POST | Yes | Token introspection | PASS |
| `/api/v1/health/live`, `/ready` | GET | No | Liveness/readiness probes | PASS |
| `/api/v1/health/services` | GET | Yes | DB + LS + demo status; no secrets exposed | FIXED AND VERIFIED |
| `/api/v1/customers` | GET, POST | Yes | `?search` filter | PASS |
| `/api/v1/customers/school-with-license` | POST | Yes | Creates school + issues license via LS | PASS |
| `/api/v1/customers/{id}` | GET, PUT, DELETE | Yes | DELETE → **409** if licenses exist | PASS |
| `/api/v1/licenses` | GET, POST | Yes | POST creates PENDING | PASS |
| `/api/v1/licenses/generate-key` | POST | Yes | Issues ACTIVE via license server; 502 when LS unreachable | FIXED AND VERIFIED (live) |
| `/api/v1/licenses/{id}` | GET, PATCH | Yes | — | PASS |
| `/api/v1/licenses/{id}/{activate,suspend,revoke,renew,deactivate}` | POST | Yes | State propagation to LS | PASS |
| `/api/v1/licenses/validate`, `/validate-public` | POST | validate: Yes · validate-public: No | validate-public is the school-facing fail-closed path | PASS |
| `/api/v1/licenses/audit` | GET | Yes | Newest-first audit events | FIXED AND VERIFIED |
| `/api/v1/monitoring/dashboard` | GET | Yes | — | PASS |
| `/api/v1/monitoring/heartbeats/{customer_id}` | GET | Yes | — | PASS |
| `/api/v1/monitoring/heartbeats` (record) | POST | Yes | — | PASS |
| `/api/v1/updates` | GET, POST | Yes | — | PASS |
| `/api/v1/staff` | POST | Yes | Prior 500 fix preserved; verified by suite | FIXED AND VERIFIED |

## Frontend route guard

| Guard | Behavior | Status |
|---|---|---|
| [AppShell.tsx](../control-center/frontend/src/app/components/AppShell.tsx) | `useAuth` token check → `router.replace('/')` if unauthenticated | FIXED AND VERIFIED |
| [useAuth.ts](../control-center/frontend/src/app/hooks/useAuth.ts) | `apiFetch` returns `null` on 401 (forces logout path), `{__error,status,detail}` on other failures | FIXED AND VERIFIED |

## Explicitly out of scope (NOT APPLICABLE)

- Per-role RBAC / multi-tenant users inside the Control Center: the CC is intentionally single-admin; role management lives in the School ERP (ADMIN, DIRECTOR, TEACHER, STAFF, PARENT, STUDENT, FINANCE, HR, INVENTORY, LIBRARY, CAFETERIA, AUDITOR, REGISTRAR) and the corporate tenant (ZENOVA_CORPORATE_ADMIN, CORPORATE_EMPLOYEE).

## Test evidence

- 401 paths, rate limiting, constant-time verification, malformed-hash rejection: covered by `test_login_security.py`, `test_security_apu.py` in the **59 passed** suite.
