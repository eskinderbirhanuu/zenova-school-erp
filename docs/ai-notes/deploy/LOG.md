# Deploy log — ZENOVA Control Center (machine U)

This file records every Control Center deploy made from Git by the cc-teams work.
Secrets never appear here. "sha" is the commit in
`https://github.com/eskinderbirhanuu/zenova-school-erp.git`
(branch `cc-teams/freebuff-2027-01-01`).

---

## 2027-01-01 — v1.2.0 — first controlled deploy of the branch

| field | value |
|---|---|
| branch / sha | `cc-teams/freebuff-2027-01-01` / `94ae4dee974722cd481b6e6460fecd6c31a1d437` (`94ae4de`) |
| build time (UTC) | 2027-01-01T09:04:32Z |
| backend image | `control-center-backend:cc-94ae4de` (built on U from the fetched commit) |
| frontend image | `control-center-frontend:cc-94ae4de` (from the standalone bundle built on the owner's PC — npm registry on U is ~50 B/s) |
| previous live tags | `control-center-backend:final-20261230`, `control-center-frontend:final-20261230` |
| DB backup | `/home/john/backups/cc-db-20270101T090907Z.sql.gz` (20 KB) |
| restore test | restored into `cc_restore_test`, `staff_users` rows = 2, scratch DB dropped |
| candidate | `zenova-ct-candidate-backend` on 127.0.0.1:28001 and `zenova-ct-candidate-frontend` on 28002; candidate `/api/v1/version` = 1.2.0 with `git_sha=94ae4de…`; candidate HTML `Cache-Control: no-store, must-revalidate` |
| live verify | `GET /api/v1/version` → `{"service":"zenova-control-center","version":"1.2.0","git_sha":"94ae4de…","built_at":"2027-01-01T09:04:32Z"}`; `/api/v1/health/live` 200; `https://www.control.zenova.test/` 200 with `cache-control: no-store, must-revalidate`; chunk strings for `team/director`/`team/manager` and "Teams hub" found in the image; `GET /api/v1/team/overview` without a token → 401 `Missing bearer token`; `print_jobs.assigned_to` column present; 0 tracebacks in backend logs |
| rollback rehearsal | switched back to `final-20261230` → `/api/v1/health/live` OK → forward again to `cc-94ae4de` (log line in `/home/john/zenova-deploy/cc-deploy.log`) |
| result | live on `cc-94ae4de` |

### Failed attempts before the success (kept for the record)

| attempt | sha | failure | fix |
|---|---|---|---|
| 1 | `7828f9d` | `scp` to `u:~/cc-deploy/...` → "No such file or directory" | use the remote `$HOME` path |
| 2 | `57c72b0` | Git Bash/MSYS turned `u:/home/john/...` into a Windows drive path | pipe over `ssh stdin` instead of `scp` |
| 3 | `01a8840` | same MSYS problem with a relative scp target | same fix |
| 4 | `fc6a8aa` | backend built, candidate frontend crashed: `/app/server.js` not found — a worktree build puts the standalone server under `.next/standalone/control-center/frontend/` | pick the nested `server.js` when staging the bundle |
| 5 | `94ae4de` | success; but `/_next/static/*.js` answered `no-store` (the HTML rule `/:path*` matched the static files too) | next deploy (`e9c0d4d`) excludes `_next/static` from the no-store rule |

No live container was replaced during attempts 1–4; the live build stayed on
`final-20261230` until the candidate check passed.

### Caddy — not overwritten

`deploy/u/Caddyfile.template` (no secrets) is in git for review. The live
`/home/john/zenova-deploy/caddy/Caddyfile` was **not** replaced: it carries the
licence-server and per-host blocks that the template summarizes. The CC host
already sends `cache-control: no-store, must-revalidate` from Next.js, so the
Caddy `Cache-Control` snippet in the template is optional hardening for the
future. Differences: live adds licence-server reverse proxies, the `/api/*` and
`/api` handles, and its own header block at line 65.

---

## 2027-01-01 — v1.2.0 — second deploy (static caching fix)

| field | value |
|---|---|
| branch / sha | `cc-teams/freebuff-2027-01-01` / `e9c0d4d4c130ffd84e93107ef604abcce1f8fa05` (`e9c0d4d`) |
| build time (UTC) | 2027-01-01T09:21:16Z |
| backend image | `control-center-backend:cc-e9c0d4d` (built on U from the fetched commit) |
| frontend image | `control-center-frontend:cc-e9c0d4d` (PC-built standalone bundle) |
| previous live tags | `final-20261230` (kept, still on U) |
| DB backup | `/home/john/backups/cc-db-20270101T093005Z.sql.gz` + restore test into `cc_restore_test` (staff_users rows = 2, dropped after) |
| candidate | `zenova-ct-candidate-*` on 127.0.0.1:28001/28002, candidate HTML `no-store`; the candidate `/api/v1/version` printed the **old** SHA because `--env-file` copied the live container's `GIT_SHA` — fixed in the remote script (strips `GIT_SHA`/`BUILD_TIME`); the live container itself reports `e9c0d4d` |
| live verify | `/api/v1/version` → 1.2.0 `e9c0d4d…`; HTML `/` and `/teams` → `no-store, must-revalidate`; `/_next/static/chunks/23fdcucoz_nx2.js` → `public, max-age=31536000, immutable`; `team/director`` and "Teams hub" strings present in the image; `team/overview` 401 without a token; `/api/v1/license/ping` 200; `/api/v1/heartbeat` 405 on GET (POST-only, unchanged); `/api/v1/health/live` 200; 0 tracebacks; containers healthy |
| rollback rehearsal | done on `94ae4de` (old tag healthy → forward again); tags `cc-94ae4de` and `final-20261230` remain on U |
| result | live on `cc-e9c0d4d` |

Note: `deploy/u/Caddyfile.template` stayed a template. The live Caddyfile already passes the
Next.js `no-store` header through.

---

## 2027-01-01 — v1.2.0 — third deploy (final; candidate SHA check fixed)

| field | value |
|---|---|
| branch / sha | `cc-teams/freebuff-2027-01-01` / `e9f2bd00f15a34568418255e5ac7110d33a0d86c` (`e9f2bd0`) |
| build time (UTC) | 2027-01-01T09:33:51Z |
| backend image | `control-center-backend:cc-e9f2bd0` (builder layers cached — build was fast) |
| frontend image | `control-center-frontend:cc-e9f2bd0` (PC-built bundle) |
| previous live tags | `cc-e9c0d4d` (kept on U); `final-20261230` also still on U |
| DB backup | `/home/john/backups/cc-db-20270101T093909Z.sql.gz` + restore test (`staff_users` rows = 2, scratch DB dropped) |
| candidate | candidate `/api/v1/version` = 1.2.0 `git_sha=e9f2bd0…` (fix verified), candidate HTML `no-store` |
| live verify | `/api/v1/version` → 1.2.0 `e9f2bd0…`; `/` and `/teams` → `cache-control: no-store, must-revalidate`; `/_next/static/chunks/23fdcucoz_nx2.js` → `public, max-age=31536000, immutable`; containers `cc-backend` and `cc-frontend` on `cc-e9f2bd0` healthy; 0 tracebacks |
| rollback rehearsal | done on the first deploy (`94ae4de`) |
| result | live on `cc-e9f2bd0` = branch HEAD |

---

## One-command rollback

```
scripts/rollback-cc.sh final-20261230
```

Repoints `/home/john/zenova-deploy/docker-compose.yml` to the given tag, runs
`docker compose up -d cc-backend cc-frontend`, waits for `/api/v1/health/live`
and prints the running version. The previous compose file is saved as
`docker-compose.yml.rollback-<ts>.bak`.

---

## 2027-01-01 — v1.2.0 — fourth deploy (frontend API base fixed)

| field | value |
|---|---|
| branch / sha | `cc-teams/freebuff-2027-01-01` / `8c60fd64d4abffddf51fa91774f804e3dd0c2d35` (`8c60fd6`) |
| build time (UTC) | 2027-01-01T09:55:37Z |
| images | `control-center-backend:cc-8c60fd6`, `control-center-frontend:cc-8c60fd6` |
| DB backup | `/home/john/backups/cc-db-20270101T095913Z.sql.gz` + restore test (2 rows) |
| defect found | the PC-built bundle carried `NEXT_PUBLIC_API_URL` as a Windows path (`C:/…/resources/git/api/v1`) → browser login failed with "Cannot reach the Control Center server" |
| fix | `scripts/deploy-cc.sh` writes `.env.production.local` (`NEXT_PUBLIC_API_URL=/api/v1`, version, sha, time), removes it after the build; build guard fails on `resources/git` / `[A-Za-z]:/Users/` and requires `"/api/v1"` in the chunks; remote FE image guard repeats the check |
| live verify | `/api/v1/version` → `8c60fd6`; live HTML `no-store, must-revalidate`; live chunks contain no Windows path; licence ping HTTP 200; 0 tracebacks |
| result | live on `cc-8c60fd6` = branch HEAD |

---

## 2027-01-01 — v1.2.0 — fifth deploy (member menu + member home; candidate screens reviewed)

| field | value |
|---|---|
| branch / sha | `cc-teams/freebuff-2027-01-01` / `e6e8215b1e1528c7b2a4969429da0b3862ad69b1` (`e6e8215`) |
| build time (UTC) | 2027-01-01T11:04:20Z |
| images | `control-center-backend:cc-e6e8215`, `control-center-frontend:cc-e6e8215` |
| changes | (1) Sidebar: a member's own-team link showed the generic "Teams hub" label → now the team name ("Support"); (2) Home: a team member landed on the owner dashboard (every call 403, error toast) → `/team/me` is resolved first and a member is sent to `/team/<team>` |
| why | screen review on the candidate stack (112 screenshots, en/am/om/ti × desktop/mobile) |
| live verify | `/api/v1/version` → `e6e8215`; live login page in a real browser: stamp `v1.2.0 · e6e8215 · 2027-01-01 11:04:20 UTC`, wrong password → "Invalid credentials" (POST `/api/v1/auth/login` reaches the server, no "Cannot reach the Control Center server") |
| candidate | `zenova-ct-*` stack on U, image `cc-e6e8215`, own DB `cc_screens` (live DB not touched); screenshots and review in `docs/ai-notes/cc-teams/EVIDENCE/screens/` |
| rollback | `scripts/rollback-cc.sh final-20261230` (or `cc-8c60fd6`) |
