# E2E test runbook — Control Center and school, licence journey

This is the procedure a technician repeats. It was executed on 2026-12-13 and
produced 15/15 checks.

## 1. Stacks

| System | Where it runs | Address |
|---|---|---|
| Control Center (org) | `control-center/docker-compose.yml` | UI `http://localhost:3001`, API `http://localhost:8001` |
| Licence server | `license-server/` compose | `http://localhost:8002` |
| School (test) | `deploy/docker-compose.vps.yml` + a small override | API `http://localhost:8100`, UI `http://localhost:3100` |

Start them:

```bash
cd control-center && docker compose up -d
cd license-server && docker compose --env-file .env up -d
```

The throwaway school stack uses its own project name, database and volumes, so it
never touches the real school data:

```bash
# /tmp/lick.env holds DB/Redis/secret values; /tmp/lick-compose.yml holds the
# port overrides and the plain-HTTP cookie settings.
docker compose -p lick --env-file /tmp/lick.env \
  -f deploy/docker-compose.vps.yml -f /tmp/lick-compose.yml up -d --scale nginx=0
docker exec lick-backend-1 alembic upgrade head     # SKIP_MIGRATIONS=1 in compose
```

The override must contain:

```yaml
services:
  backend:
    ports: ["8100:8000"]
    environment:
      ENVIRONMENT: development     # plain HTTP: Secure cookies would be dropped
      COOKIE_SECURE: "false"
  frontend:
    ports: ["3100:3000"]
```

And the school env needs the Control Center URL (a school installed from the
Control Center records it automatically; set it by hand only for older installs):

```
CONTROL_CENTER_URL=http://host.docker.internal:8001
```

## 2. Control Center admin

The admin comes from the environment, so it is set once in `control-center/.env`
and the backend is recreated. Generate the password; never reuse one from a doc:

```bash
PASS=$(openssl rand -base64 24 | tr -d '/+=' | head -c 24)
# control-center/.env
#   CC_ADMIN_EMAIL=e2e-cc-admin@zenova.test
#   CC_ADMIN_PASSWORD=<PASS>
cd control-center && docker compose up -d --force-recreate backend
```

Keep the password in `.local-test-credentials.txt` (git-ignored).

## 3. Create the school and its licence

One call creates both (UI: **Schools → New School**):

```
POST /api/v1/customers/school-with-license   (Bearer CC admin token)
{
  "name": "Test School Real 01", "domain": "tsr001.e2e.zenova.app",
  "email": "owner@tsr001.e2e.zenova.app", "school_code": "TSR-001",
  "license_type": "main", "plan": "standard", "seats": 500,
  "expires_at": "2027-12-31"
}
```

The reply holds `license_key`. Use a real domain suffix: `.test` and `.local` are
reserved names and are rejected by the email validator.

## 4. Activate the school

```
POST /api/v1/installer/verify-license      {"license_key": "...", "school_code": "TSR-001"}
POST /api/v1/installer/initialize-main
  {"fingerprint": "<hex>", "school_id": "TSR-001", "main_license": "...",
   "admin_email": "admin@tsr001.e2e.zenova.app", "admin_password": "<strong>"}
```

`initialize-main` is rate-limited to 3 per hour; clear it with
`docker exec lick-redis-1 redis-cli -a "$REDIS_PASSWORD" FLUSHDB` when testing.
It returns `201` with a `server_id`. Then log in at the school UI as the admin.

## 5. Suspend and reactivate

```
POST /api/v1/licenses/{id}/suspend      (CC admin)
POST /api/v1/licenses/{id}/activate     (CC admin)
```

After each, run the school heartbeat and check the effect:

```bash
docker exec lick-backend-1 python -c "from app.database import SessionLocal; \
from app.services.control_center_service import report_to_control_center; \
print(report_to_control_center(SessionLocal(), force=True))"
```

The reply contains `control.suspend`; the durable lock is
`SELECT remote_suspend FROM server_identities`.

## 6. The automated checks

```bash
.venv312/Scripts/python.exe scripts/e2e/license_e2e.py
```

Covers: CC login, school + licence creation (idempotent), valid key accepted,
unknown / malformed / empty / other-school keys rejected, `initialize-main`,
admin login, `/auth/me`, dashboard, heartbeat reaching the fleet view, suspend
locking the school, reactivate releasing it. Result on 2026-12-13: **15/15**.

## 7. Known limits of this round

- The school under test is a throwaway stack; the fleet view of the real school
  server still needs the rebuilt image (the URL-memory fix ships with it).
- Expiry, tamper, clock change, cloned disk and limit enforcement are not covered
  by the script yet (see `PROGRESS.md`).
