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

## 2026-12-19 — Freebuff — feature/two-machine-license-test (clean images + CC MFA + LAN hardening)

### Clean images and U LAN-only redeploy
- Files: `tmp/Dockerfile.backend.overlay`, `tmp/Dockerfile.cc-backend.overlay`,
  `tmp/Dockerfile.cc-frontend.overlay`, `tmp/u_overlay_build.sh`, `tmp/u_deploy_clean.sh`,
  `tmp/u_ufw.sh`, `tmp/u_ufw_fix.sh`, `docs/TWO_MACHINE_TEST_REPORT.md`,
  `docs/E2E_TEST_RUNBOOK.md`, `PROGRESS.md`.
- What: Built clean overlay images on U for license server, CC backend, CC frontend;
  redeployed U stack with license server internal and CC bound to 10.152.48.6:8001/3001;
  applied ufw + DOCKER-USER rules to allow only 10.152.48.0/24.
- Tested: `docker ps` shows clean images and expected ports; internal license ping OK.
- Do not undo: keep license server port unpublished and firewall rules in place.

### CC seats/plan propagation and verify fields
- Files: `control-center/backend/app/api/v1/endpoints/licenses.py`,
  `control-center/backend/app/services/license_server_service.py`,
  `control-center/backend/app/schemas/license.py`,
  `control-center/backend/tests/test_license_patch_and_verify_fields.py`,
  `control-center/backend/tests/test_integration_license_server.py`.
- What: PATCH /licenses/{id} propagates seats/plan to license server and audit;
  verify response includes school_name/school_code.
- Tested: targeted CC tests + integration workflow D passed.
- Do not undo: keep propagation + audit failure reporting.

### CC TOTP MFA (minimal)
- Files: `control-center/backend/app/services/totp.py`, `control-center/backend/app/config.py`,
  `control-center/backend/app/schemas/auth.py`, `control-center/backend/app/api/v1/endpoints/auth.py`,
  `control-center/frontend/src/app/hooks/useAuth.ts`, `control-center/frontend/src/app/components/LoginScreen.tsx`,
  `control-center/backend/tests/test_totp_mfa.py`, `docs/CONTROL_CENTER_MFA.md`.
- What: production requires base32 TOTP secret; login requires totp_code; replay guard in memory.
- Tested: targeted CC tests (139 passed + production settings tests).
- Do not undo: fail-closed guard stays; do not bypass MFA.

### install.sh HTTPS port message
- Files: `school-erp/install.sh`.
- What: final message uses HTTPS_PORT.
- Tested: `bash -n` OK; live check prints port 8444.
- Do not undo: keep HTTPS_PORT suffix.

### Password removal and docs
- Files: `docs/TWO_MACHINE_TEST_REPORT.md`, `docs/SECURITY_FINDINGS.md`, `AGENTS.md`.
- What: removed password values from tracked docs; kept ROTATE entries.
- Tested: grep for password values in docs; no tracked password strings remain.
- Do not undo: keep only ROTATE references.
