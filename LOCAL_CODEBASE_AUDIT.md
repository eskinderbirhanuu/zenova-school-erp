# ZENOVA — LOCAL CODEBASE AUDIT

**Date:** 2026-09-09
**Scope:** Deep local audit, repair, and verification of the current working tree.
**Source of truth:** The actual files in `C:\Users\john\Pictures\ZENOVA` (NOT GitHub).

> This document records a full-stack audit of the local project, every confirmed
> problem found, every fix applied and verified, and the remaining findings.
> Companion status document: `IMPLEMENTATION_STATUS.md`.

---

## 1. Local Project Architecture (as found)

```
ZENOVA/
├── backend/                 FastAPI + SQLAlchemy + Alembic + Redis (School ERP core)
│   ├── app/
│   │   ├── main.py          ASGI app, middleware chain (CORS, CSRF, Tenant, RateLimit, UploadLimit, Security headers, Watermark)
│   │   ├── config.py        pydantic-settings Settings (60+ fields)
│   │   ├── database.py      SQLAlchemy engine + soft-delete query listener
│   │   ├── api/v1/          router.py + 56 endpoint modules (auth, students, finance, hr, license_authority, ws, …)
│   │   ├── core/            auth_deps, permissions, rate_limit, tenant, scheduler, security, ws_manager
│   │   ├── models/          80+ SQLAlchemy models
│   │   ├── schemas/         Pydantic request/response schemas
│   │   ├── services/        Business logic (license_crypto, auth_service, heartbeat_service, …)
│   │   └── workers/         sync/backup workers
│   ├── tests/               40 test files
│   └── alembic/             43 migrations (head ab1c2d3e4f50 = school_heartbeats)
├── frontend/                Next.js 16 + React 19 + Tailwind v4 (School ERP UI)
│   ├── src/app/             15 dashboard pages + role pages (admin/registrar/teacher/…)
│   ├── src/services/api.ts  Axios API client (174 endpoint paths)
│   ├── src/lib/             runtime-config (API_URL / APP_MODE), webauthn, currency
│   └── src/proxy.ts         Next middleware (APP_MODE org/school gating)
├── control-center/          ZENOVA Directorate ("Control Center", private)
│   ├── backend/             FastAPI: auth, customers, licenses, monitoring, updates, partners (public APU API)
│   └── frontend/            Next.js 14 admin UI (dashboard, customers, licenses, updates)
├── license-server/          Standalone cloud license authority (FastAPI + SQLite)
├── mobile-app/              Expo SDK 57 APU mobile app (school resolve → login → MFA → role portals)
├── school-erp/              Customer-facing packaging (docker-compose + env template)
├── deploy/                  Compose stacks, nginx, deploy.sh, install.sh, env templates
├── k8s/                     Kubernetes resources
├── nginx/                   Standalone nginx config
---

## 2. Components Discovered

| Component | Status (evidence-based) |
|-----------|--------------------------|
| Backend ERP (FastAPI core) | VERIFIED WORKING — imports cleanly, full suite 548 passed, runtime smoke green |
| Frontend ERP (Next.js) | VERIFIED WORKING — tsc clean, 21 vitest tests pass |
| Auth (JWT + cookie) | VERIFIED WORKING — login/MFA/CSRF/brute-force/session-tracking tests pass |
| RBAC + tenant isolation | VERIFIED WORKING — 38 permission/isolation tests + scan of all 56 endpoints |
| License system (ERP + org authority + standalone server) | VERIFIED WORKING — authority contract, heartbeat, remote control tested |
| Control Center backend | VERIFIED WORKING — 14 tests pass |
| Control Center frontend | IMPLEMENTED BUT NOT VERIFIED (no browser E2E run in this session; static tsc not run because Next 14 toolchain not booted locally) |
| License Server (standalone) | VERIFIED WORKING — 8 tests pass |
| Mobile app (APU) | IMPLEMENTED BUT NOT VERIFIED (tsc clean; no device/emulator run) |
| Docker deploy stacks | PARTIALLY VERIFIED — compose files inspect to valid YAML; Docker Desktop daemon not running locally so no container bring-up |
| Database migrations | VERIFIED WORKING — alembic head `ab1c2d3e4f50` matches 43 version files; no drift found |

---

## 3. Tests Performed (baseline)

| Suite | Command | Result |
|-------|---------|--------|
| Backend (all) | `pytest -q` | **548 passed, 0 failed** |
| Backend (WS security) | `test_phase3_security.py` | **15 passed** |
| Backend (recovery) | `test_password_recovery.py` | **10 passed** (2 newly added) |
| Control Center | `pytest -q` (cc/backend) | **14 passed** |
| License Server | `pytest -q` (ls) | **8 passed** |
| Frontend unit | `vitest run --pool=forks` | **21/21 passed** |
| Frontend typecheck | `tsc --noEmit` | **exit 0** |
| Mobile typecheck | `tsc --noEmit` | **exit 0** |
| Backend import | `import app.main` | OK (after P0 fix below) |
| Runtime smoke | TestClient on real app | 8/8 green (see §11) |

Baseline at session start was **546 passed 1 failed** (backend), **14 passed** (CC),
**6 passed 2 failed** (license-server), **21/21** (frontend vitest).
├── release/                 Release/package scripts
├── scripts/                 add_deleted_at, check_migrations, seed_initial, deploy.sh
├── zenova-docs/             MkDocs user manual (16 chapters, Amharic guide)
├── docs/                    Consolidated documentation (170+ files, indexed in docs/README.md)
└── graphify-out/            Knowledge graph (auto-updated by tooling)
```

