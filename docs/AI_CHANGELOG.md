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

## 2026-12-20 — Freebuff — feature/two-machine-license-test (Round 2 Part 1: CC first login + MFA)

### Control Center first-login flow (CLI bootstrap + forced password change + MFA)
- Files: `control-center/backend/app/models/staff.py` (new), `app/models/__init__.py`,
  `app/services/secret_box.py` (new), `app/services/admin_auth.py` (new), `app/cli.py` (new),
  `app/api/v1/endpoints/auth.py`, `app/schemas/auth.py`, `app/config.py`, `app/main.py`,
  `requirements.txt` (`segno>=1.6,<2`), `tests/conftest.py`, `tests/test_admin_bootstrap_mfa.py` (new),
  `control-center/frontend/src/app/hooks/useAuth.ts`, `components/LoginScreen.tsx`,
  `docs/CONTROL_CENTER_FIRST_LOGIN.md` (new), `docs/CONTROL_CENTER_MFA.md`, `docs/ui/cc-login/*.png` (new).
- What: DB-backed super admin account (`staff_users`) created by `python -m app.cli create-admin`
  (random one-time password, printed once + written to owner-only file `FIRST_LOGIN.txt`, refuses a
  second super admin). Login returns limited tokens for the first-login steps: forced password change →
  MFA enrollment (TOTP secret encrypted with a `SECRET_KEY`-derived Fernet key; QR SVG + manual key) →
  10 one-time recovery codes (bcrypt hashes, shown once). Login requires TOTP or a recovery code;
  per-account lockout (5 failures → 15 min) plus the existing per-IP rate limit; audit rows for
  password change, MFA setup/enroll, login method and lockout (no secrets). Break-glass CLI:
  `reset-admin-password` (keeps MFA; next login = change password + MFA verify) and `reset-mfa`.
  Legacy env-admin path (SUPER_ADMIN_EMAIL/PASSWORD + shared TOTP secret) still works while the DB
  has no super admin, so existing tests and pre-bootstrap deploys keep working.
- Tested: Control Center backend suite **158 passed** (15 new in `test_admin_bootstrap_mfa.py`);
  `tsc --noEmit` clean; `next build` OK; live on U (images `control-center-backend:clean-20261220`,
  `control-center-frontend:clean-20261220`): Playwright proof **10/10** (screenshots `docs/ui/cc-login/`).
- Deployed on U: admin `admin@zenova.app`; one-time password file `~/zenova-deploy/FIRST_LOGIN.txt`
  (symlink to `first-login/FIRST_LOGIN.txt`, owner john, mode 600); DB admin created, `must_change_password=true`,
  MFA off at hand-off (final CLI reset after the proof).
- Do not undo: keep setup tokens (`password_change`, `mfa_setup`, `mfa_verify`) rejected by
  `verify_token`; keep recovery codes hashed and single-use; keep the CLI refusal of a second super admin;
  never log or doc passwords/codes/secrets. `segno` is required for the QR code (backend image).

### Friendly names, Caddy front door, LAN DNS, authority URL failover
- Files: `deploy/names.env` (new), `deploy/caddy/Caddyfile.control-center` (new),
  `deploy/control-center/docker-compose.yml` (new canonical U stack), `deploy/dnsmasq/zenova.conf.tmpl`,
  `deploy/scripts/render-dnsmasq.sh`, `deploy/systemd/zenova.service`, `deploy/certs/zenova-local-root.crt`
  (public root CA only), `scripts/names/add-hosts-windows.ps1`, `scripts/names/add-hosts-linux.sh`,
  `scripts/zenova-status.sh`, `backend/app/config.py` (`authority_url_list`),
  `backend/app/services/license_authority_client.py` (ordered failover),
  `backend/tests/test_authority_urls_failover.py` (new), `school-erp/install.sh`,
  `school-erp/nginx.conf.tmpl` (replaces `nginx.conf`), `school-erp/docker-compose.yml`, `school-erp/.env.example`,
  `release/package-release.sh`, `docs/DOMAIN_AND_ACCESS.md` (new).
