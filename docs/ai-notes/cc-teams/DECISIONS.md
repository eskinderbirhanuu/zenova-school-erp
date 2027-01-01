# DECISIONS — Control Center teams in the main menu (cc-teams/freebuff-2027-01-01)

| # | Decision | Why |
|---|---|---|
| D1 | Base = `origin/capy/role-dashboards-2026-12-31` @ `1041320`; work in branch `cc-teams/freebuff-2027-01-01` in a separate git worktree (`.worktrees/cc-teams`) | Newest branch whose `control-center/` tree equals the deployed one; the main checkout carries another task's uncommitted school-ERP work that must not be mixed in |
| D2 | Control Center version **1.2.0** (`app/version.py`, `package.json` stays 1.0.0 — the CC product version lives in the backend constant) | The prompt asks for a visible version bump; one source of truth |
| D3 | Build identity = `GIT_SHA` + `BUILD_TIME` docker build args → backend env → `GET /api/v1/version`; frontend gets `NEXT_PUBLIC_CC_VERSION/GIT_SHA/BUILD_TIME` | "Did it deploy?" must be answerable from the product |
| D4 | Director team = `exec.view` only (read-only); Manager team = `mgmt.view` + `mgmt.act` (two audited assignments) | Least privilege: a director can read, a manager can assign, nobody outside owner/support/sales can reveal a licence key |
| D5 | `print_jobs.assigned_to` added as an **idempotent additive column** in `init_db()` (`_ensure_print_job_columns`) | The CC has no Alembic (see `docs/ai-notes/capy/TEAMS_AS_IS.md`); `create_all` does not alter existing tables |
| D6 | Cache fix at **two** layers: Next.js `headers()` + `export const dynamic = "force-dynamic"` in the root layout, and a Caddy template for the CC front door | Next.js sends `s-maxage=31536000` on prerendered HTML; Capy's `1041320` fixed only the *school* nginx |
| D7 | The environment super admin (`SUPER_ADMIN_EMAIL`, no `staff_users` row) counts as the owner in the team dependencies | On U the owner signs in with the environment account; without this every team summary returned 401 for the owner |
| D8 | The frontend is built on the owner's PC and shipped as a standalone bundle; the backend is built on U from the fetched commit | `registry.npmjs.org` answers but at ~50 B/s on U — `npm ci` there is not viable; pip is usable |
| D9 | Candidate stack = plain `docker run` containers named `zenova-ct-candidate-*` on 127.0.0.1:28001/28002 (not a second compose project) | Keeps the compose project `zenova-u` untouched; one port pair, prefix as required |
| D10 | No unattended deploy is enabled; the design is written only | Prompt requirement |

## Known limitations recorded on purpose

- `team/staff` page on the branch is the compact "Team accounts" screen (no profile fields); the richer employee screen exists only as uncommitted work in another checkout and was **not** copied in.
- The Manager portal uses `window.prompt` for the assignee; it is functional and audited, not a polished picker.