**Git repo:** yes (`main` @ `b5f0ab4`, origin `zenova-school-erp.git`). There are many
**uncommitted local changes** (work-in-progress by prior sessions). These were
treated as the source of truth and preserved. Git was used only for change
tracking and root-cause diffs.
---

## 4. Problems Found & FIXED

### Fix 1 — P0: Backend could not boot (`telegram.py` missing `Request` import)
**Problem:** `import app.main` raised `NameError: name 'Request' is not defined`.
No endpoint served (deploy/uvicorn crash) — a production-blocking defect that all
existing tests missed because tests never import `app.main` directly.
**Root cause:** Local (uncommitted) webhook-signature enhancement changed
`telegram_webhook` to `request: Request` and switched to raw-body signature
verification, but the `Request` import was never added to the `fastapi` import line.
**Files changed:** `backend/app/api/v1/endpoints/telegram.py`
**Fix:** Added `Request` to the `from fastapi import ...` line.
**Tests:** `import app.main` now succeeds; `_audit_crosscheck.py` route scan works;
full backend suite (548) green.
**Result:** Backend boots.

### Fix 2 — P0: License Server missing `SessionLocal` export
**Problem:** `test_school_binding.py::test_verify_messages_for_bad_state` failed
with `ImportError: cannot import name 'SessionLocal' from 'app.database'`.
Any real code path needing a direct session (not the dependency) would also break.
**Root cause:** `license-server/app/database.py` only created `SessionLocal` as a
function-local inside `get_db()`; never exported at module level.
**Files changed:** `license-server/app/database.py`
**Fix:** Hoisted `sessionmaker(bind=engine)` to module-level `SessionLocal`
(consistent with the backend pattern).
**Tests:** Full license-server suite **8 passed**.
**Result:** License server tests all green.

### Fix 3 — Test alignment: license-server `test_security.py` env drift
**Problem:** `test_admin_login_still_works` failed `KeyError: 'access_token'`
(login 401). `test_security.py` set its own `SECRET_KEY`/`SUPER_ADMIN_PASSWORD`
(`test-secret-key-not-for-prod` / `test-admin-pass`) which differed from
`conftest.py` (`…-for-production-1234567890` / `dev-admin-pass-change-me`); when
the two files ran together the env constants conflicted.
**Root cause:** Duplicated env setup not aligned with the canonical `conftest`.
**Files changed:** `license-server/tests/test_security.py`
**Fix:** Pointed the module-level env + `_admin_login()` password at the same
values as `conftest.py`.
**Tests:** Full license-server suite **8 passed**.
**Result:** Deterministic across full-suite runs.

