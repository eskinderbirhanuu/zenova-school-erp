# AI changelog — coordination between tools

Append one entry for each logical change. Include date/time (UTC), tool, branch,
files, what and why, how tested, and anything another tool must not undo.

## 2026-12-18 — Freebuff — feature/two-machine-license-test

### Two-machine licence test docs and local env
- Files: `.env.local-test.example`, `.gitignore` (ignore `.env.local-test`),
  `PROGRESS.md`, `docs/LICENSE_ARCHITECTURE_DECISION.md`, `docs/LICENSE_FLOW.md`,
  `docs/TWO_MACHINE_TEST_PLAN.md`, `docs/AI_CHANGELOG.md`.
- Why: Phase A deliverables and a resumable state file for the two-machine test.
- Tested: `git check-ignore -v .env.local-test` OK; docs read against code.
- Do not undo: `.env.local-test` is local only — never commit it. Authority
  decision: Control Center is the customer-facing authority; `license-server/` is
  internal. No files deleted.

### Control Center heartbeat message bug
- Files: `control-center/backend/app/api/v1/endpoints/partners.py`,
  `control-center/backend/tests/test_public_school_heartbeat.py`.
- What: suspend message used the `fastapi.status` module instead of the licence state.
- Tested: `pytest tests/test_public_school_heartbeat.py` → 15 passed.
- Do not undo: keep `f"License {licence_state} ..."`.

### Fresh-clone build and image hygiene
- Files: `control-center/frontend/Dockerfile`, `control-center/backend/.dockerignore`,
  `license-server/.dockerignore`, `docs/LICENSE_FIXES.md`.
- What: create empty `public/` before build; keep `.env`, local DBs and tests out of
  images. Rebuilt `zenova/backend:1.0.0` so `/app/keys` (private key) is absent.
- Tested: Docker builds on Machine U; `docker run zenova/backend:1.0.0 ls /app/keys`
  → absent; `has_c_extension()` True in Linux container.

### Windows coreval builder
- Files: `backend/scripts/build-coreval.py`, `docs/LICENSE_FIXES.md`.
- What: Windows fallback for `LIBDIR` (`<base_prefix>/libs`); rebuilt local
  `coreval.pyd` against Python 3.12 (previously linked `python314.dll`).
- Tested: `has_c_extension()` True in `.venv312` on Windows.
- Note: `coreval.pyd` is local/untracked; another tool rebuilding it on Windows must
  use `.venv312` Python.

## 2026-12-19 — Freebuff — feature/two-machine-license-test

### Two-machine licence run: runtime fixes and report
- Files: `backend/app/services/heartbeat_service.py`, `backend/app/models/server.py`,
  `backend/app/services/license_crypto.py`,
  `backend/app/services/license_authority_client.py`,
  `backend/app/api/v1/endpoints/parents.py`, `school-erp/install.sh`,
  `backend/tests/test_heartbeat_service_control_center.py`,
  `backend/tests/test_cloud_verify_school_code.py`,
  `backend/tests/test_id_card_license_gate.py`,
  `backend/tests/test_license_authority_client.py`,
  `docs/LICENSE_FIXES.md` (#17–#22), `docs/TWO_MACHINE_TEST_REPORT.md`,
  `docs/SECURITY_FINDINGS.md`, `PROGRESS.md`.
- What: ping fallback to CC `/api/v1/health/live` (#17); runtime verify sends
  school code (#18); heartbeat reads real columns and falls back to the CC public
  heartbeat on 404 (#19); installer accepts `COMPOSE_PROJECT_NAME` override (#20);
  parent ID card honours `restrict_id_card` (#21); `last_heartbeat_error` mapped
  (#22).
- Tested: targeted backend and CC tests (see `docs/TWO_MACHINE_TEST_REPORT.md`);
  live checks on W for both schools (activation, heartbeat, suspend/resume, offline
  grace, second school, resolve).
- Do not undo: licence gates stay fail-closed; do not remove the CC public
  heartbeat fallback; do not hard-code `COMPOSE_PROJECT_NAME`.
- Known: U reboot BLOCKED (no admin access); W containers use `docker cp` patches
  until `zenova/backend` is rebuilt with these fixes; no secrets in docs.
