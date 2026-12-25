# 10 — Rollback Guide

Every step of the deployment is reversible. Choose the **narrowest** rollback that fixes the problem; escalate only if it does not.

---

## 0. Order of operations

```
service rollback  →  image rollback  →  database restore  →  stack teardown  →  host reset
   (seconds)          (minutes)           (minutes)            (minutes)         (minutes)
```

Never restore a database to "start over" before trying an image rollback: the schema is usually fine and only the code is wrong.

## 1. Before any change (mandatory)

```bash
sudo mkdir -p /opt/zenova/snapshots
sudo tar czf /opt/zenova/snapshots/config_$(date +%F_%H%M).tgz \
  -C /opt zenova --exclude='zenova/backups' --exclude='zenova/images'
docker ps --format '{{.Names}}\t{{.Image}}' | sudo tee /opt/zenova/snapshots/containers_$(date +%F_%H%M).txt
docker network ls | sudo tee -a /opt/zenova/snapshots/containers_$(date +%F_%H%M).txt
sudo cat /opt/zenova/erp/.env.erp | sudo tee /dev/null   # placeholder — env is in the config snapshot
```

Also record the **image digests** (`docker inspect --format '{{.Image}}' <container>`) so an image rollback targets the exact previous build, not a moving tag.

## 2. Service-level rollback

| Symptom | Action |
|---|---|
| One container crash-looping after a config edit | `docker compose --env-file <env> up -d --force-recreate <service>` after reverting the file |
| nginx 502/504 | `docker compose ps`; if backend healthy, `docker exec <nginx> nginx -s reload` |
| ERP login 500 | check `docker compose logs --tail=200 backend`; usually a missing migration → `alembic upgrade head` |
| Licence suddenly invalid | confirm `LICENSE_SERVER_URL` inside the container (`docker exec … printenv LICENSE_SERVER_URL`), clear Redis `license:status`, re-check `/api/v1/license/ping` from the ERP container |

## 3. Image rollback (most common real rollback)

New images were loaded and the stack recreated:

```bash
# 1. stop the affected stack only
cd /opt/zenova/erp && docker compose --env-file .env.erp stop

# 2. retag the previous image back onto :latest (or set ZENOVA_VERSION in .env.erp)
docker images --digests | grep zenova/backend
docker tag zenova/backend@sha256:<previous> zenova/backend:rollback
# set ZENOVA_VERSION=rollback in .env.erp, then:
docker compose --env-file .env.erp up -d --force-recreate

# 3. verify
curl -kfsS https://127.0.0.1/api/v1/health/live
```

**Compose does not recreate containers when a tag is re-pointed** — always use `--force-recreate` and then confirm the container really runs the intended image:

```bash
docker inspect erp-backend-1 --format '{{.Image}}'
```

(Repository note: this exact mistake has happened before in this project — the tag changed and the container kept running the old image for an hour.)

## 4. Database rollback

### 4.1 Migration downgrade (preferred when the change is a known migration)

```bash
cd /opt/zenova/erp
docker compose --env-file .env.erp exec -T backend alembic current
docker compose --env-file .env.erp exec -T backend alembic downgrade -1
docker compose --env-file .env.erp up -d --force-recreate backend
```

Every migration in this repository is required to have a working `downgrade`; if one does not, treat it as a bug and restore instead.

### 4.2 Restore from dump (when downgrade is impossible or data is damaged)

```bash
cd /opt/zenova/erp
docker compose --env-file .env.erp stop backend frontend sync-worker
docker exec -i erp-db psql -U zenova -d zenova_prod < /opt/zenova/backups/erp/<dump>.sql
docker compose --env-file .env.erp start backend frontend sync-worker
curl -kfsS https://127.0.0.1/api/v1/health/ready
```

Data written after the dump is lost — state that explicitly to the school before doing it.

## 5. Licence authority rollback

| Situation | Action |
|---|---|
| Bad key issued | `POST /api/v1/license/revoke` (terminal) — do not edit the SQLite file |
| Wrong expiry on an existing key | `POST /api/v1/license/renew` with the correct date (past dates are rejected now) |
| Authority data corrupted | stop the container, replace `zenova_cloud.db` from `/opt/zenova/backups/license/`, start, then `GET /api/v1/license/ping` |
| Authority image regression | `docker tag` the previous digest, `compose up -d --force-recreate`; the ERP keeps working on its grace window during the outage |

The ERP's 45-day grace window means a licence-server outage is **not** an emergency; fix it calmly rather than disabling verification.

## 6. Stack teardown (keep data)

```bash
cd /opt/zenova/erp      && docker compose --env-file .env.erp down
cd /opt/zenova/cc       && docker compose --env-file ../shared/env/.env.cc down
cd /opt/zenova/license  && docker compose --env-file ../shared/env/.env.license down
```

`down` (without `-v`) leaves the named volumes — databases, Redis data, uploads and the licence SQLite file all survive. Re-up restores service exactly as it was.

## 7. Full reset (destructive — explicit approval required)

```bash
# stop everything
cd /opt/zenova/erp && docker compose --env-file .env.erp down -v
cd /opt/zenova/cc && docker compose --env-file ../shared/env/.env.cc down -v
cd /opt/zenova/license && docker compose --env-file ../shared/env/.env.license down -v

# remove the shared network and images (optional)
docker network rm zenova-shared
docker image rm zenova/backend:latest zenova/frontend:latest zenova/license-server:latest

# keep /opt/zenova/backups — delete nothing under it
```

This erases **all** application data. It is only correct for a failed first bring-up where no real data exists.

## 8. Host-level rollback

| Change | Undo |
|---|---|
| UFW rules | `sudo ufw disable` (or `ufw delete <n>`) |
| Timezone | `sudo timedatectl set-timezone Etc/UTC` |
| Lid handling | restore `HandleLidSwitch=suspend`, `systemctl restart systemd-logind` |
| Docker install | `sudo systemctl disable --now docker`, `apt-get remove --purge docker-ce …` |
| Static IP | restore `dhcp4: true`, `sudo netplan apply` (**have console access**) |
| systemd units | `sudo systemctl disable --now zenova-*` and remove the unit files |

## 9. Decision table

| You see | Do this | Expected time |
|---|---|---|
| Wrong code, right schema | image rollback (§3) | 2–5 min |
| Right code, bad migration | `alembic downgrade -1` (§4.1) | 2–5 min |
| Data corrupted | restore dump (§4.2) | 10–20 min |
| Authority misbehaving | revoke/restore licence DB (§5) | 5–10 min |
| Filesystem/OS broken | restore config + volumes from off-box copy (§6, §7) | 30–60 min |
| Deployment never worked | full reset (§7) | 15 min |

## 10. Post-rollback checks

Do not declare a rollback finished until:

- [ ] all containers `healthy` (`docker compose ps`)
- [ ] `https://192.168.128.140/api/v1/health/live` and `/ready` return 200
- [ ] one real login works for an admin account
- [ ] the ERP reports the expected licence state (valid, correct expiry)
- [ ] a fresh backup has been taken **after** the rollback
- [ ] the reason for the rollback is written into `09_DEPLOYMENT_RESULTS.md`
