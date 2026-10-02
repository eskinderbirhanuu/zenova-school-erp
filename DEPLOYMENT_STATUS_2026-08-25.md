# ZENOVA Two-IP Deployment - Current Status (2026-08-25)

## Executive Summary
**Critical Blocker**: Physical server WiFi dropped after network config changes. VM has persistent kernel soft lockups preventing reliable SSH access.

---

## Current Network State

| Server | Role | Current IP | MAC | Status |
|--------|------|------------|-----|--------|
| Physical (pp) | School ERP | **192.168.1.2** (was .6) | 48-89-e7-b0-e1-3b | WiFi DOWN after nmcli changes |
| VM (ubontuu) | Org/Demo | **192.168.1.7** | 08-00-27-2f-54-3a | Running but soft lockups |

**IP Swap History**: Physical was .6, VM was .7 → DHCP swapped them → Physical now .2, VM .7

---

## Service Status

### Physical Server (192.168.1.2) - School ERP
- **WiFi**: DOWN (wlo1 disconnected after `nmcli con down xo / up xo`)
- **Docker Stack**: RUNNING (7 containers healthy)
  - deploy-backend-1: Up 2h (healthy)
  - deploy-frontend-1: Up 2h (healthy)
  - deploy-nginx-1: Up 2h
  - deploy-db-1, deploy-redis-1, sync-worker, backup-worker: healthy
- **Access**: UNREACHABLE remotely (WiFi down)
- **Fix Required**: Physical console access to run `nmcli con up xo` or reconnect WiFi

### VM (192.168.1.7) - Org/Demo
- **IP**: 192.168.1.7 (static via netplan, MAC 08:00:27:2f:54:3a pinned)
- **Kernel**: Ubuntu 26.04, 7.0.0-27-generic - **SOFT LOCKUPS** (CPU#0)
- **Docker Stack Status**:
  - ✅ db (postgres:16-alpine): Healthy
  - ✅ redis: Healthy  
  - ✅ backend (zenova/backend:latest): Healthy
  - ❌ frontend: Created (not running)
  - ❌ nginx: Created (not running)
- **Images Loaded**: zenova/backend:latest, zenova/frontend:latest, postgres, redis, nginx
- **Deploy Path**: `/home/vboxuser/deploy-org/`
- **SSH**: Intermittent (soft lockups kill connections)

---

## Files Deployed on VM (/home/vboxuser/deploy-org/)
- `docker-compose.yml` - Org stack (backend, frontend, nginx, db, redis)
- `nginx-org.conf` - Fixed nginx config (APP_MODE=org, no IP binding)
- `.env` - Org environment (DB, Redis, APP_MODE=org)

---

## Blocker Analysis

### 1. Physical Server WiFi (CRITICAL)
**Cause**: `nmcli con mod xo ipv4.method manual ...` then `con down/up` broke WiFi association
**Fix**: Physical access required → `nmcli con up xo` or NetworkManager restart
**Impact**: School ERP completely offline remotely

### 2. VM Kernel Soft Lockups (HIGH)
**Symptom**: `soft lockup - CPU#0 stuck for 24s!` (repeated)
**Impact**: SSH connections killed, commands timeout, docker commands hang
**History**: Known issue with this VM (AGENTS.md notes: kernel soft lockups/RCU stalls)
**Workaround**: Short commands only, retry loops

### 3. VM Frontend/Nginx Not Starting
**State**: Containers in "Created" state, not running
**Likely Cause**: Configuration error or resource constraint (soft lockup during startup)
**Need**: Check logs - but SSH keeps dying

---

## Immediate Next Steps (Priority Order)

### For Physical Server (requires physical access):
1. **Console login** → run `nmcli con up xo` to restore WiFi
2. **Verify** → `ip addr show wlo1` shows 192.168.1.6
3. **Verify School ERP** → `curl -k https://192.168.1.6/api/v1/health/live`
4. **Fix .env.vps** → Update `DOMAIN=192.168.1.6`, `DOMAIN_URL=https://192.168.1.6`
5. **Regenerate SSL** → `openssl req -x509 -nodes -days 365 -newkey rsa:2048 -keyout /home/p/deploy/ssl/privkey.pem -out /home/p/deploy/ssl/fullchain.pem -subj '/CN=192.168.1.6'`
6. **Restart nginx** → `docker compose -f /home/p/deploy/docker-compose.vps.yml restart nginx`

### For VM Org System:
1. **Debug frontend/nginx** (when SSH responsive):
   ```
   docker logs deploy-org-frontend-1
   docker logs deploy-org-nginx-1
   docker start deploy-org-frontend-1 deploy-org-nginx-1
   docker logs -f deploy-org-frontend-1
   ```
2. **Likely fixes needed**:
   - Frontend: Check `NEXT_PUBLIC_API_URL` matches backend URL
   - Nginx: Config test `nginx -t` inside container
   - Resource limits: May need `deploy-org` compose resource limits due to soft lockups

3. **Stabilize VM** (long-term):
   - Add kernel params: `nosoftlockup` or increase watchdog timeout
   - Or reduce VM load (remove unused containers)

---

## Files Ready for Deployment

### On VM (/home/vboxuser/deploy-org/):
- `docker-compose.yml` - Clean compose (no version, no IP binding)
- `nginx-org.conf` - Fixed config (APP_MODE=org, listen 80/443)
- `.env` - Org env vars (DB, Redis, APP_MODE=org, MASTER_SETUP_KEY)

### On Physical Server (/home/p/deploy/):
- `.env.vps` - Needs DOMAIN/DOMAIN_URL update to 192.168.1.6
- `docker-compose.vps.yml` - School ERP stack
- `nginx.conf` - School nginx config

---

## Documentation Updates Needed
- `docs/infrastructure/ZENOVA_TWO_IP_ARCHITECTURE.md` - Update with real IPs
- `docs/ai-engineering/CURRENT_STATUS.md` - Update with current state
- `AGENTS.md` - Add work-state entry for 2026-08-25

---

## Commands to Run When Access Restored

### Physical Server (at console):
```bash
# Restore WiFi
nmcli con up xo
ip addr show wlo1  # Should show 192.168.1.6/24

# Fix config
sed -i 's/DOMAIN=.*/DOMAIN=192.168.1.6/' /home/p/deploy/.env.vps
sed -i 's/DOMAIN_URL=.*/DOMAIN_URL=https:\/\/192.168.1.6/' /home/p/deploy/.env.vps

# Regenerate SSL
cd /home/p/deploy
openssl req -x509 -nodes -days 365 -newkey rsa:2048 \
  -keyout ssl/privkey.pem -out ssl/fullchain.pem \
  -subj '/CN=192.168.1.6'

# Restart stack
docker compose -f docker-compose.vps.yml restart nginx
docker compose -f docker-compose.vps.yml ps
```

### VM (when SSH responsive):
```bash
# Check frontend/nginx logs
docker logs deploy-org-frontend-1
docker logs deploy-org-nginx-1

# Try starting
docker start deploy-org-frontend-1 deploy-org-nginx-1
docker logs -f deploy-org-frontend-1

# If config issues, check:
docker exec deploy-org-frontend-1 cat /etc/nginx/nginx.conf
docker exec deploy-org-nginx-1 nginx -t
```

---

## Summary
**Two-IP architecture partially deployed but blocked by:**
1. Physical server WiFi down (requires physical console)
2. VM kernel instability (soft lockups) preventing reliable management

**School ERP** is healthy but offline. **Org system** has backend/db/redis running but frontend/nginx not starting.

**Next session should start with physical console access to restore School ERP.**