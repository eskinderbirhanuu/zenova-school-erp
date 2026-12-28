# MUST DO BY OWNER — 2026-12-27

All `sudo` steps run by you (Paste one block at a time). Never paste secrets into chat.

## OPEN — LAN IP conflict: 192.168.1.6 is on BOTH U and S (found 2026-12-28 06:57Z)
- U (`john`) has `192.168.1.6/24` dynamic (DHCP, default route `src 192.168.1.6`) on Wi-Fi `wlx607072458af5`, plus static `192.168.1.240/24`. S (`pp`) has `192.168.1.6/24` static on `wlo1`, plus dynamic `192.168.1.8/24`. So `ssh s` / `https://192.168.1.6` can reach U instead of S (today W's ARP maps .6 to U's MAC `60:70:72:45:8a:f5`; `.6` serves U's Caddy 200, not S's 307).
- Root cause (2026-12-28 07:15Z): `systemd-networkd` is enabled + active on U and S with `/run/systemd/network/zzzz-dracut-default.network` (`DHCP=yes` for every non-loopback link). On U, networkd's DHCP client gets `.6` from the router (journal 08:23:36: `DHCPv4 address 192.168.1.6/24 ... acquired`); NetworkManager profile `xo` holds static `192.168.1.240/24` with no gateway. On S, networkd gets `.8`; `xo` holds static `.6/24` + gateway `.1`.
- I did not change any network config, the router or `known_hosts`. I cannot apply the fix: it needs root on U (`nmcli`/`systemctl` polkit = auth; the tool refuses `sudo`). Evidence: `docs/ai-notes/freebuff/EVIDENCE/phase1f-ip6-conflict.txt` and `phase1g-ip6-fix-status.txt`.
- FIX (owner, on U): ready script at `/home/john/fb-fix-ip6.sh` (repo copy `docs/ai-notes/freebuff/EVIDENCE/owner-files/fix-u-ip6.sh`, sha256 `5f7ee4af54c0692c…`). It backs up the netplan profile (root-only, no secrets printed), adds gateway `192.168.1.1` + DNS to `xo`, disables `systemd-networkd*` (removes `.6`), re-applies `xo`, and prints checks. Run:
  ```bash
  sudo bash /home/john/fb-fix-ip6.sh
  ```
  SSH may drop briefly at step 4; reconnect to `192.168.1.240` as `john`. Expected on U: `ip -br -4 addr show wlx607072458af5` shows ONLY `192.168.1.240/24`; `ip route` shows `default via 192.168.1.1 ... src 192.168.1.240`; `systemctl is-enabled systemd-networkd.service` = `disabled` and `is-active` = `inactive`. S is not changed (`wlo1`: `.8` dynamic + `.6` static).
