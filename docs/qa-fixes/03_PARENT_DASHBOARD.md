# Parent Dashboard Redesign

## Root cause

The existing parent page rendered a handful of KPI and feed widgets from untyped `any` data. It defaulted missing attendance to `0%`, so “no attendance records” appeared like a real poor attendance rate, and it had no request error state. The dashboard also did not clearly make its cards navigational or present an explicit empty state for an account with no linked children.

The parent dashboard API already resolved the authenticated user to a parent profile and used linked student IDs. The API response now additionally includes attendance totals and counts, while related class and invoice queries explicitly enforce the current school.

## Files changed

- `frontend/src/app/(parent)/parent/dashboard/page.tsx`
- `frontend/src/components/parent/parent-dashboard-view.tsx`
- `frontend/src/components/parent/parent-dashboard-view.test.tsx`
- `backend/app/api/v1/endpoints/parent_portal.py`
- `backend/tests/test_parent_portal_endpoints.py` (existing regression tests run; no edit in this phase)

## Database/API changes

- No schema change or migration.
- The parent dashboard payload includes `attendance_present`, `attendance_total`, `attendance_absent`, and `attendance_late` for each linked child.
- Class lookup and invoice listing are explicitly school-scoped; no additional records are exposed by the UI.
- Grades and fees continue to use existing school-scoped data and actual linked student IDs.

## Implementation

- Replaced the previous untyped dashboard page with a responsive dashboard view using typed display contracts.
- Added a multi-child selector, linked-student profile summary, attendance rate only when attendance has been recorded, recent actual grades, outstanding fee totals, and direct links to existing attendance, results, wallet, messages, notifications, and linked-child pages.
- Added distinct no-linked-child, no-attendance, no-results, no-invoice, loading, and API error/retry states.
- Values are derived only from the parent dashboard API response; no placeholder grades, balances, or attendance are synthesized.
- Detailed parent portal endpoints use the existing server-side ownership scoping. The dashboard's school-specific queries are also explicitly filtered.

## Tests and verification

- **PASS** — Parent dashboard frontend tests: 3 passed (multiple-child selection, empty state, request error/retry).
- **PASS** — Parent portal backend endpoint tests: 6 passed.
- **PASS** — Frontend whole-tree TypeScript check.
- **PASS** — ESLint for the new parent dashboard component and tests.
- **NOT EXECUTED** — Live multi-role browser testing and responsive visual inspection; WSL/Docker startup remains unavailable in this environment.

## Remaining limitations

- The parent portal does not currently expose assignments/homework, student timetable, school calendar, or a recent-activity feed. These are omitted rather than represented by nonfunctional dashboard cards.
- The existing parent attendance and results detail pages remain generic list views; this redesign links to them but does not add notification-specific record detail or additional filters.
- No live account test was performed to verify seeded parent/student relationships against a running isolated database.
