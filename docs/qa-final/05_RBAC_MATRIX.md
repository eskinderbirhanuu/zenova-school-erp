# Phase 5 — Role/permission matrix (live API)

Every role account below was created by `scripts/seed-e2e-users.py` in the demo tenant
`E2E-ACAD` (11 roles). Each cell is the HTTP status of one authenticated GET.
`-` means the login itself failed (none did).

| role | overview | students | staff | invoices | payments | books | products | items | leave-req | payroll | audit-logs | notif | parent-portal | student-portal | teachers/me |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| ADMIN | 200 | 200 | 200 | 200 | 200 | 200 | 200 | 200 | 200 | 200 | 200 | 200 | 400 | 404 | 404 |
| TEACHER | 200 | 200 | 200 | 403 | 403 | 403 | 403 | 403 | 403 | 403 | 403 | 200 | 400 | 404 | 200 |
| STUDENT | 200 | 403 | *200→403* | 403 | 403 | 403 | 403 | 403 | 403 | 403 | 403 | 200 | 400 | 200 | 404 |
| PARENT | 200 | 403 | *200→403* | 403 | 403 | 403 | 403 | 403 | 403 | 403 | 403 | 200 | 200 | 404 | 404 |
| DIRECTOR | 200 | 200 | 200 | 200 | 200 | 403 | 403 | 200 | 200 | 200 | 200 | 200 | 400 | 404 | 404 |
| REGISTRAR | 200 | 200 | 200 | 200 | 200 | 403 | 403 | 403 | 403 | 200 | 200 | 200 | 400 | 404 | 404 |
| LIBRARY | 200 | 200 | 200 | 403 | 403 | 200 | 403 | 403 | 403 | 403 | 403 | 200 | 400 | 404 | 404 |
| HR | 200 | 200 | 200 | 403 | 403 | 403 | 403 | 403 | 200 | 403 | 403 | 200 | 400 | 404 | 404 |
| CAFETERIA | 200 | 200 | 200 | 403 | 403 | 403 | 200 | 403 | 403 | 403 | 403 | 200 | 400 | 404 | 404 |
| INVENTORY | 200 | 200 | 200 | 403 | 403 | 403 | 403 | 200 | 403 | 403 | 403 | 200 | 400 | 404 | 404 |
| AUDITOR | 200 | 200 | 200 | 200 | 200 | 403 | 403 | 403 | 403 | 200 | 200 | 200 | 400 | 404 | 404 |

`400` on `/parent-portal/dashboard` for every non-parent is the endpoint's "no parent
profile linked to this user" guard; `404` on `/student-portal/dashboard` and
`/teachers/me/*` is the same idea for student/teacher profiles.

## B12 — staff directory had no authorization (P1, fixed)

- `GET /api/v1/staff` and `GET /api/v1/staff/{id}` depended only on `get_current_user`,
  so STUDENT and PARENT sessions received **200** (column shows `200→403`).
  The list was empty only because this demo school has **0 staff profiles**; with any
  staff account present, every student/parent could have read names, emails and phones.
- **Fix:** both endpoints now use the existing `require_staff_viewer()` guard — the same
  dependency that keeps PARENT/STUDENT out of the school-wide student roster.
- **Regression test:** `backend/tests/test_staff_directory_rbac.py` — 10 tests
  (STUDENT/PARENT 403 on list and detail, five staff roles 200, plus a drift guard that the
  endpoints keep using the shared guard). 10/10 pass.
- **Live verification after redeploy:** student `/staff` → **403**, admin `/staff` → 200,
  admin `/staff/<missing>` → 404.

## Findings that need a product decision (not changed)

**F1 — REGISTRAR holds `AUDIT_VIEW`, which unlocks finance reads.** In
`backend/app/core/permissions.py` the REGISTRAR role includes `AUDIT_VIEW`, and
`VIEW_FINANCE` is `require_permission(FINANCE_ENTRY, FINANCE_REPORTS, AUDIT_VIEW)`
(any-of). The matrix shows the consequence: REGISTRAR reads `/audit-logs`,
`/invoices`, `/payments` and `/payroll-runs` (200), while HR — the role that owns staff
and payroll — gets 403 on payroll. Auditor access is intended (read-only oversight);
registrar access to school-wide audit/finance was not documented anywhere I could find.
Changing a core permission mapping is a policy change, so this is flagged rather than
edited. Suggested fix: drop `AUDIT_VIEW` from REGISTRAR and grant payroll visibility to
HR explicitly, if the school wants HR to see payroll runs.

**F2 — HR cannot read payroll runs** (`/payroll-runs` 403, needs FINANCE_*). Same policy
question: today only finance-capable roles (and auditors) can list payroll. If HR is meant
to prepare payroll, it needs `finance.reports.view` or an HR-specific payroll permission.

## Ownership scoping (single-tenant limitation)

- PARENT: `/students` 403, `/parent-payments/invoices` returns only the parent's own
  students' rows (the two linked students DSTU0001/DSTU0002; the two unlinked privacy
  probes DSTU0003/DSTU0004 never appear).
- STUDENT: `/students` 403, `/student-portal/dashboard` 200 for its own record.
- Cross-school IDOR could not be tested: this deployment has exactly **one** school, so
  there is no second tenant to attempt. Recorded as a limitation in report 11.
