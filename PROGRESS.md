# PROGRESS — two-machine real licence test

Branch: `feature/two-machine-license-test`

## Environment
- Machine U (Ubuntu): `10.152.48.6` (LAN changed from `10.48.168.6` mid-test), user `john`, SSH with password from `.env.local-test` via `tmp/ussh.py` (`tmp/u_pass.txt`, mode 600). Docker 29.10.1 + Compose 2.40.3. Repo at `~/zenova`. Stack at `~/zenova-deploy` (CC API :8001, UI :3001, internal licence server :8002, Postgres; all `restart: unless-stopped`).
- Machine W (Windows): `10.152.48.210`, Docker Desktop. School 1 in `tmp/school1` (project `zenova`, ports 80/443), School 2 in `tmp/school2` (project `zenova2`, ports 8081/8444).
- W system clock is ~3 h behind U; U clock was not changed.
- Local test settings are in `.env.local-test` (git-ignored; see `.env.local-test.example`).

## Baseline tests (before this round's fixes) — 2026-12-18
- School backend: 1013 passed, exit 0 (`tmp/baseline/backend.log`).
- Control Center backend: 127 passed, exit 0 (`tmp/baseline/cc.log`).
- Licence server: 39 passed, exit 0 (`tmp/baseline/license.log`).
- Customer image: `/app/keys` absent, `coreval.so` loads in Linux; Windows `.venv312` `coreval.pyd` fixed and loads (fix #16).

## Phase A — understand and plan (DONE)
- [x] Branch `feature/two-machine-license-test`; `.env.local-test.example` + ignored `.env.local-test`.
- [x] Decision: Control Center is the customer-facing authority; `license-server/` internal (`docs/LICENSE_ARCHITECTURE_DECISION.md`).
- [x] Flow (`docs/LICENSE_FLOW.md`) and plan (`docs/TWO_MACHINE_TEST_PLAN.md`).

## Phase B — build the two sides (DONE)
- [x] U stack reachable from W: CC :8001, licence server internally, CC UI :3001; images rebuilt from branch.
- [x] School ERP install on W via `school-erp/install.sh` (School 1, HTTPS 443).
- [x] Second school install on W with `COMPOSE_PROJECT_NAME=zenova2` (fix #20).

## Phase C — test matrix (details in `docs/TWO_MACHINE_TEST_REPORT.md`)
- [x] 1. Create Test School 1 + licence in Control Center on U — PASS
- [x] 2. Activate on W; first heartbeat from W — PASS
- [x] 3. Feature gates — PASS with fix #21 (ID card gate)
- [x] 4. Student/seat limit — PASS
- [x] 5. Wrong / tampered / other-school / malformed key — PASS
- [x] 6. Heartbeat picks up licence change — PASS with gaps (fixes #12, #19; CC PATCH seats not propagated)
- [x] 7. Suspend / resume — PASS with fixes #12, #19
- [x] 8. Expiry + grace — PASS
- [x] 9. Offline / network cut — PASS
- [x] 10. Control Center reboot on U — W reboot PASS; U reboot **BLOCKED** (no administrator access)
- [x] 11. Clone detection — PASS
- [x] 12. Second school — PASS
- [x] 13. Time skew — PASS (3 h skew observed; rollback guard tested)
- [x] 14. Security checks — PASS partial (no MFA on CC; LAN plain HTTP)
- [x] 15. App resolve path — PASS with gap (verify reply omits school name)

## Phase D — fixes (working tree; see `docs/LICENSE_FIXES.md`)
- [x] #12 CC heartbeat suspend message used `fastapi.status` module → `licence_state` (+ test).
- [x] #13 CC frontend Dockerfile failed on fresh clone (empty `public/`).
- [x] #14 Missing `.dockerignore` for `license-server/` and `control-center/backend/`.
- [x] #15 Customer backend image contained private key; rebuilt and verified absent.
- [x] #16 Windows `coreval.pyd` builder (`LIBDIR` fallback) and Python 3.12 rebuild.
- [x] #17 Authority ping fallback to CC `/api/v1/health/live` (+ tests).
- [x] #18 Runtime cloud verify/refresh sends school code (+ tests).
- [x] #19 `send_heartbeat` used non-existent identity attributes; CC 404 fallback (+ tests); `last_heartbeat_error` mapped.
- [x] #20 `school-erp/install.sh` `COMPOSE_PROJECT_NAME` override.
- [x] #21 Parent ID card endpoint honours `restrict_id_card` (+ tests).

## Docs
- [x] `docs/TWO_MACHINE_TEST_REPORT.md`
- [x] `docs/SECURITY_FINDINGS.md` (file names only for `ROTATE:`)
- [x] `docs/LICENSE_FIXES.md` #12–#22
- [x] `docs/AI_CHANGELOG.md` entries

## Phase E — clean images + U LAN hardening (2026-12-19)
- [x] Clean overlay images built on U: `zenova/backend:clean-20261219` (226d66b9cd1f), `control-center-backend:clean-20261219` (e2d71918bb11), `control-center-frontend:clean-20261219` (f56cd43fc6d0), `zenova/license-server:clean-20261219` (700f8b218412).
- [x] U stack redeployed from clean images; license server internal (no published port); CC bound to 10.152.48.6:8001/3001.
- [x] UFW allows SSH/CC API/CC UI only from 10.152.48.0/24; DOCKER-USER drops other networks.
- [x] CC PATCH seats/plan propagates to license server; verify reply includes school_name/school_code; install.sh shows HTTPS_PORT.
- [x] CC TOTP MFA implemented with fail-closed production guard; frontend login code field added.
- [x] Password values removed from tracked docs; ROTATE entries kept.
- [x] Live matrix re-run script prepared (tmp/live_rerun.py).

## Blocked / limitations
- U reboot test (item 10): needs administrator on U (`sudo reboot`); containers use `restart: unless-stopped`.
- Clean `zenova/backend` image rebuild not done from W (Docker Hub timed out); school containers use `docker cp` hot-patches for fixes #17–#19, #21.
- Gaps: CC PATCH seats/plan not propagated to licence server; active-licence extension only refreshes locally when expired/restart; CC verify reply omits `school_name`/`school_code`; `install.sh` omits non-default HTTPS port in final message; 3 h U/W clock skew; MFA not on CC; LAN uses plain HTTP.
- Native Windows `coreval.pyd` requires Python 3.12 (`.venv312`); product path on W is the Linux container.

## Round 2 — Part 1: Control Center first login + MFA (DONE 2026-12-20)
- [x] CC DB staff accounts (`staff_users`) + CLI `create-admin`, `reset-admin-password`, `reset-mfa`, `list-admins`, `status` (`app/cli.py`).
- [x] First-login flow: one-time password → forced password change → MFA enrollment (QR SVG + manual key) → 10 recovery codes (shown once, hashed) → dashboard.
- [x] Login requires TOTP or single-use recovery code; per-account lockout 5/15 min + per-IP rate limit; audit events (no secrets).
- [x] Legacy env-admin path kept only while no DB super admin exists.
- [x] Backend 158 tests passing (15 new); tsc clean; CC frontend build OK.
- [x] Deployed on U: images `clean-20261220` (backend `bad11ca67ed4` → rebuilt with QR xmlns fix `5b18a42c8b9e`? see `docker images` on U), CC backend + frontend recreated, healthy.
- [x] Admin `admin@zenova.app` created; `~/zenova-deploy/FIRST_LOGIN.txt` (symlink → `first-login/FIRST_LOGIN.txt`, owner john, mode 600) holds a fresh one-time password; MFA off, must_change_password=true.
- [x] Playwright proof 10/10 on live U; screenshots `docs/ui/cc-login/`; W clock is 6 h behind U (observed 21600 s) — TOTP codes must use server time.
- [x] `docs/CONTROL_CENTER_FIRST_LOGIN.md`, `docs/CONTROL_CENTER_MFA.md` updated.
- Remaining Round 2: Part 1 §2 / Part 3 names + Caddy + dnsmasq + hosts scripts + systemd; Part 2 S machine (`p@10.152.48.132`) from customer package + 22-row matrix; `docs/ROUND2_REPORT.md`; `docs/DOMAIN_AND_ACCESS.md`; `docs/CUSTOMER_INSTALL_GUIDE.md`; secret scan + push.
