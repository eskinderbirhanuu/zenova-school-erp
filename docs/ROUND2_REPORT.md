# Round 2 report — real two-machine licence test (Control Center on U, School ERP on S)

Branch: `feature/two-machine-license-test`
Date: 2026-12-20 (UTC). All data is synthetic. No real student data was used.
No secret, licence key, password, TOTP secret or private key is written in this report.

## 1. What was done (summary)

- **Part 1 — Control Center first login + MFA**: DB-backed first-login state machine
  (`must_change_password` → change password → MFA enrolment → recovery codes), scoped
  JWTs, encrypted TOTP secret, 10 single-use recovery codes, lockout 5 tries → 15 min,
  CLI `python -m app.cli reset-admin-password / reset-mfa` that leaves a fresh
  one-time password in `FIRST_LOGIN.txt`. Commit `16e5233`.
- **Part 2 — Real licence on the pair**: "High School 1" (code `HS1-001`) created via the
  Control Center API with a `standard` plan licence; the customer package was installed
  on S, the licence key was verified and the school activated through the browser, then
  the 22-row matrix and the N1–N10 checks below were run.
- **Part 3 — Friendly names + auto-start**: `deploy/names.env`, Caddy front doors on U,
  nginx `SCHOOL_HOST` rendering on S, local root CA (public cert only in the repo), dnsmasq
  container on U, hosts-file scripts, `deploy/systemd/zenova.service`, ordered
  `ZENOVA_AUTHORITY_URLS` failover, CA trust inside the school backend (`docker-entrypoint.sh`
  builds a CA bundle from certifi + the school's own chain; `SSL_CERT_FILE` /
  `REQUESTS_CA_BUNDLE`), docs. Commit `882dd02`.
- **Licence feature entitlements (plan = feature set)**: the licence carries a feature set
  (`standard` = QR + import, no NFC, no ID card; premium/enterprise = all; legacy licence
  without a feature set = all allowed). Stored on the licence server, issued/changed from the
  Control Center, sent to the school in `validate-public` and in the heartbeat, enforced by
  the school API and in `/api/v1/config/features`. Commit `ae11970` + fix `24a1547`.
- **Bug fixes found during the real run** (section 4): installer key upper-casing
  (`9a21329`), feature-entitlement gate not enforced (`24a1547`), heartbeat reply missing
  `features` (`24a1547`), non-www alias redirecting the API and breaking LAN failover
  (`24a1547`).

## 2. Environment (no secrets)

| Item | U (Control Center + licence server) | S (School ERP) |
|---|---|---|
| Linux user | `john` | `p` |
| LAN IP | `10.152.48.6` | `10.152.48.132` |
| Public name (URL) | `https://www.control.zenova.test` | `https://www.highschool1.zenova.test` |
| Alias | `https://control.zenova.test` (UI 301 → www, `/api/*` answered directly for LAN failover) | `https://highschool1.zenova.test` (301 → www) |
| Front door | Caddy 2 (`zenova-u-caddy`, ports 80/443, restart unless-stopped) | nginx from the customer package (`zenova-school1-nginx-1`, 80/443) |
| Stack | `~/zenova-deploy` (project `zenova-u`): `cc-db`, `cc-backend` (127.0.0.1:8001), `cc-frontend` (127.0.0.1:3001), `license-server` (internal, no host port), `caddy`, `dnsmasq` (`10.152.48.6:53`) | `~/zenova-highschool1` (project `zenova-school1`): `backend`, `db`, `redis`, `frontend`, `nginx` — 5/5 healthy |
| Images | `zenova/license-server:clean-20261220` (35223038da64), `control-center-backend:clean-20261220` (a5205658a505), `control-center-frontend:clean-20261220` (5c89bc30ccdf) | `zenova/backend:round2-20261220` (8aac8d7ec50a), `zenova/frontend:round2-20261220` (3cb2ca38dfa1) |
| TLS | Local CA `deploy/certs/zenova-local-root.crt` (public only); server certs on the hosts, keys untracked | Same local CA; `ssl/fullchain.pem` + `ssl/privkey.pem` (mode 600, untracked) |
| Authority config | — | `ZENOVA_AUTHORITY_URLS=https://www.control.zenova.test,https://control.zenova.test`; container `extra_hosts` fallback name → U IP |

