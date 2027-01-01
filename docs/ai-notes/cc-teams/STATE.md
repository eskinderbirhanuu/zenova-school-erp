# STATE — cc-teams/freebuff-2027-01-01

Base: `origin/capy/role-dashboards-2026-12-31` @ `1041320`
Branch: `cc-teams/freebuff-2027-01-01` (worktree `.worktrees/cc-teams`)

## Facts measured on U (2026-01-01, read-only)

- Images live: `control-center-backend:final-20261230`, `control-center-frontend:final-20261230`
  (frontend created 2026-12-30T20:59Z).
- Compose: `/home/john/zenova-deploy/docker-compose.yml` (project `zenova-u`), Caddy
  `/home/john/zenova-deploy/caddy/Caddyfile` (outside git).
- Team pages ARE in the running frontend build (`team/finance` found in a static chunk).
- `GET /api/v1/version` → 404 before this work.
- `staff_users`: 2 rows, both owner (team NULL) → no team accounts exist.
- HTML cache header live: `Cache-Control: s-maxage=31536000` (prerendered page kept for a year).
- U network: GitHub 650 KB/s, pypi ~50 KB/s, npm registry ~50 B/s → build the frontend on the PC.

## Done in this branch (code + tests)

See `PROGRESS.md` (checklist) and `DECISIONS.md`.
