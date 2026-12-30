# ZENOVA deployment report — 2026-12-27

Branch: `freebuff/deploy-2026-12-27` (worktree `ZENOVA.worktrees/freebuff-deploy`)
Deployed SHA: `b88db0c` (`origin/integration/2026-12-26`)
Current image tags (after 2026-12-28 changes): U CC `deploy-20261227-b88db0c`; U licence `deploy-20261228e-b88db0c` (clean rebuild from the b88db0c source archive + v3 heartbeat receiver, reviewed in Phase 1.12); S `deploy-20261228-b88db0c` (b88db0c + recovery CLI + login branding URL fix).

No `origin/review/*` branch exists, so the minimum checks were run by me (see `EVIDENCE/phase0-*`):
- conflict markers: none in source
- one Alembic head: `b7c9d1e5a2f4` (54 revisions)
- backend pytest: 1382 passed, 2 failed (Windows cp1252 `UnicodeDecodeError` in `tests/test_auth_patterns.py`; rerun with `PYTHONUTF8=1` → 5 passed), 5 skipped
- frontend `tsc --noEmit`: exit 0; `vitest run`: 290 passed (39 files)
- heartbeat signature covers `school_code.server_id.license_key.timestamp.nonce.body_hash` (`backend/app/core/heartbeat_engine` → `heartbeat_auth.py`)

`origin/feature/ui-integration-2026-12-26` (b1987dc) was NOT deployed: UI-only, not merged with b88db0c.

## Status summary

| Phase | Status | Short reason |
|---|---|---|
| 1 — Deploy U + S | PASS (with notes) | Both machines on `b88db0c`, healthy, rollback rehearsed; Caddy routes licence + heartbeat to the licence container, v3 signed heartbeat verified (Phase 1.10); suspend/revoke chain tests NOT run (need CC admin TOTP session) |
| 2 — Auto-start / reboot | PARTIAL (U DONE, S blocked) | U: `zenova.service` installed+enabled by owner and ran successfully at boot (exit 0, 08:25:44 EAT), watchdog timer active every 2 min; containers returned healthy through the unplanned reboot. S: `zenova-school.service`, watchdog, `zenova-org.service` cleanup and S reboot test still need owner `sudo` |
| 3 — Login recovery | BLOCKED on live; scratch test PASS | CLI works on a copy of the school DB; image fix built (`deploy-20261227c-b88db0c`) but not yet shipped to S (U offline); live run + root-only file needs sudo/root |
| 4 — Public access | BLOCKED | No `PUBLIC_DOMAIN`, no domain, no Cloudflare token |
| 5 — Key / backup protection | PARTIAL | Backups + restore drills done; nightly scripts installed, test-run and checksum-verified (U 4.8s, S 37.5s); timers + off-site copy + encryption key need owner; key backup doc written |
| 6 — Visible acceptance | BLOCKED (partial) | Login pages render at 1366/390 on W via host-resolver (one branding bug found+fixed+deployed); Edge shows cert error + W has no DNS entry (owner steps); logged-in tour, phone, mobile app not done |

## Phase 1 details

### U (Control Center + licence)
- Backup: `/home/john/backups/cc_pre_deploy_20261227T122307Z.sql` (60K, sha256 prefix `f2c025a3740061419dc5`). Restore drill into scratch DB: PASS (only `audit_logs` 239 vs 240 — one audit row written after the dump). Evidence: `EVIDENCE/phase1-restore-U.txt`.
- Images built: `control-center-backend`, `control-center-frontend`, `zenova/license-server` (`deploy-20261227-b88db0c`); school images built on U and shipped to S (gzip, 196MB, `docker load` OK).
- Candidate stack `fb-cand-u` (own volumes, ports 127.0.0.1:18001/13001): license, db, backend, frontend all healthy; backend live=200, frontend=200, 6 tables created. Evidence: `EVIDENCE/phase1-u-candidate.log`. Candidate removed afterwards.
- Switch: compose file backed up to `docker-compose.yml.bak-fb-20261227`; three image tags replaced; `docker compose up -d`; license/backend/frontend healthy, `https://127.0.0.1/` 200, `/api/v1/health/live` 200, 0 tracebacks. Evidence: `EVIDENCE/phase1-u-switch.log`.
- Rollback rehearsal: old tags (`security-20261227`, `clean-20261220`) healthy + 200, then forward to new tags healthy + 200. Old images kept.
- Little risk: the old `deploy/` CC stack on S (ports 8080/8443 + 8000) was not changed.

