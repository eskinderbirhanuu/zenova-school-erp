# ZENOVA — install from zero on a fresh Ubuntu server

Copy-paste guide for **this branch** (`arena/1c540f59-zenova-school-erp`, the
`main`-line installer/compose). It installs a school server from an empty
Ubuntu machine to a working login.

> **Branch note — read first.** A different guide (`docs/INSTALL_FROM_ZERO.md`
> on `integration/capy-licence-2026-12-30`, 2026-12-30) documents the capy
> licence-remote line: a Cloudflare Worker authority
> (`zenova-licence-api.…workers.dev`), signed verify/heartbeat requests, a
> Control Center fleet heartbeat and update channel, and D1 sync. **None of
> that exists on this branch.** Here the school talks to an org-mode ZENOVA
> backend or the standalone `license-server/`, which serve the canonical
> contract (`GET /api/v1/license/ping`, `POST /api/v1/license/school-verify`,
> `POST /api/v1/heartbeat`). Do not mix the two: this branch's backend does
> not sign `school-verify` requests the way the capy-line backend does, so
> pointing it at the Worker makes every verify fail (401) and the school
> silently runs on offline grace. Corrections vs. the capy-branch guide are
> listed at the end.

---

## 0. What the school needs before starting

| item | where it comes from |
|---|---|
| An Ubuntu 22.04 or 24.04 server, sudo/root, internet | the school |
| A **MAIN licence key** (`ZNV-M-…-…`, CRC-checked — copy it, never retype) | the operator, from the license server / org that issued it |
| The **shared secret** (school: `SYNC_SECRET` · authority: `HEARTBEAT_SECRET` on the license-server, `SYNC_SECRET` on an org backend) | the operator (never in git) |
| The licence authority URL serving `POST /api/v1/license/school-verify` | the operator (org backend or `license-server/`) |
| The two images `zenova/backend:<tag>` and `zenova/frontend:<tag>` | the operator: `docker save` → copy, or build from the repo (§3b) |
| The repo (for `deploy/install.sh` + `docker-compose.vps.yml`) | GitHub `eskinderbirhanuu/zenova-school-erp` |

## 1. Prepare Ubuntu

```bash
sudo apt-get update && sudo apt-get install -y git curl ca-certificates
# mark this machine as a SCHOOL server (the installer refuses unmarked hosts)
echo S | sudo tee /etc/zenova-role
```

Docker is installed by `deploy/install.sh` itself if missing (docker-ce +
compose plugin, `systemctl enable --now docker`). To pre-install it by hand
instead, `sudo apt-get install -y docker.io docker-compose-v2` works on
Ubuntu 22.04/24.04, then `sudo systemctl enable --now docker`.

## 2. Get the code

```bash
sudo git clone -b arena/1c540f59-zenova-school-erp \
  https://github.com/eskinderbirhanuu/zenova-school-erp.git /opt/zenova-src
cd /opt/zenova-src
```

(Use `-b main` once this branch is merged; the branch above is the one this
guide ships with.)

## 3. Get the images (choose one)

**3a. From the operator (fast, recommended)** — copy `zenova-backend-*.tar.gz`
and `zenova-frontend-*.tar.gz` into `/root/images/`, then:

```bash
sudo mkdir -p /root/images && cd /root/images
shopt -s nullglob
for f in zenova-backend-*.tar.gz zenova-frontend-*.tar.gz; do sudo docker load < "$f"; done
sudo docker images | grep zenova
```

**3b. Build on the server (slow, 30–45 min, needs RAM ≥ 4 GB)** — note the
backend image takes no build args; the frontend's API base is baked in at
build time, so pass the relative `/api/v1`:

```bash
cd /opt/zenova-src
sudo docker build -t zenova/backend:<tag> backend
sudo docker build -t zenova/frontend:<tag> frontend \
  --build-arg NEXT_PUBLIC_API_URL=/api/v1
```

## 4. Run the installer (licence lines included — no manual patching)

```bash
cd /opt/zenova-src/deploy
sudo bash install.sh --images /root/images --domain <SERVER-IP-OR-NAME> \
  --version <tag> \
  --license-server <AUTHORITY_URL> \
  --sync-secret '<SHARED_SECRET>'
```

