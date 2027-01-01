# PROGRESS — checklist (tick as each item is verified)

## Phase 1 — truth
- [x] Branch history for `control-center/frontend/src/app/team/` and `Sidebar.tsx`
- [x] U read-only inspection (images, chunks, headers, DB counts, routes)
- [x] `ROOT_CAUSE.md` written

## Phase 2 — build (v1.2.0)
- [x] Backend: director + manager teams in `team_permissions.py`
- [x] Backend: `/team/overview` (badges), `/team/director/summary`, `/team/manager/summary`,
      `PATCH /team/manager/tickets/{id}/assign`, `PATCH /team/manager/print-jobs/{id}/assign`
- [x] Backend: `print_jobs.assigned_to` additive column + idempotent `_ensure_print_job_columns`
- [x] Backend: `GET /api/v1/version` (public) + `app/version.py` (`VERSION = 1.2.0`)
- [x] Backend: environment super admin treated as owner in team dependencies
- [x] Frontend: Sidebar team-aware (Teams section, live badges, member-only view, build stamp)
- [x] Frontend: `/teams` hub, `/no-access` page, `BuildStamp` + `NewVersionBanner`
- [x] Frontend: team pages localized for director/manager + ti titles; team accounts list
- [x] Cache: `next.config.js` headers + `force-dynamic` root layout + `deploy/u/Caddyfile.template`
- [x] Frontend build (`npm run build`) passes
- [x] CC backend pytest all pass (see counts in `EVIDENCE/tests.txt`)

## Phase 3 — verify before deploy
- [ ] Candidate stack with synthetic team accounts (needs Docker; owner's PC has no daemon)
- [ ] Playwright screenshots (owner, each team, 1440×900 + 390×844, 4 languages, dark/light)
- [ ] Browser cache test (old build → new build → plain reload)
- [x] API matrix + licence flows re-checked (`EVIDENCE/tests.txt`, `EVIDENCE/live-verification.txt`)

## Phase 4 — ship
- [x] Commit + push `cc-teams/freebuff-2027-01-01` (last commit keeps the live SHA)
- [x] `scripts/deploy-cc.sh` run against U (backup + restore test + candidate + switch + live SHA)
- [x] Rollback rehearsal; `scripts/rollback-cc.sh <tag>` documented
- [x] `docs/ai-notes/deploy/LOG.md` entry
- [x] `MUST_DO_BY_OWNER.md`

## Gate status
- Live: v1.2.0 `e9c0d4d` on U, verified by SHA and headers (`EVIDENCE/live-verification.txt`)
- BLOCKED: candidate synthetic stack + Playwright screenshots + browser cache test + authenticated
  live screenshot (owner's TOTP). The brief says to report **NOT FINISHED** for these.
