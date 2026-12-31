# Role dashboards — build state (2026-12-31)

Branch `arena/3cbc5e22-zenova-school-erp`, cut from `capy/mobile-pro-2026-12-31`
(the mobile-pro work stays on that branch).

The implementation brief assumed a "today spine" (periods 1–7, class rank,
behaviour, chat) already existed in `backend/`, `frontend/` and `mobile-app/`.
**It did not exist on this repository** — none of `rank_service`, `behavior_service`,
`chat_service`, `viewer_scope` or a timetable endpoint was present. So the spine
is built here from scratch, and the dashboards read it.

## Backend (new)

| Piece | File |
| --- | --- |
| Models | `app/models/behavior.py` (BehaviorRecord), `app/models/chat.py` (ChatThread, ChatMessage, ChatParticipant) |
| Migration | `alembic/versions/c8d0e2f6b3a5_behavior_and_chat.py` (single head; reversible) |
| Viewer scope | `app/services/viewer_scope.py` — one place that resolves student/teacher/parent, their sections and children |
| Periods spine | `app/services/timetable_service.py` — period numbers derived from sorted start times, `past/current/next/upcoming`, `day_periods`, `summarize`, `school_day_grid` |
| Class rank | `app/services/rank_service.py` — per-section ranking from exam results, ties share a place |
| Behaviour | `app/services/behavior_service.py` — category points, role-scoped reads, day aggregates |
| Chat | `app/services/chat_service.py` — threads, participants, messages |
| Director aggregates | `app/services/director_service.py` — overview, attendance summary, gradebook status, at-risk, staff duty, enrollment trend, activity |

### Endpoints

- `GET /api/v1/timetable/today` — the caller's day (own class / children / teaching day / whole school)
- `GET /api/v1/timetable/school-day?day=` — leadership only: periods × sections grid
- `GET /api/v1/attendance/summary?date=` — per-section presence (leadership)
- `GET /api/v1/director/overview|behavior-summary|gradebook-status|at-risk-students|staff-duty|enrollment-trend|activity`
- `GET/POST /api/v1/behavior/records`, `GET /api/v1/behavior/summary`
- `GET/POST /api/v1/chat/threads`, `GET/POST /api/v1/chat/threads/{id}/messages`
- `GET /api/v1/events/upcoming?days=`

`GET /api/v1/student-portal/dashboard` now also returns `today_periods`,
`period_summary`, `rank` and `behavior` (positive-only summary).

## Frontend (web)