What it does: refuses to run unless `/etc/zenova-role` says `S`; installs
Docker if missing; loads the images; writes `/opt/zenova/.env.vps` (mode 600,
random passwords, **your** `--license-server` and `--sync-secret` — if you
omit `--sync-secret` it generates one and warns that the same value must be
set as `HEARTBEAT_SECRET` on the authority); copies the repo's
`docker-compose.vps.yml` + `nginx.conf` to `/opt/zenova`; generates a
self-signed TLS certificate **with SAN** for the domain; starts db+redis,
runs `alembic upgrade head`, then starts the full stack and checks backend
and frontend from inside their containers.

Omit `--license-server` and it falls back to `$ZENOVA_LICENSE_SERVER`, then
to the legacy render license-server URL. Omit `--images` if the images are
already loaded and pass `--version <tag>` matching them.

## 5. Verify the three licence lines (30 seconds)

```bash
grep -E '^(ZENOVA_LICENSE_SERVER|SYNC_SECRET|ZENOVA_VERSION)=' /opt/zenova/.env.vps
```

They should show your authority URL, the shared secret you passed, and the
image tag you loaded. If you change anything here afterwards, recreate the
consumers (compose only reads `.env.vps` via `--env-file`):

```bash
cd /opt/zenova
sudo docker compose --env-file .env.vps -f docker-compose.vps.yml up -d backend sync-worker
```

> Why the secret matters: heartbeats are HMAC-signed with `SYNC_SECRET`
> (HMAC-SHA256 of the school code) and the authority verifies them against
> its `HEARTBEAT_SECRET`. A mismatch — or the well-known dev fallback when
> the variable is unset — gets every heartbeat rejected.

## 6. Finish in the browser

Open `https://<SERVER-IP>/installer` (accept the self-signed certificate)
and enter:

* school code (the one the licence was issued for, e.g. `TS1-001`)
* the **MAIN licence key**
* the school admin e-mail (use a real, routable domain — password-reset mail
  is sent to it later) and password

The install completes: the school row and licence row are provisioned from
the authority's answer (on a fresh database they do not exist until this
step), the admin user and the server identity are created — `success: true`.

## 7. Verify

```bash
sudo docker ps   # db, redis, backend, frontend, nginx (sync/backup workers too)
cd /opt/zenova && sudo docker compose --env-file .env.vps -f docker-compose.vps.yml \
  logs backend 2>&1 | grep -i "DB license check"
# expect: DB license check: License is valid (cloud verified)
```

(Preceded on a fresh install by a `.lic file validation: …` warning and
`Falling back to DB license check...` — that is the normal path.)

Log in at `https://<SERVER-IP>/` with the admin e-mail and password.

---

## Troubleshooting

| symptom | cause / fix |
|---|---|
| "No machine role marker" from install.sh | `echo S \| sudo tee /etc/zenova-role` (§1). CI/test machines may set `ZENOVA_ALLOW_UNMARKED=1` — never on a server |
| "Licence authority unreachable…" (browser installer) | `ZENOVA_LICENSE_SERVER` in `/opt/zenova/.env.vps` does not serve `POST /api/v1/license/school-verify` (org backend or license-server — **not** the Control Center, whose prefix is `/api/v1/licenses/*`), or the server has no internet. Check with `curl -fsS <AUTHORITY>/api/v1/license/ping` |
| Heartbeats rejected by the authority (401/rejected in its logs) | `SYNC_SECRET` on the school ≠ `HEARTBEAT_SECRET` on the authority. Fix both, recreate backend+sync-worker (§5) |
| "Invalid license key format" | the key was retyped — it carries a CRC. Copy it character-for-character from the issuer |
| "License does not belong to this school" | the key is bound to another school code/customer — use the code it was issued for |
| "License key not found" | the authority has no such key (wrong authority URL?) — confirm the key exists where it was issued |
| "Hardware fingerprint mismatch" | the key is pinned to another machine — issue a new licence |
| "Rate limit exceeded" on the installer | 3 installs/hour per IP (Redis-backed). Clear it: `sudo docker exec <redis> redis-cli -a "<REDIS_PASSWORD from .env.vps>" FLUSHALL` (also clears the licence-status cache — harmless) |
| ports 80/443 busy | stop whatever holds them (`sudo ss -lptn 'sport = :80'`) |
| after a reboot | every service in `docker-compose.vps.yml` has `restart: unless-stopped`, so the stack comes back by itself; a service you stopped by hand stays stopped until `up -d` |
| migration failed during install | the installer stops before starting the app. Check `docker compose --env-file .env.vps -f docker-compose.vps.yml logs db backend`, fix, re-run §4 |

