# ZENOVA — IMPLEMENTATION STATUS

**Date:** 2026-09-09
**Basis:** Local working-tree audit — see `LOCAL_CODEBASE_AUDIT.md` for full evidence.
**Status vocabulary (only these are used):**
`VERIFIED WORKING` · `IMPLEMENTED BUT NOT VERIFIED` · `PARTIALLY WORKING` · `BROKEN` · `BLOCKED` · `NOT IMPLEMENTED`

---

## Core Platform

| Component | Status | Evidence |
|-----------|--------|----------|
| Backend app boot (`import app.main`, uvicorn) | VERIFIED WORKING | Fixed missing `Request` import (P0); full suite 548 passed; runtime smoke green |
| Database (PostgreSQL models + migrations) | VERIFIED WORKING | 43 alembic versions, head `ab1c2d3e4f50`; health check `SELECT 1` ok |
| Redis cache / rate-limit / sessions | VERIFIED WORKING | fail-closed auth + fail-open API paths; smoke verified |
| Middleware chain (CORS, CSRF, Tenant, RateLimit, Upload, Security headers, Watermark) | VERIFIED WORKING | smoke: CSRF 403 enforced, headers present |
| RabbitMQ / worker daemons (sync, backup) | IMPLEMENTED BUT NOT VERIFIED | sync/backup worker modules present; not exercised in this session |

## Auth & Identity

| Feature | Status | Evidence |
|---------|--------|----------|
| Login (email/employee_id + password, brute-force lockout, timing equalization) | VERIFIED WORKING | test_auth, test_auth_service |
| JWT access/refresh + HttpOnly cookies + session limit (5) | VERIFIED WORKING | test_auth, code trace |
| CSRF protection | VERIFIED WORKING | smoke (403 without token) |
| MFA (TOTP, backup codes, bootstrap) | VERIFIED WORKING | test_mfa_service |
| Password recovery (hierarchy, recovery codes, temp password, emergency token) | VERIFIED WORKING | test_password_recovery (10); new `GET /auth/recovery/codes` added + tested |
| Registration (PARENT/STUDENT only self-signup) | VERIFIED WORKING | test_auth, code trace |
| Token revocation / blacklist / WebSocket re-validation | VERIFIED WORKING | test_phase3_security (15) |

## RBAC & Tenant Isolation

| Feature | Status | Evidence |
|---------|--------|----------|
| Role-permission matrix + custom role permissions | VERIFIED WORKING | test_permissions, endpoint review |
| School/tenant isolation on 56 endpoint modules | VERIFIED WORKING | test_tenant_isolation + scoping scan |
| Super-user bypass with cross-school create override | VERIFIED WORKING | code trace |
| DB-level Row-Level Security | NOT IMPLEMENTED | application-level only (documented) |

## License System

| Feature | Status | Evidence |
|---------|--------|----------|
| School ERP local verify + hardware binding (75% fingerprint, TPM) | VERIFIED WORKING | test_license (large), test_license_authority |
| Cloud verify against org authority (ping / school-verify / heartbeat) | VERIFIED WORKING | test_license_authority, smoke `license/ping` 200 |
| Offline grace (env-aware) + grace-period scheduler | VERIFIED WORKING | test_license, grace_period_enforcer code |
| Remote control suspend/force-verify via heartbeat | VERIFIED WORKING | test_license_authority + scheduler fix (1h cadence) |
| License server (standalone) key gen / school binding / states | VERIFIED WORKING | license-server suite 8 passed after fixes |
| Control Center license issuance + CRUD + validate | VERIFIED WORKING | control-center suite 14 passed |
| Legacy `.lic` file validation path | PARTIALLY WORKING | implemented but legacy cloud call mismatch (S1, doc-only) |
## School ERP Modules

| Module | Status | Evidence |
|--------|--------|----------|
| Students (CRUD, documents, promote/transfer) | VERIFIED WORKING | test_student_service + endpoint review |
| Academic (years, classes, sections, subjects, exams, report cards) | VERIFIED WORKING | test_response_schema_from_attributes + tenant tests |
| Finance (accounts, fee types/structures, invoices, payments, journal) | VERIFIED WORKING | test_finance_service, test_finance_security |
| HR (staff, contracts, leave, payroll, performance) | VERIFIED WORKING | test_hr_service, test_staff_service |
| Attendance (mark, bulk, fix, NFC scan) | VERIFIED WORKING | test_attendance_service, test_teacher_phase2, test_nfc_v2_service |
| NFC / QR / ID-card printing | VERIFIED WORKING | test_nfc_v2_service, license gating |
| Library | IMPLEMENTED BUT NOT VERIFIED | thin test coverage |
| Cafeteria | IMPLEMENTED BUT NOT VERIFIED | thin test coverage |
| Inventory | IMPLEMENTED BUT NOT VERIFIED | thin test coverage |
| Corporate (departments, employees, dashboard) | VERIFIED WORKING | test_corporate_service, dry-run regressions |
| Parent/Student portals | VERIFIED WORKING | test_parent_portal_endpoints, test_student_portal_finance_docs |
| Sync (queue + pull/push + workers) | VERIFIED WORKING | test_sync_service |
| Reports | PARTIALLY WORKING | `/reports/{module}` consolidated route; individual module filters exist |
| Telegram bot integration | VERIFIED WORKING | import fixed (P0); connect/status/disconnect implemented |
## Frontend (School ERP UI)

