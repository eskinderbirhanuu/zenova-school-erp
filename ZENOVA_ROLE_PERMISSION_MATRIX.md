# ZENOVA — Role Permission Matrix

Derived from `backend/app/core/permissions.py` (the authoritative source: DB-backed
`role_permissions` table with Redis caching, falling back to the `ROLE_PERMISSIONS`
dict), cross-checked against every endpoint's guard (274 routes scanned), and verified
live via the 14-role API matrix.

## Enforcement mechanics (backend)

- **`require_permission(*perms)`** — any-of semantics; usable as `Depends` param or router-level `dependencies=` constant.
- **`require_staff_viewer()`** — roster gate; PARENT/STUDENT excluded by design (they must use `/parent-portal` / `/student-portal`).
- **`require_role(*roles)`** — role-name gate (rarely used).
- **`AuthContext`/`get_auth_context`** — consolidated user+permissions context (inventory, HR, communication).
- **Ownership scoping** — PARENT/STUDENT see only their own children/self on sensitive reads (attendance, exam results, marksheet, report cards, documents).
- **`require_licensed_feature("qr"|"nfc"|...)`** — license-gated features.
- **CSRF middleware** — all non-GET `/api/*` require `X-CSRF-Token` header matching the `csrf_token` cookie.
- **View-only mode** — `is_view_only` users (outside trusted networks) get read-only permissions automatically.
- **Tenant isolation** — every service query filters `school_id == current_user.school_id`.

## Permission constants (Permission class)

| Constant | Meaning |
|---|---|
| `students.create / edit / delete / view` | Student lifecycle |
| `parents.create / edit` | Parent management |
| `teachers.create`, `staff.create` | Staff management |
| `finance.journal.create`, `finance.reports.view` | Finance entry / read |
| `hr.manage` | Human resources |
| `inventory.manage` | Inventory & assets |
| `library.manage` | Library operations |
| `cafeteria.pos` | Cafeteria point of sale |
| `attendance.mark` | Mark/correct attendance |
| `grades.enter` | Enter exam results |
| `audit.view` | Audit logs |
| `settings.manage` | School settings |
| `licenses.*` | License/device-change management (super admin) |
| `schools.manage` | School management (super admin) |
| `card.print / assign / reprint` | Card printing (ZENOVA corporate) |
| `corporate.*` | ZENOVA corporate module |

## Matrix — Feature × Role (verified against backend guards)

Legend: **CRUD** = create/read/update/delete · **R** = read (scoped) · **Own** = own records only · **—** = no access

