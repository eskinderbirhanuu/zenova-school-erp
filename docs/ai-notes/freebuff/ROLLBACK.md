# Rollback — 2026-12-27 (b88db0c / deploy-20261227-b88db0c)

Old images are kept on both machines. Both rollbacks were rehearsed and then switched forward again (logs in `EVIDENCE/`).

## U — Control Center + licence (project `zenova-u`, dir `/home/john/zenova-deploy`)

Compose backup made before the switch: `/home/john/zenova-deploy/docker-compose.yml.bak-fb-20261227`.

```bash
ssh u
cd /home/john/zenova-deploy
cp -p docker-compose.yml docker-compose.yml.rollback-save
cp -p docker-compose.yml.bak-fb-20261227 docker-compose.yml
docker compose -f docker-compose.yml --env-file /home/john/zenova-deploy/.env up -d
docker ps --format '{{.Names}}={{.Image}} {{.Status}}' | grep zenova-u-
curl -sk -o /dev/null -w '%{http_code}\n' https://127.0.0.1/
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:8001/api/v1/health/live
```

Old tags: `control-center-backend:security-20261227`, `control-center-frontend:security-20261227`, `zenova/license-server:clean-20261220`.
Expected: license/backend/frontend healthy, https 200, live 200 (measured in rehearsal).
If Caddy or the browser hits 502 after a backend recreate, run `docker restart zenova-u-caddy` (the Caddyfile sets `admin off`, so `caddy reload` fails with connection refused on :2019).

### U — licence routing + v3 heartbeat changes (2026-12-28, Phase 1.10)
Forward state: Caddyfile routes `/api/v1/heartbeat*` + `/api/v1/license/*` → `license-server:8000`; licence image `zenova/license-server:deploy-20261228e-b88db0c` (clean rebuild from the b88db0c source archive with the reviewed v3 heartbeat verification, Phase 1.12); U `.env` `LS_HEARTBEAT_SECRET` = S `SYNC_SECRET`. Backups kept on U:
- `/home/john/zenova-deploy/caddy/Caddyfile.bak-fb-20261228` (pre-routing Caddyfile)
- `/home/john/zenova-deploy/docker-compose.yml.bak-fb-20261228` (pre image-tag bump, licence image `deploy-20261227-b88db0c`)
- `/home/john/zenova-deploy/docker-compose.yml.bak-fb-20261228d-pre-clean` (tag `deploy-20261228c-b88db0c`, the derived image)
- `/home/john/zenova-deploy/docker-compose.yml.bak-fb-20261228e-pre-review` (tag `deploy-20261228d-b88db0c`, first clean rebuild)
- `/home/john/zenova-deploy/.env.fb-bak-20261228-pre-hbsecret` (pre secret alignment, 0600)
- `/app/data/zenova_cloud.db.bak-fb-20261228` (before the v3 image), `.bak-fb-20261228d-pre-clean` and `.bak-fb-20261228e-pre-review` inside the `zenova-u_license-data` volume

Roll back ONLY together (a half rollback breaks S):
```bash
ssh u
cd /home/john/zenova-deploy
# 1) old Caddy routing (optional: keep the routing and roll back only the image)
cp -p caddy/Caddyfile.bak-fb-20261228 caddy/Caddyfile
docker restart zenova-u-caddy
docker exec zenova-u-caddy caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
# 2) old licence image
cp -p docker-compose.yml.bak-fb-20261228 docker-compose.yml
docker compose -f docker-compose.yml --env-file .env up -d license-server
# 3) old secret — ONLY if you also rolled back the Caddy routing (old secret does not match S SYNC_SECRET)
cp -p .env.fb-bak-20261228-pre-hbsecret .env && docker compose -f docker-compose.yml --env-file .env up -d license-server
```
Note: rolling back only the licence image (keeping the routing) makes S's v3 heartbeat return 401 again; rolling back only the Caddy routing (keeping the new image + paired secret) makes S's heartbeat 404 on cc-backend, and S then falls back to the CC public heartbeat. Forward again: restore the files above and `docker compose up -d license-server` + `docker restart zenova-u-caddy`. Rollback image tags kept on U: `zenova/license-server:deploy-20261228d-b88db0c` (first clean rebuild), `zenova/license-server:deploy-20261228c-b88db0c` (derived layer), and `zenova/license-server:deploy-20261227-b88db0c` (plain b88db0c). One step back (e -> d): `cp -p docker-compose.yml.bak-fb-20261228e-pre-review docker-compose.yml && docker compose up -d license-server`; two steps (e -> c): use `.bak-fb-20261228d-pre-clean`.
SQLite restore if ever needed: `docker compose stop license-server`, copy `zenova_cloud.db.bak-fb-20261228` over `zenova_cloud.db` inside the volume (uid 999), start again. No schema migration was made.

