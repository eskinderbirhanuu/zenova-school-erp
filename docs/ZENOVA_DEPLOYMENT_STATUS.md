# ZENOVA Deployment Status

**Date:** 2026-10-03 · **Scope:** Control Center, License Server, Demo School ERP — local + Docker deployment readiness · **Status legend:** PASS / FAIL / FIXED AND VERIFIED / PARTIALLY VERIFIED / BLOCKED / UNVERIFIED / NOT APPLICABLE

## Overall verdict: PARTIALLY VERIFIED (code + local deployment verified; Docker stack blocked by daemon being down)

## Deployment topology

```
┌─────────────────────────────┐     ┌──────────────────────────┐
│ Control Center              │     │ License Server           │
│ FE :3001 (Next.js 14)       │────►│ :8002 (FastAPI)          │
│ BE :8001 (FastAPI)          │     │ DB: data/zenova_cloud.db │
│ DB :5433 zenova_control     │     │ (Postgres in compose)    │
└──────────────┬──────────────┘     └──────────────────────────┘
               │ validate/generate/suspend/revoke/renew
               ▼
┌─────────────────────────────────────────────────────────────┐
│ School ERP (org/school mode via ZENOVA_APP_MODE)            │
│ :8000 (FastAPI) · DB zenova_e2e · demo school ETA-DEMO      │
└─────────────────────────────────────────────────────────────┘
```

## Component status

| Component | Build/Tests | Local run | Status |
|---|---|---|---|
| CC backend (8001) | 59 tests passed | verified live (uvicorn) | FIXED AND VERIFIED |
| CC frontend (3001) | tsc exit 0; build exit 0 (9 routes) | live `next dev` walkthrough (all routes screenshotted, console clean) | FIXED AND VERIFIED |
| License Server (8002) | 20 tests passed | verified live (uvicorn) | PASS |
| School ERP demo data | seeder + idempotency verified | seeded (ETA-DEMO, 24 students, invoices, attendance, POs…) | FIXED AND VERIFIED |
| CC database | role + DB + schema provisioned locally (`zenova_cc`@5433) | live | FIXED AND VERIFIED |
| Schema migrations (School ERP) | 4 pending migrations applied (`ffb62ad6668e` → `d0a1b2c3d4e5`) | live | FIXED AND VERIFIED |
| Docker-compose stack | compose file present (`db`, backend, LICENSE_SERVER_URL `host.docker.internal:8002`) | **Docker daemon not running** | BLOCKED |

## Configuration (verified)

| Setting | Source | Value | Status |
|---|---|---|---|
| `ZENOVA_APP_MODE` | `control-center/.env` | `org` | PASS |
| CC ports | `control-center/.env` | API 8001, UI 3001, DB 5433 | PASS |
| CC DB creds | `control-center/.env` + config default | `zenova_cc`/`zenova_cc` (now matching the provisioned local DB) | FIXED AND VERIFIED |
| `LICENSE_SERVER_URL` | `control-center/.env` | `http://host.docker.internal:8002` (Docker); local override `http://localhost:8002` used for live verification | PASS |
| CC secret key | `control-center/.env` | canonical `SECRET_KEY=zenova-control-center-secret-key-32-chars-minimum!!` **added** (≥32 chars); `CC_SECRET_KEY` kept as the Docker-compose-friendly alias | FIXED AND VERIFIED |
| CC admin | `control-center/.env` | canonical `SUPER_ADMIN_EMAIL=admin@zenova.app`, `SUPER_ADMIN_PASSWORD=ChangeMe123!` **added** so bare local uvicorn runs authenticate; `CC_ADMIN_*` kept for docker-compose | FIXED AND VERIFIED |
| LS admin | `license-server/.env` | `SUPER_ADMIN_EMAIL=super@zenova.app`, `SUPER_ADMIN_PASSWORD=ChangeMe123!` | FIXED AND VERIFIED |
| LS DB | `license-server/.env` | `sqlite:///./data/zenova_cloud.db` (`data/` dir created this session) | FIXED AND VERIFIED |
| Master setup key | `control-center/.env` | `MASTER_SETUP_KEY=…` (48 chars) | NOT APPLICABLE (used by School ERP master setup) |

## Local-run gotcha (verified)

The CC backend loads config via `SettingsConfigDict(env_file=".env")`, which pydantic-settings resolves **relative to the process working directory**. Starting uvicorn from `control-center/backend` therefore misses `control-center/.env` and silently falls back to defaults (`admin@zenova.app` / `change-me`) — a valid-looking server that rejects `.env` credentials. Always start it from `control-center/` with `PYTHONPATH=backend` so both the `.env` and the `app` package resolve:

```bash
cd control-center && LICENSE_SERVER_URL=http://localhost:8002 PYTHONPATH=backend ../.venv312/Scripts/python.exe -m uvicorn app.main:app --port 8001
```

(Earlier this session the backend was started one directory deeper, which is why login briefly returned `Invalid credentials` against an otherwise-healthy server.)

## Production readiness guards (verified in code)

- CC: fail-fast on weak/short `SECRET_KEY` and short `SUPER_ADMIN_PASSWORD` in production; optional bcrypt `SUPER_ADMIN_PASSWORD_HASH`.
- LS: fail-fast on `dev-` prefixed passwords in production.
- Both documented in ZENOVA_CONTROL_CENTER_AUDIT.md / ZENOVA_LICENSE_SERVER_AUDIT.md.

## Next steps for full Docker deployment

1. Start Docker Desktop, then `docker compose up -d` (compose provisions Postgres `zenova_db` and wires `LICENSE_SERVER_URL=http://host.docker.internal:8002`).
2. `control-center/.env` now carries **both** name families — canonical `SECRET_KEY`/`SUPER_ADMIN_EMAIL`/`SUPER_ADMIN_PASSWORD` (read by the pydantic fields) and `CC_SECRET_KEY`/`CC_ADMIN_*` (mapped by docker-compose). For a plain container without compose, set the canonical `SECRET_KEY` (≥32 chars) and `SUPER_ADMIN_EMAIL`/`SUPER_ADMIN_PASSWORD` (≥12 chars).
3. Re-run the smoke: `POST /api/v1/auth/login` on both services + `GET /api/v1/health/services` → all ok.

## Verification commands

```bash
cd control-center/backend && ../../.venv312/Scripts/python.exe -m pytest tests/ -q   # 59 passed
cd license-server && ../.venv312/Scripts/python.exe -m pytest tests/ -q              # 20 passed
cd control-center/frontend && npx tsc --noEmit                                       # exit 0
cd control-center/frontend && npm run build                                          # exit 0, 9 routes
```

## Docker-compose smoke (2026-10-04)

Docker daemon 29.5.3; all 7 containers **Up (healthy)**: `backend-api-1` (:8000), `backend-redis-1`, `backend-db-1` (:5432), `control-center-frontend-1` (:3001), `control-center-backend-1` (:8001), `control-center-db-1` (:5433), `zenova-license-server` (:8002).

Endpoint checks: LS `:8002/` → 200 · CC backend `:8001/docs` → 200 · CC frontend `:3001/` → 200 (login at root; `/login` 404 is expected) · ERP backend `:8000/docs` → 200 · ERP frontend dev `:54148/login` → 200 (dev server, not dockerized).

Functional login smoke: CC `POST :8001/api/v1/auth/login` → 200 · ERP `POST :8000/api/v1/auth/login` → 200. **Status: PASS**.

Note: the ERP backend stack (api/db/redis) does not auto-start with the daemon in this environment — `cd backend && docker compose up -d` restores it; the CC stack + license server auto-start and self-report healthy.
