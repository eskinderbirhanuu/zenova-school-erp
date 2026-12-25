# Backup and Restore — current behaviour and recovery runbook

*Updated 2026-12-12. This page describes what the code does today, not a plan.*

## 1. What happens each night

| Time | Who | What |
|---|---|---|
| 03:00 | backend scheduler (`_nightly_backup`) | `pg_dump --no-owner --no-acl` into `BACKUP_DIR` (`/data/backups` on the `server-data` volume), entry added to `manifest.json`, rotation applied (24 hourly / 30 daily / 12 weekly) |
| every 24 h | `backup-worker` (postgres:16-alpine) | its own `pg_dump` into the same `/data/backups`, keeps 7 days, `chown 999:999` so the backend can read it |
| after each backup | `create_backup()` | optional encryption (`BACKUP_ENCRYPT_ENABLED` + `BACKUP_ENCRYPTION_KEY`, `age`/`gpg`), optional upload (`BACKUP_CLOUD_URL`, HTTPS only) |

The Backup screen (`/super-admin/backups`) lists every `zenova_*.sql[.age]` file in
the directory, whether the app or the worker wrote it, and shows a red banner when
the last attempt failed or no backup succeeded in the last 36 hours
(`GET /backups/status`).

**Encryption is ON by default.** Each backup is encrypted with `age` and the
plain `.sql` file is deleted. On the first backup the server creates its own
keypair at `/data/backup-keys/` (`backup-identity.key` and `backup-recipient.pub`)
and the screen logs the path once.

`pg_dump`, `psql` and `pg_restore` are copied from the `postgres:16` image, so
the client version always equals the server version. A 17 client dumping a 16
server writes `SET transaction_timeout = 0`, which 16 rejects — that mismatch
stopped a real restore on 2026-12-12.

**Copy `backup-identity.key` off the server today.** Without it the encrypted
backups cannot be restored, by Zenova or by anyone else. Put it on the operator's
USB disk or in the school safe — not on the same server, not next to the backups.

If encryption cannot be done (no `age`, no key), the backup **fails** and the
screen shows the error. It never writes an unencrypted file while claiming to be
encrypted. To accept plain backups deliberately, set
`BACKUP_ENCRYPT_ENABLED=false` and write down why.

**Uploaded files (photos, logos, documents) are NOT in the backup.** Only the
database is. This is a known gap; the Recovery runbook below covers restoring the
database only.

## 2. Restore — from the web UI

1. Sign in as a user with `LICENSE_MANAGE` (super admin).
2. Open **Backups**, find the file, press the restore icon.
3. Read the dialog: it replaces the live database, and a safety copy of the
   current data is made first.
4. After it finishes, the toast shows the safety-copy name and the row counts.
5. All users must sign in again.

## 3. Restore — from the command line (when the UI is unreachable)

```bash
cd /home/<user>            # the folder holding deploy/
scripts/restore-backup.sh --list
scripts/restore-backup.sh zenova_20261212_030000_ab12cd.sql
```

The script takes a safety snapshot, restores, restarts the backend, and prints
what to check. It refuses names outside the backup directory.

A restore runs the schema drop and the load in **one transaction**. If the load
fails, the database keeps its previous contents and the error says so. The
safety snapshot is still worth keeping: it holds the rows written since the
chosen backup.

## 4. Verify a backup without restoring it

```bash
docker compose --env-file deploy/.env.vps -f deploy/docker-compose.vps.yml \
  exec -T backend sh -c 'pg_restore --list "/data/backups/<file>" | head'
```

A dump that is truncated or a false "backup" fails here. **A backup that has
never been restored is not a backup** — restore one into a scratch stack once a
month.

## 5. Recovery runbook — one page (English)

**A. The server disk is dead**
1. Install ZENOVA on the replacement server (`deploy/install.sh`).
2. Copy the newest `zenova_*.sql[.age|.gpg]` file to the new server.
3. `scripts/restore-backup.sh <file>`.
4. Sign in, check one class list and one recent payment.
5. Re-activate the licence: Control Center → school → licence → Renew (or the
   offline code flow when it ships).

