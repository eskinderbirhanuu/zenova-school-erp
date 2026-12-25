# 03 — Service Architecture

Three systems, one host, one LAN. Each system keeps its own database, its own secrets and its own container namespace; they meet only at the licence contract and at the Control Center's admin API.

---

## 1. Components

### A. Licence Server (authority)

| Item | Value |
|---|---|
| Source | `license-server/` (FastAPI) |
| Image | `zenova/license-server:<version>` |
| Container | `zenova-license-server` |
| Internal port | `8000` |
| Published port | **none** (internal network only) |
| Storage | SQLite at `/app/data/zenova_cloud.db` in volume `license-data` |
| Config | `SECRET_KEY`, `SUPER_ADMIN_EMAIL`, `SUPER_ADMIN_PASSWORD`, `HEARTBEAT_SECRET`, `DATABASE_URL`, `CORS_ORIGINS` |

Responsibilities: key issuance per school, licence verification (key + school binding + hardware fingerprint), activation, renewal, suspension, revocation, expiry evaluation, audit events, heartbeat intake.

### B. Control Center (administration)

| Item | Value |
|---|---|
| Source | `control-center/backend` (FastAPI) + `control-center/frontend` (Next.js) |
| Images | `zenova/cc-backend:<version>`, `zenova/cc-frontend:<version>`, `nginx:1.26-alpine`, `postgres:16-alpine` |
| Exposed port | `8443` (host) → `443` (nginx) |
| Storage | PostgreSQL volume `cc-pgdata`; `cc-data` for update packages and keys |
| Talks to | Licence server over `zenova-shared` using `LICENSE_SERVER_URL` + admin credentials |

Responsibilities: customer/school registry, licence lifecycle actions, update channel, fleet monitoring, administrative audit.

### C. ZENOVA ERP (school system)

| Item | Value |
|---|---|
| Source | `backend/` (FastAPI) + `frontend/` (Next.js) + `deploy/` compose & nginx |
| Images | `zenova/backend:<version>`, `zenova/frontend:<version>`, `nginx:1.26-alpine`, `postgres:16-alpine`, `redis:7-alpine` |
| Exposed ports | `80`, `443` (host) |
| Storage | volumes `pgdata`, `redis-data`, `server-data`, bind mounts `./backups`, `./ssl` |
| Talks to | Licence server over `zenova-shared`; optional Control Center via `CONTROL_CENTER_URL` |

Services: `nginx`, `db`, `redis`, `backend`, `frontend`, `sync-worker`, `backup-worker` (and `certbot` only under the `ssl` profile, which we do not use on a LAN).

## 2. Data flow

```
                        ┌──────────────────────────────┐
  Admin browser ──8443──▶ Control Center                 │
  (LAN)                 │  nginx → frontend → backend   │
                        │  PostgreSQL (customers,       │
                        │  licences mirror, audit)      │
                        └───────────┬──────────────────┘
                                    │ admin API (internal)
                                    ▼
                        ┌──────────────────────────────┐
                        │ Licence Server (authority)    │
                        │  SQLite: schools, licences,   │
                        │  audit events, heartbeats     │
                        └───────────┬──────────────────┘
                                    │ /api/v1/license/school-verify
                                    │ /api/v1/heartbeat   (HMAC)
                        ┌───────────▼──────────────────┐
  Staff/parent/student  │ ZENOVA ERP                    │
  browser ───443───────▶│  nginx → frontend             │
  Android APK ─────────▶│        → backend → PostgreSQL │
                        │        → Redis                │
                        └──────────────────────────────┘
```

Rules encoded in this diagram:

- Browsers never talk to the licence server. It has no published port.
- The ERP backend is the only component that decides whether the ERP is licensed. The frontend only reflects that decision; a tampered browser cannot unlock the server.
- The Control Center never writes into the ERP database. It talks to the licence authority, which the ERP independently verifies.
- Heartbeats flow ERP → authority and carry directives (suspend / force verify) back in the response.

## 3. Licence state machine (shared contract)