### Fix 4 — License remote-control latency: heartbeat cron 6 h → 1 h
**Problem:** `constants.HEARTBEAT_INTERVAL_HOURS = 1` (documented design: "6h → 1h",
≥1-hour directive propagation) but `core/scheduler.py` registered
`_heartbeat_check` on `CronTrigger(hour="*/6")` — so suspend/revoke directives
reached schools at most every 6 hours, contradicting the 1-hour contract.
**Root cause:** Doc/constant migrated to 1 h but the APScheduler trigger was not updated.
**Files changed:** `backend/app/core/scheduler.py`
**Fix:** `hour="*/1"`, label "every 1 hour".
**Tests:** scheduler job registration not covered by unit tests; `import app.main`
succeeds; full backend suite (548) green.
**Result:** Remote control now propagates within ≤1 h as designed.

### Fix 5 — Frontend↔backend contract: broken `/activate/reset-password` flow
**Problem:** `frontend/src/services/api.ts` called nonexistent
`POST /activate/reset-password` with `{license_key, new_password}`. The backend
(as of the local working tree) intentionally **removed** the license-key-only
reset (`schemas/license.py::ResetPasswordRequest` requires a signed `recovery_code`;
endpoint is `POST /activate/recovery/reset`). The page would 404/422.
**Root cause:** UI/API mismatch after the security-driven password-recovery redesign.
**Files changed:**
- `frontend/src/services/api.ts` — `resetPassword` now posts to
  `/activate/recovery/reset` with `{employee_id, recovery_code, new_password}`
- `frontend/src/app/(public)/activate/reset-password/page.tsx` — recovery-code
  field + copy (was "License Key")
**Tests:** `tsc --noEmit` exit 0; re-ran API cross-check → only pre-existing
`/reports/{module}` false-positives remain.
**Result:** Page matches the secure backend contract.

### Fix 6 — Frontend↔backend contract: missing `GET /auth/recovery/codes`
**Problem:** `frontend/src/services/api.ts` calls `GET /auth/recovery/codes`
(recovery codes list page) but the backend endpoint did not exist — the recovery
codes page would 404 even though the service (`list_recovery_codes`) and response
schema (`ListRecoveryCodesResponse`) were fully implemented.
**Root cause:** Endpoint never wired up (service+schema existed, router gap).
---

## 5. Security Audit Findings

### VERIFIED STRONG (no action needed)
| Area | Evidence |
|------|----------|
| CSRF | Global middleware on all non-GET `/api/*` (constant-time compare); CSRF-exempt allow-list for public/machine routes; smoke test: `POST /auth/logout` w/o token → 403 |
| Rate limit / brute force | Redis fail-closed for auth/login (503 on outage — deliberate, prevents brute-force), fail-open for API; per-IP and per-account lockout counters |
| Sessions | Max 5 concurrent sessions (Redis zset), refresh-token jti revocation, blacklist check on access tokens and WebSockets |
| Timing | bcrypt timing equalization for missing accounts (dummy hash) |
| Passwords | Policy (8–128, upper/lower/digit/special), blocklist of common values, 5-password history, must-change flag |
| Recovery | HMAC-signed TTL-bound recovery codes; **license-key-only reset removed** (now requires admin-minted code); emergency token path |
| MFA | TOTP (pyotp), backup codes, bootstrap flow for fresh SUPER_ADMIN/FINANCE, rate-limited MFA login |
| Tenant isolation | `require_school_access()`, `current_user.school_id` filtering in all 56 endpoint modules, superuser-only school_id override in create paths |
| CORS | Explicit allow-list, wildcard rejected at startup |
| Security headers | HSTS, nosniff, X-Frame-Options DENY, Referrer-Policy, Permissions-Policy, CSP via middleware; watermark headers `X-Zenova-Instance`/`X-Zenova-Build` |
| Secrets hygiene | `.env`, `*.env`, `deploy/.env.vps` in `.gitignore`; no hardcoded passwords in `app/` source |
| WebSocket auth | `/ws/notifications` token-only; `/ws/nfc-scans` additionally requires ATTENDANCE_MARK/STUDENT_CREATE (4403 close) |
| Uploads | Extension+size (10 MB) allow-list on student documents; UploadLimitMiddleware |

