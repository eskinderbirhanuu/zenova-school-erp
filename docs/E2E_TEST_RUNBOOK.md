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
locking the school, reactivate releasing it, and the licence scenarios:

| Scenario | How the script does it | What must happen |
|---|---|---|
| Expiry → view only | licence expired on the authority, then the school validates | status `is_expired`, reads 200, NFC 403, licence invalid |
| Renewal recovers | `POST /licenses/{id}/renew` with a future date | the school adopts the new expiry, NFC 200 |
| Offline grace | authority unreachable, `offline_grace_start` 1 day old | still valid, message says offline grace |
| Grace limit | `offline_grace_start` 40 days old (docker limit 15) | licence invalid, message says grace expired |
| Tampered key | last character of the key changed | rejected |
| Forged `.lic` | licence signed with another RSA key | signature rejected |
| Clock change | `last_online_validation` set 3 days ahead | licence refused, message says clock |
| Cloned disk | `hardware_id` replaced with another machine | licence locked, device change request filed |
| Seats | `max_users` set to the current account count | `POST /staff` answers 409 "Seat limit reached" |

Result on 2026-12-13: **34/34**.

Two steps in the script are test setup, not product behaviour, and each says so
in a comment: the licence server's own row is moved to an expired date (it
refuses a renewal to a past date on purpose), and its bound fingerprint is
cleared once so the stable fingerprint can be pinned (see
`docs/LICENSE_FIXES.md` #7).

## 7. Known limits of this round

- The school under test is a throwaway stack; the fleet view of the real school
  server still needs the rebuilt image (the URL-memory fix ships with it).
- A licence status that is already cached can take up to 30 minutes to notice a
  renewal; the script clears the cache so the check is immediate.
- The clone scenario simulates the hardware change in the database (a real copy
  to a second machine cannot be made in this stack).
## 8. Ubuntu Control Center host (U) — reboot verification

Run this on a person's console or SSH session with administrator rights on U.
The stack is `~/zenova-deploy` (compose project `zenova-u`). The licence server
has no published host port; the Control Center API and UI bind only to the LAN
address `10.152.48.6` (ports 8001 and 3001).

Before the reboot:

```bash
cd ~/zenova-deploy
docker compose ps
docker inspect -f '{{.Name}} {{.HostConfig.RestartPolicy.Name}}' \
  zenova-u-license zenova-u-cc-backend zenova-u-cc-frontend zenova-u-cc-db
```

Expect four containers, all `unless-stopped`. Each container should be `Up` and
healthy where a healthcheck exists.

Reboot:

```bash
sudo reboot
```

Wait 1–2 minutes, then SSH back to U and check:

```bash
uptime -s                       # boot time is just now
timedatectl status              # "System clock synchronized: yes"
docker ps --format '{{.Names}}\t{{.Status}}\t{{.Ports}}'
```

Expect `zenova-u-license`, `zenova-u-cc-backend`, `zenova-u-cc-frontend` and
`zenova-u-cc-db` running. Expect `zenova-u-license` to show **no** `0.0.0.0:8002`
or `10.152.48.6:8002` mapping. Expect the CC API on `10.152.48.6:8001` and the
CC UI on `10.152.48.6:3001`.

From the Windows PC (W):

```bash
curl -fsS http://10.152.48.6:8001/api/v1/health/live
curl -fsS -o /dev/null -w '%{http_code}\n' http://10.152.48.6:3001/
curl -m 3 http://10.152.48.6:8002/ || echo "8002 not reachable from LAN (expected)"
```

Then prove the school heartbeat still reaches the Control Center. On W, force a
heartbeat from School 1:

```bash
docker exec zenova-backend-1 python -c "from app.database import SessionLocal; \
from app.services.control_center_service import report_to_control_center; \
print(report_to_control_center(SessionLocal(), force=True))"
```

Open the school's page in the Control Center: `last_seen_at` (or the heartbeat
list) must show the new time. Repeat for School 2 with `zenova2-backend-1`.
Record PASS/FAIL, the boot time and the heartbeat time in
`docs/TWO_MACHINE_TEST_REPORT.md` (item 10). A second machine cannot prove U's
reboot without administrator rights on U — do not mark item 10 PASS from W
alone.

### U firewall and LAN-only exposure

`~/zenova-deploy/docker-compose.yml` must:

- publish **no** port for `license-server` (it is reachable only on the compose
  network as `http://license-server:8000`);
- bind `cc-backend` and `cc-frontend` to `10.152.48.6:8001` and
  `10.152.48.6:3001`, not `0.0.0.0`;
- keep `cc-db` unpublished.

Apply the host firewall (the SSH rule first, so the session survives):

```bash
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow from 10.152.48.0/24 to any port 22 proto tcp
sudo ufw allow from 10.152.48.0/24 to any port 8001 proto tcp
sudo ufw allow from 10.152.48.0/24 to any port 3001 proto tcp
sudo ufw --force enable
sudo ufw status numbered
```

The licence server must still work from the Control Center:

```bash
docker exec zenova-u-cc-backend curl -fsS http://license-server:8000/api/v1/license/ping
```

From W, the CC UI and API must answer on `http://10.152.48.6:8001` and
`http://10.152.48.6:3001`, and `http://10.152.48.6:8002` must fail (connection
refused or timeout). Do not forward any of these ports on the router. Bind the
compose ports to the current U LAN IP; if U's LAN address changes, update the
bindings and re-check.

### U clock (NTP)

During the two-machine test the Windows PC (W) clock was about 3 hours behind
real time (checked against the HTTP Date from deb.debian.org); U's clock matched
real time. Fix W's clock (Windows Settings → Time & language → Sync now, or
`w32tm /resync` in an administrator prompt) before production use, and confirm
U is synchronised:

```bash
sudo timedatectl set-ntp true
systemctl status systemd-timesyncd --no-pager   # or chrony if installed
timedatectl status                              # expect "System clock synchronized: yes"
timedatectl timesync-status                     # offset should be small (ms)
```

If the network blocks the default NTP servers, install and configure `chrony`
with a reachable pool, then confirm `timedatectl status` shows synchronized.
Keep U and all school servers on NTP: the licence rollback guard allows 24 h,
but accurate clocks keep logs and audit timestamps comparable.

## 9. HTTPS for the LAN path (documented next step)

The current LAN path is plain HTTP (`http://10.152.48.6:8001` and
`http://10.152.48.6:3001`). The planned step is a reverse proxy with a local CA;
it was not implemented in this round.

1. On U, create a local CA (for example `step-ca`, `mkcert` or an OpenSSL CA)
   and issue a server certificate with SANs `IP:10.152.48.6` and a LAN name such
   as `DNS:zenova-cc.lan`.
2. Run a reverse proxy (nginx or Caddy) on U bound to the LAN IP on 443:
   `/` → `cc-frontend:3001`, `/api/` → `cc-backend:8001`. Stop publishing the
   backend and UI ports to the LAN once the proxy works.
3. Install the local CA root certificate on W and each school server; set
   `ZENOVA_LICENSE_SERVER=https://zenova-cc.lan` on the schools (and the CC UI
   build arg `NEXT_PUBLIC_API_URL=https://zenova-cc.lan/api/v1`).
4. Keep `license-server` unpublished; keep 8002 off the LAN.
5. Re-run the login, verify, suspend/resume and heartbeat checks over HTTPS.
   After the switch, rotate the admin password and TOTP secret, because both
   were sent over plain HTTP during the test.
