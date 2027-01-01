# RESCUE_MERGE — second pass, 2027-01-01 (after the first report)

The owner asked for the rescued work to be merged as well. This is what was merged and how.

## What went in

`capy/rescue-zenova-main-2027-01-01` — the uncommitted work that was sitting in the owner's
main worktree (`~/Pictures/ZENOVA`, branch `zenova-final`) before the consolidation.
91 files, +6057 / −1714: school branding + social links (activate endpoints, schemas,
models), registrar identity fields (national ID, photo references), `/uploads` endpoint,
new Alembic revision `c4e8f2a6b9d1`, `image-upload.tsx`, `use-school-branding.ts`,
CC team employee tests, plus notes.

## Conflicts and how they were resolved (4 files)

| file | main had | rescue had | resolution |
|---|---|---|---|
| `backend/app/api/v1/router.py` | a `timetable` router | an `uploads` router | kept both |
| `control-center/backend/app/api/v1/endpoints/teams.py` | resilient `actor` fallback | richer audit detail + full_name/title update | kept both |
| `control-center/frontend/src/app/components/Sidebar.tsx` | larger icon set + i18n dictionary | one extra icon | took main (superset) |
| `control-center/frontend/src/app/team/staff/page.tsx` | i18n `teamName()` helper | fuller staff table (name, title, last sign-in, actions) | took the table from rescue, kept `teamName()` in the create form |

## Follow-up fixes needed after the merge

1. **Two Alembic heads** (`c4e8f2a6b9d1` and `c8d0e2f6b3a5`) → added an empty merge revision
   `c0ae2a4dd0c5` (`alembic merge heads`). `alembic heads` = **1** again, chain test passes.
2. `control-center/frontend/src/app/hooks/useAuth.ts` had `fetchTeamMe` twice (both sides
   added it) → removed the duplicate.
3. The a11y regression test (`formLabelAssociation`) flagged 5 social inputs and 2 parent-search
   controls that the rescue work added without a usable accessible name →
   added `aria-label` (before `onChange`, because the scanner stops at the first `>`) and
   turned two group headings into `<p>` instead of an unassociated `<label>`.

## Tests after the rescue merge

| suite | result |
|---|---|
| School backend `pytest` | **1432 passed, 5 skipped**, 3 failed (the known Windows SQLite backup tests) |
| Control Center backend `pytest` | **306 passed** (up from 291 — the rescue added 15) |
| School frontend `tsc` | clean |
| Control Center frontend `tsc` | clean (after the duplicate fix) |
| School frontend `vitest` | see `EVIDENCE/` for the final run |

`main` moved: `e9f913d` → `0b965e4` (fast-forward, no force).

## Third pass — the last three failures fixed, suite fully green

`backend/app/services/backup_service.py` inspected the target columns through a **second**
database connection while its own write transaction was open; Windows SQLite rejects that
(`database is locked`). It now inspects through the same connection
(`sql_inspect(conn)`). No test was weakened — the three tests pass unchanged.

Final full run: **1435 passed, 5 skipped, 0 failed**
(`EVIDENCE/test-school-backend-final-green.txt`).

Meanwhile another tool pushed the Zenova ram-logo branding and a CI fix to `main`; that work was
merged in (`31ee6c6`) and nothing conflicted.