### S (School ERP)
- Backup: `/home/p/backups/school_pre_deploy_20261227T122308Z.sql` (323K, sha prefix `391f736182177f05dd05`); `.env` backup `/home/p/zenova-1.1.0/.env.fb-bak-20261227` (0600). Restore drill: PASS, 123 tables, 0 row-count mismatches. Evidence: `EVIDENCE/phase1-restore-S.txt`.
- Note: the candidate run on S recreated the live `zenova-school1` project containers because `.env` sets `COMPOSE_PROJECT_NAME=zenova-school1` (same pgdata volume, data intact, Alembic head unchanged `b7c9d1e5a2f4`). Extra localhost ports (18000/13000/15433) were removed by bringing the stack up with the base compose file only.
- Switch: `ZENOVA_VERSION=deploy-20261227-b88db0c` in `.env`, stack healthy, `https://127.0.0.1/` 307 → login, backend live=200.
- Rollback rehearsal: `ZENOVA_VERSION=1.1.3` → backend/frontend healthy (images `zenova/backend:1.1.3`, `zenova/frontend:1.1.3`), 307 + live 200; then forward to `deploy-20261227-b88db0c` healthy. Evidence: `EVIDENCE/phase1-s-switch-rollback.log`.

### Live smoke after switch (2026-12-27 ~13:00Z)
- U: `zenova-u-cc-backend`, `zenova-u-cc-frontend`, `zenova-u-license` healthy on new images; https 200; CC DB 6 tables.
- S: `zenova-school1-backend-1`, `-frontend-1` healthy on new images; https 307; live 200.
- S startup log: `License verified via licenses/validate-public at https://www.control.zenova.test (valid)` and `Reported startup heartbeat to the Control Center (startup): license_status=active`.
- CC DB: customer 7 `High School 1` (`HS1-R2`) `last_seen_at=2026-12-27 12:50:11`; licence 7 ACTIVE, `last_validated=2026-12-27 12:50:10`.
- S outbound calls to U: `POST /api/v1/licenses/validate-public` → 200, `POST /api/v1/public/schools/heartbeat` → 200. `GET /api/v1/license/ping`, `POST /api/v1/license/school-verify`, `POST /api/v1/license/verify` → 404 on U (old paths; school falls back).
- Tamper check: unsigned/bad-signature POST to `/api/v1/public/schools/heartbeat` with unknown school `FB-TEST` → `{"found":false,"error":"unknown school"}` (refused, no row written); `POST /api/v1/heartbeat` on U → 404 because Caddy routes all `/api/*` to cc-backend, not to the `zenova-u-license` container (which serves `/api/v1/license/ping` 200 and `/api/v1/heartbeat` 405 GET).

### Phase 1.9 — signed heartbeat receiver + post-deploy fixes (2026-12-28)
- Signed heartbeat test against the U licence receiver (`zenova-u-license`, `POST /api/v1/heartbeat`, inside the container, secret never printed): valid signature → 200 `received`; tampered body, tampered timestamp, stale timestamp (30m), bad signature, missing signature, wrong `X-Server-ID` → all 401. Synthetic rows (`FB-TEST-HB`) deleted (2 → 0). Receiver uses the v2 scheme (timestamp + server_id + canonical body, no nonce); the v3 receiver is `license_authority.py` and is not routed on U.
- BUG FOUND + FIXED: the new licence image runs as `zenova` (uid 999) but the old `zenova-u_license-data` volume was root-owned → SQLite `readonly database`, 38 error lines since the switch. Fixed with a helper container (`chown -R 999:999`, `chmod o-rwx`) and `docker restart zenova-u-license`; after that valid heartbeat 200 and 0 errors. CC and school licence checks were not affected (they use Postgres / cc-backend).
- BUG FOUND + FIXED on S: `zenova-school1_uploads` volume was root-owned (empty dir) → `/app/uploads` not writable. Fixed the same way; `/data` and `/app/uploads` are now writable.
- Backup dumps were world-readable (664) → `chmod 600`; backup dirs → 700.
- Evidence: `EVIDENCE/phase1b-heartbeat-perms-backup.txt`.

