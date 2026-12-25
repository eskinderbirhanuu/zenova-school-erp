# Notification Click Fix

## Root cause

The notification bell had two frontend contract defects:

1. `GET /notifications` returns the standard paginated response (`items`, `total`, `page`, `page_size`, `total_pages`), but the bell accepted only a top-level array. As a result, REST-loaded notifications were discarded. New notifications delivered over WebSocket could appear, but the bell's click handler only called the mark-read endpoint and removed the item; it never resolved a destination or navigated.
2. The WebSocket payload omitted `reference_type` and `reference_id`, so even a client-side destination resolver would not have had the student record ID for live student-enrollment notifications.

The student creation service already created notifications for active same-school administrators and directors with `notification_type="student_enrolled"`, `reference_type="student"`, and the persisted student's UUID as `reference_id`. The `/students/{student_id}` endpoint applies school scoping and `assert_student_accessible`; parent/student requests to unrelated student records return not found. The bell itself did not render an X icon. The shared destructive toast has an X dismiss control, but the original bell did not invoke it. The notification click failure is therefore traced to missing reference handling/navigation, not an X icon defect.

## Files changed

- `frontend/src/components/layout/notification-bell.tsx`
- `frontend/src/components/layout/notification-destination.ts`
- `frontend/src/components/layout/notification-destination.test.ts`
- `frontend/src/components/layout/notification-bell.test.tsx`
- `backend/app/schemas/communication.py`
- `backend/app/services/communication_service.py`
- `backend/tests/test_student_service.py`
- `backend/tests/test_notification_read_state.py`

## Database/API changes

- No schema migration or database modification was made.
- The notification response now includes the existing `school_id` field.
- WebSocket notification messages now include the existing recipient, school, and record-reference fields.
- Mark-read persists `is_read=true` and `read_at` for the owning user; mark-all-read also records `read_at`.
- Listing and read routes remain user-scoped. The student detail API continues to enforce school scope and student ownership.

## Implementation

- The bell accepts both the standard paginated response and a legacy array response.
- It displays all notifications instead of removing an item from the list when read; the badge counts unread items only.
- Selecting an unread item marks it read before navigation. A failed API response is reported and does not trigger a misleading navigation.
- Student enrollment notifications open the selected student's detail page for `ADMIN`/`SUPER_ADMIN` and `DIRECTOR`/`REGISTRAR`. Other roles receive an explicit permission message instead of an unauthorized route.
- Parent invoice and parent/student exam notifications open their corresponding portal pages when their reference types and roles are supported. Unknown/missing destinations produce a helpful message.
- Loading and API error states are shown in the menu.

## Tests and verification

- **PASS** — Focused frontend Vitest run: 11 tests passed, including paginated payload handling, student destination selection for admin/director roles, and a parent authorization case.
- **PASS** — Focused backend pytest run: 42 tests passed, including student service, notification read-state ownership, and existing notification regressions; a subsequent run of the updated notification/student tests also passed (38 tests).
- **PASS** — Frontend whole-tree TypeScript check (`npm run type-check -- --pretty false`).
- **BLOCKED** — Live browser/API testing with separate Director, Teacher, Parent, and Student accounts. Docker/WSL startup timed out, and no isolated running database/account set was verified during this fix. No production data was accessed or changed.
- **NOT CLEAN** — Ruff still reports six pre-existing `E702` semicolon-formatting findings in the unrelated `AnnouncementResponse` declaration in `backend/app/schemas/communication.py`; the notification schema and touched service lines are lint-clean.

## Remaining limitations

- `student_enrolled` notifications are currently generated only for same-school active `ADMIN` and `DIRECTOR` users. Parent, student, and teacher accounts are not recipients of student-enrollment notifications; the UI also refuses to route such a notification to them if one is misrouted.
- Parent invoice and exam links open the corresponding portal pages. The current pages do not provide a notification-specific record-detail view.
- A real isolated-database browser run is still needed to verify the complete Director-create → persisted notification → role login → click → student detail flow and confirm behavior for deleted/unauthorized IDs.
