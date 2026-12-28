# MUST DO BY OWNER — 2026-12-27

All `sudo` steps run by you (Paste one block at a time). Never paste secrets into chat.

## 0. URGENT — U went offline at 2026-12-28 05:12Z
- From W and S: `ssh u` times out, ping to 192.168.1.240 is 100% loss, `tailscale status` on S shows `john` offline (last seen 20m ago). S is still serving (`https://127.0.0.1/` 307, live 200).
- Check U physically: power, cable/Wi-Fi. After it boots: `uptime`, `docker ps --format '{{.Names}} {{.Status}} {{.Image}}' | grep zenova-u`, `curl -sk -o /dev/null -w '%{http_code}\n' https://127.0.0.1/`. If the IP changed, tell me the new IP.
- When U is back, ship the recovery-CLI image to S (built on U as `zenova/backend:deploy-20261227c-b88db0c`):
  ```bash
  ssh u 'docker save zenova/backend:deploy-20261227c-b88db0c | gzip -1' | ssh s 'cat > /home/p/fb-backend-p3.tar.gz'
  ssh s 'gunzip -c /home/p/fb-backend-p3.tar.gz | docker load; cd /home/p/zenova-1.1.0; sed -i "s/^ZENOVA_VERSION=.*/ZENOVA_VERSION=deploy-20261227c-b88db0c/" .env; docker compose -f docker-compose.yml -f docker-compose.names.yml --env-file .env up -d --no-build db redis backend frontend; docker exec zenova-school1-backend-1 ls -la /app/scripts/'
  ```
  (`zenova/frontend:deploy-20261227c-b88db0c` already exists on S as an alias of the b frontend image.) Alternatively rebuild on U when Docker Hub is reachable: `.dockerignore` is fixed in the repo (`scripts/*` + `!scripts/reset_admin_password.py`).

## 1. Phase 2 — auto-start, watchdog, reboot (U and S)
### On U (`ssh u`)
```bash
# see why the old unit failed, then re-install the template for /home/john/zenova-deploy
systemctl status zenova.service --no-pager
sudo sed "s|__STACK_DIR__|/home/john/zenova-deploy|" /home/john/zenova-deploy/.../deploy/systemd/zenova.service | sudo tee /etc/systemd/system/zenova.service >/dev/null
# (the file is in the repo: deploy/systemd/zenova.service — copy it to U first, or fetch it)
sudo systemctl daemon-reload
sudo systemctl reset-failed zenova.service
sudo systemctl enable --now zenova.service
sudo systemd-analyze verify /etc/systemd/system/zenova.service
systemctl is-enabled docker containerd zenova.service zenova-watchdog.timer
```
### On S (`ssh s`)
Repo `zenova-school.service` points at `/home/p/deploy-school` (not the real stack). Use this corrected unit:
```bash
sudo tee /etc/systemd/system/zenova-school.service >/dev/null <<'EOF'
[Unit]
Description=ZENOVA School ERP
Requires=docker.service
After=docker.service network-online.target
Wants=network-online.target

[Service]
Type=oneshot
RemainAfterExit=yes
WorkingDirectory=/home/p/zenova-1.1.0
ExecStart=/usr/bin/docker compose -f docker-compose.yml -f docker-compose.names.yml --env-file .env up -d
ExecStop=/usr/bin/docker compose -f docker-compose.yml -f docker-compose.names.yml --env-file .env stop
TimeoutStartSec=300

[Install]
WantedBy=multi-user.target
EOF
sudo systemctl disable --now zenova-org.service      # failed old unit, not the school stack
sudo systemctl daemon-reload
sudo systemctl enable --now zenova-school.service
sudo systemd-analyze verify /etc/systemd/system/zenova-school.service
systemctl is-enabled docker containerd zenova-school.service
```
Watchdog on S: copy `deploy/systemd/zenova-watchdog.sh` to `/usr/local/bin/zenova-watchdog.sh` (chmod 755), create a `zenova-watchdog@.service` template that runs it with the health URL (`https://127.0.0.1/api/v1/health/live` — use the real school health URL from the compose config) and project dir `/home/p/zenova-1.1.0`, then `sudo systemctl enable --now zenova-watchdog@zenova-school.timer`.

### Reboot test (after the above)
```bash
ssh s 'sudo reboot';  # wait 3 min, then from U:
ssh s 'uptime; docker ps --format "{{.Names}} {{.Status}}"; curl -sk -o /dev/null -w "%{http_code}\n" https://127.0.0.1/'
```
Expect: all `zenova-school1-*` healthy, 307, login page loads, `last_validated`/`last_seen_at` in CC update again. Then `ssh u 'sudo reboot'`, wait, check `zenova-u-*` healthy and https 200. While U is down S must keep working (grace) and recover when U is back. Record `uptime` and timestamps.

## 2. Phase 1 gap — licence chain control tests (need CC admin TOTP session)
Log in to the Control Center UI as a super_admin (with your authenticator), then for licence id 7 (`High School 1`, `HS1-R2`):
1. Licences → licence 7 → Suspend → wait for the next school check (hourly, or restart `zenova-school1-backend-1`) → gated pages must block → Activate → pages work again.
2. Create a `FB-TEST-…` customer + licence, validate it on a test school, Revoke → blocked; then remove the test rows through the UI.
3. Expire test: set a `FB-TEST` licence `expires_at` to the past in the CC UI (if editable) and confirm grace behaviour.

