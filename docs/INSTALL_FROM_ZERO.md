# ZENOVA — install from zero on a fresh Ubuntu server

Copy-paste guide. Written 2026-12-30 for the branch
`integration/capy-licence-2026-12-30` (contains the licence-remote line + the
capy i18n line). Every command was run in this session on Ubuntu 24.04.

---

## 0. What the school needs before starting

| item | where it comes from |
|---|---|
| An Ubuntu 22.04 or 24.04 server, sudo/root, internet | the school |
| A **MAIN licence key** (looks like `ZNV-M-…-…`) | Control Center → Licences → New (type Main), then Reveal / Copy |
| The **shared secret** (`LS_HEARTBEAT_SECRET` on the control centre = `SYNC_SECRET` on the school) | the operator (never in git) |
| The two images `zenova/backend:<tag>` and `zenova/frontend:<tag>` | the operator: `docker save` → copy, or build from the repo |
| The repo (for `deploy/install.sh` + `docker-compose.vps.yml`) | GitHub `eskinderbirhanuu/zenova-school-erp` |

The authority the school talks to: **https://zenova-licence-api.zenova-licence.workers.dev**

---

## 1. Prepare Ubuntu

```bash
sudo apt-get update && sudo apt-get install -y git curl ca-certificates
# mark this machine as a SCHOOL server (the installer refuses unmarked hosts)
echo S | sudo tee /etc/zenova-role

# Docker Engine + compose plugin (skip if already installed)
sudo apt-get install -y docker.io docker-compose-v2 || {
  sudo install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] \
https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo $VERSION_CODENAME) stable" | sudo tee /etc/apt/sources.list.d/docker.list
  sudo apt-get update && sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin
}
sudo systemctl enable --now docker
docker --version && docker compose version
```

## 2. Get the code

```bash
sudo git clone -b integration/capy-licence-2026-12-30 \
  https://github.com/eskinderbirhanuu/zenova-school-erp.git /opt/zenova-src
cd /opt/zenova-src
```

## 3. Get the images (choose one)

**3a. From the operator (fast, recommended)** — copy `zenova-backend-*.tar.gz`
and `zenova-frontend-*.tar.gz` into `/root/images/`, then:

```bash
sudo mkdir -p /root/images && cd /root/images
for f in zenova-backend-*.tar.gz zenova-frontend-*.tar.gz; do sudo docker load < "$f"; done
sudo docker images | grep zenova
```

**3b. Build on the server (slow, 30–45 min, needs RAM ≥ 4 GB)**:

```bash
cd /opt/zenova-src
sudo ZENOVA_VERSION=latest docker build -t zenova/backend:latest backend
sudo ZENOVA_VERSION=latest docker build -t zenova/frontend:latest frontend \
  --build-arg NEXT_PUBLIC_API_URL=/api/v1
```

## 4. Run the installer

```bash
cd /opt/zenova-src/deploy
sudo bash install.sh --images /root/images --domain <SERVER-IP-OR-NAME>
```

It creates `/opt/zenova/.env.vps` (random passwords), a self-signed TLS
certificate, copies `docker-compose.vps.yml` to `/opt/zenova`, starts the
stack and runs the database migrations.

## 5. Fix the three licence lines in `/opt/zenova/.env.vps` (important)

The installer writes an old default authority; set ours:

```bash
sudo nano /opt/zenova/.env.vps
```

```
ZENOVA_LICENSE_SERVER=https://zenova-licence-api.zenova-licence.workers.dev
SYNC_SECRET=<the shared secret from the operator>
ZENOVA_VERSION=<the image tag you loaded, e.g. lr-20261229>
```

Then recreate the backend:

```bash
cd /opt/zenova
sudo docker compose --env-file .env.vps -f docker-compose.vps.yml up -d backend
```

> Why: without `SYNC_SECRET` the authority answers 401 and the installer says
> "Licence authority unreachable". `ZENOVA_LICENSE_SERVER` is what the school
> asks for both the licence check and the heartbeat.

## 6. Finish in the browser

Open `https://<SERVER-IP>/installer` (accept the self-signed certificate) and
enter:

* school code (the one the licence was issued for, e.g. `TS1-001`)
* the **MAIN licence key**
* the school admin e-mail (must be a real domain — `.local` is rejected) and password

The install completes: `success: true`, the school row, the admin user and the
server identity are created.

## 7. Verify

```bash
sudo docker ps                                   # db, redis, backend, frontend, nginx healthy
sudo docker logs <backend-container> 2>&1 | grep -i "cloud verified\|verified via"
# expect: License verified via license/school-verify at https://zenova-licence-api.zenova-licence.workers.dev (valid)
#         DB license check: License is valid (cloud verified)
```

Log in at `https://<SERVER-IP>/` with the admin e-mail and password.

---

## Troubleshooting

| symptom | cause / fix |
|---|---|
| "Licence authority unreachable" | `SYNC_SECRET` empty or different from the authority's `LS_HEARTBEAT_SECRET`; or the server has no internet |
| "Invalid license key format" | the key was typed by hand — it carries a CRC; copy it from the Control Center |
| "License does not belong to this school" | the key is bound to another school code — use the code it was issued for |
| "Hardware fingerprint mismatch" | the key is pinned to another machine — issue a new licence or Re-issue in the Control Center |
| `email is not a valid email address` | use a normal domain, not `.local` |
| "Rate limit exceeded" on the installer | 3 installs/hour — `docker exec <redis> redis-cli FLUSHALL` then retry |
| ports 80/443 busy | stop whatever holds them (`sudo ss -lptn 'sport = :80'`) |
| after a reboot nginx is down | the nginx service has no restart policy: `sudo docker compose --env-file .env.vps -f docker-compose.vps.yml up -d nginx` |

## Updating to a new version later

```bash
cd /root/images && for f in zenova-backend-*.tar.gz zenova-frontend-*.tar.gz; do sudo docker load < "$f"; done
sudo sed -i 's/^ZENOVA_VERSION=.*/ZENOVA_VERSION=<new-tag>/' /opt/zenova/.env.vps
cd /opt/zenova && sudo docker compose --env-file .env.vps -f docker-compose.vps.yml up -d
```

Back up first: `sudo docker exec <db> pg_dump -U zenova zenova_prod > /root/backup-$(date +%F).sql`

---

## The other two machines (only the operator installs these)

* **Control Center** (one machine, the writer): `deploy/control-center/docker-compose.yml`
  with its `.env` (`CC_DB_PASSWORD`, `SECRET_KEY`, `LS_HEARTBEAT_SECRET` …).
  It issues licences, shows the fleet, and runs the 5-minute sync to D1.
  **Never run the sync on a second Control Center.**
* **Cloudflare Worker + D1** (always-on licence authority):
  `cloudflare/licence-worker/` — `uv run pywrangler deploy` with
  `CLOUDFLARE_API_TOKEN` in the shell only, and the two secrets set once:
  `wrangler secret put HEARTBEAT_SECRET` and `wrangler secret put SYNC_SECRET`.

## What the school talks to us about, and only this

| call | when | endpoint |
|---|---|---|
| licence verify | every ~30 min | Worker `/api/v1/license/school-verify` |
| heartbeat | hourly | Worker `/api/v1/heartbeat` |
| fleet report | with the heartbeat | Control Center `/api/v1/public/schools/heartbeat` |
| update check | on the health page | Control Center `/api/v1/updates/latest` |

Everything else (students, grades, attendance, money) stays on the school's own
server. With no internet the school keeps working for up to 45 days.