### Phase 1.10 — Caddy routes licence authority + heartbeat to the licence container; v3 heartbeat receiver (2026-12-28 ~06:25Z)
- U Caddyfile (`/home/john/zenova-deploy/caddy/Caddyfile`, not in git; backup `Caddyfile.bak-fb-20261228`): mutually exclusive `handle` blocks in the canonical, alias and LAN `:8080` site blocks — `/api/v1/heartbeat`, `/api/v1/heartbeat/*`, `/api/v1/license/*` → `license-server:8000`; `/api/*` and `/api` → `cc-backend:8001` (plural `/api/v1/licenses/*` stays on CC); fallback → `cc-frontend:3001`. `caddy validate` OK. `caddy reload` does not work (`admin off`), applied with `docker restart zenova-u-caddy`.
- Route checks over the public name (W, `--resolve`): `GET /api/v1/license/ping` → 200 (was 404); `GET /api/v1/heartbeat` → 405 (was 404); `POST /api/v1/heartbeat` bad sig → 401 `Invalid HMAC signature` (was 404); `POST /api/v1/licenses/validate-public {}` → 422 from cc-backend (plural path still CC); `GET /api/v1/health/live` → 200; CC `/` → 200; alias `control.zenova.test` ping → 200; LAN `:8080` ping → 200, heartbeat GET → 405.
- PAIRING FIX: U licence `HEARTBEAT_SECRET` differed from S `SYNC_SECRET` → S's hourly heartbeat got 401 after routing. Aligned `LS_HEARTBEAT_SECRET` in U `.env` to S `SYNC_SECRET` (value piped, never printed; hashes `c3bdd70a9492`, len 64 match; backup `.env.fb-bak-20261228-pre-hbsecret`, 0600); `docker compose up -d license-server`.
- RECEIVER FIX: S (`deploy-20261228-b88db0c`) signs heartbeats with the v3 scheme (nonce + unix timestamp + raw body hash) while the licence server b88db0c only knew v2 → S heartbeat still 401. Added v3 acceptance (plus v2/legacy kept) in `license-server/app/main.py` (skew 300 s, nonce 8..128 chars, nonce replay table 600 s, raw-body hash). New tests `license-server/tests/test_heartbeat_v3.py`; `pytest license-server/tests` → 52 passed. First deployed as derived image `zenova/license-server:deploy-20261228c-b88db0c` (FROM `deploy-20261227-b88db0c` + patched `main.py`; replaced by the clean rebuild in Phase 1.11); compose image bumped (backup `docker-compose.yml.bak-fb-20261228`), licence sqlite backed up (`/app/data/zenova_cloud.db.bak-fb-20261228`), container healthy, 0 errors.
- S real heartbeat via public name: `{'status': 'received'}`, `last_seen=2026-12-28 06:18:13`, error cleared; real rows in licence `heartbeat_events` for `HS1-R2`. S licence verify over public name with the real key + fingerprint: `valid=True, status=active, max_users=50, valid_until=2027-12-31`, contract `license/school-verify` at `https://www.control.zenova.test` (canonical contract now answers from the licence server). S https 307, `/login` 200, live 200.
- Tamper tests over the public name (from inside `zenova-u-license`; name resolves to the Caddy container on the compose network, SNI/Host = `www.control.zenova.test`, TLS verify off in the test script only): v2 — valid 200, tampered body/ts, stale 30m, bad sig, missing sig, wrong `X-Server-ID` → 401. v3 — valid 200, replay same nonce, tampered body, tampered ts, stale 10m, bad sig, missing sig, wrong server id in signature, missing nonce → 401. Synthetic rows `FB-TEST-HB` and `FB-V3-TEST` deleted (1→0 each); only real `HS1-R2` rows remain.
- Monitoring effect of the routing: S now verifies with the licence server (`school_licenses.last_verified_at` for `HS1-R2` = 2026-12-28 06:10:24); CC customer 7 `last_seen_at` = 2026-12-28 06:18:13 from the heartbeat report; CC licence 7 stays ACTIVE and its `last_validated` remains 2026-12-27 12:50:10 because CC `validate-public` is no longer called by S. Deployed `/app/app/main.py` sha256[:16] = `703bb6ce9e789918` matches the committed file.
- OPEN FINDING (pre-existing): CC customer 7 `High School 1` has `is_active=f` → CC public heartbeat returns `control.suspend=true` ("License active — contact ZENOVA") → S keeps `remote_suspend=True` (seen at S startup 05:52Z before the routing change). Licence 7 is ACTIVE. Owner should activate customer 7 in the CC UI; no DB data was changed by me.
- Evidence: `EVIDENCE/phase1c-licence-routing-heartbeat-v3.txt`.

