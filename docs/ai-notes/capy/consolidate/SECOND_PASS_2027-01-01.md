# SECOND PASS — re-verification later the same day (2027-01-01, evening)

The owner re-sent the consolidation brief; this is the delta since the first pass.

## What changed on GitHub in the meantime

Other tools kept pushing to `main` directly, which the new `BRANCHING.md` asks them not to do:

* `branding/zenova-ram-logo` — the Zenova ram-logo kit (merged into `main` by its owner tool)
* `ci/green-frontend-and-mobile` + `ruff` lint fixes — CI hygiene
* `cc-teams/freebuff-2027-01-01` moved again (team menu fixes, `cc-deploy` guards, 112 evidence
  screenshots)

## What this pass did

* Fetched every head and re-tested containment against `main`:
  **all Capy work is still contained**; 35 heads exist (was 33).
* Dry-run merge of the new `cc-teams/freebuff-2027-01-01` → **clean** (135 files, 0 conflicts)
  → merged into `main` (commit `9d0f124`). The branch was not deleted (Freebuff's).
* `control-center/frontend` `tsc --noEmit` clean after the merge.
* Alembic: still exactly one head `c0ae2a4dd0c5`.
* Branches still **not** in `main`, unchanged from `NOT_MERGED.md`: the three `arena/*` lines,
  `review/particle1-2026-12-27`, `feature/round3-real-school`,
  `feature/ui-integration-2026-12-26`, plus the `capy/rescue-*` safety branches (analysis of
  each dry-run is in `NOT_MERGED.md` §9).
* Mobile UI follow-up: the sign-in subheading no longer repeats the school name
  (`Use your school account to continue`, translated to am/om/ti) — 518 mobile tests, design
  audit 0 findings.
