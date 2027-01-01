# UNDERSTANDING — ZENOVA School ERP before the 2027-01-01 consolidation

Written in phase 0, before any merge, from reading `README.md`, `docs/ai-notes/INDEX.md`,
`docs/ai-notes/capy/BRANCH_MAP.md`, `docs/ai-engineering/CURRENT_STATUS.md`, the per-tool
`PROGRESS.md` / `DECISIONS.md` files and the actual tree of `mobile-v2/capy-2027-01-01`.

## The four deployable parts

| part | folder | stack | what it is |
|---|---|---|---|
| School ERP backend | `backend/` | FastAPI + SQLAlchemy + Alembic + PostgreSQL + Redis | the school system's API (roles, students, finance, attendance, …) |
| School ERP frontend | `frontend/` | Next.js (App Router) + TypeScript | the browser UI for every role |
| Control Center (CC) | `control-center/backend`, `control-center/frontend` | FastAPI + Next.js | the owner/organisation console on machine U: customers, licences, monitoring, CC team pages |
| Mobile app | `mobile-app/` | Expo / React Native (TypeScript) | the APU mobile app (one app → many schools) |

Supporting pieces: `license-server/` (old Render-hosted authority — superseded by the
Cloudflare Worker + CC authority), `cloudflare/licence-worker/` (D1-backed public licence
authority), `deploy/` (compose files, Caddy, systemd, install scripts), `k8s/`, `nginx/`,
`scripts/`, `security-tests/`, `e2e/`, `docs/`.

## Alembic migrations

* School backend: `backend/alembic/versions/*.py` (56 files on the chosen tip, **one head**:
  `c8d0e2f6b3a5`). Config: `backend/alembic.ini`, script location `backend/alembic`.
* Control Center backend: **no Alembic chain** — tables are created by SQLAlchemy
  `create_all` + idempotent `ALTER TABLE` helpers in `init_db()`.
* Therefore the "two lines both add a migration" danger exists only in the school backend.
  A second head would make `alembic upgrade head` abort; the fix is `alembic merge heads`
  (never editing an old migration). On the chosen tip there is exactly one head.

## Version files

* `VERSION` (repo root) — release version string.
* `mobile-app/app.json` (`expo.version`) and `mobile-app/package.json` (`version`).
* Backend: `backend/app/config.py` `APP_VERSION` / the `BUILD_ID` reported to the Control
  Center by the school compose file.
* Control Center: `control-center/backend/app/__init__.py` / build stamp page.

## What would break if two lines both added an Alembic migration

Both files would be valid, but `alembic upgrade head` would raise
`Multiple head revisions are present` — the deploy would fail before the API starts.
The merge must either adopt one chain (the chosen tip already contains every migration
from every Capy line) or add a `merge migration` node.

## Shared, conflict-prone folders

* `frontend/src/messages/{en,am,om,ti}.json` and `mobile-app/src/i18n/*` — every i18n
  branch edits the same files (key union needed).
* `docs/ai-notes/INDEX.md`, `docs/ai-notes/capy/BRANCH_MAP.md`, per-tool `docs/ai-notes/<tool>/`.
* `backend/app/api/v1/router.py`, `backend/app/models/__init__.py` — every feature adds imports.
* `package-lock.json`, `mobile-app/package-lock.json`, `control-center/frontend/package-lock.json`
  and `requirements.txt` — never hand-merge.
* `graphify-out/` — generated knowledge-graph cache; ignore its churn.

## Licence design in one paragraph

The Control Center holds **no** operational school data. The licence **signing** private
key exists only on machine U (it is git-ignored and must never be in the repo). The school
holds only the public key. A school verifies its licence against the public licence
authority (Cloudflare Worker first, then LAN fallbacks in `ZENOVA_AUTHORITY_URLS`), keeps a
45-day offline grace period, binds to a hardware fingerprint and sends heartbeats. Nothing
in this consolidation weakens that chain.
