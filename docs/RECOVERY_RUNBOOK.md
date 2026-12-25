# ZENOVA — Backup & Restore Runbook

Operations guide for school data backups. The backup system is fully local-first:
backups are written to `backend/data/backups/` on the school's own server. Cloud
upload is optional.

## Where backups live

| What | Where |
|---|---|
| Backup files | `backend/data/backups/zenova_backup_YYYYMMDD_HHMMSS_<µs>.{sql,json,age,gpg}` |
| Manifest (checksums, sizes) | `backend/data/backups/manifest.json` |
| Admin UI | Admin → Settings → **Backup & Restore** card |
| API | `GET /api/v1/backups`, `POST /api/v1/backups`, `GET /api/v1/backups/status`, `POST /api/v1/backups/{filename}/verify`, `POST /api/v1/backups/{filename}/restore`, `GET /api/v1/backups/{filename}/download`, `DELETE /api/v1/backups/{filename}` |
| CLI | `python scripts/restore_backup.py [--list | --file <name> --verify | --file <name> --yes]` |

Formats: `.sql` (pg_dump, when pg_dump is installed) or `.json`
(`zenova-json-backup` — a full per-table row dump, portable, restorable anywhere).
Files ending in `.age`/`.gpg` are encrypted with the key from
`BACKUP_ENCRYPTION_KEY`. Every manifest entry carries a SHA-256 checksum.

## Health rules (shown in the admin card and in every heartbeat)

- `healthy = true` when the newest backup is **≤ 24 h old**.
- `healthy = false, reason = no_backups` — nothing has been backed up yet (red banner in admin settings).
- `healthy = false, reason = stale_over_24h` — newest backup is older than 24 h.
- `reason = status_error` — backup bookkeeping failed (heartbeat still sends).

The heartbeat payload includes `backup_status` so the Control Center can alert
when a school stops backing up. Heartbeats never carry student or finance data.

## Verify before you trust a backup

```
python scripts/restore_backup.py --file zenova_backup_20260101_030000_123456.json --verify
```

`verify_backup` checks: file exists → SHA-256 checksum matches the manifest →
(for JSON backups) fully restores the file into a throwaway in-memory database
and reports per-table row counts. A tampered or truncated file returns
`checksum_mismatch` / `unknown_json_format` / `empty_file`.

In the admin UI: **Verify** button per backup row shows a Verified/Failed badge.

## Restore (DESTRUCTIVE)

Safety rails, all enforced in code:

1. **Confirm gate** — API requires `{"confirm": true}` in the body; the CLI asks
   you to type `RESTORE` (or pass `--yes`).
2. **Pre-restore snapshot** — a fresh backup of the *current* state is written
   first, so a bad restore is itself reversible. (Filenames carry microseconds so
   a snapshot can never overwrite the file being restored.)
3. **Post-restore health check** — core row counts (schools, users, students,
   invoices, payments, journal entries) are returned and journal balance is
   checked.
4. **Audit** — `BACKUP_RESTORED` audit log entry records who/when/what snapshot.

### JSON restore mechanics

Shared tables are DELETEd first (a restore replaces content), then rows are
inserted with row-level tolerance (failures are counted in `loaded._skipped`
instead of aborting the whole restore). Tables that exist in the backup but not
in the target schema are skipped with a reason.

### From the admin UI

Admin → Settings → Backup & Restore → **Restore** → type `RESTORE` in the dialog.

### From the CLI

```
python scripts/restore_backup.py --list
python scripts/restore_backup.py --file zenova_backup_20260101_030000_123456.json --verify
python scripts/restore_backup.py --file zenova_backup_20260101_030000_123456.json --yes
```

### Encrypted backups

Restore requires `age`/`gpg` installed on the server and the same
`BACKUP_ENCRYPTION_KEY`. Keep the key **off** the same machine as the backups
(e.g. printed in the school safe) — an encrypted backup plus its key on one disk
is not a backup.

## Disaster recovery checklist

1. Stop the app service (prevents writes mid-restore).
2. `python scripts/restore_backup.py --file <backup> --yes`
3. Start the app service; log in and check the dashboard counts.
4. Compare `health.core_row_counts` against the pre-restore snapshot manifest.
5. Investigate *why* the restore was needed before resuming normal operation.

## Offsite copies

- Download via the admin card / download endpoint and store outside the school.
- Optional cloud upload: set `BACKUP_CLOUD_URL` (+ `BACKUP_CLOUD_ACCESS_KEY` /
  `BACKUP_CLOUD_SECRET_KEY`). Credentials over plain `http://` are **refused**
  unless `BACKUP_CLOUD_ALLOW_HTTP=true` is explicitly set — never send secrets
  in cleartext.
- Rule of thumb: 3 copies, 2 media, 1 offsite; test the restore, not just the backup.

## Tests

`backend/tests/test_backup_restore.py` — JSON create → verify (incl. tamper
detection) → wipe → restore → health check, confirm-refusal, staleness status,
HTTP-credential guard.
`backend/tests/test_backup_endpoints.py` — the four API endpoints incl. the
`confirm=false` 400 gate.

## Update / Staging Discipline (roadmap U1)

Before any release reaches schools, the change is proven in the test bed:

1. **Test bed**: this repo's dev stack (backend + frontend preview) is the
   staging environment. Every feature wave is verified against real data via
   logged-in sessions (e.g. SUPER001 MFA flow, registrar flows) before push.
2. **Backup first**: on a production box, run `POST /api/v1/backups` (or the
   nightly 3AM job) and confirm `backup_status` is healthy BEFORE applying an
   update. Restores are only validated through the confirm-gated endpoint.
3. **Update sequence**: backup → stop service → apply code update → start →
   `GET /api/v1/health` must be 200 and `GET /api/v1/backups/status` fresh
   (≤24h) → heartbeat sends the new version to the Control Center on its next
   renewal window (≤6h).
4. **Rollback**: restore from the pre-update backup per the confirm-gated
   restore flow; the license stays valid across rollbacks (CC outage never
   locks a school — heartbeat is a renewal signal, not a kill switch).
5. **Never** run schema-breaking changes; the project avoids Alembic — model
   changes must be additive (new nullable columns/tables) and ship with tests.
