# Phase 2 — Documentation Review (2026-10-29)

**Corpus:** `docs/README.md` index, consolidated docs, `docs/archive/` originals, `docs/audit/` prior stages, AGENTS.md, README.md, `graphify-out/GRAPH_REPORT.md`. Read-only; no doc edited.

## 1. What the docs claim

- **Product:** ZENOVA school ERP (Ethiopian schools), multi-role (director/admin, finance, registrar, teacher, student, parent, library, HR, cafeteria, inventory, auditor), offline-first ambitions, per-school on-prem deploy + central org (CC) + licensing.
- **Architecture (AGENTS.md):** core modules (auth, RBAC, users/schools, licensing, DB, audit, notifications) vs pluggable feature modules (Chapa, Telebirr, NFC, QR, library, cafeteria, AI, SMS) behind `FEATURE_<NAME>` flags; payment gateway factory; API versioning `/api/v1/`; Alembic-only migrations, reversible; APP_MODE org/school split; heartbeat + remote control; password recovery chain; SemVer + changelog.
- **APU docs (16 files):** architecture, security, sync architecture, deployment, gaps, implementation plan, cert trust policy, school resolution, local teacher mode.

## 2. Doc ↔ code verification highlights (this stage)

| Claim | Verified where | Verdict |
|---|---|---|
| Feature flags via `Settings` (`settings.feature_chapa`) + `/api/v1/config/features` | `backend/app/config.py`, `frontend/src/hooks/use-features.ts` | CONFIRMED in source |
| PaymentGatewayFactory plugin pattern | ADR-001 + `finance` module | CONFIRMED in source |
| Heartbeat → remote control (suspend/force_verify) + `SchoolHeartbeat` persistence | `heartbeat_service.py`, `license_authority.py`, migration `ab1c2d3e4f50` | CONFIRMED in source |
| APP_MODE org/school split via `runtime-config.js` + middleware | `deploy/nginx.conf` (serves `/runtime-config.js`), `frontend/src/proxy.ts`, compose env `ZENOVA_APP_MODE` | CONFIRMED in source |
| APU sync engine "offline-first ERP" | `docs/APU_SYNC_ARCHITECTURE.md:70` self-declares reference-only; sync worker exists as compose service but engine not implemented | DOCS HONEST — code absent; must not be claimed working |
| CSP `script-src 'self' 'unsafe-inline'` + fonts + ws: connect-src | `deploy/nginx.conf` (fix from 2026-08-17 black-screen incident) | CONFIRMED in nginx config |
| Login returns `access_token: null` (cookie session) | `backend/app/api/v1/endpoints/auth.py` + `_set_session_cookies` | CONFIRMED in source |

## 3. Contradictions / stale documentation found

1. **`docs/DRY_RUN_CHECKLIST.md`** historically expected `admin@zenova.app/admin123` post-deploy — installer-based flow supersedes it (work-state already flagged; still uncorrected in doc). **Stale doc, no code impact.**
2. **`00_AUDIT_INDEX.md` naming collision** — Stage A index vs continuation index; resolved in this package by using `AUDIT_2026-10-29_00_INDEX.md` as the master and demoting the continuation file to history (both preserved).
3. **Two IP setup plan** (`ZENOVA_TWO_IP_SETUP_PLAN.md`) describes physical school server + org VM with dynamic IPs; deployment docs still reference older fixed IPs. Cosmetic drift; flag for maintenance stage.

## 4. Unsupported / unverifiable-from-source claims

- "Recovery codes: 10 codes, single-use" — implementation exists (MFA bootstrap), but single-use enforcement was not traced line-by-line this stage; carry as verification item in 17.
- "mDNS deferred", "hardware credentials unavailable" — consistent with absence of related code; nothing to verify.
- License-server Render URL (`https://zenova-license-server-8kzq.onrender.com`) — deployed instance exists per docs; **not probed** (zero-change); authenticity of its current state unknown.

## 5. Decisions undocumented in docs but present in code

- `HTTPBearer(auto_error=False)` in CC `verify_token` with explicit 401 handling (changed 2026-08-23) — behavior documented only in work-state, not in CC docs.
- Shared login rate-limit bucket between `/auth/login` and `/auth/mfa/login` (5/300s keyed by IP) — operational gotcha documented in work-state only; recommend promoting to runbook (17).
- Frontend `unwrapPaginated` convention (21 paginated hooks) — implicit contract; documented only in code comments.