- `src/services/spine.ts` + `src/hooks/spine.ts` — typed service and react-query hooks.
- `src/components/dashboard/today-periods-card.tsx` — the shared periods 1–7 card (test in `.test.tsx`).
- `(director)/director/dashboard/page.tsx` rewritten: hero + alerts, KPI row (no revenue), live school map, attendance by section, behaviour overview, gradebook status, at-risk students, staff duty, calendar, activity feed, enrollment trend, quick actions.
- New director routes and nav: `/director/attendance`, `/director/timetable`, `/director/gradebooks`, `/director/calendar`.
- Student dashboard: shared periods card, class rank and behaviour cards (from `today_periods`, `rank`, `behavior`).
- Parent dashboard: shared periods card (children's day).
- Teacher dashboard: shared periods card.

## Mobile (Expo)

- `src/services/spine.ts`, `src/components/PeriodsCard.tsx`.
- `src/screens/DirectorPortal.tsx` — live day, attendance, alerts, at-risk, calendar, teacher messages (cached offline-first).
- `DIRECTOR` is now a supported role (`roleRouting.ts`) with the `director` portal;
  `HomeScreen` gets a director tile grid; `App.tsx` renders `DirectorPortal`.

## Verification

- Backend: `python -m pytest -q` → 1387 passed, 7 failed — all 7 are pre-existing
  environment failures (Windows cp1252 reads of UTF-8 source in two path tests,
  backup/restore, docs default, one backfill list) and were failing before this
  work; the backfill list one *was* caused by the new tables and is fixed.
  New tests: `tests/test_dashboard_spine.py` (7), `tests/test_dashboard_routes.py` (5) — all pass.
- Alembic: `alembic heads` → single head `c8d0e2f6b3a5`. A full `upgrade head` on
  SQLite is impossible in this repo (an older migration ALTERs a constraint;
  SQLite needs batch mode) so the chain was verified by head + model-coverage test.
- Frontend: `npx tsc --noEmit` clean; vitest for `today-periods-card`,
  `student-dashboard-view`, `parent-dashboard-view` pass (9 tests).
- Mobile: `npx tsc --noEmit` clean; `npm test` unit suite (see the run log in the thread).

## Pass 2 (2026-12-31, later)

Shipped on `capy/role-dashboards-2026-12-31` (the local `arena/3cbc5e22-zenova-school-erp`
branch is pushed there because the arena remote branch carries another agent's commit):

| Commit | What it adds |
| --- | --- |
| `ecdf4e9` | `GET /student-portal/id-card` (+ `tests/test_student_id_card.py`, 2 tests) — identity, class, school, QR created once and reused, behaviour summary. Web `/student/id-card` page with the shared `DigitalCard`; behaviour-note form on the teacher QR scanner page |
| `074e85e` | `components/chat/chat-panel.tsx` (thread list + conversation + composer, 7 tests) on `/student/chat`, `/parent/chat`, `/teacher/chat` |
| `fe194ff` | `components/report-card/report-card-panel.tsx` (list + sheet, 3 tests) on `/student/report-cards`, `/parent/report-cards` |
| `5525c99` | `components/behavior/behavior-feed.tsx` (2 tests) on `/teacher/behaviour`, `/parent/behaviour`, `/student/behaviour` |
| `389b386` | Mobile: student ID card tab with QR + behaviour tab in `StudentPortal`, `fetchStudentIdCard` |
| `5cc2766` | Mobile: parent behaviour + chat tabs, teacher chat tab, behaviour note after a verified card scan (`QrScanScreen` `canRecordBehavior`) |
| `f9ff559` | Director calendar create form (POST `/events`); teacher chat tab |

Every new web/mobile string is in `en`/`am`/`om` (web) and all four dictionaries (mobile).
Verification for pass 2: `npx tsc --noEmit` clean in `frontend` and `mobile-app`;
vitest for the three new component tests; mobile `npm test` 515/515 and
`node scripts/audit-design.mjs` 0 findings.

## Pass 3 (2026-12-31, evening)

| Commit | What it adds |
| --- | --- |
| `7bb5b7a` | `POST /parent-portal/attendance-comment` (+ 5 tests in `tests/test_parent_attendance_comment.py`) — a parent note lands on the day's `attendance.reason`; web dialog on `/parent/attendance`. Mobile report cards (`ReportCardsView`) on the student and parent portals. E.C. date beside the ISO date on the director hero |
| `cc6ad2f` | `/parent/children/[id]` child profile (overview, fees, grades, behaviour); the children list rows open it |
| `25d21a9` | School announcements now render in the notification bell feed (already-read, so the unread badge ignores them). Bell test fixture updated for the second request |

Wallet history already existed for student (`/student/wallet`) and parent
(`/parent/wallet`) via `useMyWalletTransactions` — no change needed.

### Still open after pass 3

- **Release APK — built (2026-12-31).** `assembleRelease` only works from a short
  path: the worktree path pushes the CMake object paths past
  `CMAKE_OBJECT_PATH_MAX` and ninja dies with "manifest `build.ninja` still dirty
  after 100 tries" (`subst` does not help — autolinking records the real path).
  The working recipe: robocopy `mobile-app` (sources + `node_modules`) to
  `C:/apu/mobile-app`, copy `android/key.properties` + `android/app/release.keystore`,
  then `./android/gradlew -p android assembleRelease -PreactNativeArchitectures=arm64-v8a --max-workers=2`
  (~20 min). Output `C:/apu/mobile-app/android/app/build/outputs/apk/release/app-release.apk`
  (39.9 MB, `com.zenova.apu` 1.0.0, minSdk 24 / target 36, signed CN=ZENOVA).
- Screenshots/a11y sweep of the refreshed mobile screens (mobile-pro list).
- `alembic upgrade head` still cannot be exercised on SQLite here; the chain is
  verified by `alembic heads` (single head `c8d0e2f6b3a5`) and the model-coverage test.

## Still open (next passes)

- Web: student ID-card page + QR, report-card pages for student/parent, teacher
  scanner comment/behaviour form, parent QR comment endpoint, chat UI pages,
  calendar create form, parent child-profile page, wallet history, notifications merge.
- Mobile: Teacher scanner comment flow, behaviour list, parent chat thread list +
  composer, student ID card with QR, report-card views.
- Director live clock / Ethiopian-date hero (date is ISO today; add E.C. label).
