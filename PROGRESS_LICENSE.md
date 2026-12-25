# License Activation Investigation

## 2026-12-13 — Initial state

- Worktree is on `feature/e2e-license-verification` and is substantially dirty before this investigation, including existing edits in the school backend license endpoints/tests, Control Center backend/frontend, deploy files, and docs. These changes are pre-existing and will be preserved; no broad resets or cleanup will be used.
- A prior `PROGRESS_LICENSE.md` was not present at the repository root.
- The repository graph file exists, but the `graphify` executable is not available in this shell (`graphify : The term 'graphify' is not recognized...`); proceed by reading source and tests.
- Compose files for distinct org/school stacks are present (`deploy/docker-compose.org.yml`, `deploy/docker-compose.vps.yml`). The org compose requires externally supplied secrets and per-host networking values; do not print their values.
- Baseline commands are being run before implementation changes: full school backend pytest suite, Control Center/license-server tests, and frontend TypeScript typecheck. Results will be recorded below.

## Baseline (before investigation fixes)

- School ERP backend: `python -m pytest -q tests` from `backend/` — **1013 passed** in 306.78s.
- Control Center backend: `python -m pytest -q tests` from `control-center/backend/` — **127 passed** in 141.90s.
- License server: `python -m pytest -q tests` from `license-server/` — **39 passed** in 78.66s.
- Frontend: `npm run type-check` from `frontend/` — **passed**.
- These are baseline results for the already-dirty worktree, before any changes made by this investigation. Existing unrelated edits remain untouched.

## Diagnostic attempts

### a. Reachability and startup

- The running School ERP container `deploy-backend-1` is `zenova/backend:latest`, reports `APP_MODE=school`, and has `ZENOVA_LICENSE_SERVER=https://superadmin.free.nf`. From inside that container, `curl` to `$ZENOVA_LICENSE_SERVER/api/v1/license/ping` returned **curl exit 6: `Could not resolve host: superadmin.free.nf`** (HTTP `000`). This is the first confirmed activation blocker: its configured authority is not resolvable from the school container.
- The Control Center backend is separately running and healthy on host port 8001. Its configured license-server URL is `http://host.docker.internal:8002`; the license server is running on host port 8002. Host-side probes confirmed `GET /api/v1/health/live` → **200** on the Control Center and `GET /api/v1/license/ping` → **200** on the license server. The license server OpenAPI confirms `/api/v1/license/school-verify` and `/api/v1/license/generate` exist.
- A transient school container (`lick-backend-1`) was visible during initial inspection with `LICENSE_SERVER_URL=http://host.docker.internal:8002`; it disappeared before the reachability probe (`container ... is not running` / `No such container`). At inspection time its `SYNC_SECRET` matched the active license server's `HEARTBEAT_SECRET`; that ephemeral stack is not used as proof.
- The active `deploy-backend-1` has no `SYNC_SECRET`. Its startup warning is: `SYNC_SECRET is not set — the licence-authority control channel will refuse heartbeats (503) and sync/heartbeat traffic is unsigned. Set SYNC_SECRET to the same value on both peers to enable remote control.` This also prevents authenticated heartbeat/control-channel operation.
- The active school database is at Alembic revision **`c7f2a9e4b1d6 (head)`**. Control Center and standalone license-server do not ship Alembic configuration; they initialize their schemas through their application/database startup.
- An early container probe was malformed by PowerShell quoting and returned a Python `SyntaxError`; it did not test connectivity. A later corrected curl probe produced the DNS failure above. One query for installer status emitted no filtered status fields and is not treated as evidence.

### b–j. Remaining checks

Pending real-license reproduction.

## End-to-end verification

Pending.

## Remaining risks / follow-up

Pending.
