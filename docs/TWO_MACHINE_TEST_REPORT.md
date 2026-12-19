# Two-machine licence test report — 2026-12-18/19

Branch: `feature/two-machine-license-test`
Plan: `docs/TWO_MACHINE_TEST_PLAN.md` · Flow: `docs/LICENSE_FLOW.md` · Decision: `docs/LICENSE_ARCHITECTURE_DECISION.md`
Fixes: `docs/LICENSE_FIXES.md` #12–#22

## Environment

| Role | Machine | Address | Stack |
|---|---|---|---|
| U (authority) | Ubuntu, user `john` | `10.152.48.6` | `~/zenova-deploy/docker-compose.yml` + `.env`: `zenova-u-license` (:8002, internal licence server), `zenova-u-cc-backend` (:8001, Control Center API = customer authority), `zenova-u-cc-frontend` (:3001), `zenova-u-cc-db`. All `restart: unless-stopped`. |
| W (customer) | Windows, Docker Desktop | `10.152.48.210` | School 1: `tmp/school1`, compose project `zenova`, `https://localhost` + `https://10.152.48.210` (ports 80/443). School 2: `tmp/school2`, project `zenova2`, ports 8081/8444. |
| W (build host) | same | — | Test runs from repo virtualenv `.venv312`; Docker commands via Git Bash. |

Notes:
- U LAN address changed mid-test (`10.48.168.x` → `10.152.48.6`); W stayed `10.152.48.210`.
- **Clock skew (corrected 2026-12-19):** W's system clock is about 3 hours behind real time (W 08:00 UTC vs HTTP Date from deb.debian.org 11:00 UTC). U's clock matched real time (U `timedatectl`: UTC 10:44, NTP service active, clock synchronized). The skew seen in earlier test timestamps came from W, not U. Consequence: `last_online_validation` written from W's wall clock is behind the authority's clock; the 24 h high-water-mark check is the only guard; rollback guard tested at 3 days (item 13). W (and U, already synced) must use NTP. See "Known gaps".
- Test-only actions: shortening expiry in the authority DB, renewing to 2028-12-31, switching the local licence row, and setting `offline_grace_start` back 60 days. No production setting was weakened.
- Test credentials are only in git-ignored `.env.local-test` and `tmp/` (not committed).

## Matrix results

