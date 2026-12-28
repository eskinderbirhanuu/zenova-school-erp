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

Forward again: `sed -i 's/^ZENOVA_VERSION=.*/ZENOVA_VERSION=deploy-20261227-b88db0c/' .env` then the same `docker compose ... up -d`.
`/home/p/zenova-1.1.0/.env.fb-bak-20261227` is the pre-deploy `.env`.

DB dump before switch: `/home/p/backups/school_pre_deploy_20261227T122308Z.sql`. Alembic head is `b7c9d1e5a2f4` before and after; restore steps in `BACKUP_RESTORE.md`.

## Notes
- Do not use `docker system prune`; old images are needed for rollback.
- Never run the candidate with only a compose `name:` key on S: `.env` sets `COMPOSE_PROJECT_NAME=zenova-school1`.
- Keep U and S on the same generation; roll back both if the protocol ever differs.