| Feature / Endpoint group | SUPER_ADMIN | ADMIN | DIRECTOR | REGISTRAR | FINANCE | TEACHER | HR | INVENTORY | LIBRARY | CAFETERIA | AUDITOR | PARENT | STUDENT |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Students roster `/students` (list/get/search) | CRUD | CRUD | CRUD | CRUD | R¹ | R¹ | — | — | — | R¹ | — | —² | —² |
| Student create/edit | ✓ | ✓ | ✓ | ✓ | — | — | — | — | — | — | — | — | — |
| Student archive/transfer/promote | ✓ | ✓ | ✓ | ✓ | — | — | — | — | — | — | — | — | — |
| Student documents list `/students/{id}/documents` | ✓ | ✓ | ✓ | ✓ | — | R | — | — | — | — | — | Own | Own |
| Student documents upload/delete | ✓ | ✓ | ✓ | ✓ | — | — | — | — | — | — | — | — | — |
| Student QR generate | ✓ | ✓ | — | — | — | — | — | — | — | — | — | — | — |
| Parents `/parents` | CRUD | CRUD | CRUD | CRUD | — | — | — | — | — | — | — | — | — |
| Teachers `/teachers` create/assign | ✓ | ✓ | ✓ | — | — | — | — | — | — | — | — | — | — |
| Teachers read | ✓ | ✓ | ✓ | ✓ | — | R³ | R³ | — | — | — | — | — | — |
| Staff `/staff` | ✓ | ✓ | ✓ | — | — | — | — | — | — | — | — | — | — |
| Academic years/classes/sections/subjects read | ✓ | R | R | R | R | R | R | R | R | R | R | — | — |
| Academic years/classes/sections/subjects write | ✓ | ✓⁴ | ✓⁴ | — | — | — | — | — | — | — | — | — | — |
| Exams write / results write | ✓ | ✓ | ✓ | — | — | — | — | — | — | — | — | — | — |
| Exam results read `/exam-results` | ✓ | R | R | R | R | R | R | R | R | R | R | Own⁵ | Own⁵ |
| Marksheet `/exam-results/marksheet` | ✓ | R | R | R | R | R | R | R | R | R | R | Own⁵ | Own⁵ |
| Report cards `/report-cards` | ✓ | R | R | R | R | R | R | R | R | R | R | Own | Own |
| Timetable read/write | ✓ | R/W⁴ | R/W⁴ | R | R | R | R | R | R | R | R | — | — |
| Attendance mark `/attendance/bulk`, scan | ✓ | ✓ | — | — | — | ✓ | ✓ | — | — | — | — | — | — |
| Attendance read `/attendance` (school-wide) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | Own⁵ | Own⁵ |
| Attendance export | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | Own⁵ | Own⁵ |
| Finance entries (payments, invoices, journal, budgets, payroll) | ✓ | ✓ | — | — | CRUD | — | — | — | — | — | — | — | — |
| Finance read (ledger, reports, wallets) | ✓ | ✓ | R | — | ✓ | — | — | — | — | — | R⁶ | — | — |
| Wallets list `/wallets` (read) | ✓ | ✓ | — | — | ✓ | — | — | — | — | ✓ | — | — | — |
| Wallet transactions write | ✓ | ✓ | — | — | ✓ | — | — | — | — | — | — | — | — |
| HR employees/contracts/leave/performance | ✓ | ✓ | — | — | — | — | CRUD | — | — | — | — | — | — |
| Payroll runs | ✓ | ✓ | — | — | ✓ | — | — | — | — | — | — | — | — |
| Inventory items/assets/suppliers/movements | ✓ | ✓ | — | — | R | — | — | CRUD | — | — | — | — | — |
| Library books/members/borrowings/fines | ✓ | ✓ | — | — | — | — | — | — | CRUD | — | — | — | — |
| Cafeteria products/orders | ✓ | ✓ | — | — | — | — | — | — | — | CRUD | — | — | — |
| Users & roles `/users`, `/roles` | ✓ | R/W | R | R/W⁷ | — | — | — | — | — | — | — | — | — |
| Announcements write | ✓ | ✓⁸ | — | — | — | — | — | — | — | — | — | — | — |
| Announcements read | ✓ | R | R | R | R | R | R | R | R | R | R | R | R |
| Audit logs `/audit-logs` | ✓ | R | R | R | — | — | — | — | — | — | R | — | — |
| School settings `/settings`, `/schools/me` | ✓ | ✓ | — | — | — | — | — | — | — | — | — | — | — |
| Reports module `/reports/{module}` | ✓ | R | R | R | R | R | R | R | R | R | R | — | — |
| Parent portal `/parent-portal/*` | — | — | — | — | — | — | — | — | — | — | — | ✓ (own) | — |
| Student portal `/student-portal/*` | — | — | — | — | — | — | — | — | — | — | — | — | ✓ (own) |
| QR scan attendance `/scanner/attendance` | ✓ | ✓ | — | — | — | ✓ | ✓ | — | — | — | — | — | — |
| NFC assign/manage `/nfc*` | ✓ | ✓ | — | ✓ | — | — | — | — | — | — | — | — | — |
| Super-admin module `/super-admin/*` backend (`licenses`, `schools`, `backup`, `platform`) | ✓ | — | — | — | — | — | — | — | — | — | — | — | — |

¹ FINANCE has roster read for invoicing/payment pickers only (STAFF_STUDENT_VIEWER_ROLES). INVENTORY/LIBRARY/CAFETERIA/AUDITOR have scoped roster access for their pickers; writes denied.
² PARENT/STUDENT get 403 on roster; use portal APIs (verified live).
³ TEACHER sees teachers/me/* profile endpoints and roster-scoped views only.
⁴ ADMIN/DIRECTOR academic writes ride `students.create` / `teachers.create` (DIRECTOR_CREATE / DIRECTOR_ONLY constants in academic.py).
⁵ Own-scoping added this session (was a verified leak before the fix — see report §2).
⁶ AUDITOR's FINANCE read rides `audit.view` in VIEW_FINANCE (any-of list).
⁷ REGISTRAR user management limited to creating staff accounts for its own school.
⁸ `settings.manage` required.

## Roles with no standalone demo account

`ZENOVA_CARD_OFFICER`, `ZENOVA_CORPORATE_ADMIN`, `ZENOVA_SUPPORT` — full corporate/card
permissions as listed above; UI under `/corporate/*`. Not part of the school demo tenant.

## Notes

- The matrix reflects **backend enforcement** (the source of truth). The frontend sidebar
  (`ROLE_NAV_MAP`) mirrors it per role; pages the user cannot use either 403 on the API
  (graceful state) or are simply not linked.
- DB-backed overrides: if a `role_permissions` row exists for a role, it **replaces** the
  dict defaults for that role (Redis-cached 5 min; `invalidate_role_permissions_cache` on change).
