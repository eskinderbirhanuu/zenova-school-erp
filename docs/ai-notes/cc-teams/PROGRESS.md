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
- [ ] Candidate stack + Playwright screenshots (owner, each team, 1440×900 + 390×844, 4 languages)
- [ ] Cache test (old build → new build → plain reload)
- [ ] API matrix + licence flows re-checked

## Phase 4 — ship
- [ ] Commit + push `cc-teams/freebuff-2027-01-01`
- [ ] `scripts/deploy-cc.sh` run against U (backup + restore test + candidate + switch + live SHA)
- [ ] Rollback rehearsal; `scripts/rollback-cc.sh <tag>` documented
- [ ] `docs/ai-notes/deploy/LOG.md` entry
- [ ] `MUST_DO_BY_OWNER.md`
