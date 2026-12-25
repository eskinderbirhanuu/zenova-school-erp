# 07 — Backup and Recovery

The host has **one disk and no RAID** (`01` §3), so backups are the only protection against disk loss. They are also the rollback mechanism for a bad migration.

---

## 1. What must be backed up

| # | Asset | Source | Method | Frequency | Retention |
|---|---|---|---|---|---|
| B1 | ERP database | `erp-db` (PostgreSQL 16) | `pg_dump --no-owner --no-acl` | daily + before every deploy | 14 daily, 4 weekly |
| B2 | Control Center database | `cc-db` (PostgreSQL 16) | `pg_dump` | daily | 14 daily |
| B3 | Licence authority data | `zenova-license-server` (SQLite) | `sqlite3 .backup` (online-safe) or container stop + file copy | daily | 30 daily (small, audit-critical) |
| B4 | ERP uploaded files / server identity | volume `server-data`, uploads dir | `tar` of the volume | daily | 14 |
| B5 | Configuration | `/opt/zenova/**/*.yml`, nginx confs, systemd units, `.env*` | `tar` (encrypted — contains secrets) | on every change + weekly | 10 |
| B6 | TLS certificate + key | `/opt/zenova/shared/ssl` | included in B5 | on change | 5 |
| B7 | CC update packages / keys | `cc-data` volume | `tar` | weekly | 3 |

The ERP repository already ships a `backup-worker` container that dumps daily and prunes at 7 days (`deploy/docker-compose.vps.yml`). We keep it and **add** the cross-system script below, because B2/B3/B5 are not covered by it.

## 2. Where backups live

```
/opt/zenova/backups/
├── erp/zenova_YYYYMMDD_HHMMSS.sql        (from backup-worker, bind mount)
├── cc/cc_YYYYMMDD_HHMMSS.sql
├── license/zenova_cloud_YYYYMMDD_HHMMSS.db
├── files/server-data_YYYYMMDD.tar.gz
└── config/zenova_config_YYYYMMDD.tar.gz.enc
```

- Directory mode `700`, files `0600`, owned by root. `umask 077` in the script.
- **Never** under a web root, never inside a volume nginx serves.
- Off-box copy: the administrator workstation pulls `/opt/zenova/backups` weekly with `scp` (or `pscp`) onto an external drive. A backup that exists only on the failed disk is not a backup.

## 3. Script

`/opt/zenova/bin/backup.sh` (root, `umask 077`), invoked by a systemd timer at 02:30 daily:

```bash
#!/usr/bin/env bash
set -euo pipefail
umask 077
STAMP=$(date +%Y%m%d_%H%M%S)
mkdir -p /opt/zenova/backups/{erp,cc,license,files,config}

# B1/B2 — logical dumps (no downtime)
docker exec erp-db  pg_dump -U zenova zenova_prod --no-owner --no-acl \
  > /opt/zenova/backups/erp/zenova_$STAMP.sql
docker exec cc-db   pg_dump -U cc_admin zenova_control --no-owner --no-acl \
  > /opt/zenova/backups/cc/cc_$STAMP.sql

# B3 — SQLite online backup (never cp a live WAL database)
docker exec zenova-license-server \
  python -c "import sqlite3,shutil; \
s=sqlite3.connect('/app/data/zenova_cloud.db'); d=sqlite3.connect('/tmp/b.db'); s.backup(d); d.close()"
docker cp zenova-license-server:/tmp/b.db /opt/zenova/backups/license/zenova_cloud_$STAMP.db

# B4 — uploaded files
docker run --rm -v server-data:/data:ro -v /opt/zenova/backups/files:/out alpine:3.20 \
  tar czf /out/server-data_$STAMP.tar.gz -C /data .

# B5 — config (contains secrets, so encrypted)
tar czf - -C /opt zenova --exclude='zenova/backups' --exclude='zenova/images' \
  | openssl enc -aes-256-cbc -pbkdf2 -salt -pass file:/root/.backup-pass \
  > /opt/zenova/backups/config/zenova_config_$STAMP.tar.gz.enc

# Retention
find /opt/zenova/backups/erp     -name '*.sql' -mtime +14 -delete
find /opt/zenova/backups/cc      -name '*.sql' -mtime +14 -delete
find /opt/zenova/backups/license -name '*.db'  -mtime +30 -delete
find /opt/zenova/backups/files   -name '*.tar.gz' -mtime +14 -delete
find /opt/zenova/backups/config  -name '*.enc' -mtime +70 -delete
```

`/root/.backup-pass` is generated once with `openssl rand -base64 48`, mode `600`, and **stored in the password manager as well** — without it the config archive is unrecoverable.

## 4. Verification (a dump you have not restored is a hope)

Daily, automatically, after the dump:

1. **Size sanity:** each file must be non-zero and within ±50 % of the previous day's size; otherwise alert.
2. **Header sanity:** `pg_dump` output must start with `-- PostgreSQL database dump`; SQLite must pass `PRAGMA integrity_check`.
3. **Weekly real restore into a scratch database** (never into production):

```bash
docker exec erp-db psql -U zenova -c 'DROP DATABASE IF EXISTS restore_check;'
docker exec erp-db psql -U zenova -c 'CREATE DATABASE restore_check;'
docker exec -i erp-db psql -U zenova -d restore_check < /opt/zenova/backups/erp/zenova_LATEST.sql
docker exec erp-db psql -U zenova -d restore_check -tAc \
  "select count(*) from information_schema.tables where table_schema='public'"
docker exec erp-db psql -U zenova -c 'DROP DATABASE restore_check;'
```

Expected: table count matches production (≥ 80 tables in this schema). Record the result in `09`.

## 5. Restore procedure (disaster)

```bash
cd /opt/zenova/erp && docker compose --env-file .env.erp stop backend frontend sync-worker
docker exec -i erp-db psql -U zenova -d zenova_prod < /opt/zenova/backups/erp/<chosen>.sql
cd /opt/zenova/erp && docker compose --env-file .env.erp start backend frontend sync-worker
curl -fsS https://127.0.0.1/api/v1/health/ready -k
```

Full-volume loss (database volume gone):

1. Recreate the stack with an empty volume.
2. `alembic upgrade head` is **not** needed — the dump already contains the schema at the version it was taken.
3. Restore the dump, then **verify the Alembic revision matches the image** (`alembic current` vs `alembic heads`); if the dump predates the running image, run `alembic upgrade head` after restore.
4. Restore B4 files and the previously-saved `server_identity` (the licence binding depends on it).
5. Re-run the licence check (L1–L12 subset: L1, L4, L10) before reopening to staff.

## 6. Monitoring of the backup itself

Bad backups are worse than none because they create false confidence. The health probe (`/opt/zenova/bin/healthcheck.sh`, cron every 5 min) checks:

- newest ERP dump age < 26 h → else `WARN`/`CRITICAL` to the journal and the admin's email (if SMTP is configured);
- backup directory exists and is not world-readable;
- disk free > 15 % → else warn (backups and PostgreSQL both need room).

`GET /api/v1/health/` already reports `backup.total_backups` and `last_backup_at`; the probe compares that against the file system so a container that silently stops dumping is still caught.

## 7. What is explicitly out of scope

- No cloud/S3 off-site copy is configured (no credentials, and the LAN is the trust boundary). Add it later if the school wants geographic redundancy — the ERP already supports `BACKUP_CLOUD_*` settings.
- No database PITR/WAL archiving: daily logical dumps are the chosen level. Appropriate for a school ERP, not for a bank.