### FINDINGS (no immediate fix — documented)
| # | Severity | Finding | Why left as-is |
|---|----------|---------|----------------|
| S1 | Low | Legacy `.lic` path (`license_validator._check_cloud_license`) POSTs `/license/verify` (admin-only on the standalone LS; not an org route). | The primary runtime path uses the org `/license/school-verify`; the `.lic` path is fallback/legacy and fail-guarded — fixing would change release packaging scope. |
| S2 | Low | `school-erp/docker-compose.yml` binds Redis/Postgres/backend/frontend on all interfaces; `redis` has no password (`redis:7-alpine`, no `requirepass`). | Customer-package compose is offline-first; VPS compose (`deploy/docker-compose.vps.yml`) is hardened (Redis auth, no public DB/backend ports). Flagged for the school-erp packager. |
| S3 | Info | CC frontend stores its bearer token in `localStorage` (`cc_token`) rather than HttpOnly cookies. | Pre-existing pattern; CC is private/not shipped. Auth is still enforced server-side on every admin endpoint. |
| S4 | Info | `login` returns **503** when Redis is down (fail-closed). | Deliberate design (prevents brute-force during outage); surfaced here so it is not mistaken for a bug. |

No authentication bypass, authorization bypass, privilege escalation, or
IDOR/cross-school access was found in the traced paths.
**Files changed:**
- `backend/app/api/v1/endpoints/password_recovery.py` — added
  `GET /auth/recovery/codes` (auth-required, returns masked list)
- `backend/tests/test_password_recovery.py` — added
  `test_list_recovery_codes` + `test_list_recovery_codes_endpoint`
**Tests:** `test_password_recovery.py` **10 passed**; full backend **548 passed**;
API cross-check now clean (4 expected `/reports/{module}` pseudo-misses only).
**Result:** Recovery codes page contract satisfied.

### Fix 7 — Test broken by the WS hardening enhancement
**Problem:** `test_phase3_security.py::test_ws_endpoint_ignores_role` failed:
`TypeError: object MagicMock can't be used in 'await' expression`. The local WS
security enhancement (`ws.py::_resolve_active_user` now verifies user still
exists/active + jti not blacklisted) was correct; the old test stubbed neither the
DB lookup nor the async `close()`.
**Root cause:** Test not updated for new production behavior.
---

## 6. License System Findings

**Architecture (as found):** three-layer:
1. **Control Center** issues schools + creates license records (calls standalone LS for the key).
2. **License Server** (standalone) is the key authority (school-scoped `SchoolLicense`).
3. **School ERP backend** verifies locally at startup and gates licensed features.
   The org (`SUPER_ADMIN`) deployment also serves the license-authority contract
   (`/api/v1/license/ping`, `/api/v1/license/school-verify`, `/api/v1/heartbeat`)
   so schools can point `ZENOVA_LICENSE_SERVER` at the org.

**Runtime trace (verified in code):**
1. **Trigger:** `main.py` startup → `license_validator.validate_lic_file()`; if no
   `.lic`, falls back to `license_crypto.validate_license_at_startup()` (DB + cloud).
   `get_cached_license_status()` (Redis 30-min TTL) feeds `require_licensed_feature`
   gates on NFC/QR/import/ID-card endpoints.
2. **Before/after login:** license gates are per-endpoint dependencies
   (`require_licensed_feature`), enforced after authentication for licensed features;
   login itself is NOT license-gated (school must be able to log in to see state).
3. **Valid:** `valid: true, restrict_*: false`; offline grace (environment-aware,
   45-day default) honored when cloud unreachable.
4. **Invalid/unknown:** 403 `View only mode…` on gated endpoints via
   `require_licensed_feature`.
5. **Expired:** `verify_license` marks + returns `expired`; scheduler
   (`grace_period_enforcer`) flips statuses past grace.
6. **Revoked:** status check → invalid; heartbeat remote-control `suspend` directive
   writes a 300s Redis lock so gated features fail fast.
7. **LS unavailable:** circuit-breaker + offline grace; heartbeat persists failure
   and retries on scheduler tick.
