# Phase 0 — Ecosystem Discovery (2026-10-29)

**Method:** workspace listing, manifest/glob discovery, git inspection. Read-only. Evidence: file paths + counts; nothing invented.

## 1. Repositories discovered

Exactly **one** git repository is present in the workspace: `zenova-school-erp` (monorepo). No sibling or parent repositories are accessible; no submodules were found (no `.gitmodules`). Discovery of additional repos outside the workspace is impossible from here — recorded as a limitation, not an assumption.

- Git remote: origin (GitHub-hosted, private visibility unknown to this environment)
- Branch at audit start: `feature/mobile-design-audit-cleanup`
- HEAD: `ee44f8e` (mainline development continues on `develop`/`main` per AGENTS.md)
- Working tree: **223 dirty entries** (pre-existing user work — preserved; see 02)

## 2. Applications and components (actual, evidence-backed)

| Component | Path | Type | Stack evidence | Source inspectable? | Runtime available? |
|---|---|---|---|---|---|
| School ERP backend | `backend/` | FastAPI service | `pyproject`-style deps in `backend/requirements.txt`, `app/main.py` FastAPI, `alembic/` | YES | Source-run possible (pytest executed) |
| School ERP frontend | `frontend/` | Next.js 15 App Router | `frontend/package.json`, 244 page files under `src/app/` | YES | vitest executed; Playwright available but not run |
| Mobile app (APU) | `mobile-app/` | Expo / React Native | Expo SDK 57, `app.json`, `eas.json`, 30 screens | YES | tsc/type-check only; no device/emulator in scope |
| Control Center | `control-center/` | FastAPI + Next.js | `control-center/backend/app/main.py`, own `requirements.txt` | YES | Not executed this stage |
| License Server | `license-server/` | FastAPI service | `license-server/main.py`, Render deploy files | YES | Not executed this stage (deployed instance exists per docs; not probed — zero-change) |
| Deployment assets | `deploy/` | Compose + nginx | `docker-compose.vps.yml`, `nginx.conf`, `nginx-org.conf`, `nginx.cc.conf`, `install.sh` | YES | Not deployed; configs audited (12) |
| Docs corpus | `docs/` | Markdown | 100+ files + `docs/README.md` index; `docs/archive/` originals | YES | n/a |
| Knowledge graph | `graphify-out/` | Generated artifacts | `graph.json`, `GRAPH_REPORT.md` (5,628 lines) | YES (generated) | `graphify` CLI not installed — noted in 15 |

**Independently deployable:** backend, frontend (Next standalone), CC backend+frontend, LS, mobile APK. **Modules, not apps:** everything under `backend/app/` (routers, services, models), frontend components/hooks.

## 3. Inter-component connections (verified in code)

- School backend ↔ License Server: `ZENOVA_LICENSE_SERVER` env + `license_authority_client.py` (verify/heartbeat) — and the inverse: org can act as license authority (`backend/app/api/v1/endpoints/license_authority.py`, added 2026-08-18 per work-state).
- School backend ↔ CC: heartbeat persistence on CC (`SchoolHeartbeat` model), control directives in heartbeat response (`suspend`, `force_verify`, `message`).
- Frontend ↔ backend: `/api/v1` via `runtime-config.js` (`API_URL`), cookie-based session (HTTP-only cookies; `/auth/login` returns `access_token: null` by design).
- Mobile ↔ backend: per-school resolve via CC `POST /api/v1/public/schools/resolve`, then school-local API; FCM push via `FEATURE_PUSH`.
- Sync worker / backup worker: compose services; APU sync engine documented as **reference-only** (`docs/APU_SYNC_ARCHITECTURE.md:70` — not implemented; must not be claimed as working).

## 4. What is NOT present / inaccessible (blockers, not guesses)

- No separate "ZENOVA App" repo beyond `mobile-app/` — if one exists elsewhere, it is outside this workspace.
- No live infrastructure access from this audit (servers at historical IPs 192.168.1.6 / 10.223.249.132 are not probed — mandate forbids state changes and no credentials are in scope).
- `graphify-out/wiki/` absent (graph not wiki-fied); `graphify` CLI unavailable.
- Database contents: schema inspected via models/migrations only; **no DB connection opened** (zero-change; no destructive inspection).

## 5. Component ↔ app classification

Independently deployable applications: 5 (above). All backend routers under `/api/v1/` are modules of the school backend. CC has its own backend+frontend pair (separate app). LS is a separate single service. The mobile app is a separate client targeting both CC (resolve/config) and a school backend (operations).