### Phase 1.11 — clean rebuild of the licence image from the b88db0c source archive (2026-12-28 ~06:45Z)
- Image `deploy-20261228c-b88db0c` was a derived layer (FROM the old licence image + COPY main.py). Rebuilt cleanly when the network allowed (pypi 200, Docker Hub reachable from U).
- Source: `/home/john/fb-src-b88db0c.tar.gz` member `license-server/` extracted to `/home/john/fb-build-license-clean/`; diff of that tree against the branch tree (159b86b) showed only `app/main.py` (v3 patch) and the new `tests/test_heartbeat_v3.py`. Both copied in; no other file changed.
- Build: repo Dockerfile single-stage `FROM python:3.12-slim` (pip layer reused from Docker cache: same base + same `requirements.txt`), no `FROM zenova/...` layer. New tag `zenova/license-server:deploy-20261228d-b88db0c`, id `sha256:e744b2674440...`, 321 MB, user `zenova` (uid 999), `/app/data` owned 999, tests/.env/data not baked in. Deployed file sha256 `703bb6ce9e789918...` == committed file.
- Tests inside the clean image (throwaway container, tests mounted read-only): `pytest` -> 52 passed.
- Switch: sqlite backup `zenova_cloud.db.bak-fb-20261228d-pre-clean`, compose backup `docker-compose.yml.bak-fb-20261228d-pre-clean`, tag bumped, `docker compose up -d --no-deps license-server`; container healthy, 0 errors in logs, public `/api/v1/license/ping` 200.
- Same checks repeated on the clean image: tamper suites over the public name -> v2 valid 200 + 6x401, v3 valid 200 + 8x401; synthetic rows cleaned (FB-TEST-HB, FB-V3-TEST -> 0); real S heartbeat via `send_heartbeat` -> `{'status': 'received'}`, `last_seen` 06:40:35Z, licence DB rows `HS1-R2` only. `remote_suspend` still True (CC customer 7 `is_active=f`, unchanged open finding).
- Rollback images on U: previous derived `deploy-20261228c-b88db0c` and base `deploy-20261227-b88db0c` kept. Evidence: `EVIDENCE/phase1d-licence-clean-rebuild.txt`.

### Phase 1.12 — review of v3 heartbeat verification (2026-12-28 ~06:52Z)
- v2 and legacy checks are unchanged from b88db0c; v3 still runs only when `X-Heartbeat-Nonce` or `X-Heartbeat-Timestamp` is present, and partial headers get 401.
- Nonce table: entries were already added only after HMAC + timestamp checks and pruned on the next verified v3 request, but there was no hard size cap and the 10 min TTL could expire a nonce exactly at the clock-skew boundary. Now TTL = clock skew (5 min) + replay window (10 min) = 15 min, plus a hard cap of 4096 entries (evict the entry nearest expiry after pruning). Nonce check now also requires ASCII. Small cleanups in `_verify_heartbeat_v3` (signature passed in, `raw_body` used directly, narrower `ValueError`).
- Two tests added (`_v3_nonces` empty after rejected signatures; cap respected). `pytest license-server/tests` -> 54 passed (W and inside the clean image).
- Rebuilt clean image `zenova/license-server:deploy-20261228e-b88db0c` (id `sha256:d7f438e15287...`), deployed; sqlite + compose backups `*bak-fb-20261228e-pre-review`; healthy, 0 errors, ping 200; tamper suites repeated (v2 200 + 6x401, v3 200 + 8x401), synthetic rows cleaned, real S heartbeat `received` (last_seen 06:50:51Z). `remote_suspend` still True (customer 7 unchanged).
- Evidence: `EVIDENCE/phase1e-heartbeat-v3-review.txt`.

### Finding 2026-12-28 — 192.168.1.6 is on both U and S
- Read-only check: U (`john`) has `.6` dynamic via DHCP on `wlx607072458af5` (default route `src 192.168.1.6`) plus static `.240`; S (`pp`) has `.6` static on `wlo1` plus dynamic `.8`. The SSH host-key change on `.6` was U's own sshd (`XanUt…` = root@john). W ARP maps `.6` to U's MAC; HTTPS `.6` serves U's Caddy 200 instead of S's 307. Router, known_hosts and host network configs were not changed. Owner steps in `MUST_DO_BY_OWNER.md`; evidence `EVIDENCE/phase1f-ip6-conflict.txt`.