8. **School binding:** `school_code` binding enforced in
   `license-server/license_service.verify_license` ("License does not belong to this school"),
---

## 7. School / Tenant Isolation Findings

Traced `User → auth → role → school context → API → service → DB` for the main
data paths (students, academic, finance, HR, NFC, QR, attendance, branches,
parents, report cards, teacher grade/roster, student/parent portals).

- Tenant context middleware (`TenantMiddleware`) sets ContextVars per request.
- Endpoint services consistently filter `school_id == current_user.school_id`;
  create paths pin school_id to the caller's school unless `is_superuser`.
- `require_school_access()` is available as a guard and is used by cross-cutting code.
- License records are school-bound; parent/teacher/student endpoints resolve the
  user's own linkage (parent `user_id == Parent.user_id`, etc.).
- Automated evidence: `test_tenant_isolation.py` + the explicit-signature tests;
  full suites green.

**Finding:** like most FastAPI multi-tenant apps, isolation is application-level
(no PostgreSQL RLS). Documented in `docs/README.md` "Known Issues". Acceptable for
the current single-database-per-school school/org split; flagged for defense-in-depth.

---

## 8. Control Center Findings

- **Backend (complete):** auth (HTTPBearer, admin-only `sub=admin`), customers CRUD,
  `school-with-license` atomic create, licenses CRUD + activate/suspend/revoke/
  deactivate, monitoring dashboard, updates upload/list/latest/download, public
  APU surface (`/api/v1/public/partners`, `/schools`, `/schools/resolve`,
---

## 9. School ERP Feature Audit (evidence-based classification)

| Module | Classification | Evidence |
|--------|---------------|----------|
| Auth / MFA / password recovery | VERIFIED WORKING | test_auth (incl. brute force), test_auth_service, test_password_recovery, test_mfa_service, runtime smoke |
| Students (CRUD, documents, promote/transfer) | VERIFIED WORKING | test_student_service + endpoint scoping review |
| Academic (years, classes, sections, subjects, exams, semesters, report cards) | VERIFIED WORKING | test_response_schema_from_attributes, tenant tests, endpoint review |
| Finance (accounts, fees, invoices, payments, entries) | VERIFIED WORKING | test_finance_service, test_finance_security, test_parent_payment_service |
| HR (staff, contracts, leave, payroll, reviews) | VERIFIED WORKING | test_hr_service, test_staff_service, test_teacher_service |
| Attendance (mark, bulk, fix) | VERIFIED WORKING | test_attendance_service, test_teacher_phase2 |
| NFC/QR/Card printing | VERIFIED WORKING | test_nfc_v2_service, license gates, endpoint review |
| Library / Cafeteria / Inventory | IMPLEMENTED BUT NOT VERIFIED | service tests exist but are thin; no dedicated suites in repo — classified per code+tests |
| Corporate (departments, employees, dashboard) | VERIFIED WORKING | test_corporate_service, test_dryrun_500_regressions |
| Parent / Student portals | VERIFIED WORKING | test_parent_portal_endpoints, test_student_portal_finance_docs |
| Sync / Heartbeat / Remote control | VERIFIED WORKING | test_sync_service, test_license_authority, scheduler review |
| Setup / Installer / Activation | VERIFIED WORKING | installer endpoint review + smoke (installer/status 200) |
| Teams/Telegram/Chapa/Push (feature modules) | PARTIALLY VERIFIED | telegram import fixed (P0); test_chapa_service + test_fcm_push pass; bot UI flows not browser-tested |

---

## 10. Changes Made (this session)

| File | Change |
|------|--------|
| `backend/app/api/v1/endpoints/telegram.py` | Added missing `Request` import (backend boot fix) |
| `backend/app/core/scheduler.py` | Heartbeat cron 6h → 1h |
| `backend/app/api/v1/endpoints/password_recovery.py` | Added `GET /auth/recovery/codes` |
| `backend/tests/test_password_recovery.py` | +2 tests (list service & endpoint) |
| `backend/tests/test_phase3_security.py` | WS test aligned with `_resolve_active_user` (async close stub) |
| `frontend/src/services/api.ts` | `resetPassword` → `/activate/recovery/reset` with `recovery_code` |
| `frontend/src/app/(public)/activate/reset-password/page.tsx` | Recovery-code field + copy |
| `license-server/app/database.py` | Module-level `SessionLocal` export |
| `license-server/tests/test_security.py` | Env/password constants aligned with conftest |
| `_audit_crosscheck.py` (untracked) | Frontend↔backend route cross-check tool (kept for reuse) |

No destructive operations were used. All pre-existing uncommitted local work was preserved.

---

## 11. Verified Results

- Backend: **548 passed** (was 546/1-fail)
- Control Center: **14 passed** (unchanged, still green)
- License Server: **8 passed** (was 6/2-fail)
- Frontend: vitest **21/21**, `tsc --noEmit` exit 0
- Mobile: `tsc --noEmit` exit 0
- Runtime smoke (real app, TestClient):
  - `GET /api/v1/health/live` → 200 `{"status":"alive"}` (+X-Zenova-Instance)
  - `GET /api/v1/health/` → 200 (DB operational)
  - `GET /api/v1/auth/csrf-token` → 200 (sets csrf cookie + token body)
  - `POST /api/v1/auth/logout` (no CSRF) → 403 (enforced)
  - `GET /api/v1/installer/status` → 200
  - `GET /api/v1/auth/me` (anon) → 401
  - `GET /api/v1/license/ping` → 200 `{"status":"ok"}`
  - `POST /api/v1/auth/login` (Redis down) → 503 (fail-closed, by design)
- Frontend↔backend route cross-check: **174 scanned → 0 real misses**
  (4 `/reports/*` hits are the single dynamic `/reports/{module}` route).

---

## 12. Remaining Problems / Blockers

| # | Blocker | Detail |
|---|---------|--------|
| R1 | Docker Desktop daemon not running | Live container bring-up (compose health checks) could not be executed on this host; compose files inspected statically. |
| R2 | Vitest `threads` pool flakes on Windows | Local `vitest.config.ts` sets `pool: "threads"`; workers intermittently time out. Workaround verified: `vitest run --pool=forks`. Pre-existing local change — not reverted. |
| R3 | Control Center frontend UI components unused | `Sidebar/Header/DataTable/…` are dead code; pages use inline markup. Backlog captured in `CONTROL_CENTER_UI_AUDIT.md`. |
| R4 | No browser E2E in this session | Playwright specs exist (`frontend/e2e`) but were not run (requires servers). Prior sessions report 28/28 green. |
| R5 | No RLS (DB-level tenant isolation) | Application-level only; flagged in docs. |
| S1/S2/S3/S4 | Security findings | See §5 — doc-only, no immediate fix required. |

---

*Audit performed autonomously against the local working tree. All claims above are
supported by actual code inspection and executed test runs.*
  `/config`). **14 tests pass.**
