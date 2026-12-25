# ZENOVA — Local Deployment Guide (one PC, no VPS)

**Verified on:** Windows 11 Pro, Docker Desktop 29.9.2 + Compose v5.6.1, Node 24, Python 3.12.5 (`.venv312`), 16 GB RAM, 44 GB free disk.
**Date:** 2026-11-01 · **Branch:** `feature/mobile-design-audit-cleanup` (QA snapshot, tagged images `zenova/*:qa`).

## Component map (verified from running containers)

```
                         ┌──────────────────── host.docker.internal ────────────────────┐
 CONTROL CENTER                                │                 │
 control-center-db-1 (postgres:16)  ←── control-center-backend-1 (FastAPI :8001→host 8001)
 control-center-frontend-1 (Next :3001→host 3001)                 │
                                                                  │ LICENSE_SERVER_URL
 LICENSE SERVER zenova-license-server (FastAPI :8002→host 8002, SQLite volume)  │
   ▲ ▲                                                            │
   │ heartbeat (HMAC) + school-verify                              │ cloud verify
   │                                                               │
 SCHOOL STACK (project "deploy", deploy/docker-compose.vps.yml)    │
   deploy-nginx-1  (nginx, host 80→443 TLS, self-signed)           │
     ├─ serves frontend + /runtime-config.js + /api/v1 proxy ──────┤
   deploy-frontend-1 (Next standalone :3000 internal)              │
   deploy-backend-1 (FastAPI :8000 internal) ←→ deploy-redis-1     │
   deploy-db-1 (postgres:16 internal)                              │
   deploy-sync-worker-1, deploy-backup-worker-1 (no HTTP)          │
   certbot image (unused locally)                                  │
```

## Verified local URLs

| Service | URL | Health probe |
|---|---|---|
| School (nginx TLS) | `https://localhost/` | `curl -k https://localhost/api/v1/health/live` → `{"status":"alive"}` |
| School HTTPS redirect | `http://localhost/` | 301 → HTTPS |
| CC backend | `http://localhost:8001/api/v1/health/live` → 200 | |
| CC frontend | `http://localhost:3001/` → 200 | |
| License Server | `http://localhost:8002/openapi.json` → 200 (`/docs` UI) | |
| CC DB (debug only) | `localhost:5433` | |

## Startup / shutdown (exact commands)

Start Docker Desktop first, wait for the engine, then:

```bash
docker ps                      # engine check — the deploy/*/control-center/license-server
                               # stacks auto-start with Docker (restart: unless-stopped)
# If any stack is down, start it:
cd deploy && docker compose --env-file .env.vps -f docker-compose.vps.yml up -d
cd control-center && docker compose up -d
cd license-server && docker compose up -d
```

Shutdown:

```bash
cd deploy && docker compose -f docker-compose.vps.yml stop
cd control-center && docker compose stop
cd license-server && docker compose stop
# or, to also stop the engine: quit Docker Desktop
```

## How the images were built for QA (reproducible)

```bash
docker build -t zenova/backend:qa  backend
docker build --build-arg NEXT_PUBLIC_API_URL=/api/v1 -t zenova/frontend:qa  frontend
cd control-center && docker compose build backend frontend
cd license-server && docker compose build
ZENOVA_VERSION=qa docker compose --env-file .env.vps -f docker-compose.vps.yml up -d backend frontend sync-worker backup-worker
```

Original `zenova/*:latest` images are retained; the QA tag swap is reversible
(`ZENOVA_VERSION=latest docker compose --env-file .env.vps -f docker-compose.vps.yml up -d ...`).

## Local configuration that had to be fixed (all in `deploy/.env.vps`, backup kept)

| Problem | Was | Now |
|---|---|---|
| License authority pointed at a dead VM IP | `ZENOVA_LICENSE_SERVER=http://10.195.176.133` | `http://host.docker.internal:8002` |
| School identity missing | `SCHOOL_ID=` (empty) | `E2E-ACAD` (the seeded demo school) |
| APP_MODE conflict (frontend middleware `org` vs nginx runtime-config `school`) | `ZENOVA_APP_MODE=org` | `school` |
| Control Center loopback missing | (unset) | `CONTROL_CENTER_URL=http://host.docker.internal:8001` |
| CORS was `https://,http://localhost:3000` | (unset `DOMAIN`) | `DOMAIN=localhost` |

## Backups taken before any change

`deploy/backups/qa-final/`: `deploy_db_20261101_201855.sql` (school prod DB), `cc_db_20261101_201912.sql` (CC DB), `.env.vps.bak_20261101` (env), build logs.

## Known local-only quirks

- TLS cert is self-signed (`CN=localhost`-style); browsers will warn — expected locally, `-k`/accept in Playwright.
- Native Windows Postgres holds host ports 5432/5433; compose stacks intentionally do **not** publish them (5433 belongs to the CC debug publish).
- Ollama listens on 11434 — unrelated, no port conflict.
- `MASTER_SETUP_KEY` and other secrets stay in `deploy/.env.vps` — never printed in any report.

## Recovering a dead Docker engine on this PC (encountered in QA, 2026-11-14)

**Symptom:** the whole stack becomes unreachable. `docker` commands hang or return
`failed to connect to the docker API at npipe:////./pipe/dockerDesktopLinuxEngine`, and
Docker Desktop sits on "Starting the Docker Engine".

**Diagnosis (fast, no hanging CLI):**

```powershell
powershell -NoProfile -Command "(Test-Path '\\.\pipe\dockerDesktopLinuxEngine')"
wsl -l -v --all          # reports "no installed distributions" in the broken state
grep -i "\[E\]" "$env:LOCALAPPDATA\Docker\log\host\com.docker.backend.exe.log" | tail
```

**Root cause (known Docker bug, desktop-feedback #351):** if the `docker-desktop` WSL
distro is unregistered while `%LOCALAPPDATA%\Docker\wsl\main\ext4.vhdx` still exists,
Docker takes its "distribution is up to date, skipping re-import" branch and calls into a
distro Windows no longer has — the engine can never start. Restarting Docker Desktop or
rebooting does not fix it.

**Repair that keeps all images/containers (the 46 GB data disk is untouched):**

```powershell
# 1. stop Docker processes, then WSL
taskkill /F /IM "Docker Desktop.exe"; taskkill /F /IM "com.docker.backend.exe"
wsl --shutdown
# 2. move ONLY the stale distro VM aside (reversible)
mv "$LOCALAPPDATA/Docker/wsl/main" "$LOCALAPPDATA/Docker/wsl/main.stale-YYYYMMDD"
rm -f "$LOCALAPPDATA/Docker/backend.lock"
# 3. relaunch — Docker re-imports docker-desktop and re-attaches wsl/disk/docker_data.vhdx
```

`wsl -l -v` then shows `docker-desktop  Running  2`; `wsl-bootstrap` spends a few minutes
re-importing the base image before the engine pipe appears. If the privileged helper
service is stopped, `Start-Service com.docker.service` also needs an elevated shell — the
engine cannot provision without it.
