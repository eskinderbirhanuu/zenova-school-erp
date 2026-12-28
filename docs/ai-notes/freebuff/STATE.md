# STATE — 2026-12-27 (final for this window)

Status: **PARTIAL** — Phase 1 deployed and verified on both machines; Phases 2, 3, 4, 6 BLOCKED on owner (sudo / TOTP / domain / cert import); Phase 5 partial.

## UPDATE 2026-12-28 ~08:40Z — U rebooted (11:23 EAT); conflict moved .6 -> .5; services healthy (Phase 1.17)
- U rebooted unplanned 2026-12-28 11:23 EAT (second reboot today). All `zenova-u-*` containers Up again by themselves (license/cc-backend/cc-frontend/cc-db healthy, caddy+dnsmasq up). `zenova.service` enabled+active, `zenova-watchdog.timer` active. CC https .240 -> 200, school https .6 -> 307, school /login 200, school health 200, CC health 200, licence `license/ping` (Host www.control.zenova.test) -> 200.
- Root cause unchanged: after the reboot networkd DHCP got `192.168.1.5` (journal 11:23:59 `DHCPv4 address 192.168.1.5/24 ... from 192.168.1.1`); router reverse-DNS names .5 `DESKTOP-O3TJKLF`. U now has `192.168.1.240/24` + `192.168.1.5/24`, default route `src .5`. `xo` still has no gateway; owner script not yet run.
- W now reaches S at `.6` (`ssh -F .ssh-config.local s hostname` -> pp; ARP .6 -> 48-89-e7-b0-e1-3b; ARP .5 -> 60-70-72-45-8a-f5 = U). So the .6 clash is gone for now, but U took .5 instead. Owner script updated (`EVIDENCE/owner-files/fix-u-ip6.sh`, sha256 `521e7be79d7b…`, 78 lines): adds gateway+DNS to `xo`, disables `systemd-networkd*`, re-applies `xo`, then removes any leftover DHCP address != 192.168.1.240 (`ip addr del`). Same file copied to U `/home/john/fb-fix-ip6.sh` (`521e7be7…`, `bash -n` OK). U has no `/home/john/fb-ip6-backup-*`, so it has not been run yet.
- S unchanged: `zenova-org.service` still enabled; `/home/p/fb-systemd/` files not installed; no zenova timers; S boot 04:51 EAT, networkd active, wlo1 .8 + .6.
- **BLOCKED** on owner `sudo bash /home/john/fb-fix-ip6.sh` on U.
- Evidence: `EVIDENCE/phase1j-post-reboot-ip5-conflict.txt`.

## UPDATE 2026-12-28 ~07:56Z — CC customer 7 activated; school suspend released (Phase 1.15)
- On U CC DB: `update customers set is_active=true where id=7 and school_code='HS1-R2'` → `UPDATE 1` (only that row). Licence 7 stayed ACTIVE. On S: backend restarted (healthy), nginx reloaded.
- S signed heartbeat → `received`; log: `Remote control: durable suspend released`, `license_status=active active=True`; `server_identities.remote_suspend=False` (message/at None). Licence check (cache + fresh): `valid=true`, `restrict_import=false`, `restrict_qr=false`, `restrict_nfc=true`, `restrict_id_card=true` (NFC/ID card are licence features, not suspend).
- S nginx: `/` 307, `/login` 200, health 200, branding 200; gated API without login 401 `Missing authentication token` (normal). CC customer 7 `last_seen_at=2026-12-28 07:57:08`; licence server `HS1-R2` active `last_verified_at=07:59:10`, 6 heartbeat rows. Not checked: a logged-in school page (no school password).
- Evidence: `EVIDENCE/phase1h-customer7-activated-suspend-released.txt`.

## UPDATE 2026-12-28 ~08:12Z — school login check on S: dashboard is not in View only mode (Phase 1.16)
- One temporary ADMIN user was created on S for the test and removed afterwards (users back to 4; user_roles/notifications/audit rows from the test deleted; login with deleted account → 401).
- Headless Chromium on W logged in via `https://www.highschool1.zenova.test/login` → `/admin/dashboard`. All dashboard APIs 200 (`/auth/me`, `/notifications`, `/dashboard/trends`, `/dashboard/overview`, `/setup/wizard-status`). No "view only / restricted / suspended / licence invalid" text on the page. State-changing `PUT /api/v1/users/me/preferences` → 200 (would be 403 "View only mode" if restricted).
- Screenshot: `EVIDENCE/screens/login/school-admin-dashboard-after-customer7.png`; record `EVIDENCE/phase1i-school-login-dashboard-check.txt`. Temp test password never printed.

