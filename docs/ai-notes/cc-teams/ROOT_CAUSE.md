# ROOT_CAUSE — why the owner saw no change on the Control Center

Measured 2027-01-01. Base branch: `origin/capy/role-dashboards-2026-12-31` @ `1041320`.
Live machine U inspected read-only over SSH (hostname `john`, LAN 192.168.1.240).

## What is true in the code

| Fact | Evidence |
|---|---|
| Team pages exist | `control-center/frontend/src/app/team/[team]/page.tsx`, `team/[team]/login/page.tsx`, `team/staff/page.tsx` |
| Team API + matrix exist | `control-center/backend/app/api/v1/endpoints/teams.py`, `app/core/team_permissions.py` |
| Nothing in the menu links to `/team/*` except `/team/staff` | `control-center/frontend/src/app/components/Sidebar.tsx`: 7 items (Dashboard, Schools, Licenses, Monitoring, Updates, Partners, Settings) + `Employees → /team/staff` only when `isOwner` |
| Only 6 teams exist | `team_permissions.TEAMS` = finance, printing, support, operations, sales, developer. No `director`, no `manager` |
| Tigrinya is missing in the team pages | `team/[team]/page.tsx` `TEAM_TITLES` has en/am/om only (no `ti`); `team_permissions.TEAM_TITLES` is English only |
| Commits that added the team pages | `2449901`, `3381e82`, `8d34594`, `fa4447b`, `5772542`, `8260936`, `ca83313`, `0ff6864`, merged by `9dccf52` / `7c4bff3` — all ancestors of the base `1041320` |

## What is true on machine U (the live Control Center)

| Check | Result |
|---|---|
| Running images | `zenova-u-cc-frontend` = `control-center-frontend:final-20261230` (created 2026-12-30T20:59Z); `zenova-u-cc-backend` = `control-center-backend:final-20261230` |
| Compose | `/home/john/zenova-deploy/docker-compose.yml` (project `zenova-u`), Caddy front door `/home/john/zenova-deploy/caddy/Caddyfile` — **outside git** |
| Is the team code in the running build? | **YES.** `docker exec zenova-u-cc-frontend grep -rl "team/finance" .next` → `.next/server/chunks/ssr/src_app_team_[team]_page_tsx_*.js` and `.next/static/chunks/1_z6snx_h-y-k.js` |
| `GET /team/finance` on the UI | HTTP 200 (the page exists and renders) |
| `GET /api/v1/team/me` | HTTP 401 without a bearer token (endpoint exists) |
| `GET /api/v1/version` | **HTTP 404** — no build/version endpoint exists yet |
| Staff accounts in the CC DB | `staff_users` has **2 rows, both `team = NULL` (owner)**. No team accounts exist anywhere |
| Served HTML cache headers (`/` on :3001 and through Caddy) | `Cache-Control: s-maxage=31536000`, `x-nextjs-cache: HIT`, `x-nextjs-prerender: 1` |

## Why the owner saw nothing — ranked

1. **The menu was never changed (main cause).** `Sidebar.tsx` has no `/team/*` entry. The owner signs in as
   the owner (`team = NULL`), so the only team-aware menu item is "Employees" (`/team/staff`); the eight team
   portals are unreachable from the console unless a URL is typed by hand. The owner sees the same 7-item menu
   as before. Confirmed in code on the base branch and in the deployed build.
2. **The live build is older than the cache fix.** The deployed frontend image was built 2026-12-30 20:59Z.
   Capy's cache commit `1041320` (2026-12-31) only changed `deploy/nginx.conf` (the **school** nginx), so it
   does not apply to the Control Center at all: Caddy passes Next.js' own `Cache-Control: s-maxage=31536000`
   straight to the browser. A prerendered login page can be kept by the browser for a year, so even a new
   deploy is not seen without a hard reload.
3. **No team accounts exist on U.** The database has only owner accounts, so no team portal could be opened
   even by direct URL for a non-owner.
4. **No Director or Manager team exists** (only 6 teams in the matrix), and the team pages have no Tigrinya
   title, so two of the requested portals were simply not there.
5. **No way to tell which build is running.** There is no `/api/v1/version` and no build stamp in the UI, so
   "did it deploy?" could not be answered from the product.

## Causes that are NOT the problem

- The team pages are not missing from the deployed build (verified above).
- The team API is not missing (verified `/team/me` and the summaries answer; tests cover the matrix).
- No licence-side behaviour is involved.

## Fix plan (this branch)

- Sidebar: data-driven **Teams** section for the owner (hub, Printing, Finance, Support, Operations, Sales,
  Developer, Director, Manager, Team accounts) with live badges; for a team member only their own portal plus
  the shared pages their permissions allow.
- New `/teams` hub page; clear "no access" page for a forbidden URL; main login sends a team member to their portal.
- Backend: add the **director** (`exec.view`, read-only executive overview) and **manager** (`mgmt.view` +
  `mgmt.act` audited assignments) teams, the `/team/overview` badge endpoint, and the public `/api/v1/version`.
- Build stamp `v<version> · <sha7> · <build time>` in the sidebar footer and on the login page; a
  "A newer version is available — reload" banner when `/version` changes.
- Cache: Next.js `headers()` (HTML `no-store`, hashed `/_next/static/*` immutable) **and** a Caddy template
  (`deploy/u/Caddyfile.template`) that strips the upstream `Cache-Control` for HTML.
- Deploy from Git over SSH with a backup, a candidate check, a SHA check on the live server and a one-command
  rollback (`scripts/deploy-cc.sh`, `scripts/rollback-cc.sh`).
