# Backup and restore drill — 2026-12-27

## Backup files (measured)
| Host | Dump | Size | sha256 (first 20) |
|---|---|---|---|
| U | `/home/john/backups/cc_20261228T053919Z.sql.gz` (nightly test) | 14K gz | in `backup_20261228T053919Z.sha256` |
| S | `/home/p/backups/school_20261228T053925Z.sql.gz` (nightly test) | 45K gz | in `backup_20261228T053925Z.sha256` |
| U | `/home/john/backups/cc_pre_deploy_20261227T122307Z.sql` | 60K | `f2c025a3740061419dc5` |
| S | `/home/p/backups/school_pre_deploy_20261227T122308Z.sql` | 323K | `391f736182177f05dd05` |
| S | `/home/p/zenova-1.1.0/.env.fb-bak-20261227` (0600) | — | (not printed) |

## Restore drill (done for both, PASS)
Script: `docs/ai-notes/freebuff/EVIDENCE/restore_test.sh` (also on U `/home/john/restore_test.sh`, S `/home/p/restore_test.sh`). It starts a scratch `postgres:16-alpine` container on a random localhost port, loads the dump, creates the owner roles named in `OWNER TO` lines, and compares row counts per table against the live DB.

- S: PASS — 123 tables, 0 mismatches (`EVIDENCE/phase1-restore-S.txt`).
- U: PASS with note — `audit_logs` 239 restored vs 240 live; one audit row was written at 12:24:07Z after the 12:23:07Z dump (`EVIDENCE/phase1-restore-U.txt`).

## Restore into the real database (only if rollback needs data)
U (Control Center):
```bash
ssh u
docker stop zenova-u-cc-backend
docker exec -i zenova-u-cc-db sh -c 'psql -U "$POSTGRES_USER" -d postgres -c "DROP DATABASE IF EXISTS restore_tmp" -c "CREATE DATABASE restore_tmp"'
docker exec -i zenova-u-cc-db sh -c 'psql -U "$POSTGRES_USER" -d restore_tmp' < /home/john/backups/cc_pre_deploy_20261227T122307Z.sql
# inspect restore_tmp, then (only if you accept losing rows newer than the dump):
# recreate zenova_control from restore_tmp with the same owner, then:
docker start zenova-u-cc-backend
```
S (school, project `zenova-school1`, DB user/name from `/home/p/zenova-1.1.0/.env`):
```bash
ssh s
docker stop zenova-school1-backend-1
docker exec -i zenova-school1-db-1 sh -c 'psql -U "$POSTGRES_USER" -d postgres -c "DROP DATABASE IF EXISTS restore_tmp" -c "CREATE DATABASE restore_tmp"'
docker exec -i zenova-school1-db-1 sh -c 'psql -U "$POSTGRES_USER" -d restore_tmp' < /home/p/backups/school_pre_deploy_20261227T122308Z.sql
# verify counts, then swap into the real DB name from .env
docker start zenova-school1-backend-1
```
After restore run `alembic heads` in the backend image (must be one head: `b7c9d1e5a2f4`) and check `GET /api/v1/health/live`.

## Nightly backup scripts (installed and test-run 2026-12-28)
- U: `/home/john/fb-backup/nightly-backup.sh` → `/home/john/backups/`: `cc_<stamp>.sql.gz` (pg_dump of CC DB), `license-data_<stamp>.tar.gz` (licence data volume), `backup_<stamp>.sha256`. Test run: 4.8s, files 14336 B + 6876 B, `sha256sum -c` OK, `gzip -t` OK. Units: `/home/john/fb-backup/systemd/zenova-backup.{service,timer}` (02:30 daily).
- S: `/home/p/fb-backup/nightly-backup.sh` → `/home/p/backups/`: `school_<stamp>.sql.gz`, `server-data_<stamp>.tar.gz`, `uploads_<stamp>.tar.gz`, `backup_<stamp>.sha256`. Test run: 37.5s, 45130 B + 25907 B + 93 B, `sha256sum -c` OK, `gzip -t` OK. Units: `/home/p/fb-backup/systemd/zenova-backup.{service,timer}` (03:00 daily).
- Both scripts: `umask 077`, files 600, keep 14 days, read-only volume mounts, no secrets printed. Copies are local only.
- To verify a new dump: `cd ~/backups && sha256sum -c backup_<stamp>.sha256 && gzip -t <dump>.gz`.

## Owner steps (sudo)
```bash
# U (as john)
sudo cp /home/john/fb-backup/systemd/zenova-backup.service /home/john/fb-backup/systemd/zenova-backup.timer /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now zenova-backup.timer
systemctl list-timers zenova-backup.timer --no-pager
# S (as p)
sudo cp /home/p/fb-backup/systemd/zenova-backup.service /home/p/fb-backup/systemd/zenova-backup.timer /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now zenova-backup.timer
systemctl list-timers zenova-backup.timer --no-pager
```

## What is NOT yet automated
- Off-machine copy (USB / SMB / `rclone crypt`) and `BACKUP_ENCRYPTION_KEY` (S backups are plaintext today; startup warns).
- The school backend image has an internal backup job (`BACKUP_DIR` in the server-data volume) — confirm its schedule with the owner.