## UPDATE 2026-12-28 ~07:15Z — 192.168.1.6 conflict: root cause found, U fix BLOCKED on owner sudo
- Root cause: `systemd-networkd` is enabled+active on U and S with `/run/systemd/network/zzzz-dracut-default.network` (`DHCP=yes` for every non-loopback link). On U networkd's DHCP client gets `.6` (journal 08:23:36; default route `src .6`); NetworkManager `xo` holds static `.240/24` with no gateway. On S networkd gets `.8`; `xo` holds static `.6/24` + gateway `.1`.
- Fix NOT applied: needs root on U (`nmcli`/`systemctl` polkit = auth; tool refuses sudo). Owner script ready on U: `/home/john/fb-fix-ip6.sh` (repo `EVIDENCE/owner-files/fix-u-ip6.sh`, sha256 `5f7ee4af54c0692c…`): adds gateway `.1` + DNS to `xo`, disables `systemd-networkd*`, re-applies `xo`, prints checks. Expected U after: only `.240`, default route `src .240`, networkd disabled/inactive. Router reservation `.6`→S MAC / `.240`→U MAC recommended.
- W check now (07:15Z): `.6` → S (`ssh -F .ssh-config.local s hostname` = `pp`, host key `LndnNHEOUgT…` matches W known_hosts `.6`; HTTPS 307 → `/login`); `.240` → U (`ssh ... u hostname` = `john`; HTTPS 200). ARP `.6`→`48-89-e7-b0-e1-3b` (S), `.240`→`60-70-72-45-8a-f5` (U). No known_hosts change needed. U still shows `.6` until owner runs the script.
- Evidence: `EVIDENCE/phase1g-ip6-fix-status.txt`.

## UPDATE 2026-12-28 ~06:57Z — LAN IP conflict on 192.168.1.6 (finding)
- 192.168.1.6 is on BOTH hosts: U (`john`) has it dynamic on Wi-Fi `wlx607072458af5` (DHCP default route src .6, plus static .240); S (`pp`) has it static secondary on `wlo1` (plus dynamic .8). The "changed host key" on .6 was U's sshd (ECDSA XanUt… = root@john), not a foreign device. W's ARP for .6 points to U's MAC 60:70:72:45:8a:f5; HTTPS .6 returns U's Caddy 200, not S's 307.
- Read-only check only; known_hosts and router not changed. Owner: give U .240 only and S .6 (or router reservations); see MUST_DO_BY_OWNER. Evidence: `EVIDENCE/phase1f-ip6-conflict.txt`.

## UPDATE 2026-12-28 ~06:52Z — v3 heartbeat review (Phase 1.12)
- v2/legacy paths unchanged from b88db0c. Nonce table: added only after valid HMAC + timestamp; now TTL 15 min (skew + replay window) and hard cap 4096 (evict nearest expiry); ASCII nonce check (8..128 chars). Small cleanups in `_verify_heartbeat_v3`. Two new tests; pytest 54 passed (W and image).
- Clean image rebuilt `zenova/license-server:deploy-20261228e-b88db0c` (id `d7f438e15287...`), deployed; backups `*bak-fb-20261228e-pre-review`; healthy, 0 errors, ping 200; tamper suites v2 (200 + 6×401) and v3 (200 + 8×401); synthetic rows 0; real S heartbeat `received` (last_seen 06:50:51Z). Customer 7 still `is_active=f`.
- Note: SSH alias `s` (192.168.1.6) reported a changed host key; S (`pp`) answered at 192.168.1.8 with the trusted S key. known_hosts not changed.
- Evidence: `EVIDENCE/phase1e-heartbeat-v3-review.txt`.

## UPDATE 2026-12-28 ~06:45Z — clean licence image rebuild (Phase 1.11)
- U network OK (pypi 200, Docker Hub reachable). Licence image rebuilt clean from `/home/john/fb-src-b88db0c.tar.gz` (`license-server/`) + the v3 patch; diff vs branch = only `app/main.py` + new `tests/test_heartbeat_v3.py`. Single-stage `FROM python:3.12-slim` (no derived `FROM zenova/...` layer).
- New tag `zenova/license-server:deploy-20261228d-b88db0c` (id `sha256:e744b2674440...`, 321 MB, uid 999); pytest inside the image 52 passed; deployed file sha256 prefix `703bb6ce9e789918` == committed. Compose backup `docker-compose.yml.bak-fb-20261228d-pre-clean`, sqlite backup `zenova_cloud.db.bak-fb-20261228d-pre-clean`; container healthy, 0 errors, ping 200.
- Re-verified on the clean image: v2 tamper (200 + 6×401) and v3 tamper (200 + 8×401) over the public name; synthetic rows cleaned (0); real S heartbeat `received`, `last_seen` 06:40:35Z; only real `HS1-R2` rows. `remote_suspend` still True (CC customer 7 `is_active=f`, open finding unchanged).
- Rollback images kept: `deploy-20261228c-b88db0c` (previous derived), `deploy-20261227-b88db0c` (base). Evidence: `EVIDENCE/phase1d-licence-clean-rebuild.txt`.

