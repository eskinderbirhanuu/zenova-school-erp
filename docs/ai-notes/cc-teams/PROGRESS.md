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
- [x] Candidate stack with synthetic team accounts on U (`zenova-ct-*`, image `cc-e6e8215`, DB `cc_screens`)
- [x] Playwright screenshots (login, owner menu, member menu, Teams hub, 8 team portals,
      no-access, forbidden portal; 1440×900 + 390×844; en/am/om/ti) → `EVIDENCE/screens/`
- [x] Screen review on the candidate stack (findings fixed in `e6e8215`)
- [ ] Browser cache test (old build → new build → plain reload) — live HTML is `no-store`;
      not run as a browser test
- [x] API matrix + licence flows re-checked (`EVIDENCE/tests.txt`, `EVIDENCE/live-verification.txt`)

## Phase 4 — ship
- [x] Commit + push `cc-teams/freebuff-2027-01-01` (last commit keeps the live SHA)
- [x] `scripts/deploy-cc.sh` run against U (backup + restore test + candidate + switch + live SHA)
- [x] Rollback rehearsal; `scripts/rollback-cc.sh <tag>` documented
- [x] `docs/ai-notes/deploy/LOG.md` entry
- [x] `MUST_DO_BY_OWNER.md`

## Gate status
- Live: v1.2.0 `e6e8215` on U, verified by SHA, headers and a browser check of the live login
  page (`EVIDENCE/live-verification.txt`)
- DONE: candidate synthetic stack on U + 112 screenshots in 4 languages × 2 viewports +
  review (`EVIDENCE/screens/README.md`)
- BLOCKED: authenticated screens of the live server (owner's TOTP) and a full browser cache test.