Database: CC DB has no Alembic version; the new backend only adds rows/tables. A dump was taken before the switch:
`/home/john/backups/cc_pre_deploy_20261227T122307Z.sql`. To restore, follow `BACKUP_RESTORE.md` (stop `zenova-u-cc-backend`, restore into `zenova_control`, start backend).

## S — School ERP (project `zenova-school1`, dir `/home/p/zenova-1.1.0`)

```bash
ssh s
cd /home/p/zenova-1.1.0
cp -p .env .env.pre-rollback
sed -i 's/^ZENOVA_VERSION=.*/ZENOVA_VERSION=1.1.3/' .env
docker compose -f docker-compose.yml -f docker-compose.names.yml --env-file .env up -d --no-build db redis backend frontend
docker ps --format '{{.Names}}={{.Image}} {{.Status}}' | grep school1
curl -sk -o /dev/null -w '%{http_code}\n' https://127.0.0.1/          # 307
docker exec zenova-school1-backend-1 curl -s -o /dev/null -w '%{http_code}\n' http://localhost:8000/api/v1/health/live   # 200
```

Forward again: set `ZENOVA_VERSION=deploy-20261228-b88db0c` (current) or `deploy-20261227c-b88db0c` / `deploy-20261227-b88db0c` (previous) in `.env`, then the same `docker compose ... up -d --no-build db redis backend frontend`.
**Always reload nginx after the backend container is recreated:** `docker exec zenova-school1-nginx-1 nginx -s reload` (otherwise https returns 502 until reload — seen on 2026-12-28).
`/home/p/zenova-1.1.0/.env.fb-bak-20261227` (pre-deploy) and `.env.pre-p3` (before the c switch) are `.env` backups.
Note: S currently runs `deploy-20261228-b88db0c` = b code + `/app/scripts/reset_admin_password.py` in the backend image + the login-page branding URL fix in the frontend image. `.env.pre-fix1` is the `.env` from just before that switch; `.env.pre-p3` before the c switch. Old tags `1.1.3`, b, c remain for rollback. To roll back the frontend fix only: set `ZENOVA_VERSION=deploy-20261227c-b88db0c` and run the same compose command.

DB dump before switch: `/home/p/backups/school_pre_deploy_20261227T122308Z.sql`. Alembic head is `b7c9d1e5a2f4` before and after; restore steps in `BACKUP_RESTORE.md`.

## Notes
- Volume ownership: the new licence image (and the school backend image) runs as uid 999 (`zenova`). If a data volume is root-owned (e.g. `zenova-u_license-data` after an old-image rollback or restore, or `zenova-school1_uploads`), writes fail with `readonly database` / permission errors. Fix: `docker run --rm -v <volume>:/data alpine:3.20 chown -R 999:999 /data`, then restart the container. Fixed on 2026-12-28 for both volumes; a rollback to the old root image and forward again can recreate root-owned files, so check `docker logs zenova-u-license | grep -c readonly` after going forward.
- After the unplanned U reboot (2026-12-28 05:12Z) all containers came back by themselves (`restart: unless-stopped`); no action was needed.
- Do not use `docker system prune`; old images are needed for rollback.
- Never run the candidate with only a compose `name:` key on S: `.env` sets `COMPOSE_PROJECT_NAME=zenova-school1`.
- Keep U and S on the same generation; roll back both if the protocol ever differs.
