# Phase 3 — File Inventory & Inspection Status (2026-10-29)

**Denominator:** 1,663 tracked files (Stage A count, still valid at HEAD `ee44f8e`). This report classifies by inspection depth using this audit chain + preserved prior stages. Statuses: INSPECTED (deep-read this chain), REVIEWED (pattern/count/summary level), GENERATED_OR_VENDOR (excluded from source audit), NOT_INSPECTED, BLOCKED.

## 1. Backend (`backend/`, ~300 source files)

| Area | Files | Status |
|---|---|---|
| `app/main.py` (entry, middleware, routers, lifespan) | 1 | INSPECTED (386 lines: app factory, CORS, security headers, exception handlers, router inclusion, startup license validation) |
| `app/config.py` (Settings) | 1 | INSPECTED (247 lines: feature flags, rate-limit tunables, license server URL, validation) |
| `app/core/` (security, auth_deps, permissions, rate limiting) | ~10 | INSPECTED: `security.py` (154 lines: hashing, token mint/verify), `auth_deps.py` (245 lines: `get_current_user`, permission deps, cookie/token dual source), `permissions.py` (314 lines: role→permission matrix incl. MFA_REQUIRED_ROLES) |
| `app/api/v1/endpoints/` | 57 router files | REVIEWED all (decorator inventory = 424 HTTP + 2 WS); INSPECTED deep: `auth.py`, `license_authority.py`, `users.py`, `students.py`, `teachers.py`, `qr.py`, `scanner.py`, `webauthn.py`, `health.py`, `installer.py`, `activate.py`, `licenses.py` |
| `app/services/` (license, heartbeat, fcm_relay, parent_service, corporate, …) | ~40 | REVIEWED; INSPECTED: `heartbeat_service.py`, `license_authority_client.py`, `license_service.py` (tz-normalization), `grading.py` (Decimal coercion) |
| `app/models/` | 121 models | REVIEWED (count + schema conventions: UUID pks, school_id scoping, `created_at` patterns); no per-line read of all 121 — partial by depth |
| `alembic/versions/` | 50 | REVIEWED (chain parsed healthy; merge migration legit) |
| `tests/` | 61 files / 263 defs | REVIEWED (inventory); EXECUTED as suite (14) |
| `app/licensing/` binaries (`coreval.so/.exp`, DLL) | 3 | GENERATED_OR_VENDOR — binary artifacts, not source-auditable |
| `scripts/` (seed_ci_e2e, seed_local_demo, seed-e2e-users, reset-e2e-data) | ~10 | REVIEWED (used by CI/E2E; not executed this stage) |

## 2. Frontend (`frontend/`, ~700 source files)

| Area | Files | Status |
|---|---|---|
| `src/app/**/page.tsx` | 244 pages | REVIEWED (route inventory + middleware gate mapping); INSPECTED: login, installer, super-admin licenses/schools, registrar students/new, dashboard shell pages |
| `src/proxy.ts` (middleware), `src/lib/roles.ts` | 2 | INSPECTED (APP_MODE redirects, ROLE_PREFIXES mirror of client access, PUBLIC_ROUTES incl. `/installer*`) |
| `src/components/dashboard/` (14 widgets + shell + registry) | ~17 | REVIEWED (work-state validated 21 unit tests) |
| `src/hooks/queries.ts` + `use-api.ts` | 2 | INSPECTED (unwrapPaginated across 21 paginated hooks; **4 dead hooks confirmed still present**: `usePayroll`→`/payroll` (backend has `/payroll-runs`), `useWalletTransactions`→`/wallet/transactions` (backend is `/wallet/{id}/transactions`), `useProcurementItems`, `useDeviceReviews` — non-existent endpoints) |
| `src/services/api.ts` | 1 | INSPECTED (BASE_URL from runtime-config, CSRF header, interceptors) |
| vitest tests | 16 files | REVIEWED; EXECUTED (14) |

## 3. Mobile (`mobile-app/`, ~90 source files)

| Area | Files | Status |
|---|---|---|
| `App.tsx` stage machine | 1 | INSPECTED (booting→school→login→mfa→home→update; `staffLogout()` on 401/403 at lines ~146-149) |
| `src/screens/` | 30 screens | REVIEWED (inventory); INSPECTED: `MFAScreen`, `StaffDashboardScreen` (lines 48-53 staff-session revalidation), portals, `SecurityScreen`, `SchoolSelectScreen` |
| `src/services/` (resolve, auth, staff, push, queue, deepLink) | ~12 | INSPECTED: `staff.ts`, `auth.ts` (mfaLogin/bootstrap), `resolve.ts` (kind taxonomy), `push.ts`, `queue.ts` (FIFO replay) |
| `scripts/e2e/` (4 suites + runner) | ~10 | REVIEWED (validated against live stack historically; not run here) |

## 4. Control Center + License Server

| Area | Status |
|---|---|
| `control-center/backend/app/` (38 endpoints; config, auth `HTTPBearer(auto_error=False)`, `remote_config.json`, `sync_service.py`) | INSPECTED: config + auth + APU public endpoints; REVIEWED: remainder |
| `control-center/frontend/` | REVIEWED (login/schools pages; not deep-read) |
| `license-server/` (23 endpoints; Render deploy) | REVIEWED (test files read: `test_security.py` 3/3 historically); not executed this stage |

## 5. Deploy / infra / docs / generated

| Area | Status |
|---|---|
| `deploy/docker-compose.vps.yml`, `nginx.conf`, `nginx-org.conf`, `nginx.cc.conf`, `install.sh`, `e2e-verify.sh` | INSPECTED (12) |
| `school-erp/docker-compose.yml`, `nginx.conf`, `setup-wizard/index.php` | INSPECTED (12; setup-wizard PHP noted as legacy artifact) |
| `docs/` + `docs/archive/` | REVIEWED via index + targeted reads (03) |
| `graphify-out/` | GENERATED_OR_VENDOR (`GRAPH_REPORT.md` used for navigation only) |
| `.env*`, secrets, keystores | BLOCKED by policy (never read) |

## 6. Honest coverage statement

Count-level coverage: ~100% of tracked source files classified. Depth-level: core security/auth/licensing/heartbeat/contracts INSPECTED; the long tail of 400+ endpoint handlers and 244 pages is REVIEWED-by-pattern, not line-by-line. This is the largest single limitation and is carried into 16/17 as verification items, not claimed as audited.