## UPDATE 2026-12-28 ~06:27Z (09:27 EAT) — Phase 2 status
- U `zenova.service`: installed + enabled (owner fix); ran at boot 08:25:44 EAT, exit 0, WorkingDirectory=/home/john/zenova-deploy; U watchdog timer active (every 2 min, exit 0). U auto-start DONE.
- S: `zenova-school.service`, `zenova-watchdog.timer` not installed; `zenova-org.service` still enabled+failed; S reboot test pending. Backup timers on U and S not installed. All still need owner sudo.
- CC customer 7 still `is_active=f`; S `remote_suspend=True` (licence 7 ACTIVE). Owner action pending.
- Evidence: `EVIDENCE/phase2-systemd-state-20261228.txt`.

## UPDATE 2026-12-28 ~06:25Z — Caddy licence routing + v3 heartbeat
- U Caddyfile (`/home/john/zenova-deploy/caddy/Caddyfile`, backup `Caddyfile.bak-fb-20261228`): `/api/v1/heartbeat`, `/api/v1/heartbeat/*`, `/api/v1/license/*` → `license-server:8000`; `/api/*` → `cc-backend:8001` (plural `/api/v1/licenses/*` stays on CC); UI → `cc-frontend:3001`; same in alias and LAN `:8080` blocks. `caddy validate` OK; applied with `docker restart zenova-u-caddy` (`caddy reload` impossible: `admin off`).
- Public-name checks (W `--resolve`): `/api/v1/license/ping` 200 (was 404), `/api/v1/heartbeat` GET 405 / POST bad sig 401 (was 404), `validate-public` still CC (422 on empty body), `/api/v1/health/live` 200, CC `/` 200, alias ping 200, LAN :8080 200.
- Fixed from routing: U `LS_HEARTBEAT_SECRET` (=S `SYNC_SECRET`, hash `c3bdd70a9492` len 64, backup `.env.fb-bak-20261228-pre-hbsecret`); `license-server/app/main.py` now accepts heartbeat v3 (nonce + unix ts + raw body hash; v2/legacy kept); new `license-server/tests/test_heartbeat_v3.py`; `pytest license-server/tests` 52 passed; derived image `zenova/license-server:deploy-20261228c-b88db0c` deployed (compose backup `docker-compose.yml.bak-fb-20261228`; sqlite backup in volume). Old image kept.
- S real heartbeat now `received` (`last_seen` 06:18:13Z, real `HS1-R2` rows in licence DB); S verify over public name: `valid=True`, contract `license/school-verify`.
- Tamper tests over public name (v2: 7 cases; v3: 9 cases incl. replay nonce) all as expected (valid 200, rest 401); synthetic rows cleaned; 0 errors.
- OPEN FINDING (pre-existing): CC customer 7 `is_active=f` → CC heartbeat returns `control.suspend=true` → S keeps `remote_suspend=True`. Licence 7 ACTIVE. Owner: activate customer 7 in CC UI.
- Evidence: `EVIDENCE/phase1c-licence-routing-heartbeat-v3.txt`.

## UPDATE 2026-12-28 ~05:55Z
- Phase 6 partial on W (headless Edge/Chromium via host-resolver-rules; no hosts file change): Edge → `ERR_CERT_AUTHORITY_INVALID` on both names (CA not in Windows Root store); router DNS returns no Address for the names. Login pages render with TLS ignored: CC 200 (Email/Password/Authenticator), school /login 200 (English/አማርኛ, Email/Employee ID), no horizontal overflow at 1366 and 390 px. Screenshots `EVIDENCE/screens/login/`.
- BUG FOUND + FIXED: school login called `/api/v1/api/v1/setup/school-branding` (404) → school name/logo missing. Fixed in `frontend/src/app/(public)/login/page.tsx`; tsc exit 0; frontend rebuilt on U as `zenova/frontend:deploy-20261228-b88db0c`; shipped (79MB gz) and S switched to `ZENOVA_VERSION=deploy-20261228-b88db0c` (backend tag alias of c). After switch: healthy, https 307, branding 200, login shows "High School 1" + logo; probe shows only expected 401 /auth/me.
- Root CA copied to `EVIDENCE/zenova-local-root.crt` for the owner.