- Recommended on the router (prevents recurrence): reserve `.6` for S MAC `48:89:e7:b0:e1:3b` and `.240` for U MAC `60:70:72:45:8a:f5` (or exclude `.6` and `.240` from the DHCP pool). Not done by me.
- Verification before the fix (W, 07:15Z): `.6` currently answers as S (`ssh -F .ssh-config.local s hostname` → `pp`, host key `LndnNHEOUgT…` matches W's `known_hosts` `.6` entry; HTTPS 307 → `/login`); `.240` answers as U (`ssh -F .ssh-config.local u hostname` → `john`; HTTPS 200); ARP `.6` → `48-89-e7-b0-e1-3b` (S), `.240` → `60-70-72-45-8a-f5` (U). No `known_hosts` change needed. U still has `.6` until the script runs.
- After the fix check from W (in `/c/Users/john/Pictures/ZENOVA`):
  - `arp -a | grep 192.168.1.6` → S MAC `48-89-e7-b0-e1-3b`; `.240` → U MAC `60-70-72-45-8a-f5`.
  - `ssh -F .ssh-config.local s hostname` → `pp`; `ssh -F .ssh-config.local u hostname` → `john`; `ssh -F .ssh-config.local u 'ip -br -4 addr show wlx607072458af5'` → only `192.168.1.240/24`.
  - `curl -sk -o /dev/null -w '%{http_code}\n' https://192.168.1.6/` → `307`; for `https://192.168.1.240/` → `200`.

## 0. U reboot at 2026-12-28 05:12Z (resolved by itself)
- U went offline at 05:12Z and rebooted (boot 08:23:06 U local). All containers returned healthy by themselves (`restart: unless-stopped`), CC https 200. Cause unknown — please check the power/UPS and Wi-Fi on U. If this was not you, find out why it rebooted.
- The recovery-CLI image `deploy-20261227c-b88db0c` is now deployed on S (backend c + frontend c tag alias). Nothing to do for that.

## 1. Phase 2 — auto-start, watchdog, reboot (U and S)
### On U (`ssh u`) — DONE by owner on 2026-12-28 08:25 EAT
Checked read-only on 2026-12-28 09:27 EAT: `zenova.service` enabled + active (exited 0, WorkingDirectory=/home/john/zenova-deploy, ran after the 08:23 boot); `zenova-watchdog.timer` enabled + active (every 2 min, exit 0). Nothing left here. Still to do on U: the backup timer (section 5).
### On S (`ssh s`) — files already prepared in `/home/p/fb-systemd/`
```bash
sudo systemctl disable --now zenova-org.service      # failed old unit, not the school stack
sudo cp /home/p/fb-systemd/zenova-school.service /etc/systemd/system/
sudo cp /home/p/fb-systemd/zenova-watchdog.sh /usr/local/bin/zenova-watchdog.sh
sudo chmod 755 /usr/local/bin/zenova-watchdog.sh
sudo cp /home/p/fb-systemd/zenova-watchdog.service /home/p/fb-systemd/zenova-watchdog.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now zenova-school.service zenova-watchdog.timer
sudo systemd-analyze verify /etc/systemd/system/zenova-school.service
systemctl is-enabled docker containerd zenova-school.service
systemctl list-timers zenova-watchdog.timer --no-pager
```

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

Routing DONE on 2026-12-28: U's Caddy now sends `/api/v1/license/*` and `/api/v1/heartbeat*` to the licence container (see DEPLOY_REPORT Phase 1.10); S heartbeat + school-verify now work over the public name.

### CLOSED — activate customer 7 in the Control Center (done by Freebuff 2026-12-28 07:56Z)
Customer 7 `High School 1` (`HS1-R2`) was `is_active=f` → the CC heartbeat returned `suspend=true` and S kept `remote_suspend=True`. Freebuff set that one row to `is_active=true`, restarted the S backend and reloaded nginx. Result: `remote_suspend=False`, log `durable suspend released`, licence check `valid=true`, `restrict_import=false`. You can verify in the CC UI (customer 7 shows active). No further action needed here.

Optional next checks (need CC admin TOTP, section 2 below): suspend → blocked, activate → works, revoke → blocked.

## 3. Phase 3 — login recovery
- Scratch test on a copy of the school DB passed (CLI creates/resets the admin, one-time password verifies, `must_change_password=True`, MFA cleared, history + audit rows written, second reset rejects the old password). Evidence: `docs/ai-notes/freebuff/EVIDENCE/phase3-scratch.log`.
- On S the CLI is now present (`deploy-20261227c-b88db0c`, `/app/scripts/reset_admin_password.py`, checked with `--help`). To reset the owner account run on S (never print the password):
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
- Nightly backup scripts are already on both machines and test-run OK (U 4.8s, S 37.5s; files 600). Enable the timers:
  ```bash
  # U
  sudo cp /home/john/fb-backup/systemd/zenova-backup.service /home/john/fb-backup/systemd/zenova-backup.timer /etc/systemd/system/ && sudo systemctl daemon-reload && sudo systemctl enable --now zenova-backup.timer
  # S
  sudo cp /home/p/fb-backup/systemd/zenova-backup.service /home/p/fb-backup/systemd/zenova-backup.timer /etc/systemd/system/ && sudo systemctl daemon-reload && sudo systemctl enable --now zenova-backup.timer
  ```
- Still open: off-machine copy (USB/SMB/`rclone crypt`) and `BACKUP_ENCRYPTION_KEY` so S backups are encrypted.
- Note (upgrade rule): the licence image now runs as uid 999 (`zenova`); if its data volume is ever recreated/restored as root, run `docker run --rm -v zenova-u_license-data:/data alpine:3.20 chown -R 999:999 /data` and restart `zenova-u-license`. Same for `zenova-school1_uploads` (uid 999). Both were fixed on 2026-12-28.

## 6. Phase 6 — visible acceptance on W and phone
- Measured on 2026-12-28: router DNS (192.168.1.1) does not resolve the `.test` names on W, W hosts file has no zenova lines, and Edge fails with `ERR_CERT_AUTHORITY_INVALID` because the ZENOVA Local Root CA is not in the Windows Root store. A copy of the CA is in the repo: `docs/ai-notes/freebuff/EVIDENCE/zenova-local-root.crt` (or `/home/p/zenova-local-root.crt` on S).
- On W as Administrator: add these two lines to `C:\Windows\System32\drivers\etc\hosts` (needed because the router DNS does not answer for the `.test` names):
  ```
  192.168.1.240 www.control.zenova.test control.zenova.test
  192.168.1.6 www.highschool1.zenova.test highschool1.zenova.test
  ```
  Import the CA: double-click `zenova-local-root.crt` → Install Certificate → Local Machine → Trusted Root Certification Authorities.
- Then open in **Edge** and Chrome (no `--ignore-certificate-errors`):
  - `https://www.control.zenova.test/`
  - `https://www.highschool1.zenova.test/`
- Phone: hosts files do not apply — set the phone's Wi-Fi DNS (or router dnsmasq) to serve the `.test` names, or wait for the public domain.
- Then run the real-school-from-zero setup, role pass with screenshots, B1–B5 re-check, and the mobile app test. (Login pages were checked on 2026-12-28: both render at 1366 and 390 px; screenshots in `docs/ai-notes/freebuff/EVIDENCE/screens/login/`. Logged-in pages were not checked because I do not have your password.)