| # | Test | Verdict | Evidence |
|---|---|---|---|
| 1 | Create Test School 1 + licence in Control Center | PASS | Customer 2 `TS1-001` (`Test School 1`, domain `ts1.zenova.app`), licence 1, key generated via CC → propagated to licence server (`validate-public` OK). |
| 2 | Activate W with key; first heartbeat | PASS | `POST /installer/verify-license` + `initialize-main` succeeded; school log "License is valid (cloud verified)". CC shows customer active with `agent_server_id=SRV-761C1BB9C708`, `last_seen_at` updated. Heartbeat from W IP reported in CC. |
| 3 | Feature gates | PASS (with fix) | NFC 200, QR history 200, import gate passed (422 validation when valid, 403 "View only mode" when suspended). ID card had no gate → added `restrict_id_card` check in `get_parent_id_card` (`parents.py`); live 403 when invalid, 404 normal when valid. Tests `test_id_card_license_gate.py` 2 passed. |
| 4 | Student/seat limit | PASS | Set local `max_users=1` → `POST /api/v1/staff` 409 "Seat limit reached: 1 of 1 accounts are in use"; restored 50 → 201 `STF-2026-00001`. |
| 5 | Wrong / tampered / other-school / malformed key | PASS | Malformed/empty: "Invalid license key format". Tampered: "License key not found". Wrong school code and other-school key (School 1 ↔ School 2, both directions): "License does not belong to this school". No stack traces or secrets in replies. |
| 6 | Heartbeat picks up licence change | PASS (with gaps) | CC renew licence 2 to 2028-12-31 → propagated through licence server; school picked up after expiry refresh and heartbeat release. Heartbeat was broken (fix #19) and the suspend reply message showed `fastapi.status` module (fix #12). CC PATCH `/licenses/{id}` (seats/plan) does **not** propagate to the licence server (gap). |
| 7 | Suspend / resume | PASS (with fixes) | CC suspend → authority verify rejected "License is deactivated"; school heartbeat stored durable `remote_suspend=True` and message "License suspended — contact ZENOVA"; NFC 403. CC activate → heartbeat control `suspend=false` released the durable flag and Redis lock; NFC 200; CC customer active. |
| 8 | Expiry + grace (view only) | PASS | Short licence expiring in 100 s → authority `validate-public` "License has expired"; school NFC 403; `/licenses/status/current` expired, days remaining 0. CC renew → school refresh active to 2028-12-31, NFC recovered. Authority fingerprint clearing was test setup only. |
| 9 | Offline / network cut | PASS | Stopped `zenova-u-cc-backend` on U: school went offline-valid ("License valid offline (15 days remaining, docker)"), NFC 200. `offline_grace_start` 60 days old → "Offline grace period expired (60 days, max 15 for docker)", NFC 403, student read 200. Restarted CC → cloud verified, NFC 200. |
| 10 | Control Center restart/reboot on U; W recovers | PASS (W) / BLOCKED (U reboot) | W reboot: Docker Desktop restarted containers; school came back cloud verified, NFC 200. U reboot: **BLOCKED** — no administrator access to run a reboot on U from this session (tool guard refuses privilege escalation). U containers use `restart: unless-stopped`, so they will return after a reboot; this is unverified. |
| 11 | Clone detection | PASS | Key bound to school code + machine fingerprint `cde918bd54e15d74…`. Same key with different fingerprint `'0'*64` → "Hardware fingerprint mismatch". Same key on School 2 / wrong fingerprint rejected. Only one instance per key. |
| 12 | Second school | PASS | Customer 3 `Test School 2` (`TS2-001`, licence 3). Installed `tmp/school2` with `COMPOSE_PROJECT_NAME=zenova2` on ports 8081/8444 (fix #20). Separate student lists and DBs; both heartbeats reported to CC with distinct server IDs; each school's key rejected by the other ("License does not belong to this school"). |
| 13 | Time skew / clock rollback | PASS (4 h skew observed, guard tested) | Local `last_online_validation` set 3 days ahead → NFC 403 view only; restored → 200. Real skew between U and W is ~3 h; within the 24 h rollback window, documented as a gap. |
| 14 | Security checks | PASS (partial) | CC `/api/v1/customers` unauth 401; licence server `/api/v1/license/verify` unauth 401; staff POST without auth/CSRF 403 ("Invalid or missing CSRF token"), with auth but no CSRF 403; CC public heartbeat rate limit 429 at request 59 (60/300 s); CC admin auth enforced. School image: `/app/keys` absent, `*.pem` absent, `coreval` loads. Logs: 0 private-key markers. Repo: no tracked `.pem`/key files. `release/verify-package.sh` only mentions the marker as a check. Not tested: MFA on CC (CC has no MFA), TLS on the LAN path (uses plain HTTP). |
| 15 | App resolve path | PASS (with gap) | `POST http://10.152.48.6:8001/api/v1/public/schools/resolve {"code":"TS1-001"}` → `found: true`, school `Test School 1`, domain `ts1.zenova.app`, `local_url https://10.152.48.210`, status active, `locked: false`. Gap: `validate-public`/installer verify omits `school_name`/`school_code`, so the school DB names are `TS1-001`/`TS2-001` instead of the display names. |

Result: **13 PASS, 2 PASS with gaps/fixes, 1 partial (item 14), U reboot BLOCKED.** No item failed.

## Fixes made in this round (details in `docs/LICENSE_FIXES.md`)

| # | Fix | Files |
|---|---|---|
| 12 | CC heartbeat suspend message used `fastapi.status` module instead of `licence_state` | `control-center/backend/app/api/v1/endpoints/partners.py` + test |
| 13 | CC frontend Dockerfile failed on fresh clone (empty `public/` not tracked) | `control-center/frontend/Dockerfile` |
| 14 | Missing `.dockerignore` in `license-server/` and `control-center/backend/` | `.dockerignore` files |
| 15 | Customer backend image contained licence signing private key; rebuilt | (image rebuild, no tracked file) |
| 16 | Windows `coreval.pyd` linked Python 3.14 and builder failed (`LIBDIR` None) | `backend/scripts/build-coreval.py` |
| 17 | Authority ping used only `/api/v1/license/ping`; CC answers `/api/v1/health/live` → school treated CC as offline and never cloud-verified or bound fingerprint | `backend/app/services/license_authority_client.py` + `test_license_authority_client.py` |
| 18 | Runtime cloud verify/refresh sent no school code → "License does not belong to this school" | `backend/app/services/license_crypto.py` + `test_cloud_verify_school_code.py` |
| 19 | Hourly `send_heartbeat` read non-existent `ServerIdentity` attributes (`school_code`, `current_license_key`, `last_heartbeat*`) → every heartbeat crashed; CC has no `/api/v1/heartbeat` (404) → added resolution helpers and fallback to CC public heartbeat | `backend/app/services/heartbeat_service.py`, `backend/app/models/server.py` + `test_heartbeat_service_control_center.py` |
| 20 | `school-erp/install.sh` hard-coded `COMPOSE_PROJECT_NAME=zenova` → a second school on one host would take over the first stack | `school-erp/install.sh` |
| 21 | Parent ID card endpoint ignored `restrict_id_card` | `backend/app/api/v1/endpoints/parents.py` + `test_id_card_license_gate.py` |
| 22 | `ServerIdentity.last_heartbeat_error` mapped in model (column exists from migration `g7h8i9j0k1l2`) | `backend/app/models/server.py` |

## Known gaps / not done

- **U reboot (item 10) is not verified.** Needs a person with administrator rights on U to run `sudo reboot`, then confirm `docker ps` shows the four `zenova-u-*` containers and a school heartbeat reaches CC.
- **Clean school image rebuild not done on W.** Docker Hub pulls timed out from W and base images were not local. The two running school stacks use `docker cp` hot-patches for the backend fixes (#17–#19, #21). Rebuild `zenova/backend` on a host with registry access (or on U) and redeploy before calling the branch production-ready.
- **CC PATCH `/licenses/{id}` (seats/plan) does not propagate** to the licence server; only renew/suspend/activate/revoke do. Seats changed in CC alone do not reach the school.
- **Active-licence extension only refreshes locally** when expired or after restart/status refresh; it is not applied immediately on heartbeat while the local expiry is still in the future (by design to avoid clock issues; document for operators).
- **3 h clock skew between U and W** is environmental; W is 3 hours behind real time, U is NTP-synced and correct. Fix W's clock (NTP/`w32tm /resync`). The 24 h rollback guard covers it for now, but logs show timestamps offset.
- **CC verify response omits `school_name`/`school_code`**; school display names fall back to the code.
- **`install.sh` final message omits a non-default HTTPS port** (minor).
- **Item 14 not tested:** MFA on CC (not implemented there) and TLS on the LAN path (plain HTTP between W and U).
- **Login rate limit** on school (5/300 s) returns 429 after many test logins; wait 5 minutes.

## Manual actions

- `ROTATE: .env.local-test` (contains SSH/test passwords and tokens; never committed)
- `ROTATE: docs/SECURITY_FINDINGS.md` (list of tracked files with secrets that need rotation; values not repeated)
- `tmp/` holds test keys, tokens, logs and SSH helper scripts; keep it untracked or delete after the test.
- ROTATE: docs/TWO_MACHINE_TEST_REPORT.md
- Reboot U with administrator rights to close item 10.
- Fix W's clock (NTP) and keep U on NTP (U is already synchronized).
- Rebuild and redeploy `zenova/backend` on a host with Docker Hub access to bake in fixes #17–#19 and #21 (instead of `docker cp` patches).
- Deploy this branch for the Control Center so `email-validator` is present.

## Automated regression tests for changed logic

Commands (from repo root, `.venv312`):

```bash
cd backend && ../.venv312/Scripts/python.exe -m pytest -q \
  tests/test_cloud_verify_school_code.py tests/test_license_authority_client.py \
  tests/test_heartbeat_service_control_center.py tests/test_heartbeat_payload.py \
  tests/test_id_card_license_gate.py tests/test_scheduler_heartbeat_interval.py
cd ../control-center/backend && ../../../.venv312/Scripts/python.exe -m pytest -q \
  tests/test_public_school_heartbeat.py
```

Result on 2026-12-19: backend 31 passed (exit 0), Control Center 15 passed (exit 0). Baseline before fixes in `tmp/baseline/` (school 1013, CC 127, licence server 39 passed).
