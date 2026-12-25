# Phase 2 — Deployment artifacts and image rebuild

Scope: make the fixes from Phase C survive a container recreate, by building them
into the images the compose file actually runs (`zenova/backend:qa`,
`zenova/frontend:qa`, `ZENOVA_VERSION=qa` in `deploy/.env.vps`).

## What was rebuilt

| Image | Before | After | Notes |
|---|---|---|---|
| `zenova/backend:qa` | `5a05ffb39acf` (13 days old) | `02669abd1522`, then rebuilt again for B12 | includes B3 (student NULL status), B7 (subject NULL is_optional), B12 (staff RBAC) |
| `zenova/frontend:qa` | `739f2918482e` (13 days old) | `5c3c2d4facc9` | includes B4 service worker, B6 auth bootstrap, B8 payroll, B9 timetable, B10 semester year picker |

Recreate command used (backend and frontend only — db/redis were never recreated):

```
ZENOVA_VERSION=qa docker compose --env-file .env.vps -f docker-compose.vps.yml up -d backend frontend
```

`docker exec deploy-nginx-1 nginx -s reload` is required after a backend recreate
(nginx resolves the `backend` upstream at start; the container IP changes).

## Data safety

| Check | Before rebuild | After rebuild |
|---|---|---|
| `schools` | 1 | 1 |
| `students` | 6 | 6 |
| `users` | 4 | 11 (7 QA role fixtures added deliberately; see 05) |

No migration was run and no schema was touched: B3/B7 are Pydantic validators and
B12 is a dependency change, so the existing DB stays valid. The compose service
overrides the image entrypoint to plain `uvicorn` with `SKIP_MIGRATIONS=1`.

## Bugs found in the artifacts themselves

### B11 — Windows build path baked into the production bundle (P2)

- Building the frontend in Git Bash with `--build-arg NEXT_PUBLIC_API_URL=/api/v1`
  let MSYS convert the argument into a Windows path, so the image contained:

  ```
  ...||"C:/Users/john/AppData/Local/Programs/@codebufffreebuff-desktop/resources/git/api/v1"
  ```

  i.e. the runtime API fallback was a path on the build machine. Production works only
  because nginx serves `/runtime-config.js` first (`window.__RUNTIME_CONFIG__.API_URL`),
  so the bad fallback is dead code until that script fails to load.
- **Fix:** rebuild with `MSYS_NO_PATHCONV=1 docker build --build-arg NEXT_PUBLIC_API_URL=/api/v1`.
- **Verification (new image):**
  - `grep -rl 'AppData/Local/Programs' /app/.next/static | wc -l` → **0**
  - `grep -rl 'localhost:8000' /app/.next/static | wc -l` → **0** (B2 still holds)
  - `curl -s http://localhost:8080/sw.js | grep -c zenova-static-v2` → **1** (B4 holds)

## Post-deploy verification on the baked images

| Check | Result |
|---|---|
| `POST /auth/login` (roleadmin) | 200 |
| `GET /api/v1/students?limit=10` | 200, 6 students |
| `GET /api/v1/subjects` | 200 with `is_optional:false` |
| `GET /api/v1/staff` as student | 403 (was 200 — B12) |
| `GET /api/v1/staff` as admin | 200 |
| `GET /login` | 200 |
| `GET /sw.js` | new worker (`zenova-static-v2`) |

## Residual risk

The images are tag `:qa` on this machine only; nothing was pushed to a registry or
shipped. A `docker compose down` + `up` without `ZENOVA_VERSION=qa` would start
`:latest` (5 weeks old) and silently reintroduce B1–B12 — the `.env.vps` value is what
keeps the stack on the fixed build.
