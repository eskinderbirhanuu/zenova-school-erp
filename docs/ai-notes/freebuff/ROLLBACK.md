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
If Caddy or the browser hits 502 after a backend recreate, run `docker exec zenova-u-caddy caddy reload --config /etc/caddy/Caddyfile` or `docker restart zenova-u-caddy`.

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