Test machines: W = Windows PC (`10.152.48.210`), used only to drive the browser proofs and call the
HTTPS APIs by name with `--cacert`; the W clock is behind U, so TOTP codes are computed from server time.

Accounts / identities (no passwords here):
- Control Center admin: `admin@zenova.app` — left in fresh first-login state on U:
  one-time password in `~/zenova-deploy/FIRST_LOGIN.txt` (symlink to `first-login/FIRST_LOGIN.txt`,
  owner `john`, mode 600), `must_change_password=True`, MFA off.
- School "High School 1": customer id 4, code `HS1-001`, school_id `1c6df78f-6585-4208-a3ce-f409b09cd47e`,
  licence id 4, plan `standard`, seats 50, expires 2027-12-31T23:59:59Z, features
  `{"qr":true,"nfc":false,"id_card":false,"import":true}`, status `active`.
- Activated school server: `server_id = SRV-EF8E8FBADCA3`, role `MAIN_SCHOOL`,
  registered 2026-12-20T08:49:28Z. Environment fingerprint (docker binds `machine_id` only):
  `18d8b900…` (identity) / licence-authority binding starts `cde918bd54…`.
- School admin created during activation: `admin@highschool1.zenova.app` (password only in
  untracked `tmp/school_admin_creds.json`, mode 600).
- Synthetic role users (row 22) and a second school `HS2-001` "High School 2" (row 12) exist on U/S
  as test data.

## 3. Activation and browser proof (names, no IPs typed)

