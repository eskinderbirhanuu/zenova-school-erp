# Phase 11 — Infrastructure & Deployment Audit (2026-10-29)

**No live services probed, no deployments run** — evidence from configs, compose files, deploy scripts, and validated dry-run history.

## 1. Topology (as deployed per history + configs)

| Environment | Stack | Evidence |
|---|---|---|
| School (on-prem) | `deploy/docker-compose.vps.yml`: nginx (80/443) → frontend (Next standalone :3000) + backend (:8000, expose-only) + postgres + redis + sync-worker + backup-worker | compose file; 7-container health verified in dry-runs |
| Org/CC | `deploy/docker-compose.cc.yml`: nginx HTTPS → CC frontend + CC backend (+ DB) | compose; full E2E verified locally + on VM |
| License Server | Render-hosted service | `license-server/` + Render files |
| Legacy/template | `school-erp/docker-compose.yml` (ports-exposed variant) + `setup-wizard/index.php` PHP | drift noted (API-5) |

## 2. Deployment pipeline (validated mechanics)

- Build → `docker save` → gzip (raw GZipStream, NOT tar-wrapped) → pscp → `docker load` → `compose --env-file .env.vps up -d` → `alembic upgrade head` → health checks.
- `deploy/install.sh`: one-command installer (Docker, secure env generation, SSL, migrations, URLs).
- `deploy/e2e-verify.sh`: in-container E2E verification with `--keep/--teardown/--open-attendance-window/--suite` flags; wired into `deploy.sh school` (WARN by default, `E2E_STRICT=1` to fail deploys).
- **Compose recreate gotcha:** `docker load` replacing a tag does NOT recreate containers — verify image id post-deploy (`docker inspect … --format '{{.Image}}'`). Documented; recommend adding to deploy script as a post-step (17).

## 3. nginx (INSPECTED)

- `deploy/nginx.conf`: CSP (script-src 'self' 'unsafe-inline', fonts, ws:), `/runtime-config.js` direct serve bypassing middleware, `/api/v1/ws` Upgrade headers, license/heartbeat internal HTTP proxy for self-signed environments, nginx `-s reload` required after backend IP changes (DHCP).
- `nginx-org.conf` (114 lines): org-mode variant — APP_MODE org, super-admin routes; CSP present.
- `nginx.cc.conf`: **no CSP directive** — defense-in-depth gap (LOW; CC is admin-only surface but still user-facing HTML) → finding INF-2.
- `school-erp/nginx.conf` + `setup-wizard/index.php`: legacy/template artifacts; PHP wizard is dead weight for Docker deployments — recommend archival (INF-3, LOW).

## 4. Resource & environment constraints (dry-run evidence)

- 4GB school server: image builds OOM even with swap → **prebuilt tar.gz shipping is the production model** (correct call, documented).
- DNS pinning (`daemon.json` 8.8.8.8/1.1.1.1) needed on flaky WiFi; slow-egress builds run via scheduled task to survive shell kill.
- VM RAM tuning history (2→4→3GB); containers auto-restart healthy after reboot; `/tmp` is tmpfs (wiped) — ship artifacts to `/home/p/`.

## 5. Findings

| ID | Severity | Finding |
|---|---|---|
| INF-1 | MEDIUM | DHCP backend IP + nginx upstream drift (502s until manual reload) — pin static IP/lease or resolve upstream via compose DNS name inside nginx config |
| INF-2 | LOW | `nginx.cc.conf` lacks CSP/headers parity with school nginx |
| INF-3 | LOW | Legacy `school-erp/` compose + PHP wizard contradict current deploy model — archive to avoid operator confusion |
| INF-4 | LOW | Compose recreate-after-load not enforced in scripts — add image-id verification step |
| INF-5 | INFO | No centralized monitoring/alerting (only healthchecks + logs) — recommend lightweight uptime probe + log shipping when budget allows |

## 6. What was NOT assessed (limits)

- Kubernetes dir (`k8s/`) noted in Stage A inventory, not inspected this chain — carried as not-inspected.
- TLS cert lifecycle (self-signed regen procedure exists; CA-signed path undocumented) — recommendation in 17.
- Backup restore drill on current schema (last validated 2026-08-17) — schedule before production go-live.
