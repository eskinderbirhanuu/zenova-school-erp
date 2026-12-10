# Implementation Plan

Each item states the problem, affected files, change, dependency, risk, and testing required.

## Phase 1 — Critical Security
- **Rate limit fail-open:** `backend/app/core/rate_limit.py`; atomically increment counters and define Redis outage behavior; depends on Redis policy; risk auth availability; test outage/concurrency.
- **Sync transport and sender trust:** `backend/app/api/v1/endpoints/sync.py`, `backend/app/services/sync_service.py`; require HTTPS, registered sender-school binding, body-bound signatures only; depends on server identity model; test replay/tampering/IDOR.

## Phase 2 — Data Integrity
- **Complete inbound sync:** `sync_service.py`, sync models; add validated per-table transactional apply handlers; depends on conflict policy; test create/update/delete/replay.
- **Schema drift gates:** `backend/alembic/`, models; add upgrade and model/schema checks; depends on supported release matrix; test fresh and upgrade databases.

## Phase 3 — Multi-Tenant Isolation
- **Scope sync administration:** `endpoints/sync.py`; filter queue/stats/retry/purge by authenticated school; depends on platform-scope definition; test School A/B negative cases.
- **Validate referenced finance entities:** `finance_service.py`; validate student/year/account references with same school; test cross-tenant IDs.

## Phase 4 — Architecture
- **Separate worker lifecycle:** `main.py`, `workers/`, deployment compose; move scheduler/sync to a dedicated worker; depends on durable leases; test restart/duplicate workers.
- **Tenant-aware repository boundary:** core/service modules; require explicit scope or context; risk broad refactor; test all modules incrementally.

## Phase 5 — Backend
- **Transaction ownership:** service modules; stop hidden commits inside composable use cases; depends on endpoint transaction policy; test rollback.
- **Contract/error consistency:** schemas/endpoints; standardize response and exception contracts; test 4xx/5xx behavior.

## Phase 6 — Frontend
- **Repair type errors:** dashboard pages/widgets; supply props/imports/defined data; depends on current API shapes; run type-check.
- **Fix API drift:** `frontend/src/services/api.ts`, hooks; align payroll/wallet paths or backend contract; add request tests and E2E flows.

## Phase 7 — Organization & Permissions
- **Scoped dynamic roles:** role/permission models, endpoints, frontend capability config; model campus/department/position scope; depends on organization decision; test role lifecycle and cross-scope denial.
- **Capability-driven dashboards:** `frontend/src/config/roles.ts`, dashboard registry; consume versioned capabilities; test fallback/default widgets.

## Phase 8 — Finance
- **Database idempotency:** payment model/migration/service; add unique school/key constraint and replay handling; test concurrent payment.
- **Accounting controls:** finance endpoints/services; maker-checker refunds/payroll/unlock and reconciliation; test permissions and reversals.

## Phase 9 — Licensing
- **Lifecycle hardening:** license services/authority/crypto; signed claims, key rotation, strict binding, cache invalidation; depends on deployment key management; test expiration/offline/revocation.

## Phase 10 — Offline/Sync
- **Conflict and retry policy:** sync models/services; leases, dead-letter queue, deterministic conflict resolution; depends on Phase 1/2; test outages and duplicate delivery.

## Phase 11 — Performance
- **Profile hot paths:** finance/reports/dashboard/list services; add query plans, pagination, eager loading, indexes; depends on representative fixtures; run load/EXPLAIN tests.

## Phase 12 — Testing
- **Maintain green CI:** backend heartbeat tests, frontend Vitest/type-check now pass; require these checks as blocking CI gates.
- **Security regression matrix:** backend tests and Playwright; cover tenant IDOR, auth, uploads, webhooks, sync, finance; test both HTTP and service layers.

## Phase 13 — Cleanup
- **Documentation baseline:** `docs/ai-review/` plus historical audits; mark status/date and link source evidence.
- **Static quality sweep:** backend/frontend; Ruff, mypy, ESLint, import/dead-code checks; do not delete code without reference tracing.
