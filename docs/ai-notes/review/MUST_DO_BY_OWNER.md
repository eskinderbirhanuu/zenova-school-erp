# MUST DO BY OWNER — after the review of `integration/2026-12-26`

Names only. **No secret value is written in this file.**

## 1. Secrets to rotate (do this first)

| # | Secret | Where it leaked | Why |
|---|---|---|---|
| 1 | Test-machine SSH/web login password for the U and S boxes | `docs/TWO_MACHINE_TEST_REPORT.md:73` (commit `6550f79`) | In the tree **and** in history. Rotate on both machines, then have the line replaced by `<redacted>`. |
| 2 | `LICENSE_SERVER_ADMIN_PASSWORD` | default `…ChangeMe…!` in `control-center/docker-compose.yml:35` | A published default that works. Set it in `.env` on U, and change the password on the licence server if the default was ever used. |
| 3 | `SYNC_SECRET` (shared U↔S heartbeat secret) | must match on both peers; placeholder values are refused at startup | Rotate **both** peers in the same maintenance window, otherwise heartbeats 503. |
| 4 | `SECRET_KEY`, `DB_PASSWORD`, `CC_SECRET_KEY`, `CC_DB_PASSWORD`, `CC_ADMIN_PASSWORD` | required by the compose files (`:?` → no default) | Verify each is unique per install; never reuse the value from any doc or chat. |
| 5 | Telegram bot token + webhook secret | stored in plaintext in the DB (audit A-17, owner-held) | Rotate if any DB dump left the machine. |

## 2. Provision the backup key (blocks all backups today — finding F-08)

`backup_encrypt_enabled` defaults to **true**, and nothing generates a key. Until you set it,
every backup raises and the file is deleted (fail-closed), so the school has **no** backups.

```bash
# on each school server, once
printf 'BACKUP_ENCRYPTION_KEY=%s\n' "$(openssl rand -base64 32)" >> /path/to/stack/.env
# keep a copy of that value OFF the server (it is the only way to restore the dumps)
docker compose up -d backend        # reload
docker compose exec backend python -c "from app.services.backup_service import backup_status; print(backup_status())"
```

## 3. Rebase / retire the UI branch before anyone builds on it (finding F-09)

`feature/ui-integration-2026-12-26` is 80 commits behind and contains **none** of the security
audit. It has exactly one extra commit (docs). Choose one:

```bash
git checkout -B ui-integration-rebased origin/integration/2026-12-26
git cherry-pick b1987dc13ec78ef7481423cf601f52a9d7225bbb   # the docs commit only
```

## 4. Run what this sandbox could not run (BLOCKED legs)

No Docker and no PostgreSQL were available here, so these are **unverified**:

```bash
# a) fresh database + upgrade path + downgrade (findings R4)
docker compose up -d db
docker compose exec -T db psql -U zenova_user -d zenova_db -c 'DROP SCHEMA public CASCADE; CREATE SCHEMA public;'
docker compose run --rm backend alembic upgrade head          # from empty
docker compose run --rm backend alembic downgrade -1          # must work or be documented irreversible
docker compose run --rm backend alembic heads                 # must print exactly one head
# then: restore a copy of the OLD (round3-tip) database and run `alembic upgrade head` on it,
#       compare row counts before/after (data-loss check on the payments.idempotency_key migration).

# b) image builds and health (R5/R8)
docker compose build --no-cache && docker compose up -d
docker compose ps                     # every service healthy
docker compose -f control-center/docker-compose.yml build --no-cache && docker compose -f control-center/docker-compose.yml up -d

# c) real tenant isolation with rows in the DB (R6)
docker compose exec backend python -m pytest -q tests/test_corporate_tenant_scope.py tests/test_qr_tenant_scope.py
# plus one manual check per role with real rows: parent A must not read family B's student,
# teacher must not read finance, admin of school X must not read school Y.

# d) backup -> restore round trip with row counts (R8)
docker compose exec backend python -c "from app.services import backup_service; print(backup_service.create_backup())"
# restore into a scratch DB, then compare `select count(*)` for students, users, payments.

# e) release version reaches the Control Center (R8)
curl -s -X POST http://<CC>:8001/api/v1/licenses/heartbeat -H 'content-type: application/json' ... # or wait one interval
psql -c 'select school_code, version, received_at from school_heartbeats order by received_at desc limit 5;'
```

## 5. The visible UI tour this sandbox could not do (R7) — `docs/ai-notes/review/screens/` is empty

No display, no Docker, no Postgres, and the browser download is not on the allowed host list.

```bash
# with the stack up from 4b, on a machine WITH a display
cd frontend && npx playwright install --with-deps chromium
npx playwright test --headed          # or: npx playwright codegen http://localhost:3000
```
Walk each role (owner/admin, director, teacher, parent, finance) at 1280px **and 360px** and check
the known open bugs: notification **X** does not dismiss; finance income/expense entry tab;
teacher write-and-edit tab; parent↔director↔teacher messaging; Control Center team dashboards.
Save screenshots to `docs/ai-notes/review/screens/`.

## 6. Developer-workflow gaps found (small, non-blocking)

- `pip install -r backend/requirements.txt && pytest` aborts: `fakeredis` is imported by
  `backend/tests/test_telegram_deep_link.py` but declared nowhere. Either add a
  `backend/requirements-dev.txt` with `fakeredis` (recommended) or install it in CI:
  `.venv/bin/pip install fakeredis`.
- `cd frontend && npm run lint` exits 1 with 13 pre-existing errors (unrelated to this merge).
  Decide whether the release gate is "no new errors" or "clean"; do not silence them.
- `deploy/systemd/zenova.service` must be installed with `__STACK_DIR__` substituted
  (`sed "s|__STACK_DIR__|/home/john/zenova-deploy|"`), otherwise systemd refuses to start it.

## 7. Deployment order (licence protocol change)

Heartbeat signatures are now v3 (timestamp + nonce + body hash). **Upgrade U and S together**:
Control Center first or school first is both fine for v2 fallback, but the two must end on the
same commit — `b88db0c` plus the review commits on `arena/27e7c7b8-zenova-school-erp`.
A mixed fleet works but logs a warning and keeps the weaker v2 signature for the old peer.

## 8. Decisions the reviewer deliberately did NOT take (owner calls)

| Finding | Why it is your call |
|---|---|
| F-04 role-layout feature-flag nav gate lost | restoring it means re-merging the arena i18n rewrite of the same file; backend guards still hold |
| F-05 finance dashboard data-scope label lost (and its test rewritten) | which dashboard design wins is a product decision; the current page still reads only 200 invoices/payments |
| F-07 default licence-server admin password | making it `:?` required breaks existing Control Center installs |
| F-16 integration is 2 commits behind round3 (`8bc1689`, `7ccbcd4`) | cherry-pick them or leave them; both are proof-matrix/docs only |
