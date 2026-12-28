# MUST DO BY OWNER — 2026-12-27

All `sudo` steps run by you (Paste one block at a time). Never paste secrets into chat.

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
- School side (S): the CLI is in the image at `/app/scripts/reset_admin_password.py`. Run it as root inside the container, write the one-time password only to a root-only file, and read it yourself:
```bash
ssh s
docker exec zenova-school1-backend-1 python scripts/reset_admin_password.py --email <school-owner-email> --quiet --output /data/OWNER_HANDOVER.txt
# then move it to root-only storage:
sudo install -d -m 0700 /root/zenova-first-login
sudo install -m 0600 /var/lib/docker/volumes/zenova-school1_<data-volume>/_data/OWNER_HANDOVER.txt /root/zenova-first-login/school-owner.txt
sudo rm /var/lib/docker/volumes/zenova-school1_<data-volume>/_data/OWNER_HANDOVER.txt
sudo cat /root/zenova-first-login/school-owner.txt
```
(The volume name: `docker volume ls | grep school1`.) The password must be changed at first login; old one stops working; audit row is written.
- CC side (U): use the Control Center create-admin / reset CLI in `control-center/backend` the same way; store the one-time file under `/root/zenova-first-login/cc-admin.txt` (0700 dir, 0600 file).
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