- What: names `www.control.zenova.test` (+ alias) and `www.highschool1.zenova.test` (+ alias) from one env file.
  U: Caddy (HTTPS, local-CA cert, `/api/*` -> cc-backend, `/` -> cc-frontend, alias->www redirect, HTTP->HTTPS),
  LAN dnsmasq container bound to U's LAN IP:53 (4 names + upstream forward), CC direct ports bound to 127.0.0.1,
  licence server still internal, CC frontend rebuilt with same-origin `/api/v1` (MSYS path conversion gotcha:
  use `MSYS_NO_PATHCONV=1` when building from Git Bash or the value becomes `C:/Program Files/Git/api/v1`).
  School backend: `ZENOVA_AUTHORITY_URLS` ordered list with failover (transport error -> next URL; authoritative
  answer stops; all dead -> None/grace). School installer: `SCHOOL_HOST`/alias, rendered nginx names + alias
  redirect, `ZENOVA_AUTHORITY_URLS`, optional `CC_HOST_IP` -> `docker-compose.names.yml` extra_hosts fallback.
- Tested: `tests/test_authority_urls_failover.py` + `test_license_authority_client.py` 27 passed;
  live from W: HTTPS API 200 / UI 200 / alias 301 / http 301 / direct 8001,3001,8002 closed;
  `nslookup` via 10.152.48.6 answers both names + external names; Playwright proof 10/10 via
  `https://www.control.zenova.test` (screenshots refreshed). Windows curl needs `--ssl-no-revoke` for the private CA.
- Do not undo: no IPs/secrets in tracked files — LAN addresses come from the untracked host `.env`;
  keep the licence server unpublished; keep school authority verification (`httpx` default = verify on).

### Licence feature entitlements (plan = feature set) end-to-end
- Files: `license-server/app/models/models.py` (`school_licenses.features`), `license-server/app/main.py`
  (idempotent `ALTER TABLE ... ADD COLUMN features TEXT`), `schemas.py`, `services/license_service.py`,
  `api/v1/endpoints/licenses.py`; `control-center/backend/app/services/license_features.py` (new:
  `PLAN_FEATURES` standard=qr+import only, premium/enterprise=all; `normalise/parse/dump_features`),
  `models/license.py` (+`features`), `database.py` (`_ensure_license_columns`), `schemas/license.py`,
  `schemas/customer.py`, `services/license_server_service.py` (plan+features on generate/update),
  `endpoints/licenses.py`, `endpoints/customers.py`, `endpoints/partners.py` (heartbeat returns features);
  `backend/app/services/license_crypto.py` (`restrict_flags_for_features`, cloud-valid path uses the
  authority's feature set), `backend/app/services/heartbeat_service.py` (changed feature set clears
  `license:status`), `backend/app/api/v1/endpoints/features.py` (nfc/qr merged with licence gates),
  `backend/docker-entrypoint.sh` (+`ZENOVA_EXTRA_CA_FILE` → certifi+chain bundle, `SSL_CERT_FILE`),
  `school-erp/docker-compose.yml` (mounts `ssl/fullchain.pem` as `ZENOVA_EXTRA_CA_FILE`);
  tests: `license-server/tests/test_license_features.py`, `control-center/backend/tests/test_license_features.py`,
  `backend/tests/test_license_features.py`.
- What: a licence now carries entitlements `{qr, nfc, id_card, import}`. Control Center derives them from
  the plan when not given explicitly (standard = base + QR, no NFC, no ID card), stores them on the
  licence, pushes them to the licence server at issue/PATCH, `validate-public` returns the authority's
  set, and the public school heartbeat carries it too. The school keeps a valid licence's missing
  features restricted (`restrict_nfc/restrict_id_card = true`); enabling NFC on the licence reaches the
  school on the next heartbeat (cache cleared → re-verify) with no reinstall. Licences without a
  stored feature set stay legacy = all features allowed. The school backend now trusts the private
  root CA from its own `ssl/fullchain.pem` chain (appended to certifi; HTTPS verification remains ON).
- Tested: license-server features+update+lifecycle 20 passed; Control Center whole suite 165 passed;
  school backend `-k "license or heartbeat or feature or config"` 226 passed.
