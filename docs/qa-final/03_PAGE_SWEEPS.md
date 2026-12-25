# Phase 3 — Page-by-page browser sweeps, every portal

Method: real Chromium via `frontend/scripts/qa-admin-sweep.mjs`. One login per role,
then every route of that role's URL space is loaded with a full navigation, recording
uncaught page errors, console errors, failed API responses and error-boundary text.
`RESULT: n/n pages rendered without errors` counts only routes with no page exception
and no visible boundary — API 4xx that the page handles are listed separately.

Routes come from the production build output (`deploy/backups/qa-final/tmp/routes_all.txt`,
234 navigable routes; dynamic `[id]` routes need real entity ids and are excluded).

## Admin space (all roles' routes, ADMIN session)

| Run | Result | Notes |
|---|---|---|
| Before fixes | 233/234 | `/finance/payroll` error boundary (B8) |
| After fixes (baked image) | 233/234 | only `/finance/billing` — a 45 s `page.goto` timeout; retested alone: 200, no errors, no failed API calls. Load flakiness of the sweep, not a page fault. |

Net: **every admin-space route renders without errors.**

## Per-portal sweeps (each with that role's own account)

| Role | Account | Routes | Result |
|---|---|---|---|
| Teacher | roleteacher@ | 13 | **13/13** |
| Student | rolestudent@ | 8 | **8/8** |
| Parent | roleparent@ | 13 | **13/13** |
| Registrar | roleregistrar@ | 11 | **11/11** |
| Library | rolelibrary@ | 9 | **9/9** |
| HR | rolehr@ | 13 | **13/13** |
| Finance | roleadmin@ (no FINANCE account exists) | 23 | **23/23** |
| Cafeteria | rolecafeteria@ | 9 | **9/9** |
| Inventory | roleinventory@ | 12 | **12/12** |
| Director | roledirector@ | 15 | **15/15** |

**126 portal routes + 234 admin routes = 360 page loads, zero error boundaries,
zero uncaught exceptions.**

Evidence: `deploy/backups/qa-final/tmp/sweep_<role>.log`,
`role_sweeps_summary.log`, `full_sweep3.log`.

## What the sweeps also show (not defects)

- `/api/v1/corporate/*` → 403 for ADMIN: correct, ADMIN holds no corporate role.
- `404 /teachers/me/students` on `/teacher/dashboard` for ADMIN: correct, ADMIN is not a teacher.
- `400 /parent-portal/dashboard` for ADMIN: correct, no parent profile.
- Thin-body pages (<200 chars of text) are empty states or permission-scoped views;
  spot checks confirmed they render their own "nothing here" copy rather than crashing.

## B10 — semesters wiring (fixed and swept)

`/semesters` requires `academic_year_id`. Two pages called `useSemesters()` with no
argument: the teacher dashboard's academic-calendar card and the admin report-cards page.

- `school-year-progress-card.tsx` now requests semesters for the academic year it is
  already displaying (`useSemesters(year ? { academic_year_id: year.id } : undefined)`).
- `admin/report-cards/page.tsx` gained an **Academic Year** selector that defaults to the
  current year and scopes the semester list; changing the year clears the semester choice.
- Both pages sweep clean and neither emits `422 /api/v1/semesters` any more.
