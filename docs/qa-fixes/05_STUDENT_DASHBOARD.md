# Student Dashboard Data and UX Fix

## Root cause

The student dashboard read `grades`, `schedule`, and `assignments`, while `GET /student-portal/dashboard` returns `subject_grades`, `today_schedule`, and `upcoming_assignments`. Those mismatched keys made real records appear empty. Missing attendance was also rendered as `0%`, and a missing wallet was shown as a real zero balance. The page had no visible request error/retry state.

The endpoint additionally queried assignments school-wide, so it could include work for unrelated classes or sections. Several student-related lookup queries relied on IDs without explicitly applying the current school.

## Files changed

- `frontend/src/app/(student)/student/dashboard/page.tsx`
- `frontend/src/components/student/student-dashboard-view.tsx`
- `frontend/src/components/student/student-dashboard-view.test.tsx`
- `frontend/src/types/api.ts`
- `frontend/src/services/api.ts`
- `frontend/src/hooks/queries.ts`
- `backend/app/api/v1/endpoints/student_portal.py`
- `backend/tests/test_student_portal_dashboard.py`

## Database/API changes

- No schema change or migration.
- The frontend now has typed parent/student dashboard response contracts matching the existing APIs.
- Student dashboard queries explicitly apply the authenticated student’s school to the student, attendance, exam results, subjects, timetable, classroom, wallet, assignment, class, and section lookups.
- Assignment results are restricted to the student’s school, class/section or school-wide assignments, and upcoming/undated work.
- Wallet balance is `null` when no wallet exists, allowing the client to distinguish “no account” from an actual zero balance.

## Implementation

- Replaced the prior dashboard's mismatched and untyped field reads with a responsive student view driven by the API contract.
- Displays actual profile details/photo, recorded attendance, latest available subject results, today's timetable, applicable upcoming assignments, and wallet balance.
- Dashboard cards link to existing profile, attendance, results, timetable, assignments, and wallet pages.
- Added explicit empty and retry/error states. A zero attendance percentage appears only when attendance records exist; no wallet is shown as a fabricated zero balance.
- Unsupported dashboard sections (upcoming exams, a dedicated announcements/notifications view, learning materials, certificates, and activity feed) were not represented with fake cards or nonfunctional actions.

## Tests and verification

- **PASS** — Student dashboard backend tests: 2 passed for response contract and school/audience/date scoping.
- **PASS** — Student dashboard frontend tests: 3 passed for real API field rendering, no-record states, and retry behavior.
- **PASS** — Frontend whole-tree TypeScript check.
- **PASS** — ESLint on the changed student dashboard component and tests.
- **NOT EXECUTED** — Live student-account/API/browser and mobile viewport testing; WSL/Docker startup remains unavailable.

## Remaining limitations

- The existing endpoint returns only the latest result per subject, not a full historical grade trend; the dashboard does not invent a chart from that incomplete series.
- The existing assignment model has no student submission/completion records, so the dashboard shows assigned work and due dates only.
- No dedicated backend student endpoint for upcoming exams, school events/announcements, certificates, or recent activity was found; these are left out pending real API support.