- Do not undo: never disable TLS verification for the authority; never treat a missing feature set as
  "all off" (legacy licences must keep working); keep PATCH → licence server propagation.

## 2026-12-20 — Freebuff — feature/two-machine-license-test (Round 2 run)

### Licence feature gate + alias failover fix (commit `24a1547`)
- Files: `backend/app/core/auth_deps.py`, `backend/app/services/heartbeat_service.py`,
  `backend/tests/test_license_features.py`, `deploy/caddy/Caddyfile.control-center`, `docs/DOMAIN_AND_ACCESS.md`.
- What: `require_licensed_feature` now also blocks a feature when the licence status carries
  a feature set and `restrict_<feature>` is true (a valid `standard` licence had allowed
  NFC/ID card through the API: 200/404 instead of 403). Offline-grace/legacy statuses (no
  `features` key) still allow gated features. Heartbeat CC fallback reply returns `features`.
  Caddy alias name `control.zenova.test` reverse-proxies `/api/*` to the CC backend (it stays
  301 to www for the UI): the alias is the LAN fallback URL, the redirect broke failover.
- Tested: `pytest tests/test_license_features.py tests/test_id_card_license_gate.py tests/test_license_scenarios.py`
  → 39 passed; live: alias `/api/v1/health/live` 200, alias `/` 301, matrix rows 3–5, 20 PASS.
- Do not undo: feature enforcement depends on the `"features"` key in the cached licence
  status; do not drop it from the cloud-valid branch or offline grace will block features.

### Installer licence key case fix (commit `9a21329`)
- Files: `frontend/src/app/(installer)/installer/{main,branch,super-admin}/page.tsx`,
  `frontend/src/test/InstallerLicenseKey.test.tsx`.
- What: inputs no longer upper-case every keystroke (real `ZNV-M-…` keys are mixed case).
- Tested: vitest 3 passed; frontend image `3cb2ca38dfa1` on S activated the real key.

### Round 2 real run results
- Activation by name, 22-row matrix (20 PASS, 2 BLOCKED reboot rows), N1–N10 (6 PASS, 4 BLOCKED),
  row 19 revoke tested then U DBs restored from `~/row19-backup/`. `docs/ROUND2_REPORT.md` holds
  the evidence, bugs/fixes, gaps, BLOCKED commands and cleanup instructions. No secrets in docs.

### Rebuilt backend image CRLF entrypoint (commit `edb0561`)
- Files: `backend/.gitattributes`, `backend/Dockerfile` (comment).
- What: `git archive HEAD:backend` on Windows ignored the root `.gitattributes` and wrote
  CRLF into `docker-entrypoint.sh`; the rebuilt image failed with
  `exec ./docker-entrypoint.sh: no such file or directory`. `backend/.gitattributes`
  (`*.sh text eol=lf`, `Dockerfile text eol=lf`) makes the subtree archive LF.
  The tag `zenova/backend:round2-20261220` was re-committed on U from the already-built
  image with the LF entrypoint (`e757c1b049f8`) and shipped to S.
- Tested: `git archive HEAD:backend | tar -xO docker-entrypoint.sh` starts `#!/bin/sh\n`;
  container healthy on S; matrix re-run on the final image PASS 14/14.
- Do not undo: keep `backend/.gitattributes`.

### Tracked migration c7f2a9e4b1d6 for archive builds (commit `3edd01b`)
- File: `backend/alembic/versions/c7f2a9e4b1d6_drop_global_payment_idempotency_unique.py`.
- What: the migration existed only untracked in the working tree; the school DB
  is at this alembic head, so an image built from `git archive HEAD` failed with
  `Can't locate revision identified by 'c7f2a9e4b1d6'`. Committed as-is and added
  to the final image `zenova/backend:round2-20261220` = `8aac8d7ec50a`
  (overlay on U; `alembic heads` = `[c7f2a9e4b1d6]`).
- Tested: in-image `ScriptDirectory.get_heads()`, container healthy on S, matrix
  re-run PASS 14/14.
- Do not undo: the school DB head depends on this file.