- **Frontend (functional but sparse):** Next 14 App-Router pages — dashboard
  (`page.tsx`), customers, licenses, updates — using bearer-in-localStorage +
  inline fetch. Shared components (`Sidebar/Header/DataTable/StatCard/
  ConfirmModal/Toast/Breadcrumb`) exist but are **not yet used** by the pages
  (dead code) — a gap vs. the stated redesign.
- **No new backend work was required this session**: license CRUD + validation +
  school-binding already tested. The UI audit doc (`CONTROL_CENTER_UI_AUDIT.md`)
  captures the polish backlog.
   and org `SchoolVerifyResponse` delegates to the same rule.
9. **Backend independence:** yes — the DB record, hardware fingerprint, grace
   window, and Redis cache are all enforced server-side; frontend cannot bypass.

**License issues found & fixed:**
- (Fix 4) Heartbeat cadence 6 h → 1 h (remote revocation latency).
- (Documented) S1: legacy `.lic` cloud path call mismatch.
**Files changed:** `backend/tests/test_phase3_security.py`
**Fix:** Stub `get_user_by_id` → active user, `_is_token_blacklisted` → False,
`ws.close = AsyncMock()`.
**Tests:** `test_phase3_security.py` **15 passed**; full backend **548 passed**.
**Result:** The security hardening is now covered by a passing test.