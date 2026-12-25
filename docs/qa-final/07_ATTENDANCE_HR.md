# Phase 7 — Attendance and HR surfaces (G, H)

Read-only probes with real role sessions. No attendance was marked and no leave was
approved, so nothing in the demo data changed.

## G — Attendance

| Probe | Role | Result |
|---|---|---|
| `GET /api/v1/attendance` (no params) | TEACHER | 200 (list form, school-scoped) |
| `GET /api/v1/attendance?date=<today>` | TEACHER | 200 |
| `GET /api/v1/timetable/by-teacher` | TEACHER | 200 |
| `GET /api/v1/qr/history/all` | TEACHER | 403 — requires `audit.view`, correct |
| `/teacher/attendance`, `/teacher/attendance/mark`, `/teacher/attendance/scanner` pages | TEACHER | all render (13/13 sweep) |

Not exercised, by design:

- **Attendance marking window.** Marking is only permitted 08:00–10:00 (the deployed
  server's local window); outside it the API returns 403. Exercising the positive path
  would require restarting the backend with an overridden window
  (`deploy/e2e-verify.sh --open-attendance-window`), which was out of scope for this
  read-only phase. Recorded as a limitation.
- **QR/NFC hardware.** QR generation is a POST and NFC is a POST plus physical card;
  neither was attempted here. Covered by `backend/tests/test_nfc_v2*` and the QR tests.

## H — HR

| Probe | Role | Result |
|---|---|---|
| `GET /api/v1/staff` | HR | 200 |
| `GET /api/v1/leave-types` | HR | 200 |
| `GET /api/v1/leave-requests` | HR | 200 |
| `GET /api/v1/performance-reviews` | HR | 200 |
| `GET /api/v1/payroll-runs` | HR | **403** (needs `finance.reports.view`) |
| `/hr/*` pages (13 routes) | HR | 13/13 render, no errors |

**Open question F2 (report 05):** payroll runs are visible to ADMIN, DIRECTOR, REGISTRAR,
AUDITOR and FINANCE-capable roles, but not to HR. If HR is expected to prepare payroll, the
role needs `finance.reports.view` (or a dedicated payroll permission). Left unchanged
because it is a product-policy decision, not a code defect.
