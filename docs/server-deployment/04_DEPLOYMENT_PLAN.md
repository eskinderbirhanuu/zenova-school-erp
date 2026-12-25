# 04 — Deployment Plan

**Status: awaiting Phase 5 approval. No server change has been made.**
Every action below is explicit so approval can be given (or narrowed) line by line.

---

## 1. What will change on the server

| # | Change | Why | Reversible? |
|---|---|---|---|
| C1 | Install `docker-ce`, `docker-compose-plugin`, `ca-certificates`, `curl`, `openssl` | Required by all three stacks | Yes — `apt remove` |
| C2 | Add `john` to the `docker` group | Run compose without sudo | Yes |
| C3 | Enable and start `docker.service` | Auto-start on boot | Yes |
| C4 | Enable UFW with the four LAN rules from `02` §7 | Close the currently open host | Yes — `ufw disable` |
| C5 | Set timezone to `Africa/Addis_Ababa` | Readable logs/reports | Yes |
| C6 | Set `HandleLidSwitch=ignore` (+ `HandleSuspendKey`, `HandleHibernateKey`) in logind | A closed lid must not suspend the server | Yes |
| C7 | Create `/opt/zenova/**`, `zenova-shared` network, `.env` files (mode 600) | Layout from `03` §6 | Yes |
| C8 | Load 5 application images + 3 base images | Run the stacks | Yes |
| C9 | Create 6 named volumes + 3 bind-mount dirs | Persistent state | Yes (data loss only if deleted) |
| C10 | Start 12 containers; install 3 systemd units for boot | Production runtime | Yes — `compose down` |
| C11 | Optional: install `unattended-upgrades` security-only config and apply the 245 pending updates | 191 security fixes outstanding | Partly — snapshot first |

**Not touched:** no existing application (there is none), no partition changes, no kernel/cmdline changes, no router changes from the server side, no SSH hardening applied automatically (see §8, it needs a tested key first).

## 2. Pre-flight (read-only, before anything is installed)

1. Confirm the DHCP reservation (or static IP) is in place — `01` §3 / `02` §3.
2. Confirm the administrator workstation has a stable address if SSH will be restricted to it.
3. Record the "before" state for the rollback document: `ip a`, `ss -tlnp`, `ufw status`, `df -h`, `dpkg -l | wc -l`.
4. Verify the shipped image payload integrity on the workstation (`sha256sum`) and record the digests.
5. Verify free space on the server: needs ~20 GB free; currently 86 GB.

## 3. Phase 6 — controlled deployment

### 6.1 Base system (C1–C6)

```bash
sudo apt-get update
sudo apt-get install -y ca-certificates curl gnupg openssl
# Docker official repo (not the distro package, so compose v2 plugin is current)
sudo install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] \
  https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo $VERSION_CODENAME) stable" \
  | sudo tee /etc/apt/sources.list.d/docker.list >/dev/null
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo usermod -aG docker john
sudo systemctl enable --now docker
sudo timedatectl set-timezone Africa/Addis_Ababa
```

Logind (C6):

```bash
sudo sed -i 's/^#\?HandleLidSwitch=.*/HandleLidSwitch=ignore/' /etc/systemd/logind.conf
sudo systemctl restart systemd-logind     # does not kill the SSH session
```

Firewall (C4) exactly as in `02` §7. Verify `ss -tlnp` still shows only 22 before continuing.

### 6.2 Transfer and load images (C8)

From the workstation (Git Bash), over the existing LAN:

```bash
# sha256 both sides before load
scp zenova-backend-v5-new.tar zenova-frontend-fe11-new.tar \
    zenova-license-server.tar zenova-cc-backend.tar zenova-cc-frontend.tar john@192.168.128.140:/opt/zenova/images/
```

On the server:

```bash
cd /opt/zenova/images && sha256sum -c SHA256SUMS
for f in *.tar; do docker load -i "$f"; done
docker images --format '{{.Repository}}:{{.Tag}} {{.Size}}'
```

Base images (`postgres:16-alpine`, `redis:7-alpine`, `nginx:1.26-alpine`) are pulled once; if the LAN has no internet route, they are saved and shipped the same way.

### 6.3 Configuration (C7)

- Generate three `.env` files **on the server** with `openssl rand -base64 48` values; never typed into chat, never copied from the repository.
- `chmod 600`, owner `root:root`, directory `700`.
- Keys required per system are listed in `03` §1; the ERP set is the one documented in `docs/DEPLOYMENT.md` **plus** `LICENSE_SERVER_URL=http://zenova-license-server:8000` and `SYNC_SECRET` (shared with the authority for HMAC).
- `MASTER_SETUP_KEY` is generated on the server and stored in the ERP env file only; it is required by the installer.

### 6.4 TLS (LAN certificate)