```
            issue                 (valid_until > now)
   (none) ─────────▶ ACTIVE ──────────────────────────▶ EXPIRED
                       │  ▲                                │
              suspend  │  │ renew (future date)            │ renew
                       ▼  │                                ▼
                    SUSPENDED ─────────────────────────▶ ACTIVE
                       │
              revoke   ▼
                    REVOKED  (terminal — never verifies again)
```

Verification accepts **only** `ACTIVE` with `valid_until > now`, a matching school code and a matching hardware fingerprint (once bound). Every other state returns `valid: false` with a reason. See `05_LICENSE_INTEGRATION.md` for the exact endpoints and payloads.

## 4. Startup and dependency order

1. `docker network create zenova-shared`
2. Licence server → wait for `GET /api/v1/license/ping`
3. Control Center (`db` → `backend` → `frontend` → `nginx`) → wait for `/api/v1/health/live`
4. Register the school in the Control Center → obtain School Code + licence key (this writes the licence into the authority)
5. ERP (`db`, `redis` → `backend` → `frontend` → `nginx`) → run migrations → health check

Dependency direction is one-way: the ERP depends on the authority, never the reverse. If the authority is down, the ERP keeps running on its offline grace window (45 days) rather than locking staff out mid-term.

## 5. Resource envelope

| System | Containers | Expected RAM | Disk |
|---|---|---|---|
| Licence server | 1 | ~150 MB | < 50 MB (+ SQLite growth) |
| Control Center | 4 | ~600 MB–1 GB | ~1 GB + update packages |
| ERP | 7 | ~1.5–2.5 GB | ~10 GB images + DB growth |
| **Total** | **12** | **~2.5–4 GB of 7.1 GiB** | **~15 GB of 86 GB free** |

Fits with headroom. The binding constraint is RAM under load (Next.js servers are the heavy part), not disk.

## 6. Host file layout

```
/opt/zenova/
├── shared/
│   ├── ssl/                     fullchain.pem, privkey.pem (LAN cert, mode 600)
│   └── env/                     .env.license, .env.cc, .env.erp   (mode 600, root:root)
├── license/
│   ├── docker-compose.yml       + override (shared network)
│   └── data/                    licence volume mount
├── cc/
│   ├── docker-compose.yml       + override (ports 8443, shared network)
│   ├── nginx.conf
│   └── data/
└── erp/
    ├── docker-compose.yml       from deploy/docker-compose.vps.yml + override
    ├── nginx.conf               from deploy/nginx.conf
    ├── ssl/                     ← symlink or copy of ../shared/ssl
    ├── backups/                 pg_dump output (never web-served)
    └── .env.erp                 compose variables
```

Each system owns its directory so a failed deploy of one cannot damage another. Compose overrides live on the server and never modify the repository's files, so a future `git pull` on the workstation cannot silently change production behaviour.

## 7. Image supply

Nothing is built on the server.

| Image | Source |
|---|---|
| `zenova/backend`, `zenova/frontend` | Already present in the repository: `zenova-backend-v5-new.tar` (320 MB) and `zenova-frontend-fe11-new.tar` (246 MB) |
| `zenova/license-server` | Built once on the workstation (`license-server/Dockerfile`) and shipped |
| `zenova/cc-backend`, `zenova/cc-frontend` | Built once on the workstation from `control-center/*/Dockerfile` and shipped |
| `postgres:16-alpine`, `redis:7-alpine`, `nginx:1.26-alpine` | Pulled on the server (or shipped for a fully offline install) |

Transfers are verified with `sha256sum` on both sides before `docker load`. At the observed 100 Mbps link the payload is a couple of minutes.

## 8. Why this shape (and what we are not doing)

- **No Kubernetes.** `k8s/` exists in the repository but a three-service LAN deployment on one laptop does not benefit from it; it would add operational risk without availability gain.
- **No two-IP layout.** `deploy/docker-compose.org.yml`, `two-ip-setup.sh` and `deploy.sh org` are test-only scaffolding in this repository and are explicitly gated behind `ZENOVA_TWO_IP=1`. This deployment uses the documented single-stack path plus a Control Center on its own port.
- **No source checkout on the server.** Only images, compose files, nginx configs and env files land on the host.
- **No public ingress.** No router port-forwarding, no certbot profile, no external database.