### Phase 1.15 — customer 7 activated, school suspend released (2026-12-28 ~07:56Z)
- On U Control Center DB: `update customers set is_active=true where id=7 and school_code='HS1-R2'` → `UPDATE 1` (only that row; licence 7 stayed ACTIVE). On S: backend restarted (healthy) and nginx reloaded.
- S heartbeat `received`; log `Remote control: durable suspend released` and `Reported to Control Center (startup): license_status=active active=True`; `server_identities.remote_suspend=False`. Licence check (cache + fresh): `valid=true`, `restrict_import=false`, `restrict_qr=false`, `restrict_nfc=true`, `restrict_id_card=true` (NFC/ID card are licence features, not the suspend).
- S nginx: `/` 307, `/login` 200, `/api/v1/health/live` 200, branding 200; gated API without login → 401 `Missing authentication token`. CC customer 7 `last_seen_at=2026-12-28 07:57:08`; licence server `HS1-R2` active, `last_verified_at=07:59:10`, 6 heartbeat rows. A logged-in school page was not checked (no school password).
- Evidence: `EVIDENCE/phase1h-customer7-activated-suspend-released.txt`.

### Phase 1.16 — school login check on S: dashboard not in "View only mode" (2026-12-28 ~08:12Z)
- A temporary ADMIN user was created on S only for the test and removed afterwards (users back to 4; test user_roles/notifications/audit rows deleted; deleted account login → 401). No other data changed.
- Headless Chromium on W logged in at `https://www.highschool1.zenova.test/login` → `/admin/dashboard`; `/auth/me`, `/notifications`, `/dashboard/trends`, `/dashboard/overview`, `/setup/wizard-status` all 200; no "view only / restricted / suspended / licence invalid" text; the admin menu renders normally. State-changing `PUT /api/v1/users/me/preferences` → 200 (the licence write lock would return 403 "View only mode" if restricted).
- Screenshot `EVIDENCE/screens/login/school-admin-dashboard-after-customer7.png`; record `EVIDENCE/phase1i-school-login-dashboard-check.txt`.

### Phase 1.17 — U rebooted (11:23 EAT); conflict moved .6 -> .5; services healthy (2026-12-28 ~08:40Z)
- U rebooted unplanned at 2026-12-28 11:23 EAT (second reboot today). All `zenova-u-*` containers are Up again by themselves (license/cc-backend/cc-frontend/cc-db healthy; caddy + dnsmasq up). `zenova.service` enabled+active, `zenova-watchdog.timer` active.
- After the boot networkd DHCP got `192.168.1.5` (journal 11:23:59 `DHCPv4 address 192.168.1.5/24 ... from 192.168.1.1`); router reverse-DNS names .5 `DESKTOP-O3TJKLF`. U now carries `192.168.1.240/24` + `192.168.1.5/24`; default route `src .5`; `xo` still has no gateway. So `.6` answers S again (`ssh s` -> pp; ARP .5 -> U MAC `60-70-72-45-8a-f5`) but U took `.5` from the router pool. The root cause (networkd DHCP on U) is unchanged.
- Live checks from W: school `https://192.168.1.6/` 307, `/login` 200, healthy 200; CC `https://192.168.1.240/` 200, healthy 200; licence `license/ping` (Host www.control.zenova.test) 200; U dnsmasq resolves both `.test` names.
- Owner script updated to ALSO remove any leftover non-`.240` address after disabling networkd: `EVIDENCE/owner-files/fix-u-ip6.sh`, sha256 `521e7be79d7b…`, 78 lines, `bash -n` OK; copied to U `/home/john/fb-fix-ip6.sh` (`521e7be7…`). Not run yet (no `/home/john/fb-ip6-backup-*` on U) — **BLOCKED** on owner sudo.
- S unchanged: `zenova-org.service` still enabled, `/home/p/fb-systemd/` files not installed, no zenova timers.
- Evidence: `EVIDENCE/phase1j-post-reboot-ip5-conflict.txt`.