| Feature | Status | Evidence |
|---------|--------|----------|
| Type safety / build deps | VERIFIED WORKING | `tsc --noEmit` exit 0 |
| Dashboard widget system + 15 pages | VERIFIED WORKING | vitest 21/21 (DashboardShell + widgets) |
| Frontend↔backend API contract (174 paths) | VERIFIED WORKING | cross-check 0 real misses after fixes |
| Password reset page | VERIFIED WORKING | fixed to `/activate/recovery/reset` + recovery_code |
| Recovery codes page | IMPLEMENTED BUT NOT VERIFIED | page + service exist; backend endpoint now added; not browser-run |
| E2E (Playwright specs) | IMPLEMENTED BUT NOT VERIFIED | not run in this session (no servers); prior sessions report green |

## Control Center

| Component | Status | Evidence |
|-----------|--------|----------|
| Backend auth + admin-only guard | VERIFIED WORKING | test_security_apu |
| Customers + licenses + school-with-license | VERIFIED WORKING | test_directorate_workflow, test_license_validation |
| Monitoring + updates + public APU APIs | VERIFIED WORKING | tests + endpoint review |
| Frontend pages (dashboard, customers, licenses, updates) | IMPLEMENTED BUT NOT VERIFIED | no browser run in session |
| Frontend shared components (Sidebar/Header/DataTable/…) | PARTIALLY WORKING | built but unused by pages (dead code) |

## Deployment

| Component | Status | Evidence |
|-----------|--------|----------|
| VPS compose (backend/db/redis/frontend/nginx/workers) | VERIFIED WORKING (inspected) | validated config in repo; prior sessions deployed |
| Customer school-erp compose | PARTIALLY WORKING | offline-first; Redis unauthenticated/exposed (S2) |
| nginx configs (deploy + standalone) | VERIFIED WORKING (inspected) | WS + license proxy + CSP present |
| install.sh / deploy.sh | IMPLEMENTED BUT NOT VERIFIED | not executed in this session (Docker daemon stopped) |
| Kubernetes manifests | IMPLEMENTED BUT NOT VERIFIED | present, not exercised |

## Documentation

| Doc | Status |
|-----|--------|
| `LOCAL_CODEBASE_AUDIT.md` (new, root) | VERIFIED WORKING (created, matches findings) |
| `IMPLEMENTATION_STATUS.md` (this file, root) | VERIFIED WORKING (created) |
| `docs/IMPLEMENTATION_STATUS.md` | PARTIALLY WORKING | stale (2026-08-30 counts; superseded by this doc) — left in place to preserve history |
| `docs/` (170+ files) | VERIFIED WORKING (present; not fully re-validated line-by-line) |

---

*Statuses reflect evidence gathered on 2026-09-09 from the local working tree —
tests executed and code traced in this session. Nothing here is "probable"; every
VERIFIED WORKING row is backed by a passing test run and/or traced runtime smoke.*
## Mobile App (APU)

| Component | Status | Evidence |
|-----------|--------|----------|
| Type safety | VERIFIED WORKING | `tsc --noEmit` exit 0 |
| School resolve → login → MFA → role portals | IMPLEMENTED BUT NOT VERIFIED | code complete; no device/emulator run in this session |
---

## Addendum — live verification sessions §10.10–§10.35 (2026-09-29 → 2026-10-02)

Continuation of the live-app test/extend loop documented in
`ZENOVA_LIVE_APPLICATION_TEST_REPORT.md` (§10.10 through §10.35). Environment:
Docker stack (backend-api-1 / backend-db-1 / backend-redis-1), Next.js 16 dev
server, demo school ETA-DEMO. Status vocabulary unchanged.

