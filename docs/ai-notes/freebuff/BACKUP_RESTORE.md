# Backup and restore drill — 2026-12-27

## Backup files (measured)
| Host | Dump | Size | sha256 (first 20) |
|---|---|---|---|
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

## What is NOT yet automated (needs sudo → `MUST_DO_BY_OWNER.md`)
- Nightly systemd timer/cron on U and S, retention, checksums, off-machine copy (USB / SMB / `rclone crypt`), and `BACKUP_ENCRYPTION_KEY` (S backups are plaintext today; startup warns).
- The school backend image has an internal backup job (`BACKUP_DIR` in the server-data volume) — confirm the schedule and the off-site copy with the owner.
