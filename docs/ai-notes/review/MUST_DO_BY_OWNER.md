# MUST DO BY OWNER

## 1. Rotate these secrets (they are in the git history)

File: `docs/ai-engineering/CURRENT_STATUS.md` (lines 139-145). Names only:

- `DB_PASSWORD`
- `REDIS_PASSWORD`
- `SECRET_KEY`
- `MASTER_SETUP_KEY`

They were committed in `1f447a2` and are present on the arena-27e7, round3,
two-machine-license, ui-integration and integration branches. Removing the file
now does not remove it from history.

Steps on the school server (S, `/home/p/zenova-1.1.0/.env`) and the Control
Center (U, `~/zenova-deploy/.env`):

1. Generate new values (`python -c "import secrets;print(secrets.token_urlsafe(48))"`).
2. Put them in `.env` (mode 600), keep the same value on both peers for anything shared.
3. `docker compose up -d` to recreate the backend; changing `SECRET_KEY` logs every
   session out (expected).
4. If the database password changes, also update `DATABASE_URL` and the DB role.
5. Replace `MASTER_SETUP_KEY` with a new random value and store it offline.

## 2. Commands the owner should run (Linux, server image)

Not run in this review because they need a Linux host or the production machines:

```bash
# full docker builds of both stacks, on the reviewed commit
docker compose -f school-erp/docker-compose.yml build --no-cache
docker compose -f control-center/docker-compose.yml build --no-cache

# unit file syntax
systemd-analyze verify deploy/systemd/zenova.service deploy/systemd/zenova-school.service deploy/systemd/zenova-org.service

# headed Playwright tour per role (owner, director, teacher, parent, finance) on a local stack
```

## 3. BLOCKED items

| Item | What is needed |
|------|----------------|
| Live role/tentant HTTP checks (R6) | a running local stack (ports 21000-21499); production U/S were excluded by the task rules |
| Headed Playwright tour + 360px screenshots (R7) | same local stack + a headed browser |
| `systemd-analyze verify` (R8) | a Linux host |
| `pg_dump` SQL restore path (R8) | a host with the PostgreSQL client (present in the server image; not on this Windows machine) |
| gitleaks/trufflehog scan (R3) | `pip/npm install gitleaks` or the binary; this review used `git grep` scans |

## 4. Decision for the owner

Line B has two commits that are not in the integration branch:
`8bc1689` (licence-matrix checks in `scripts/prove-it/license-matrix.mjs`) and
`7ccbcd4` (docs). Cherry-pick them onto `integration/2026-12-26` if the proof
script should keep those checks.
