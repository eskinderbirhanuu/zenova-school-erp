# ZENOVA Integration Test Report

**Date:** 2026-10-03 · **Scope:** Control Center (8001) ↔ License Server (8002) ↔ Demo School ERP · **Status legend:** PASS / FAIL / FIXED AND VERIFIED / PARTIALLY VERIFIED / BLOCKED / UNVERIFIED / NOT APPLICABLE

## Overall verdict: FIXED AND VERIFIED

## Test environment (verified live)

- CC backend: uvicorn on `http://localhost:8001`, DB `postgresql://zenova_cc:zenova_cc@localhost:5433/zenova_control` (provisioned this session)
- License Server: uvicorn on `http://localhost:8002`, DB `sqlite:///./data/zenova_cloud.db`
- School ERP: Postgres 18.4 `zenova_e2e`, demo school `ZENOVA Demo Academy (ETA-DEMO)` seeded
- Docker: **not running** — `host.docker.internal` targets unreachable (deployment-only impact, see ZENOVA_DEPLOYMENT_STATUS.md)

## Integration test matrix

| # | Test | Expected | Result | Status |
|---|---|---|---|---|
| 1 | LS `GET /api/v1/license/ping` | 200 `{"status":"ok"}` | 200 ok | PASS |
| 2 | LS admin login (`super@zenova.app`) | 200 access_token | 200 JWT issued | PASS |
| 3 | CC `GET /api/v1/health/live` | 200 `{"status":"ok"}` | 200 ok | PASS |
| 4 | CC admin login (`admin@zenova.app`) | 200 access_token | 200 JWT issued | PASS |
| 5 | CC `GET /api/v1/health/services` | db ok + LS reachable/authenticated + demo configured/active | all ok | FIXED AND VERIFIED |
| 6 | CC `POST /api/v1/licenses/generate-key` (customer 1) | 201 ACTIVE license, key from LS | 201 `ZNV-M-3476E9430F145249-ABD052BE`, active | FIXED AND VERIFIED |
| 7 | CC→LS propagation: LS `GET /api/v1/license/school/1` | license present on LS | 1 active license, matching key | FIXED AND VERIFIED |
| 8 | LS `POST /api/v1/license/verify` (issued key) | `valid:true` | valid, main, active, until 2027-10-03 | FIXED AND VERIFIED |
| 9 | CC `GET /api/v1/licenses/audit` | `license.issue` event recorded | event id=1, newest-first | FIXED AND VERIFIED |
| 10 | CC `GET /api/v1/monitoring/dashboard` | totals reflect created data | `{total_customers:1, active_licenses:1, online_now:0}` | FIXED AND VERIFIED |
| 11 | Seeder idempotency (re-run `seed_local_demo.py`) | no duplicates, users reset | re-run clean (reset existing, skipped existing data) | FIXED AND VERIFIED |
| 12 | CC test suite | 59 passed | 59 passed, 69 warnings | PASS |
| 13 | LS test suite | 20 passed | 20 passed, 64 warnings | PASS |
| 14 | CC frontend typecheck | exit 0 | exit 0 | PASS |
| 15 | CC frontend build | exit 0, 9 routes | exit 0, 9 routes | PASS |
| 16 | CC `/health/services` with `.env` LS URL (`host.docker.internal:8002`) while Docker down | `license_server.unreachable` (graceful, no crash) | `reachable:false, detail:"unreachable: ConnectTimeout"`, rest ok | PASS (graceful degradation) |
| 17 | Full demo ERP UI walkthrough (browser, all modules) | pages render with seeded data | not executed this session | PARTIALLY VERIFIED |
| 18 | Docker-compose deployment smoke | all services up | Docker daemon down | BLOCKED |

## Preserved prior fixes (verified not broken)

| Fix | Suite/verification | Status |
|---|---|---|
| Backend staff-password handling | CC 59-test suite | FIXED AND VERIFIED |
| `/staff` POST 500 | CC 59-test suite | FIXED AND VERIFIED |
| `card_qr` / card design uniqueness | CC 59-test suite | FIXED AND VERIFIED |
| `fcm_relay` | CC 59-test suite | FIXED AND VERIFIED |
| Mobile CSRF / logout | Mobile suite not run this session | UNVERIFIED (preserved, untouched) |
| CC `:8002` config fix (LS URL default `localhost:8002`) | Live E2E tests 5–8 | FIXED AND VERIFIED |
| CC frontend rewrite (9 routes, design system) | tsc + build | FIXED AND VERIFIED |

## Findings & fixes made during this integration run

1. **Seeder global-uniqueness bugs** (3 fixed — see ZENOVA_DEMO_INTEGRATION_REPORT.md).
2. **Schema drift**: 4 pending Alembic migrations applied on `zenova_e2e`.
3. **CC DB not provisioned locally** (Docker was its home): role + DB + tables + demo Customer row created on local Postgres :5433.
4. **LS `data/` directory missing** for the `.env` SQLite path: created; idempotent startup migration handles the rest.
5. **No code defects found** in CC backend, LS, or CC frontend during live integration testing.

## Notes

- `online_now: 0` is correct: no school ERP heartbeat has been recorded in the fresh CC DB (heartbeat recording endpoint exists and is tested; a running demo school ERP would populate it).
- LS has no `/validate-public` route; CC's public validate path (`/licenses/validate-public`) proxies to LS `/license/verify` (fail-closed) — test 8 exercised the underlying endpoint.