```bash
sudo mkdir -p /opt/zenova/shared/ssl && cd /opt/zenova/shared/ssl
sudo openssl req -x509 -nodes -days 825 -newkey rsa:2048 \
  -keyout privkey.pem -out fullchain.pem \
  -subj "/CN=192.168.128.140/O=ZENOVA/C=ET" \
  -addext "subjectAltName=IP:192.168.128.140,DNS:erp.zenova.lan,DNS:cc.zenova.lan"
sudo chmod 600 privkey.pem && sudo chmod 644 fullchain.pem
```

The ERP and CC nginx both mount this directory read-only.

### 6.5 Start order (C10)

```bash
docker network create zenova-shared
cd /opt/zenova/license && docker compose --env-file ../shared/env/.env.license up -d
curl -fsS http://127.0.0.1:8000/api/v1/license/ping    # via container exec, port is not published
cd /opt/zenova/cc      && docker compose --env-file ../shared/env/.env.cc up -d
cd /opt/zenova/erp     && docker compose --env-file .env.erp up -d
docker compose -f docker-compose.yml exec -T backend alembic upgrade head
```

Note: `deploy/deploy.sh school` is the repository's own entry point for the ERP and is used **after** its compose file and env file are in place at `/opt/zenova/erp`; it generates the self-signed certificate itself unless `ssl/` already exists (we pre-place the LAN certificate so it is not overwritten).

### 6.6 Boot persistence

Three systemd units (one per stack), each `Type=oneshot` + `RemainAfterExit=yes` with `ExecStart=/usr/bin/docker compose … up -d` and `ExecStop=… down`, `After=docker.service`, `WantedBy=multi-user.target`. Verified by a reboot in Phase 9.

## 4. Phase 7 — licence integration

1. Create the school + licence in the Control Center (L3).
2. Run the installer with the School ID + key (L4).
3. Execute the full matrix L1–L12 from `05` §6 and record results in `09`.

## 5. Phase 8 — LAN and Android tests

See `08_LAN_AND_MOBILE_TESTS.md`. Windows PC, a second computer, and a physical Android phone on the same Wi-Fi.

## 6. Phase 9 — backup and recovery

See `07_BACKUP_AND_RECOVERY.md`. Includes one **destructive restore test into a scratch database**, not into production.

## 7. Acceptance criteria (deployment is "done" only when all pass)

- [ ] `https://192.168.128.140` serves the ERP login page over TLS from another LAN device
- [ ] `/api/v1/health/live` and `/ready` return 200 through nginx
- [ ] Installer completed with a matching School ID; admin can log in
- [ ] Licence matrix L1–L12 all pass
- [ ] Control Center reachable on `:8443`, can list the school and show its licence state
- [ ] Android APK logs in over the LAN address (not `localhost`) and loads a dashboard
- [ ] All 12 containers `healthy` after `sudo reboot`, with no manual intervention
- [ ] Daily backup file exists and a restore was proven into a scratch DB
- [ ] `ufw status` shows only 22/80/443/8443 and `ss -tlnp` confirms no extra published ports
- [ ] No secrets in any document, log or command history shipped with the project

## 8. Deliberately deferred (needs a separate decision)

| Item | Why deferred |
|---|---|
| Applying the 245 pending package updates | Should be done in a maintenance window with a snapshot; not mixed into first bring-up |
| SSH key-only auth (disable password) | Requires installing and **testing** the key first; locking yourself out of a headless laptop is unrecoverable without console access |
| Restricting SSH to one workstation IP | Depends on the workstation having a fixed address |
| Let's Encrypt / public domain | No domain; LAN-only operation is the current requirement |
| Monitoring/alerting stack (Prometheus, Grafana) | Overkill for one host; a cron health probe + journal is planned first (`07` §6) |
| FCM push channel | Needs a per-school service account; template already supports it (`FEATURE_PUSH`) |

## 9. Risk register

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| DHCP address changes | Medium | ERP/CC unreachable, cert mismatch | DHCP reservation before installer (C5 gate) |
| Lid closed → suspend | **High** for a laptop | Total outage | `HandleLidSwitch=ignore` (C6) |
| Power loss | Medium | Corrupt PostgreSQL | Battery ride-through + daily dumps + `fsck`-safe ext4; optional UPS |
| Disk failure (single disk, no RAID) | Low/Medium | Data loss | Daily dump + off-box copy to the Windows PC (`07`) |
| Docker publishes a port UFW cannot block | Medium if misconfigured | DB/licence exposed to LAN | Only 80/443/8443 published; explicit review of `ss -tlnp` after start |
| Running out of RAM under load | Low | OOM kills a container | 4 GB headroom measured; health probe + swap already configured |
| First-boot pull has no internet | Medium | Deploy blocked | Base images shipped as tars; everything else is local |
| 100 Mbps link slows transfer | Certain | Slower deploy only | Measured; ~2 min for ~600 MB |
| Installer licence rejection (wrong School ID) | Medium | ERP stays locked | L4/L5 tests before go-live |
| Secrets in shell history | Medium | Credential leak | Env files generated server-side; `HISTCONTROL=ignorespace` when handling them |
