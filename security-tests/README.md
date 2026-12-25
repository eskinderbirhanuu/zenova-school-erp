# ZENOVA Antigravity — Security Tests

**Lane:** Antigravity (read-only auditor)
**Purpose:** Repeatable regression tests for the Antigravity security audit.
All tests run against the local antigrav stack only. No production or shared stacks
are touched.

## Prerequisites

- Local stack running:
  - PostgreSQL: `localhost:55433` (zenova_antigrav / zenova_antigrav / CHANGE_ME_*)
  - Redis: `localhost:56380` (requirepass CHANGE_ME_*)
  - Backend: `uvicorn app.main:app --host 127.0.0.1 --port 8200` from `backend/`
- Python 3.11+ with: `fastapi`, `httpx`, `sqlalchemy`, `psycopg2-binary`, `pydantic-settings`
- Environment variable `DATABASE_URL` pointing to the antigrav database

## Stack startup (one-time)

```bash
# From repo root
docker compose -f security-tests/docker-compose.antigrav.yml -p zv_antigrav up -d

# Wait for health, then start backend
cd backend
$env:DATABASE_URL="postgresql://zenova_antigrav:<pass>@localhost:55433/zenova_antigrav"
$env:REDIS_URL="redis://:<pass>@localhost:56380/0"
$env:SECRET_KEY="<32+ char secret>"
python -m uvicorn app.main:app --host 127.0.0.1 --port 8200
```

## Running the role x endpoint matrix

```bash
cd backend
python security-tests/role_endpoint_matrix.py
```

Outputs:
- `security-tests/role_endpoint_matrix_results.csv` — one row per (role, endpoint)
- Console summary of ALLOWED / DENIED / NOT_FOUND / VALIDATION / SERVER_ERROR counts

## Re-running after fixes

1. Restart the backend (to pick up code changes)
2. Re-run `python security-tests/role_endpoint_matrix.py`
3. Compare the CSV against the baseline — previously denied-but-should-be-allowed
   endpoints should now return 2xx; previously allowed-but-should-be-denied should
   return 401/403; cross-tenant checks should return 403/404

## Test rules (hard)

1. Test only the local antigrav stack (`zv_antigrav` Compose project, ports 55433/56380/8200).
   Never test the Ubuntu Control Center, other tools' stacks, or any production system.
2. No destructive or denial-of-service tests. Brute-force/rate-limit tests use a handful
   of attempts only.
3. No application code changes. Tests are read-only against the running server.
4. No weaponized exploits. Minimal proof of concept (request/response) only.
5. Secrets found during testing: record path + line range + type + "ROTATE" in
   `docs/ai-notes/antigravity/ROTATE_SECRETS.md`. Never print or copy secret values.

## Adding new tests

- Add entries to `ENDPOINTS` list in `role_endpoint_matrix.py` for new routes.
- Add new test files under `security-tests/` for specific vulnerability classes
  (SQL injection, XSS, path traversal, etc.).
- Each test file must be self-documenting and runnable with a single `python` command.