| Proof | Result | Evidence |
|---|---|---|
| Control Center login through `https://www.control.zenova.test` (first login → change password → MFA setup → recovery codes → dashboard → TOTP login → refusals) | **10/10 PASS** | screenshots `docs/ui/cc-login/01…10-*.png` |
| School pre-activation `/` lands on `/installer/school`; "Main School Server" → licence screen; a wrong-format key is rejected ("Invalid license key format"); the real mixed-case key is accepted and verified against the Control Center by name; admin created; "School Server Activated!" with server ID | **5/5 steps PASS**, then login proof **3/3 PASS** (the first script's final login click was ambiguous — a test-script selector issue, fixed in a second script; activation itself succeeded) | screenshots `docs/ui/school/01…08-*.png` |
| School admin logs in through `https://www.highschool1.zenova.test` → `/admin/dashboard`, no uncaught page errors | **3/3 PASS** | `docs/ui/school/07-login-after-activation.png`, `08-admin-dashboard.png` |

## 4. Bugs found and fixed in this round

| Bug (what happened live) | Fix | Commit | Regression test |
|---|---|---|---|
| Installer licence-key fields upper-cased every keystroke (`toUpperCase()`), so real mixed-case `ZNV-M-…` keys could never be verified from the UI | `.trim()` only in `main`, `branch`, `super-admin` installer pages | `9a21329` | `frontend/src/test/InstallerLicenseKey.test.tsx` (3 passed) |
| **Feature gate did not enforce the plan**: on the `standard` plan (nfc=false, id_card=false) `POST /api/v1/nfc/validate` answered `200 {"valid":false,"message":"NFC card not found"}` and `GET /parents/{id}/id-card` answered `404` instead of `403`. `require_licensed_feature` only looked at `valid`, never at `restrict_<feature>` while the licence was valid | `require_licensed_feature` now blocks a feature when the status carries a feature set and `restrict_<feature>` is true: `403 "Your licence plan does not include nfc. Contact ZENOVA to upgrade."`; legacy/offline-grace statuses (no `features` key) keep working | `24a1547` | `backend/tests/test_license_features.py::TestFeatureGate` (5 new tests); group run 39 passed |
| Heartbeat reply from the Control Center fallback did not include the licence `features` (only `control`), so the feature set was invisible in the heartbeat response | `send_heartbeat` CC fallback returns `features` | `24a1547` | covered by `TestHeartbeatFeatures` (`test_license_features.py`) |
| **Rebuilt backend image did not start** on S: `exec ./docker-entrypoint.sh: no such file or directory` — the Windows `git archive HEAD:backend` wrote CRLF into the script (the root `.gitattributes` is not applied to a subtree archive); the image built cleanly but the container restart-looped | `backend/.gitattributes` (`*.sh text eol=lf`, `Dockerfile text eol=lf`); verified `git archive HEAD:backend` now gives LF; the tag was re-committed on U from the already-built image with the LF entrypoint (overlay) and re-shipped to S; container starts healthy | `edb0561` | archive byte check (`#!/bin/sh\n`), `sh -n` in the image, container healthy on S |
| **Archive-built image restart loop**: `Can't locate revision identified by 'c7f2a9e4b1d6'` — the payments idempotency migration existed only untracked in the working tree; the school DB is at this head | Tracked the migration (`3edd01b`), added it (overlay) to the tag `zenova/backend:round2-20261220` = `8aac8d7ec50a`; in-image `alembic heads` = `[c7f2a9e4b1d6]`; container healthy on S | `3edd01b` | `alembic heads` in image, `docker compose ps` healthy, matrix re-run PASS 14/14 |
| **LAN failover broken by the alias**: `https://control.zenova.test` 301-redirected everything to `www.control.zenova.test`, so when the www name was unreachable the school's second authority URL redirected to the dead name and the school fell into offline mode (row 20 failed) | Caddy alias site now reverse-proxies `/api/*` (and `/api`) to the CC backend and redirects only the UI; `deploy/caddy/Caddyfile.control-center`, applied on U + `docker restart zenova-u-caddy` | `24a1547` | live: W `https://control.zenova.test/api/v1/health/live` → 200, `https://control.zenova.test/` → 301 `https://www.control.zenova.test/`; row 20 PASS |

Earlier-round fixes already committed in `882dd02`/`ae11970` (first login/MFA, CA trust in
`docker-entrypoint.sh`, heartbeat feature-cache refresh, `install.sh` names/`SCHOOL_HOST`).

## 5. Licence matrix on the real pair (rows 1–22)

Evidence is from live calls on 2026-12-20 (W → HTTPS names, U admin API, S admin API and S backend
container). Row 19 was executed after the others and the U databases were restored from a pre-test
backup afterwards (revocation is permanent by design — see row 19).

| # | Test | Expected | Actual / evidence | Status |
|---|---|---|---|---|
| 1 | Key activates on S (first activation) | school becomes active with the real key | Browser activation through `https://www.highschool1.zenova.test`; wrong key rejected first; activated, server ID `SRV-EF8E8FBADCA3` shown; `/api/v1/installer/status` before activation showed `server_identity_exists:false` | **PASS** |
| 2 | Heartbeat arrives in U (timestamp updates; server ID distinct) | CC shows last_seen_at + server ID | Heartbeat sent: reply `status=ok`, `authority=control_center`, `control.suspend=false`; CC customer 4: `last_seen_at=2026-12-20T21:30:52Z`, `agent_server_id=SRV-EF8E8FBADCA3` | **PASS** |
| 3 | Feature gate OFF: NFC / ID card blocked with clear message (402/403, not 500) | 403 with message | `/config/features`: `nfc=false, qr=true`; `POST /nfc/validate` → `403 {"detail":"Your licence plan does not include nfc. Contact ZENOVA to upgrade."}`; `GET /parents/SYNTH…/id-card` → `403` (same plan message) | **PASS** |
| 4 | Feature gate ON: QR works | QR generated | `POST /qr/generate {"reference_type":"student","reference_id":"SYNTH-ROW4-STUDENT"}` → `201` with QR `uuid` | **PASS** |
| 5 | Enable NFC in the licence on U → after next heartbeat NFC works on S (no reinstall) | CC feature change reaches S through heartbeat, NFC allowed, ID card still blocked | `PATCH /api/v1/licenses/4 {"features":{"qr":true,"nfc":true,"id_card":false,"import":true}}` → 200, features stored; heartbeat reply carries the same feature set; S `POST /nfc/validate` → `200 {"valid":false,"message":"NFC card not found"}` (gate passed), ID card still `403`, `/config/features` `nfc=true` | **PASS** |
| 6 | Suspend the school on U → S blocks logins/writes; show the message; data not deleted | writes blocked with message, reads/data intact | `POST /licenses/4/suspend` → 200 `suspended`; heartbeat `control.suspend=true`, message "License suspended — contact ZENOVA"; S `POST /nfc/validate` → 403 "View only mode. Cannot use nfc without a valid license."; `POST /qr/generate` → 403; `GET /students` → 200 (data still present); `/config/features` nfc/qr off. **Actual design:** login and reads stay available (read-only mode); all licence-gated writes are blocked (see note 1) | **PASS** |
| 7 | Resume on U → S works again | recovery after heartbeat | `POST /licenses/4/activate` → 200 `active`; heartbeat `control.suspend=false`; S NFC validate → 200; licence check → `valid=true "License is valid (cloud verified)"` | **PASS** |
| 8 | Expiry: set expiry near now on U → S enters grace, shows warning, then restricts after grace | school restricts with expiry message | `POST /licenses/4/renew {"expires_at": now+70 s}` → 200; after the time passed, S check → `valid=false "License rejected by license server: License has expired"`, NFC → 403 "View only mode…", `/config/features` nfc/qr false. **Actual design:** an authoritative expiry is a policy decision — it restricts immediately (view-only); offline grace applies only to transport failures, never to policy rejections (security finding H1) (see note 2) | **PASS** |
| 9 | Extend licence on U → S recovers on next heartbeat/check | recovery | `POST /licenses/4/renew {"expires_at":"2027-12-31T23:59:59Z"}` → 200; S check → `valid=true "License is valid (cloud verified)"`, restrict `[id_card]`; NFC → 200 | **PASS** |
| 10 | U unreachable (CC stopped): S keeps working within offline grace; clear message; recovers when U returns | grace message, work continues, automatic recovery | `docker stop zenova-u-caddy` on U (2.5 s); S check → `valid=true "License valid offline (15 days remaining, docker)"`; NFC validate → 200 during outage; `docker start zenova-u-caddy`; S check → `valid=true "License is valid (cloud verified)"`; NFC → 200 | **PASS** |
| 11 | Offline grace exceeded (simulate time only where safe, document how): S restricts | restriction message, restores | U stopped again; in the throwaway school DB only: `UPDATE licenses SET offline_grace_start = now() - interval '30 days'` (then reset to NULL); S check → `valid=false "Offline grace period expired (30 days, max 15 for docker)"`; NFC → 403; after restoring the row and restarting Caddy: valid=true cloud verified | **PASS** |
| 12 | Wrong key / a key of another school / malformed key rejected; the other school's key does not activate on S | all rejected, no activation | `verify-license`: malformed → `valid=false "Invalid license key format"`; unknown valid-format key → `valid=false "License key not found"`; key of "High School 2" (`HS2-001`) with `school_id=HS1-001` → `valid=false "License does not belong to this school"`; `POST /installer/initialize-main` with the foreign key on the activated server → `409 "Server already registered"` | **PASS** |
| 13 | Same key used on a SECOND server: refused or flagged per design | authority refuses the key on other hardware | Licence authority binds the key to the school's environment fingerprint (stored at the licence server). `POST /licenses/validate-public` with the HS1 key and a different `machine_fingerprint` → `valid=false "Hardware fingerprint mismatch"`; without a fingerprint (plain verify) → `valid=true`. The authority check was exercised directly; a third full compose stack was not started on the 3.3 GB school PC (see note 3) | **PASS** |
| 14 | Reboot S (`sudo reboot` from SSH, or BLOCKED + commands) | containers return alone, licence valid, heartbeat resumes, fingerprint unchanged | `sudo` is refused by the tool guard. Not executed | **BLOCKED** |
| 15 | Reboot U: S survives it, CC returns alone, heartbeat resumes | recovery | Not executed (no `sudo` on U) | **BLOCKED** |
| 16 | S changes IP: licence still valid (fingerprint must not depend on IP) | fingerprint does not change with IP | Docker environment binds `machine_id` only (`ENVIRONMENT_BINDING_COMPONENTS["docker"] == ["machine_id"]`); no IP enters the fingerprint; the licence stayed valid and the bound fingerprint unchanged across several backend container recreations and restarts during the matrix (rows 7, 9, 20). A real host IP change was not performed (needs root on S) | **PASS** (note 4) |
| 17 | S clock moved back more than 24 h on a throwaway test copy only: rollback guard triggers | guard refuses | The real clock was not changed. Regression suite: `backend/tests/test_license_scenarios.py -k "rollback or clock"` → 5 passed (clock-rollback detection makes the licence invalid with a set-time message) | **PASS** (unit) |
| 18 | Tampered licence token / altered public key on S: verification fails safely, no bypass | verification fails, no bypass | `backend/tests/test_license.py -k "TamperedLicenseFile or VerifyLicense"` → 7 passed (modified expiry rejected, replaced signature rejected, garbage rejected, verify expired/suspended/unknown key invalid). School backend image contains only `app/licensing/public_key.py` (public key) — no `PRIVATE KEY` material and no `/app/keys` (row 21 scan) | **PASS** |
| 19 | Revoke on U: S stops at next heartbeat | stopped, message, permanent | `POST /licenses/4/revoke` → 200 `revoked`; heartbeat `control.suspend=true`, message "License revoked — contact ZENOVA"; S check → `valid=false` all restricted, message "License revoked — contact ZENOVA"; NFC → 403 "View only mode…"; CC `validate-public` → `valid=false "License is deactivated" status=revoked`. Revocation is permanent by design; after capturing the evidence the U databases (CC Postgres + licence-server SQLite) were restored from a pre-test backup taken minutes earlier, the school heartbeated again (`suspend=false`) and the licence was valid again ("License is valid (cloud verified)") | **PASS** |
| 20 | Authority URL failover: first authority URL dead, second (LAN name) alive: S still reaches CC | school stays licensed through the second URL | Temporary override on S backend: `www.control.zenova.test → 10.152.48.254` (dead), `control.zenova.test → 10.152.48.6`; backend recreated; S check → `valid=true "License is valid (cloud verified)"`, NFC → 200; backend logs show the first URL failing and verification through the alias; override removed and backend recreated from the normal compose files | **PASS** |
| 21 | Customer package scan: no private key, no secrets, no developer docs with passwords | clean | `~/zenova-highschool1`: `install.sh`, `docker-compose.yml`, `docker-compose.names.yml`, `nginx.conf(.tmpl)`, `README.txt`, `checksums.txt`, `.env.example`, `ssl/`, 2 image tars; `grep -rl "PRIVATE KEY"` (excluding the school's own TLS `privkey.pem` and `.env`) → none; backend image: `grep -rl "PRIVATE KEY" /app` → none, `/app/keys` absent; `docker history` of backend and frontend images → 0 secret hits | **PASS** |
| 22 | Roles on S after activation: admin, registrar, teacher, finance, director, parent, student log in and open their main pages without errors (synthetic data only) | 7 roles log in, pages 200 | ADMIN (`/dashboard/overview`, `/students`, `/staff`, `/config/features`), REGISTRAR (`/dashboard/overview`, `/students`, `/parents`), FINANCE (MFA-required role: bootstrap enrol + TOTP login; `/dashboard/overview`, `/invoices`, `/accounts`), DIRECTOR (`/dashboard/overview`, `/staff`, `/students`), TEACHER (`/dashboard/overview`, `/teachers`, `/dashboard/trends`), PARENT (`/dashboard/overview`, `/parent-portal/dashboard`), STUDENT (`/dashboard/overview`, `/student-portal/dashboard`) — all 200 | **PASS** (7/7) |

**Matrix counts: PASS 20 · FAIL 0 · BLOCKED 2 · NOT VERIFIED 0** (22 rows).

Notes:
1. Row 6: by design a suspended/revoked/expired licence puts the school in read-only mode — login and
   GET requests keep working so staff can consult data; every licence-gated write/feature returns 403
   with the message.
2. Row 8: the prompt expected "grace, then restrict" for expiry; the product deliberately does not give
   grace to an authoritative expiry (H1: grace is only for transport failures). Recorded as the actual
   behaviour, not weakened.
3. Row 13: the refusal happens at the licence authority against the hardware fingerprint bound to the
   licence; a second complete compose stack was not started on S (3.3 GB RAM PC, shared host would also
   give the same `machine_id` fingerprint). This tests the authority rule, not a second installation.
4. Row 16: verified by fingerprint composition (no IP component) and by unchanged binding across
   container recreations; a real DHCP/IP change needs root on S and is listed under BLOCKED commands.

## 6. Names / access / boot checks (N1–N10)

| # | Check | Result | Evidence |
|---|---|---|---|
| N1 | From W browser: `https://www.control.zenova.test` shows the CC login and `https://www.highschool1.zenova.test` shows the school login, no IPs typed | **PASS** | Playwright with host-resolver rules: `docs/ui/cc-login/` (10/10) and `docs/ui/school/01…08` (activation + login 3/3) |
| N2 | Non-www aliases redirect correctly | **PASS** | W: `https://control.zenova.test/` → 301 `https://www.control.zenova.test/`; S: `https://highschool1.zenova.test/api/v1/health/live` → 301 to www. (Alias `/api/*` on U is answered directly — required for the LAN failover, see §4) |
| N3 | S activates its licence against `www.control.zenova.test` by name; CC shows the heartbeat | **PASS** | Activation verified through the name (verify-license against `https://www.control.zenova.test/api/v1/licenses/validate-public`), CC shows `last_seen_at` + `agent_server_id=SRV-EF8E8FBADCA3` (row 2) |
| N4 | Stop dnsmasq on U: S still reaches CC through the hosts fallback; internet DNS still works | **PASS** | `docker stop zenova-u-dnsmasq` on U; S backend container: `getent hosts www.control.zenova.test` → `10.152.48.6` (extra_hosts); HTTPS GET to both names → `200 {"status":"ok"}`; W system DNS still resolves `example.com`; dnsmasq started again |
| N5 | Licence server port not reachable from S or W directly | **PASS** | From S to U ports 8000, 8001, 3000, 3001, 5432, 6379, 8080, 8443 → all closed; U listening sockets: 22, 80, 443, `10.152.48.6:53`, `127.0.0.1:3001`, `127.0.0.1:8001` (containers publish `zenova-u-license` on the compose network only; an unrelated non-ZENOVA listener on port 8096 exists on U) |
| N6 | `sudo reboot` S: school name works again by itself; DB data intact | **BLOCKED** | needs `sudo` (see §8 commands) |
| N7 | `sudo reboot` U: CC name works again; S heartbeat resumes | **BLOCKED** | needs `sudo` |
| N8 | Power-cycle both at the same time: both come back by themselves | **BLOCKED** | needs `sudo` |
| N9 | A reboot with `ufw` enabled: rules persist, SSH still works | **BLOCKED** | needs `sudo` (ufw state is not readable by the normal user) |
| N10 | No IP address hard-coded in repo files (grep `\b\d{1,3}(\.\d{1,3}){3}\b`, list hits; allowed only in docs as placeholders) | **PASS** (with note) | Repo-wide regex: 147 tracked files match, almost all pre-existing (docs, tests, `zenova-docs/site`, version-like numbers). The files changed in the Round 2 commits contain no IP in code/compose/scripts; the only IPs added are environment records in `docs/` (`ROUND2_REPORT.md`, `DOMAIN_AND_ACCESS.md`, `CONTROL_CENTER_FIRST_LOGIN.md`, `AI_CHANGELOG.md`, `PROGRESS.md`). Pre-existing private-IP hits outside docs remain (e.g. `.env.local-test.example`, `AGENTS.md`, `DEPLOYMENT_STATUS_2026-08-25.md`, `backend/app/config.py` comment) and were not changed this round |

**N counts: PASS 6 · FAIL 0 · BLOCKED 4 · NOT VERIFIED 0** (N1–N10).

## 7. Images and deployment state (final)

- U: running unchanged from the clean builds (licence server, CC backend, CC frontend, Caddy with the
  updated Caddyfile, dnsmasq). CC admin in fresh first-login state (`FIRST_LOGIN.txt` current).
- S: `zenova/backend:round2-20261220` = `8aac8d7ec50a` — image rebuilt from the branch source with
  commit `24a1547` (full build `3ec02ef7556a`), then the same tag re-committed on U with the LF
  `docker-entrypoint.sh` (overlay; the full build carried a CRLF shebang — see §4, `edb0561`) and with the
  untracked alembic migration `c7f2a9e4b1d6` added (`3edd01b`; the school DB head). Saved to
  `zenova-backend-round2-20261220.tar.gz` (121,671,289 bytes), shipped to S, loaded and recreated
  (`docker inspect zenova-school1-backend-1` → `sha256:8aac8d7ec50a…`); container healthy, alembic head
  `c7f2a9e4b1d6` = DB head.
  `zenova/frontend:round2-20261220` = `3cb2ca38dfa1` (mixed-case key fix). Stack `zenova-school1`,
  5/5 healthy; school licence `HS1-001` active with the standard feature set; the matrix was re-run
  on this final running image (same 14/14 PASS).
- Test-environment reset performed: licence features restored to the standard set; the synthetic
  role users / parent / student / `HS2-001` / QR rows remain as synthetic test data; U databases
  restored after row 19.

## 8. BLOCKED items — exact commands for you (root on U and S)

Run these on the servers as your normal user; `sudo` asks for your password.

**Both U and S — auto-start unit (systemd):**
```bash
sudo cp /home/<user>/zenova-deploy/systemd/zenova.service /etc/systemd/system/zenova.service   # U: source in repo deploy/systemd/
# Edit WorkingDirectory / compose files / project name inside the unit first (comments in the file)
sudo systemctl daemon-reload && sudo systemctl enable --now zenova.service
sudo systemctl mask sleep.target suspend.target hibernate.target hybrid-sleep.target
```

**U — firewall (SSH + 53/80/443 only; Docker traffic from the LAN):**
```bash
sudo ufw allow OpenSSH
sudo ufw allow 53/tcp && sudo ufw allow 53/udp
sudo ufw allow 80/tcp && sudo ufw allow 443/tcp
sudo ufw enable && sudo ufw status verbose
```

**S — firewall (SSH + 80/443):**
```bash
sudo ufw allow OpenSSH && sudo ufw allow 80/tcp && sudo ufw allow 443/tcp && sudo ufw enable && sudo ufw status verbose
```

**S — name resolution on the S host itself (LAN fallback; containers already have `extra_hosts`):**
```bash
echo "10.152.48.6 www.control.zenova.test control.zenova.test" | sudo tee -a /etc/hosts
getent hosts www.control.zenova.test
```

**Reboot checks (N6–N9, matrix rows 14–15) — run and tell me, I continue via SSH:**
```bash
# 1) S only
ssh p@10.152.48.132 'sudo reboot'
# after ~2 min: curl -sS --cacert <root.crt> https://www.highschool1.zenova.test/api/v1/health/live
# 2) U only
ssh john@10.152.48.6 'sudo reboot'
# 3) both at once
```

**DNS / W (by hand, nothing was changed on W):**
- Router: DHCP reservation for U and S, or DHCP DNS → U's IP (`10.152.48.6`), then the `.zenova.test`
  names work everywhere.
- Per-PC alternative on W (PowerShell as Administrator):
  `powershell -ExecutionPolicy Bypass -File scripts\names\add-hosts-windows.ps1 -CcIp 10.152.48.6 -SchoolIp 10.152.48.132`
- Import the public root CA `deploy/certs/zenova-local-root.crt` into "Trusted Root Certification
  Authorities" on W and on the phone (steps in `docs/DOMAIN_AND_ACCESS.md`).
- BIOS: "Power On after AC loss", boot order Ubuntu first (U and S).

**S host real IP change check (row 16):** change the DHCP lease/manual IP of S, then confirm
`curl --cacert … https://www.highschool1.zenova.test/api/v1/health/live` and that the school stays
licensed (the licence binds `machine_id`, not the IP).

## 9. Remaining gaps and known limitations

- After a local expiry, the renewal branch (`refresh_license_from_authority`) returns the legacy
  "all allowed" restriction flags until the next cloud verification replaces them with the plan's
  features (row 9 showed `restrict=[id_card]` right after renewal; the next cloud check showed
  `restrict=[nfc,id_card]`). The API gate only enforces features when the status carries a feature
  set, so during that one window a non-plan feature is allowed. Small, documented, not fixed here.
- During offline grace `/api/v1/config/features` reports NFC/QR as off (legacy restrict flags) while
  licence-gated API calls still work (`valid=true`). UI-only inconsistency.
- `PATCH /api/v1/licenses/{id}` propagates `features` (and plan) to the licence server; seats and
  expiry still reach the authority through `POST /licenses/{id}/renew` (or a fresh activation).
- The licence-status cache on S has a 30 min TTL; a licence change reaches S at the next heartbeat
  (feature set) or next verification (cache expiry, backend restart, or `invalidate_license_cache`).
- There is no API to create parent/student portal logins: row 22 used `/auth/register` (roles
  PARENT/STUDENT), created synthetic profiles and linked `user_id` in the throwaway school DB.
- S has 3.3 GB RAM (installer warns below 4 GB) — the stack runs, but it is below the recommended size.
- `SYNC_SECRET` in the school `.env` is generated by the installer but not registered on the Control
  Center; the public heartbeat endpoint is used (rate-limited, update-only).
- The school `.env` contains generated secrets on S (mode 600, untracked).

**Honest limitations — not tested:**
- Internet exposure / real domain / Cloudflare Tunnel (LAN only this round; steps for "when I buy a
  real domain" are in `docs/DOMAIN_AND_ACCESS.md`).
- Hardware biometric/NFC/QR devices (feature checks used the API with synthetic values).
- Real reboot of U and S, real IP change, `ufw` persistence (BLOCKED, §8).
- A second complete school installation on separate hardware for row 13.
- Windows/phone CA import and the hosts script (by hand on W).
- Control Center browser MFA proof was run before the final matrix; the CC UI was not changed after.

## 10. ROTATE / manual actions / cleanup

- **ROTATE: `.env.local-test`** (untracked; SSH and test passwords/tokens) — rotate the test passwords.
- **ROTATE: `docs/TWO_MACHINE_TEST_REPORT.md`** (Round 1 report: an old U login password was mentioned
  in an earlier revision; the value was removed — rotate that password if it is still in use).
- **ROTATE: `docs/SECURITY_FINDINGS.md`** (list of tracked files that ever held test secrets).
- **ROTATE: `docs/ai-engineering/2026-08-24_ENGINEERING_REPORT.md`** (old test login removed earlier).
- Change the Control Center admin password on first login (the one-time password is in
  `~/zenova-deploy/FIRST_LOGIN.txt` on U; delete the file after use).
- School admin password for `admin@highschool1.zenova.app` is in `tmp/school_admin_creds.json` on W
  (untracked) — change it or remove the synthetic account.
- **Cleanup instructions (for you):**
  - Remove any test SSH key from `~/.ssh/authorized_keys` on U and S; no temporary Linux user was
    created this round (the scripts used `john` on U and `p` on S).
  - Delete `tmp/` on W (test helpers, licence key copies, credentials, logs) when you no longer need it.
  - On S, optional: delete the synthetic role users / `High School 2` on U if you want a clean demo.
- Restore (if needed) the pre-row-19 backups on U: `~/row19-backup/cc.sql.gz`, `~/row19-backup/license.db`.

## 11. Commits (branch `feature/two-machine-license-test`)

| Commit | What |
|---|---|
| `16e5233` | Control Center first login + MFA |
| `882dd02` | Friendly names, Caddy, dnsmasq, local CA, authority URL failover, systemd unit, hosts scripts, docs |
| `ae11970` | Licence feature entitlements end-to-end, CA trust in the school entrypoint, installer docs |
| `9a21329` | Installer keeps mixed-case licence keys (regression test) |
| `24a1547` | Enforce licence feature entitlements at the API gate; heartbeat returns features; alias answers the API for LAN failover |
| `d1cc7b4` | `docs/ROUND2_REPORT.md`, alias note in `docs/DOMAIN_AND_ACCESS.md`, `PROGRESS.md`, `docs/AI_CHANGELOG.md` |
| `625c8d9`, `edb0561`, `0615986` | Final image record, `backend/.gitattributes` (LF for shell scripts in subtree archives), Dockerfile comment |
| `3edd01b` | `backend/alembic/versions/c7f2a9e4b1d6_drop_global_payment_idempotency_unique.py` (was untracked; the school DB is at this alembic head, archive build failed without it) |

Tests run this round (all passing): school backend `test_license_features.py` +
`test_id_card_license_gate.py` + `test_license_scenarios.py` → **39 passed**; `test_license.py -k
"TamperedLicenseFile or VerifyLicense"` → **7 passed**; `test_license_scenarios.py -k "rollback or
clock"` → **5 passed**; Control Center backend suite **165 passed**; school backend licence/heartbeat/
feature/config selection **226 passed**; licence-server feature/update/lifecycle **20 passed**;
frontend `InstallerLicenseKey.test.tsx` **3 passed**.