## UPDATE 2026-12-28 ~05:45Z
- Signed heartbeat receiver test on U licence container (v2 scheme): valid sig → 200 received; tampered body/ts, stale ts, bad/missing sig, wrong X-Server-ID → 401; synthetic rows cleaned.
- Fixed: `zenova-u_license-data` volume was root-owned while new licence image runs uid 999 → SQLite readonly (38 error lines); chown via helper container + `docker restart zenova-u-license`; valid heartbeat now 200, 0 errors. Same fix for S `zenova-school1_uploads` (was root-owned, empty) → `/app/uploads` writable.
- Permissions: backup dumps 664→600, backup dirs 775→700 on U and S.
- Nightly backup scripts + units prepared on both hosts and test-run OK (U 4.8s: cc 14336B gz + license-data 6876B; S 37.5s: school 45130B gz + server-data 25907B + uploads 93B; sha256 + gzip checks OK). S boot unit + watchdog files in `/home/p/fb-systemd/`.
- Repo edit: `deploy/systemd/zenova-watchdog.sh` (optional extra compose files + `ZENOVA_WATCHDOG_INSECURE_TLS=1`).
- Evidence: `EVIDENCE/phase1b-heartbeat-perms-backup.txt`, `EVIDENCE/nightly-backup-{U,S}.sh`, `EVIDENCE/owner-files/*`.

## UPDATE 2026-12-28 ~05:40Z
- **U rebooted unplanned at 05:23Z and came back by itself** (boot 08:23:06 U local): all containers returned healthy with `restart: unless-stopped`, CC https 200, `app.cli status` OK. S stayed up during the outage (https 307, live 200). Evidence: `EVIDENCE/phase2-u-reboot.txt`.
- **S switched to `deploy-20261227c-b88db0c`** (backend c has `/app/scripts/reset_admin_password.py`; frontend c = alias of b). Healthy, CLI `--help` OK, nginx needed `-s reload` after backend recreate (502→307), heartbeat 05:29:50Z delivered, CC customer 7 seen, licence 7 ACTIVE.
- Phase 3: scratch test of `reset_admin_password.py` PASS on a copy of the school DB (`EVIDENCE/phase3-scratch.log`). Finding: `backend/.dockerignore` excluded `scripts/`, so the live S image lacks the CLI. Fixed `.dockerignore`; built derived image `zenova/backend:deploy-20261227c-b88db0c` on U (has `/app/scripts/reset_admin_password.py`) before U went offline; NOT shipped to S yet. `zenova/frontend:deploy-20261227c-b88db0c` tag alias exists on S (points at b image).
- CC recovery CLI confirmed in CC container (`python -m app.cli`: create-admin, reset-admin-password, reset-mfa, list-admins, status).
- Phase 2 read-only evidence: all U/S containers `restart: unless-stopped`; docker+containerd enabled; U watchdog timer active; S no timer; U zenova.service failed, S zenova-org.service failed.
- Phase 4 plan written: `PUBLIC_ACCESS_PLAN.md`.
- New/changed files this round: `backend/.dockerignore`, `docs/ai-notes/freebuff/PUBLIC_ACCESS_PLAN.md`, `EVIDENCE/phase3-scratch-test.sh`, `EVIDENCE/phase3-scratch.log`; DEPLOY_REPORT/LOG/MUST_DO_BY_OWNER updated.
- Code changes are NOT deployed to U or S (only docs + `.dockerignore` fix + the unshipped image c).

- Branch: `freebuff/deploy-2026-12-27` @ worktree `ZENOVA.worktrees/freebuff-deploy`
- Deployed SHA: `b88db0c` (`origin/integration/2026-12-26`); U images tag `deploy-20261227-b88db0c`; S tag `deploy-20261227c-b88db0c` (same code + recovery CLI script in backend; frontend c is a tag alias of b)
- U: CC backend/frontend + licence on new images, healthy, https 200. Compose backup `docker-compose.yml.bak-fb-20261227`.
- S: `ZENOVA_VERSION=deploy-20261227c-b88db0c`, backend/frontend healthy, https 307, licence valid, heartbeat reported.
- Rollback rehearsed on both (old images healthy, then forward).
- Open (owner): systemd install + reboot test; licence suspend/revoke chain tests (CC admin TOTP); login recovery run + leaked password rotation; public domain/Cloudflare; backup timers + encryption key; CA import on W + phone DNS.
- Deliverables: `DEPLOY_REPORT.md`, `ROLLBACK.md`, `BACKUP_RESTORE.md`, `MUST_DO_BY_OWNER.md`, `LOG.md`, `docs/KEY_BACKUP_AM.md`, `EVIDENCE/*`.
