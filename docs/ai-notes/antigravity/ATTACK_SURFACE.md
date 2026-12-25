# ZENOVA Antigravity — Attack Surface Map

**Lane:** Antigravity (read-only auditor)
**Status:** Documented entry points across all ZENOVA surfaces. Not a finding — a map for
prioritizing dynamic testing.

## Entry Points

### 1. Public Internet-Facing Application (School ERP)

| Entry Point | Path | Auth | Description |
|---|---|---|---|
| Web UI (Next.js) | `https://<school-domain>/` | Session cookie | Frontend application, server-side rendered |
| Login page | `/login` | Public | Email/employee_id + password |
| MFA login | `/auth/mfa/login` | mfa_token cookie | TOTP step-up |
| Password recovery | `/auth/recovery/*` | Public / token | Offline-first hierarchical recovery |
| Setup wizard | `/installer` / `/setup/*` | Public (pre-activation) | License activation + school creation |
| Activate | `/activate/*` | Public (rate-limited) | License validation + initialize |
| Runtime config | `/runtime-config.js` | Public | `window.__RUNTIME_CONFIG__` (API_URL, APP_MODE) |
| API | `/api/v1/*` | JWT cookie + CSRF | 300+ REST endpoints (see ENDPOINT_MATRIX.md) |
| WebSocket | `/api/v1/ws/notifications`, `/api/v1/ws/nfc-scans` | Token (query/cookie) | Real-time notifications + NFC scan events |
| Health | `/api/v1/health/*` | Public | Liveness, readiness, full health |
| Features | `/api/v1/config/features` | Public | Feature flags |
| License authority | `/api/v1/license/ping`, `/api/v1/license/school-verify`, `/api/v1/heartbeat` | Public / HMAC-SHA256 | Org-side license verification + heartbeat/control |
| OpenAPI docs | `/api/v1/docs`, `/api/v1/openapi.json` | Public (dev only, disabled in prod) | Full route schema |

### 2. Control Center (Org Server, APP_MODE=org)

| Entry Point | Path | Auth | Description |
|---|---|---|---|
| Web UI | `https://<cc-domain>/super-admin/*` | Bearer token | Org admin dashboard |
| Login | `/super-admin/login` | Public | Super admin + master key |
| API | `/api/v1/*` | Bearer token | Customer CRUD, license CRUD, heartbeat, updates |
| Public partners | `/api/v1/public/schools/heartbeat` | Public (rate-limited) | School heartbeat ingestion |
| Public resolve | `/api/v1/public/schools/resolve` | Public | School-ID → branding + license status |
| Public updates | `/api/v1/updates/latest` | Public | Update availability check |
| Health | `/api/v1/health/*` | Public | Health probes |

### 3. License Server (Public Cloud API)

| Entry Point | Path | Auth | Description |
|---|---|---|---|
| API | `/api/v1/license/validate` | Public | Online license validation |
| Registration | `/api/v1/schools/register` | Public | School registration |
| Subscription | `/api/v1/subscriptions/*` | Auth | Subscription management |
| Hosted at | `superadmin.free.nf` | — | Public cloud endpoint |

### 4. Mobile App (APU — Expo / React Native)

| Entry Point | Path | Auth | Description |
|---|---|---|---|
| API calls | `http://<school-ip>/api/v1/*` or `https://<cc-domain>/api/v1/*` | JWT cookie + CSRF | School API via resolved URL |
| School resolve | `POST /api/v1/public/schools/resolve` | Public | School-ID → branding + endpoint |
| Device token | `POST/GET/DELETE /notifications/device-token*` | JWT | FCM push registration (FEATURE_PUSH) |
| Deep links | `zenova://*` | Local | Notification tap handling |
| Offline cache | SecureStore / local | Local | Encrypted offline queue + cached data |
| Certificate trust | Self-signed / SPKI pin / explicit HTTP | Local | LAN trust policy (APU_CERT_TRUST_POLICY.md) |

### 5. Installers & Update Channel

| Entry Point | Path | Auth | Description |
|---|---|---|---|
| One-command install | `curl -fsSL ... \| sudo bash` | Root (local) | Installs Docker, generates `.env.vps`, loads images, starts stack |
| Deploy script | `deploy/deploy.sh school\|cc\|license` | Root (local) | Deploys stack via Docker Compose |
| Update package | `zenova-<version>.zip` | Operator | Pre-built Docker images + compose + env |
| Image source | Docker registry or local tar.gz | Operator | `docker load` + `docker compose up -d` |
| SSL cert | Self-signed or Let's Encrypt | Operator | TLS termination at nginx |

### 6. Background Services (Internal, Not Directly Internet-Facing)

| Service | Port | Auth | Description |
|---|---|---|---|
| Backend API | 8000 (internal) | JWT cookie | FastAPI application server |
| PostgreSQL | 5432 (internal) | Password | Primary database |
| Redis | 6379 (internal) | Password | Cache, sessions, rate limiter, sync queue |
| Sync worker | internal | — | Async sync queue processor |
| Backup worker | internal | — | Daily pg_dump (7-day retention) |
| Certbot | internal | — | SSL renewal (ssl profile) |

## Trust Boundaries

1. **Browser → nginx → backend**: TLS termination at nginx, JWT HttpOnly cookies, CSRF header
2. **Backend → PostgreSQL/Redis**: Internal Docker network, password auth
3. **School → Control Center (heartbeat)**: Public HTTPS, HMAC-SHA256 (`SYNC_SECRET`)
4. **School → License Server**: Public HTTPS, license key validation
5. **Mobile → School/Control Center**: HTTPS or HTTP (LAN), JWT cookies, CSRF
6. **Operator → Installer/Deploy**: Local root access, SSH

## Highest-Risk Entry Points (prioritized for dynamic testing)

1. `/api/v1/auth/login` — credential stuffing, brute force, user enumeration
2. `/api/v1/auth/recovery/*` — password reset bypass, token interception
3. `/api/v1/activate/*` and `/api/v1/setup/*` — pre-activation attack surface
4. `/api/v1/heartbeat` — HMAC bypass, forged heartbeats, replay attacks
5. `/api/v1/sync/receive` — peer HMAC auth, malicious sync payloads
6. `/api/v1/licenses/*` and `/api/v1/schools/*` — cross-tenant access (super-admin)
7. `/api/v1/backups/{filename}/download` — path traversal (has SAFE_FILENAME guard)
8. `/api/v1/students/import` — CSV/Excel injection, file upload abuse
9. WebSocket endpoints — token validation, unauthorized subscriptions
10. Mobile app — token storage, certificate trust, deep link handling