**B. Someone deleted data by mistake**
1. Do not create new records.
2. Restore the newest backup from before the deletion (UI or CLI).
3. Keep the safety snapshot the restore just made — it holds the records written
   between the backup and the mistake.

**C. Power cut during a write**
1. Start the server. Docker restarts the services (`restart: unless-stopped`).
2. If PostgreSQL reports a problem, restore the previous night's backup.

**D. Ransomware / files encrypted**
1. Power off. Do not pay, do not browse the disk from the server itself.
2. Use the offline copy (USB / second disk / Zenova offsite) on a clean machine.

**E. The encryption key is lost**
1. Find the copy you took off the server (`backup-identity.key`).
2. Put it back at `/data/backup-keys/backup-identity.key` and run the restore.
3. If no copy exists, the encrypted files cannot be opened. The unencrypted
   dumps from `backup-worker` (if it ran) are the only other source.

**F. The school is offline and the licence says expired**
Reads must keep working until the grace period ends. If the school is locked
out, contact Zenova with the server ID; staff verify the licence and issue a
renewal.

## 6. የመልሶ ማግኛ አሰራር (አማርኛ)

**ሀ. ሰርቨሩ ሙሉ በሙሉ ቢበላሽ**
1. በአዲሱ ሰርቨር ላይ ZENOVA ጫን (`deploy/install.sh`)።
2. አዲሱን የባክአፕ ፋይል (`zenova_….sql`) ወደ ሰርቨሩ ቅዳ።
3. `scripts/restore-backup.sh <ፋይል>` አስኪድ።
4. ገብተህ አንድ የክፍል ዝርዝር እና አንድ የቅርብ ክፍያ ተመልከት።
5. ሊሰንሱን አድስ (Control Center → ትምህርት ቤት → Renew)።

**ለ. በስህተት የተሰረዘ መረጃ**
1. አዲስ መረጃ አትፍጠር።
2. ከመሰረዙ በፊት የተወሰደውን ባክአፕ መልስ።
3. የተሰራውን የደህንነት ቅጂ (safety snapshot) አትሰርዝ — በባክአፕና በስህተቱ መካከል የተጻፈው መረጃ በዚያ ውስጥ ነው።

**ሐ. በሚጽፍበት ጊዜ መብራት ቢቋረጥ**
1. ሰርቨሩን አብራ። Docker ሰርቪሶቹን በራሱ ያስጀምራል።
2. ዳታቤዙ ችግር ቢያሳይ፣ የትናንት ማታ ባክአፕ መልስ።

**መ. ራንሰምዌር (ፋይሎች ተቀይረዋል)**
1. ሰርቨሩን አጥፋ። ገንዘብ አትክፈል።
2. በሌላ ንጹህ ኮምፒውተር ላይ ከውጪ የተቀመጠውን ባክአፕ ተጠቀም (USB ወይም የZENOVA ርቀት ቅጂ)።

**ሠ. ሊሰንስ ጊዜው አልቋል ቢል**
መረጃ ማንበብ እስከ ግሬስ ጊዜው መጨረሻ መስራት አለበት። ቢቆለፍ፣ የሰርቨሩን ID ለZENOVA ላክ፤ ሰራተኞቹ ሊሰንሱን ያረጋግጣሉ።

## 7. Known gaps (tracked in AUDIT_REPORT.md)

1. Uploaded files (photos, documents) are not in the archive.
2. No second destination (USB/NAS) — the off-server copy is the cloud URL only.
3. No weekly restore-verification job (a backup is only proven by restoring it).
4. No recycle bin / soft-delete restore screen for directors.
5. No automatic backup-status reporting in the heartbeat to the Control Center.
6. The `backup-worker` still writes unencrypted dumps. Until it uses
   `backup_service.create_backup()`, set `BACKUP_WORKER_ENABLED=0` in the compose
   file if every archive must be encrypted.