### Phase 1.14 — 192.168.1.6 conflict: root cause + owner fix script (2026-12-28 ~07:15Z)
- Root cause found (read-only): `systemd-networkd` is enabled + active on U and S with `/run/systemd/network/zzzz-dracut-default.network` (`DHCP=yes` for all non-loopback links), in parallel with NetworkManager. On U, networkd got `.6` by DHCP from the router (journal 08:23:36: `DHCPv4 address 192.168.1.6/24 ... acquired`; `networkctl` shows Address `.6 (DHCPv4 via 192.168.1.1)` and Network File `zzzz-dracut-default.network`); NetworkManager profile `xo` has static `.240/24`, no gateway, DNS 8.8.8.8. On S, networkd got `.8` by DHCP; `xo` has static `.6/24` + gateway `.1`.
- NOT fixed yet: the fix needs root on U (`nmcli`/`systemctl`; polkit = auth over SSH; tool refuses `sudo`). Owner script on U `/home/john/fb-fix-ip6.sh` (repo `EVIDENCE/owner-files/fix-u-ip6.sh`, sha256 `5f7ee4af54c0692c…`, `bash -n` OK): backs up the netplan profile (root-only), adds gateway `.1` + DNS to `xo`, disables `systemd-networkd*` (removes `.6`), re-applies `xo`, prints checks. Owner runs `sudo bash /home/john/fb-fix-ip6.sh`. S is unchanged. Router reservation (`.6`→S MAC, `.240`→U MAC) recommended.
- W verification before fix (07:15Z): `ssh -F .ssh-config.local s hostname` → `pp` (W known_hosts `.6` ECDSA `LndnNHEOUgT…` matches S's real key; no known_hosts change needed), HTTPS `.6` 307 → `/login`; `ssh -F .ssh-config.local u hostname` → `john`, HTTPS `.240` 200; ARP `.6`→S MAC `48-89-e7-b0-e1-3b`, `.240`→U MAC `60-70-72-45-8a-f5`. U still has `.6` until the script runs. No network config, router, known_hosts or DB changed by me.
- Evidence: `EVIDENCE/phase1g-ip6-fix-status.txt`.

### Not run in Phase 1 (honest gaps)
- (Resolved in Phase 1.10: signed heartbeat v2 + v3 tamper tests now run over the public name through Caddy.)
- suspend → S blocks, resume → works, expire → grace, revoke → blocked: CC admin API needs a DB super_admin login with TOTP (`staff_users` has 2 super_admins); I do not have that TOTP. Steps for the owner are in `MUST_DO_BY_OWNER.md`.

### Heartbeat generation pair
U and S both run `b88db0c` code (U licence image `deploy-20261228e-b88db0c` = clean build of b88db0c + reviewed v3 receiver; S `deploy-20261228-b88db0c` = b88db0c + CLI + branding fix). S signs heartbeats with v3; the licence container accepts v3 and v2 (Phase 1.10).

## Unplanned U reboot — 2026-12-28 05:12Z to 05:27Z (recovery PASS)
- 05:12Z: U (192.168.1.240) stopped answering mid `docker save`: ssh timeout from W and S, 100% ping loss, `tailscale status` on S showed `john` offline. Cause not known (power/Wi-Fi); U was NOT rebooted by me.
- S stayed up and served normally while U was down: `https://127.0.0.1/` 307, `/api/v1/health/live` 200 (05:25Z).
- 05:27Z: U reachable again; `uptime -s` = 2026-12-28 08:23:06 (U local). NO manual action was taken, yet all containers returned healthy (`restart: unless-stopped`): cc-backend, cc-frontend, cc-license, cc-db healthy, caddy + dnsmasq up; `https://127.0.0.1/` 200; `/api/v1/health/live` 200; `python -m app.cli status` works (`DB super admin: admin@zenova.app (mfa=on)`).
- Evidence: `EVIDENCE/phase2-u-reboot.txt`.
- Then the image `deploy-20261227c-b88db0c` was shipped to S (125MB gzip), loaded, and S switched to `ZENOVA_VERSION=deploy-20261227c-b88db0c` (backend c = b + recovery CLI; frontend c = tag alias of b). Later S moved to `deploy-20261228-b88db0c` (backend = c image; frontend = b + login branding URL fix). Backend/frontend healthy; `/app/scripts/reset_admin_password.py` present (0755 zenova), `--help` OK; S heartbeat delivered 05:29:50Z → CC customer 7 `last_seen_at=2026-12-28 05:29:50`, licence 7 ACTIVE.
- Quirk: right after the backend container was recreated, S nginx returned 502 until `docker exec zenova-school1-nginx-1 nginx -s reload` (then 307). Do this reload after every backend recreate, or recreate nginx too.

## Phase 2 — PARTIAL (U done by owner; S still needs owner sudo)
- UPDATE 2026-12-28 09:27 EAT (read-only check, `EVIDENCE/phase2-systemd-state-20261228.txt`): U `zenova.service` is now installed, enabled and active (exited, WorkingDirectory=/home/john/zenova-deploy, started 08:25:44 EAT after the 08:23:06 boot, exit 0); U watchdog timer active (every 2 min, exit 0). S: `zenova-school.service` and watchdog timer not installed; `zenova-org.service` still enabled + failed; backup timers on both hosts not installed yet. No sudo used by me.
- Earlier read-only checks (before the owner fix) done: every U and S container has `restart: unless-stopped`; backend/frontend/db/redis have healthchecks; `docker` and `containerd` are `enabled` on both; U `zenova-watchdog.timer` is `active`; S has no watchdog timer and no `zenova-school.service`; U `zenova.service` failed; S `zenova-org.service` failed.
- Repo units: `deploy/systemd/zenova.service` (template, `__STACK_DIR__`, oneshot, `After=docker.service network-online.target`), `zenova-school.service` (hard-coded `/home/p/deploy-school` + `docker-compose.vps.yml` — does NOT match S's real stack), `zenova-org.service`, `zenova-watchdog.sh`, `zenova-watchdog@.timer`.
- U: `zenova.service` failed, `zenova-watchdog.timer` active. S: `zenova-org.service` failed, no timer, `zenova-school.service` not installed.
- Containers carry `restart: unless-stopped`; reboot was NOT tested. Commands in `MUST_DO_BY_OWNER.md`.

## Phase 3 — BLOCKED on live; CLI tested on a scratch copy
- Break-glass CLI exists in the repo: `backend/scripts/reset_admin_password.py` (`--email`, `--role`, `--quiet`, `--output`; default `/data/OWNER_HANDOVER.txt`, 0600; forces password change, clears MFA, adds the old hash to password history, writes an audit row `ADMIN_PASSWORD_RESET`).
- FINDING: `backend/.dockerignore` excluded `scripts/`, so the deployed school backend image (`deploy-20261227-b88db0c`) did NOT contain the CLI. Fix: `.dockerignore` now excludes `scripts/*` but keeps `!scripts/reset_admin_password.py`. Derived image `zenova/backend:deploy-20261227c-b88db0c` (FROM the verified b image + the CLI) was built and checked on U: `/app/scripts/reset_admin_password.py` present, 0755, owner zenova. It IS now deployed on S (`ZENOVA_VERSION=deploy-20261227c-b88db0c`); the CLI is present and `--help` works in the live S container. The live reset was NOT run on the owner's account.
- Scratch test on S (`EVIDENCE/phase3-scratch-test.sh`, scratch Postgres + Redis, restored pre-deploy dump: 123 tables, 4 users): PASS. CLI output `Admin created: fb-test-recover@zenova.test`, handover file mode 600 (owner zenova uid 999, so NOT root-only yet). DB checks: `user_found True`, `pw_matches_handover True`, `must_change_password True`, `mfa_enabled False`, `is_active True`, `password_history_rows 1`, `audit_reset_rows 2`. Second reset: `new_pw_matches True`, `old_pw_rejected True`. Scratch containers removed. Log: `EVIDENCE/phase3-scratch.log`. Live data was not touched.
- CC admin recovery CLI is present in the CC container: `python -m app.cli` with `create-admin`, `reset-admin-password`, `reset-mfa`, `list-admins`, `status`. Not run on live.
- Root-only `/root/zenova-first-login/` cannot be created without sudo; the CLI writes as user `zenova` (uid 999), so the owner must move the file to `/root/zenova-first-login/` (0700/0600).
- Password from `docs/TWO_MACHINE_TEST_REPORT.md` must be treated as leaked; rotation + history cleanup listed in `MUST_DO_BY_OWNER.md`.

## Phase 4 — BLOCKED
`deploy/names.env` has only `.test` names; no `PUBLIC_DOMAIN`, no real domain, no Cloudflare token. LAN names work (`www.control.zenova.test`, `www.highschool1.zenova.test`) with the local CA.

## Phase 5 — PARTIAL
- Licence signing key: never read. Instructions: `docs/KEY_BACKUP_AM.md`.
- Backups: pre-deploy dumps exist on both machines and restore drills PASS. Nightly backup scripts are installed and test-run on both: U took 4.8s (CC dump 14 KB gz + licence data 6.9 KB tar.gz, sha256 OK); S took 37.5s (school dump 45 KB gz + server-data 26 KB + uploads 93 B, sha256 OK). Files are mode 600, backup dirs 700, retention 14 days. `BACKUP_ENCRYPTION_ENABLED` warns when `BACKUP_ENCRYPTION_KEY` is not set (S backups are plaintext on disk).
- Scheduling (systemd timers) and an off-machine target (USB/SMB/rclone) still need the owner: units are prepared on the hosts (`/home/john/fb-backup/systemd/`, `/home/p/fb-backup/systemd/`) → commands in `MUST_DO_BY_OWNER.md`. Restore steps: `BACKUP_RESTORE.md`.
- Permissions: U `.env` 600 john, `cc.key` 600; S `.env*` (except `.env.example` 644) 600 p; backup dumps 600; backup dirs 700. Fixed: licence volume and uploads volume ownership (see Phase 1.9).

## Phase 2/5 prepared files (owner installs with sudo)
- S `/home/p/fb-systemd/`: `zenova-school.service` (corrected for `/home/p/zenova-1.1.0` + both compose files), `zenova-watchdog.service`, `zenova-watchdog.timer`, `zenova-watchdog.sh` (repo script now accepts extra compose files and `ZENOVA_WATCHDOG_INSECURE_TLS=1` for the local https health URL).
- Backups: U `/home/john/fb-backup/systemd/zenova-backup.{service,timer}`, S `/home/p/fb-backup/systemd/zenova-backup.{service,timer}`.

## Phase 6 — BLOCKED (login pages checked on W; rest not done)
- On W the names do not resolve by themselves: router DNS (192.168.1.1) returns a Name with no Address and the hosts file has no zenova lines. A hosts/DNS entry is an owner step.
- Edge (channel msedge, default trust store, host-resolver-rules MAP only): `net::ERR_CERT_AUTHORITY_INVALID` for both `www.control.zenova.test` and `www.highschool1.zenova.test`; Windows Root store has no ZENOVA CA. Local root CA copied for the owner: `EVIDENCE/zenova-local-root.crt` (CN=ZENOVA Local Root CA, valid to 2036-12-17). Trust-disabling flags were not used in Edge.
- Login pages rendered in Chromium with `ignoreHTTPSErrors` only for this functional check (host-resolver-rules, no proxy):
  - CC login: HTTP 200, title "ZENOVA Directorate", Email + Password + Authenticator code fields, no horizontal overflow at 1366 and 390 px. Screenshots `EVIDENCE/screens/login/control-{1366,390}.png`.
  - School login: `/login`, title "ZENOVA - Smart School", English/አማርኛ toggle, Email/Employee ID, no horizontal overflow at 1366 and 390 px. Screenshots `EVIDENCE/screens/login/school-{1366,390}.png`.
- BUG FOUND + FIXED: the school login page requested `/api/v1/api/v1/setup/school-branding` (404) because `login/page.tsx` appended `/api/v1` to `getApiUrl()` which already ends in `/api/v1`; school name/logo fell back to the ZENOVA default. Fixed to `${BRANDING_API}/setup/school-branding`, `tsc --noEmit` exit 0, frontend rebuilt on U (`zenova/frontend:deploy-20261228-b88db0c`), shipped to S, S switched to `ZENOVA_VERSION=deploy-20261228-b88db0c` (backend tag = c image). After switch: backend/frontend healthy, https 307, `/api/v1/setup/school-branding` 200, login page shows "High School 1" with its logo (screenshots updated), only the expected pre-login 401 `/auth/me` remains. Small cosmetic note: at 390 px the footer "Protected by enterprise-grade security • 2026 High School 1" wraps to two lines.
- Still NOT done: logged-in role pass (no owner password), B1–B5 re-test, real-school-from-zero, phone test, mobile app.
- Evidence: `EVIDENCE/phase6-edge-and-login-pages.txt`, `EVIDENCE/screens/login/*.png`.
