# Backend gaps — what must be built server-side

Everything here is **needed by the designs in this folder**. Status column:
E exists (verified), P partial, N new.
Verified against `backend/app/api/v1/endpoints/*` on 2027-01-01.

## 1. Release 1 gaps (director essentials + parent safety)

| # | Need | Status | Endpoint / change | Model + migration | Permission |
|---|---|---|---|---|---|
| B1 | Prepared — but build these endpoints for the **alerts** feed | N | `GET /director/alerts` (ranked, typed), `POST /director/alerts/{id}/ack` | `director_alerts` table or derived on read (recommended: derived + acked set) | DIRECTOR |
| B2 | Approvals | N | `GET /approvals?status=`, `POST /approvals/{id}/decide` with `reason` | `approval_requests` (type, payload json, requester, school_id, decided_by, decided_at) | DIRECTOR (school-scoped) |
| B3 | Finance snapshot | P | extend `finance.py`: `GET /director/finance/snapshot` (today, week, by grade, by channel) | none | DIRECTOR, FINANCE |
| B4 | Send fee reminder | N | `POST /director/finance/remind` (one child/day, logged) | `reminder_log` | FINANCE, DIRECTOR |
| B5 | Early-warning risk badge | P | extend `/director/at-risk-students` with `risk_badge` + reasons[] | none | DIRECTOR |
| B6 | Absence notice from parent | N | `POST /parent-portal/absence-notice` | `absence_notices` (child, date, reason, note_photo, school_id) | PARENT (own child) |
| B7 | Arrival card for parent | N | `GET /parent-portal/arrivals?student_id=` (today's gate scans) | none (reads scan events) | PARENT |
| B8 | Teacher attendance undo | N | `POST /attendance/undo` | none | TEACHER (own section, inside the window) |

## 2. Release 2 gaps (money + broadcast + AI)

| # | Need | Status | Endpoint / change | Notes |
|---|---|---|---|---|
| B9 | Installment plans | N | `POST /parent-portal/installment-plan`, `GET` on invoice | new `payment_plans` + `payment_plan_items`; needs finance approval |
| B10 | Bank-slip upload | N | `POST /parent-portal/payments/slip` (multipart), `POST /finance/slips/{id}/decide` | stores a photo privately, links to an invoice, reuses the approvals queue |
| B11 | Payment channels registry | P | document + return the list from `/config/features` | parent app must not hard-code channel names |
| B12 | Gate alert dispatch | N | hook on scan → if before 09:00 push "arrived"; at 09:00 absence job | needs the push relay |
| B13 | Push relay (one app, many schools) | N | school → relay with a school-scoped credential | already recorded in `docs/ai-notes/mobile-v2/BACKEND_GAPS.md` |
| B14 | Broadcast with translations | P | `POST /broadcasts` (audience + text), `POST /broadcasts/{id}/approve` | translation job writes `am/om/ti`; a human approves before send |
| B15 | Homework create/submit | N | `POST /assignments`, `POST /assignments/{id}/submit`, `POST /assignments/{id}/remind` | file storage + size cap |
| B16 | Message templates | N | `POST /messages/template` (template id, child id, language) | reuses chat threads; stores the language used |
| B17 | AI parent assistant | N | `POST /ai/parent-assistant` (question) → answer + `sources[]` | **read-only**; must refuse when it has no data; never invent |
| B18 | Wallet limits + pre-order | P | extend `cafeteria.py`: `PUT /wallet/{student}/limit`, `POST /cafeteria/preorder` | limit enforced on every debit |

## 3. Release 3 gaps (ecosystem)

| # | Need | Status | Notes |
|---|---|---|---|
| B19 | Transport events (bus ETA, pickup/drop) | N | needs a driver-side surface |
| B20 | Clinic visits | N | health data → restricted role |
| B21 | Exam practice content | N | content pipeline + licensing from partners |
| B22 | Multi-campus owner API | N | `GET /owner/schools` + per-school KPI, every query scoped |
| B23 | Admissions / public application | N | public link + parent upload |
| B24 | Partner marketplace feed | P | `/public/partners` exists; needs "Sponsored" labelling rules and a per-school switch |

## 4. Cross-cutting work (do once, benefits every feature)

1. **Idempotency keys** on every money-touching POST (payments already have
   them — VERIFIED in `parent_payments.py`).
2. **Audit log entries** for approvals, waivers, grade changes, module toggles.
3. **Server-side scoping helper** used by every new endpoint: `school_id` from
   the token + the role's allowed students/sections.
4. **`MOD_001` error code** for a disabled module, so the app can show the
   "not included in your plan" state instead of a generic failure.
5. **Quiet-hours aware sender** — one place that decides push vs SMS vs in-app.

## 5. Explicitly NOT needed

- No new table for the director pulse (it is an aggregate read).
- No new role: DIRECTOR already exists (**VERIFIED** in `roleRouting.ts` and
  `director.py`).
- No change to the attendance window rule (08:00–10:00 stays server-side).