## Updating to a new version later

```bash
cd /root/images && for f in zenova-backend-*.tar.gz zenova-frontend-*.tar.gz; do sudo docker load < "$f"; done
sudo sed -i 's/^ZENOVA_VERSION=.*/ZENOVA_VERSION=<new-tag>/' /opt/zenova/.env.vps
cd /opt/zenova && sudo docker compose --env-file .env.vps -f docker-compose.vps.yml up -d
```

Back up first: `sudo docker exec <db> pg_dump -U zenova zenova_prod > /root/backup-$(date +%F).sql`

---

## The other machines (only the operator installs these)

* **Licence authority** — one of:
  * *Org-mode ZENOVA backend* (same `zenova/backend` image): serves
    `GET /api/v1/license/ping`, `POST /api/v1/license/school-verify`,
    `POST /api/v1/heartbeat`; its `SYNC_SECRET` must equal the school's.
  * *Standalone license-server* (`license-server/docker-compose.yml`, config
    from `license-server/.env.example`): set `HEARTBEAT_SECRET` to the
    school's `SYNC_SECRET`. It issues the MAIN keys (admin token required).
* **Control Center** (`control-center/docker-compose.yml`, or
  `deploy/docker-compose.cc.yml`): admin/fleet UI. Env: `CC_DB_PASSWORD`,
  `CC_SECRET_KEY`, `CC_ADMIN_EMAIL`, `CC_ADMIN_PASSWORD`. On this branch it
  has no `LS_*` vars and no D1 sync; it is **not** a runtime licence
  authority (the school backend never calls it — only the browser
  installer's verify step tries its `validate-public` contract as a
  fallback).
* **Cloudflare Worker + D1**: exists only on
  `integration/capy-licence-2026-12-30` (`cloudflare/licence-worker/`). Not
  deployable from this branch, and not compatible with this branch's school
  backend (see the branch note at the top).

## What the school talks to us about, and only this

| call | when | endpoint |
|---|---|---|
| licence verify (runtime) | at startup and whenever the 30-min `license:status` cache expires | authority `POST /api/v1/license/school-verify` |
| licence verify (installer) | once, when you submit the browser installer | authority `POST /api/v1/license/school-verify` (Control Center `validate-public` tried second) |
| heartbeat | scheduler every 6 h, sent when ≥1 h since the last one (`HEARTBEAT_INTERVAL_HOURS=1`), HMAC-signed with `SYNC_SECRET` | authority `POST /api/v1/heartbeat` |

Everything else (students, grades, attendance, money) stays on the school's
own server. With no internet the school keeps working for the offline grace
period — **15 days in Docker** (30 days on a VM, 45 on bare metal; the
often-quoted "45 days" is the bare-metal value, `LICENSE_OFFLINE_GRACE_DAYS`).

---

## Corrections vs. the 2026-12-30 capy-branch guide

This guide replaces that one for this branch. Differences found while
auditing it against the code (the capy-branch guide is accurate *for that
branch* except where noted):

1. Authority is the org/license-server canonical contract here, not the
   Cloudflare Worker; this backend does not sign verify requests.
2. No fleet-report (`/public/schools/heartbeat`) or update-check calls from
   the school on this branch — those endpoints exist (CC `/updates/latest`)
   but nothing here calls them.
3. Control Center compose is `control-center/docker-compose.yml` here, not
   `deploy/control-center/docker-compose.yml`.
4. Step 5's manual nano-fix is no longer needed when `--license-server` /
   `--sync-secret` are passed to `install.sh`; and it never worked as
   written before, because `install.sh` wrote an old default authority, did
   not write/pass `SYNC_SECRET` at all, and never passed `--env-file`.
5. "After a reboot nginx is down (no restart policy)" is wrong on both
   branches — every service has `restart: unless-stopped`.
6. Offline grace is 15 days under Docker here, not a flat 45.
7. `.local` e-mails are not rejected by this branch's installer schema
   (plain string field); a real domain is still required for reset mail.
8. Log line to expect here is `DB license check: License is valid (cloud verified)`;
   the `License verified via license/school-verify at …` line is capy-line only.
9. Fixed en route (code, this branch): `install.sh` role guard + repo
   compose/nginx copying + `--env-file` everywhere + SAN certificate +
   ordered startup; `SYNC_SECRET` forwarded by both compose files into
   backend/sync-worker; browser installer provisions school+licence rows
   from the authority on a fresh database.