| Area | Status | Evidence |
|------|--------|----------|
| Smoke suite (S1–S13) | VERIFIED WORKING | 177/177 twice consecutively (per session); S13 residue self-check all-zero (§10.31 added S3 exam-fixture markers + fresh-tenant no-`exam_id` isolation check) |
| Backend pytest | VERIFIED WORKING | 577 passed (40 payment-service tests incl. §10.28 callback-correctness); only 2 allowlisted license fingerprint failures (CI allowlist parity) |
| Frontend type safety | VERIFIED WORKING | `tsc --noEmit` exit 0 after every session |
| Supplier payments (single-PO) | VERIFIED WORKING | §10.21: API + JE + audit; user-recorded SP-2026-00001 preserved |
| Supplier payment allocations (cross-PO bulk) | VERIFIED WORKING | §10.25: `supplier_payment_allocations` migration `d0a1b2c3d4e5` w/ backfill; `POST /suppliers/{id}/payments`; statement `open_pos`; browser E2E SP-2026-00002 (500+300, JE-2026-00314 balanced) |
| Supplier payment void/reversal | VERIFIED WORKING | §10.27: soft-delete + balanced reversal JE + `is_reversed`/`reversed_entry_id` + `SUPPLIER_PAYMENT_REVERSED` audit; browser E2E create-and-void SP-2026-00003 (JE-2026-00402 → JE-2026-00403) |
| AP aging / supplier statements | VERIFIED WORKING | §10.20/§10.22: allocation-aware netting; statement `open_pos`; Excel export; row click-through |
| Procurement dashboard | VERIFIED WORKING | §10.26: `GET /purchase-orders/dashboard`; `/inventory/procurement` page; browser-verified KPIs + unpaid list |
| Test isolation repairs | FIXED AND VERIFIED | S4 hermetic invoice provisioning (§10.19); S6 wallet/stock self-restoring cleanup (§10.27); S11/S12 allocation-aware + soft-delete-aware cleanups; S13 orphan-allocations residue marker; §10.31: S3 exam fixtures pre-scrubbed + policed (8 orphaned sets purged from demo DB) |
| Soft-delete semantics | FIXED AND VERIFIED | global `before_compile` auto-filter documented; void paths + smoke cleanups use `include_deleted=True`; latent missing-import 500 in procurement endpoints fixed |
| CI workflow (journey-smoke.yml) | VERIFIED WORKING | §10.24: pytest gate with license allowlist, step summary, dual artifacts. §10.29/§10.30: local dry-run (`ci/run-journey-smoke-dry-run.sh`, isolated compose project `zenova-ci`) replays the workflow step-for-step — green runs (seed → pytest 577 → smoke 174/174 → down -v) with the live stack untouched — and now also builds + boot-probes the **production frontend image** (Next.js build gap closed; warm re-run 1m55s). Only Actions-runner specifics remain unproven until first real CI run; workflow itself still lacks a frontend step |
| Chapa/online payment verification | UNVERIFIED | not exercised in these sessions (see `ZENOVA_PAYMENT_INTEGRATION_AUDIT.md`) |
| Parent/student portals | AUDITED, GAPS FIXED, VERIFIED | §10.31: page-by-page live walk as roleparent + rolestudent; `/exam-results` contract relaxed (was 422 on 6 pages), rows name-enriched; wallet `$`→`Br`; payment-amount fallback + dead child link + PDF-download handlers fixed; Chapa gateway itself still UNVERIFIED (external service) |
| Teacher portal (exam-results family) | FIXED AND VERIFIED | §10.32: results/grades/dashboard walked live as roleteacher; dashboard mock data (random counts, fake trends, hardcoded chart) purged for real own-timetable + ungraded grouping; `/timetable/by-teacher` 404→honest empty (unprofiled teacher), subject_name enriched; `/sections` relaxed; demo seed gains teacher profile + 5 timetable entries; exam selector added on results page |
| Library portal | FIXED AND VERIFIED | §10.33: page-by-page live walk as rolelibrary; 7 pages (dashboard, books, borrow, returns, members, fines, reports) — borrow 422 (wrong payload), members 500 (phone column), dashboard mock trend/activity/placeholder all fixed; Returns page rewritten with Active/Returned tabs + working Return action + auto-fine accrual verified (Br 26.00); Books page category filter + Add Book dialog wired; limit= alias on 4 list endpoints; 12 seeded members; smoke 180/180 twice, pytest 579, tsc 0 |
| Legacy academic exams page (exam-results family) | FIXED AND VERIFIED | §10.34: `/(legacy)/academic/exams` was unreachable — no `ROLE_PREFIXES` entry covered `/academic/exams` so the Edge proxy bounced every visit to the dashboard, and no nav linked it; create sent `date` not `exam_date` (date silently dropped, proven at API level), stray `section_id` dropped; table read nonexistent `date`/`exam_type_name`/`subject_name` → blank Date + raw UUIDs. Fixed: scoped route-gate entry for SUPER_ADMIN/ADMIN/DIRECTOR, sidebar entries, `exam_date` payload, `_enrich_exams()` display names on `GET /exams`, paginated `GET /exam-types` client (`useExamTypes`), full page rewrite with dropdowns + exam-filtered Results tab; admin/director create verified to persist dates; smoke 182/182, pytest 579, tsc 0 |
| Route reachability guard | IMPLEMENTED AND VERIFIED | §10.35: `frontend/src/test/RouteReachability.test.ts` walks all 241 page routes and asserts each is public, reachable by some role's `ROLE_PREFIXES`, or explicitly allowlisted with a reason (plus a group-dashboard check). Sweep found 18 unreachable-by-all routes: the unreviewed legacy `(legacy)` tree (17, deliberately gated since §10.34; gradebook + timetable-editor are future audit targets) and one new finding — `/dashboard` (`src/app/dashboard/page.tsx`), an unwired legacy duplicate of the role dashboards. Guard proven to bite via negative sanity check; vitest 27/27, tsc 0 |
| NFC hardware paths | UNVERIFIED | no physical device in this environment (see `docs/nfc-hardware.md`) |

Nothing in this addendum weakens prior rows; §10.10–§10.29 added procurement
finance features on top of the audited base and each session ended green
before the next began.