Also decide: should U's Caddy route `/api/v1/license/*` and `/api/v1/heartbeat` to `zenova-u-license:8000`? Today all `/api/*` goes to `cc-backend:8001`, so the signed-heartbeat v3 receiver (license_authority) is not reachable from S (S uses `validate-public` + public liveness heartbeat, both 200). No change was made by me.

## 3. Phase 3 — login recovery
- Scratch test on a copy of the school DB passed (CLI creates/resets the admin, one-time password verifies, `must_change_password=True`, MFA cleared, history + audit rows written, second reset rejects the old password). Evidence: `docs/ai-notes/freebuff/EVIDENCE/phase3-scratch.log`.
- On the live S image (`deploy-20261227-b88db0c`) the CLI is NOT present (`scripts/` was excluded by `.dockerignore`). Ship `deploy-20261227c-b88db0c` first (section 0), then run on S:
```bash
ssh s
docker exec zenova-school1-backend-1 ls -la /app/scripts/reset_admin_password.py
docker exec zenova-school1-backend-1 python scripts/reset_admin_password.py --email <school-owner-email> --quiet --output /tmp/OWNER_HANDOVER.txt
# write the one-time password to a root-only file (dir 0700, file 0600):
docker exec zenova-school1-backend-1 cat /tmp/OWNER_HANDOVER.txt | sudo install -d -m 0700 /root/zenova-first-login && docker exec zenova-school1-backend-1 cat /tmp/OWNER_HANDOVER.txt | sudo tee /root/zenova-first-login/school-owner.txt >/dev/null && sudo chmod 600 /root/zenova-first-login/school-owner.txt
docker exec zenova-school1-backend-1 rm -f /tmp/OWNER_HANDOVER.txt
sudo cat /root/zenova-first-login/school-owner.txt
```
  (The CLI runs as user `zenova`, so the file is mode 600 but owned by zenova — the `sudo install`/`chmod` steps make it root-only.) The password must be changed at first login; old one stops working; audit row `ADMIN_PASSWORD_RESET` is written.
- CC side (U): the CLI is in the CC container: `docker exec zenova-u-cc-backend python -m app.cli --help` (`create-admin`, `reset-admin-password`, `reset-mfa`, `list-admins`, `status`). Run `reset-admin-password --email <email> --quiet --output /tmp/Owner.txt`, then copy the file to `/root/zenova-first-login/cc-admin.txt` (dir 0700, file 0600), delete the `/tmp` copy, and `sudo cat` it.
- Leaked password: `docs/TWO_MACHINE_TEST_REPORT.md` — treat as leaked. Change that account's password through the recovery flow above, and clean it from git history (rewrite is owner's call; at minimum rotate now).
- Default/demo credentials: verify no seed/demo credential exists in the live env; I did not find any default admin password in code.

## 4. Phase 4 — public access (BLOCKED: no domain)
1. Buy/own a real domain on Cloudflare (e.g. `zenova.com`). Do not use `.et.com`; `.et` needs local registration.
2. Create a Cloudflare Tunnel, token stored root-only, never paste it. Public hostnames: `www.control.<domain>` → `http://cc-frontend:3001` (or Caddy), `www.<school>.<domain>` → school nginx. Never expose `zenova-u-license`, DB, Redis, Docker socket, SSH.
3. Put Cloudflare Access with MFA in front of the CC admin UI; rate-limit login; HTTPS only; HSTS; cookies Secure; CORS to the real names.
4. DNS-01 certificates via Caddy/certbot for the real names so phones and Edge/Chrome trust them without importing a local CA. Keep split-horizon DNS so the LAN names still resolve to the LAN IP when the internet is down.
5. Set `ZENOVA_AUTHORITY_URLS` public first, LAN second. Then test from mobile data (phone) and from W.

## 5. Phase 5 — key and backup protection (see `docs/KEY_BACKUP_AM.md`)
- Licence signing key: never print. Check `sudo stat -c '%a %U %n' <key-path>`; make an encrypted offline backup with `gpg --symmetric --cipher-algo AES256`, two USB sticks, test decrypt.
- Nightly backup timers on U and S (systemd timer or cron), retention, sha256, copy to USB/SMB/`rclone` remote, and set `BACKUP_ENCRYPTION_KEY` so S backups are encrypted.

## 6. Phase 6 — visible acceptance on W and phone
- Import the ZENOVA local root CA into W's Trusted Root store (`zenova-local-root.crt`, copy exists at `/home/p/zenova-local-root.crt` on S). Then open in **Edge** and Chrome (no `--ignore-certificate-errors`):
  - `https://www.control.zenova.test/`
  - `https://www.highschool1.zenova.test/`
- Phone: hosts files do not apply — set the phone/private DNS to the router dnsmasq that serves the `.test` names, or wait for the public domain.
- Then run the real-school-from-zero setup, role pass with screenshots, B1–B5 re-check, and the mobile app test.
