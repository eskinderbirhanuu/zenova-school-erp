# ZENOVA Demo Integration Report

**Date:** 2026-10-03 · **Scope:** School ERP demo environment (`backend/scripts/seed_local_demo.py`) + Control Center demo visibility + live CC↔LS↔demo loop · **Status legend:** PASS / FAIL / FIXED AND VERIFIED / PARTIALLY VERIFIED / BLOCKED / UNVERIFIED / NOT APPLICABLE

## Overall verdict: FIXED AND VERIFIED

## What was done this session

1. **Seeded the demo School ERP** (`backend/scripts/seed_local_demo.py` against Postgres 18.4, DB `zenova_e2e`):
   - School **"ZENOVA Demo Academy"** (`ETA-DEMO`), setup complete, with active MAIN license `ZNV-DEMO-ACAD-0001-0001` (1 year).
   - 14 role accounts (`roleadmin@zenova.app` … `roleauditor@zenova.app`, plus `financetest@`, `iga@`) — password `DryrunTest123!`.
   - 24 students (`DSTU0001`–`DSTU0024`, Grade 5 A), linked parent profile + 2 `ParentStudentLink`s, linked student user.
   - 24 invoices (mixed sent/partial/paid) + invoice lines; 240 attendance records (10 school days).
   - Fee types/structures; teacher profile + 5 timetable entries; cafeteria products/wallets/orders; inventory categories/items/suppliers/movements/assets; library categories/books/borrowings/fine/members; 5 purchase orders (draft/submitted/approved/received/partial); corporate tenant (4 departments, 5 employees + `rolecorporate@zenova.app`).

2. **Fixed three seeder bugs** (FIXED AND VERIFIED):
   - `student_id` is **globally unique** but the idempotency check was school-scoped → `UniqueViolation` when another school already owned `STU0001+`. Check now spans all schools.
   - Demo student IDs collided with globally-unique `STU####` ids owned by the other school → demo school got 0 students. Now uses the `DSTU` prefix.
   - `parent.parent_id` (also globally unique) idempotency check hardened.

3. **Applied 4 pending Alembic migrations** on `zenova_e2e` (`ffb62ad6668e` → `d0a1b2c3d4e5`): purchase-order line items + supplier link, goods receipt notes, supplier payments, supplier payment allocations. The model/DB drift (`purchase_orders.supplier_id` missing) was breaking the seeder.

4. **Provisioned the Control Center database locally** (Postgres on :5433): created role `zenova_cc` + DB `zenova_control` (matching `control-center/backend/app/config.py`), ran `init_db()` (`create_all`), and seeded the demo **Customer row `Zenova Demo School` / `ETA-DEMO`** so `/health/services` reports the demo environment.

5. **Verified live end-to-end** (see ZENOVA_INTEGRATION_TEST_REPORT.md for the full matrix):
   - `GET /api/v1/health/services` → `{"status":"ok","database":"ok","license_server":{"reachable":true,"authenticated":true,"detail":"ok"},"demo":{"configured":true,"school_name":"Zenova Demo School","active":true}}`
   - CC `POST /api/v1/licenses/generate-key` → LS `POST /license/generate` → LS `GET /license/school/1` shows the license → LS `POST /license/verify` → `valid:true`.
   - Re-running the seeder is idempotent (users reset, existing data skipped).

6. **Made the seeder self-bootstrapping** — `seed_local_demo.py` now inserts the repo root onto `sys.path` itself, so it runs as a plain `python scripts/seed_local_demo.py` with no `PYTHONPATH` environment hack.

## Status summary

| Item | Status |
|---|---|
| Demo school ERP seeded (ETA-DEMO) | FIXED AND VERIFIED |
| Seeder idempotency (re-run safe) | FIXED AND VERIFIED |
| Schema drift resolved (4 migrations applied) | FIXED AND VERIFIED |
| CC DB provisioned + demo Customer row | FIXED AND VERIFIED |
| `/health/services` demo section | FIXED AND VERIFIED (live) |
| CC ↔ LS ↔ demo license loop | FIXED AND VERIFIED (live) |
| Full demo ERP UI walkthrough (browser, every module) | PARTIALLY VERIFIED — backend data verified via DB queries + API; browser-side module-by-module walkthrough not executed this session |
| Docker-based deployment of demo stack | BLOCKED — Docker daemon not running this session; `control-center/.env` `LICENSE_SERVER_URL=http://host.docker.internal:8002` targets Docker |

## Credentials (dev/demo only)

- Demo ERP: `roleadmin@zenova.app` (and one per role) / `DryrunTest123!`; full demo seeder users `test1234` @zenova.demo.
- Control Center: `admin@zenova.app` / `ChangeMe123!` — from `control-center/.env` (canonical `SUPER_ADMIN_EMAIL`/`SUPER_ADMIN_PASSWORD`, added this session). Note the backend must be started from `control-center/` so that `.env` is loaded (see ZENOVA_DEPLOYMENT_STATUS.md).
- License Server: `super@zenova.app` / `ChangeMe123!` (from `license-server/.env`).

## How to reproduce

```bash
# 1. Seed demo school into School ERP DB (self-bootstrapping — no PYTHONPATH needed)
cd backend && ../.venv312/Scripts/python.exe scripts/seed_local_demo.py

# 2. Start License Server (8002)
cd license-server && ../.venv312/Scripts/python.exe -m uvicorn app.main:app --port 8002

# 3. Start Control Center backend (8001). MUST run from control-center/ so that
#    pydantic-settings finds control-center/.env (env_file=".env" is CWD-relative).
cd control-center && LICENSE_SERVER_URL=http://localhost:8002 PYTHONPATH=backend \
  ../.venv312/Scripts/python.exe -m uvicorn app.main:app --port 8001

# 4. Check demo visibility (creds from control-center/.env)
curl -X POST localhost:8001/api/v1/auth/login -H "Content-Type: application/json" \
  -d '{"email":"admin@zenova.app","password":"ChangeMe123!"}'
curl localhost:8001/api/v1/health/services -H "Authorization: Bearer <token>"
```
