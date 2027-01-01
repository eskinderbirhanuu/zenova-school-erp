# 00 — ZENOVA Mobile: what exists today

Verification date: 2027-01-01. Branch inspected: `main` @ `c17c2459` plus the
mobile-v2 work on `mobile-v2/capy-2027-01-01` (see ROADMAP.md "already shipped").
Every claim below is marked **VERIFIED** (file + line), **INFERRED** or
**ASSUMPTION**.

## 1. One app, four roles

| Role | In the app today | Evidence |
|---|---|---|
| Teacher | Yes — full portal | **VERIFIED** `mobile-app/src/screens/TeacherPortal.tsx` |
| Parent | Yes — full portal | **VERIFIED** `mobile-app/src/screens/ParentPortal.tsx` |
| Student | Yes — full portal | **VERIFIED** `mobile-app/src/screens/StudentPortal.tsx` |
| Director | Yes — portal exists | **VERIFIED** `mobile-app/src/screens/DirectorPortal.tsx`, `services/roleRouting.ts:14` (`SupportedRole = "TEACHER" \| "PARENT" \| "STUDENT" \| "DIRECTOR"`) |
| ZENOVA staff | Yes — separate staff entry | **VERIFIED** `StaffLoginScreen.tsx`, `StaffDashboardScreen.tsx` |

> Old docs saying "Director/Principal is NOT in the app" are **out of date** —
> the role is routed in `roleRouting.ts` and has its own screen.

## 2. What the Director can already read (backend)

**VERIFIED** `backend/app/api/v1/endpoints/director.py`:

| Endpoint | Gives |
|---|---|
| `GET /director/overview` | counts + headline KPIs |
| `GET /director/behavior-summary` | behaviour totals by type |
| `GET /director/gradebook-status` | which classes have/haven't entered marks |
| `GET /director/at-risk-students` | the early-warning list (data already exists) |
| `GET /director/staff-duty` | who is on duty |
| `GET /director/enrollment-trend` | enrolment over time |
| `GET /director/activity` | recent activity feed |
| `GET /attendance/summary` | attendance by section |

So the Director's *pulse, early-warning and academic* ideas in this vision are
**mostly data-ready**; approvals, broadcast, digest and finance snapshots are not.

## 3. Parent & Student portals — what is wired

**VERIFIED** `parent_portal.py`: `/parent-portal/dashboard`, `/teachers`,
`/invoices`, `POST /payments`, `/profile` (GET+PATCH),
`POST /attendance-comment`. Payments: `parent_payments.py` (receipts, dashboard,
Chapa behind `FEATURE_CHAPA`).

**VERIFIED** `student_portal.py`: `/student-portal/dashboard`, `/id-card`,
`/finance`, `/documents`.

**VERIFIED** cross-role: `chat.py` (`/chat/threads`, messages),
`communication.py` (`/notifications`, `/messages`, notification preferences,
device tokens), `behavior.py`, `announcements.py`, `qr.py`, `nfc.py`,
`library.py`, `cafeteria.py`, `timetable.py`, `report_cards.py`.

## 4. Licence feature flags that already exist

**VERIFIED** `backend/app/config.py:217-231`:
`feature_chapa`, `feature_telebirr`, `feature_nfc`, `feature_qr`, `feature_library`,
`feature_cafeteria`, `feature_ai`, `feature_sms`, `feature_push`.
Frontend reads them through `useFeatures()` → `/api/v1/config/features`.

**Gap:** there is no flag for *director suites*, *exam practice*, *transport*,
*clinic*, *pickup authorisation* or *broadcast* — every new module below needs one.

## 5. Server rules the app must respect

- Attendance may only be marked **08:00–10:00 Ethiopian time** — **VERIFIED**
  `attendance.py:27-30` (`_attendance_window_open`, `settings.attendance_window_start/end`).
- Grades: teachers can write marks for their own sections — **VERIFIED**
  `academic.py` `_require_teacher_can_grade` (mobile-v2 branch, `05c1f9c`).
- Login rate limit is per IP — **VERIFIED** `tests/test_nat_login_limits.py`
  (raised for school-NAT in `f64a6bb`).

## 6. Known gaps (checked, not assumed)

| Gap | Status |
|---|---|
| Parent ↔ school messages | **EXISTS** as generic `/chat/threads` + `/messages`; a *template-based* message to the office/teacher with auto-translation does **not** exist |
| Bank-slip upload for fees | **NOT BUILT** — no endpoint; `uploads.py` exists but nothing links a slip to an invoice |
| Installment plans | **NOT BUILT** — invoice has no schedule model |
| Gate scan → parent alert | **PARTIAL** — QR/NFC scans exist (`qr.py`, `nfc.py`), no parent-facing arrival alert |
| Broadcast to parents with 4-language preview | **PARTIAL** — `announcements.py` is single-language text |
| Approvals queue (leave, waiver, grade change) | **NOT BUILT** — `hr.py` has leave requests, nothing to approve them from the director side |
| Teacher lesson plans / syllabus coverage | **NOT BUILT** |
| Homework creation + submission | **PARTIAL** — `assignments` read path exists, submission does not |
| Wallet spending limits, cafeteria pre-order | **NOT BUILT** (`cafeteria.py` has products/orders only) |
| Read-aloud (TTS) in am/om/ti | **NOT BUILT** |
| Push delivery relay | **NOT BUILT** — device tokens are stored (`/notifications/device-token`), no sender exists (`FEATURE_PUSH=false`) |
| AI assistant over the parent's own data | **NOT BUILT** — `feature_ai` exists, no endpoint |

## 7. Languages & design language

- Four dictionaries `en / am / om / ti` live in `mobile-app/src/i18n/index.tsx`
  — **VERIFIED** (`am`, `om`, `ti` are typed `typeof en`, so a missing key fails
  `tsc`).
- Design language **"Calm confidence"**: one neutral canvas, solid surfaces,
  one brand accent, floating pill tab bar, 24 pt cards, 56 pt buttons,
  Noto Sans Ethiopic — **VERIFIED** `mobile-app/src/theme/tokens.ts`.

## 8. Bottom line

The app is structurally ready for this vision: four roles, four languages,
token-driven design, a licence flag system and a director read-endpoint set
already exist. What the vision adds is **decision support** (alerts, approvals,
digest), **money flow** (installments, slip upload, receipts), **safety**
(gate alerts, pickup QR, speak-up) and **teaching tools** (gradebook entry,
homework, lesson plans) — each behind its own licence flag.
