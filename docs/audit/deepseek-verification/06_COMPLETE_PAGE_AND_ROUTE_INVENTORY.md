# Complete Page and Route Inventory

Mechanically generated from the working tree on 2026-10-30. Counts are reproducible with `find`/`grep`; no file was modified to produce this inventory.

## 1. Applications discovered

| Application | Path | Stack |
|---|---|---|
| School ERP backend | `backend/` | FastAPI, SQLAlchemy, Alembic, Redis |
| School ERP frontend | `frontend/` | Next.js 16.2.9 App Router, TanStack Query, Tailwind |
| Control Center backend | `control-center/backend/` | FastAPI |
| Control Center frontend | `control-center/frontend/` | Next.js |
| License Server | `license-server/` | FastAPI |
| Mobile app (APU) | `mobile-app/` | Expo SDK 57 / React Native |
| Deployment assets | `deploy/` | Docker Compose, nginx, scripts |
| Legacy PHP/Compose school tree | `school-erp/` | PHP setup wizard + old compose (INF-3) |

## 2. School ERP frontend — 244 pages

| Route group | Pages |
|---|---|
| `(legacy)` | 37 |
| `(admin)` | 28 |
| `(public)` | 19 |
| `(super-admin)` | 19 |
| `(finance)` | 17 |
| `(corporate)` | 15 |
| `(director)` | 15 |
| `(parent)` | 13 |
| `(registrar)` | 13 |
| `(teacher)` | 13 |
| `(hr)` | 10 |
| `(inventory)` | 10 |
| `(student)` | 8 |
| `(cafeteria)` | 7 |
| `(library)` | 7 |
| `(installer)` | 5 |
| `(auditor)` | 4 |
| `(platform)` | 2 |
| `(dashboard)` | 1 |
| `(root)` | 1 |
| **Total** | **244** |


### Group `legacy` (37)

```text
(legacy)/academic/classes/page.tsx
(legacy)/academic/exams/page.tsx
(legacy)/academic/gradebook/page.tsx
(legacy)/academic/page.tsx
(legacy)/academic/promotion/page.tsx
(legacy)/academic/sections/page.tsx
(legacy)/academic/subjects/page.tsx
(legacy)/academic/timetable-editor/page.tsx
(legacy)/academic/timetable/page.tsx
(legacy)/bulk-import/page.tsx
(legacy)/cafeteria/add-product/page.tsx
(legacy)/cafeteria/page.tsx
(legacy)/calendar/page.tsx
(legacy)/communications/page.tsx
(legacy)/finance/accounts/page.tsx
(legacy)/finance/create-invoice/page.tsx
(legacy)/finance/create-journal/page.tsx
(legacy)/finance/fee-structures/page.tsx
(legacy)/finance/page.tsx
(legacy)/finance/record-payment/page.tsx
(legacy)/hr/attendance/mark/page.tsx
(legacy)/hr/contracts/new/page.tsx
(legacy)/hr/page.tsx
(legacy)/inventory/add-item/page.tsx
(legacy)/inventory/categories/page.tsx
(legacy)/inventory/page.tsx
(legacy)/inventory/stock-movement/page.tsx
(legacy)/library/add-book/page.tsx
(legacy)/library/page.tsx
(legacy)/payroll-budget/page.tsx
(legacy)/procurement/page.tsx
(legacy)/reports/page.tsx
(legacy)/settings/page.tsx
(legacy)/students/[id]/page.tsx
(legacy)/students/page.tsx
(legacy)/students/register/page.tsx
(legacy)/users/page.tsx
```


### Group `admin` (28)

```text
(admin)/admin/academic-years/page.tsx
(admin)/admin/analytics/page.tsx
(admin)/admin/announcements/page.tsx
(admin)/admin/audit/page.tsx
(admin)/admin/branches/[id]/page.tsx
(admin)/admin/branches/new/page.tsx
(admin)/admin/branches/page.tsx
(admin)/admin/classes/page.tsx
(admin)/admin/dashboard/page.tsx
(admin)/admin/device-changes/page.tsx
(admin)/admin/directors/new/page.tsx
(admin)/admin/directors/page.tsx
(admin)/admin/exports/page.tsx
(admin)/admin/page.tsx
(admin)/admin/password-recovery/page.tsx
(admin)/admin/report-cards/[cardId]/page.tsx
(admin)/admin/report-cards/page.tsx
(admin)/admin/reports/page.tsx
(admin)/admin/school/page.tsx
(admin)/admin/settings/page.tsx
(admin)/admin/setup/page.tsx
(admin)/admin/students/[studentId]/page.tsx
(admin)/admin/students/[studentId]/transcript/page.tsx
(admin)/admin/students/page.tsx
(admin)/admin/students/register/page.tsx
(admin)/admin/subjects/page.tsx
(admin)/admin/telegram/page.tsx
(admin)/admin/timetable/page.tsx
```


### Group `public` (19)

```text
(public)/about/page.tsx
(public)/activate/admin/page.tsx
(public)/activate/branch/page.tsx
(public)/activate/main/page.tsx
(public)/activate/page.tsx
(public)/activate/reset-password/page.tsx
(public)/careers/page.tsx
(public)/cookies/page.tsx
(public)/documentation/page.tsx
(public)/forgot-password/page.tsx
(public)/license/page.tsx
(public)/login/page.tsx
(public)/press/page.tsx
(public)/privacy/page.tsx
(public)/recovery/codes/page.tsx
(public)/recovery/emergency/page.tsx
(public)/reset-password/page.tsx
(public)/terms/page.tsx
(public)/unauthorized/page.tsx
```


### Group `super-admin` (19)

```text
(super-admin)/super-admin/admins/page.tsx
(super-admin)/super-admin/audit/page.tsx
(super-admin)/super-admin/backups/page.tsx
(super-admin)/super-admin/branches/new/page.tsx
(super-admin)/super-admin/branches/page.tsx
(super-admin)/super-admin/dashboard/page.tsx
(super-admin)/super-admin/device-changes/page.tsx
(super-admin)/super-admin/licenses/new/page.tsx
(super-admin)/super-admin/licenses/page.tsx
(super-admin)/super-admin/login/page.tsx
(super-admin)/super-admin/monitoring/page.tsx
(super-admin)/super-admin/page.tsx
(super-admin)/super-admin/reports/page.tsx
(super-admin)/super-admin/revenue/page.tsx
(super-admin)/super-admin/schools/new/page.tsx
(super-admin)/super-admin/schools/page.tsx
(super-admin)/super-admin/settings/page.tsx
(super-admin)/super-admin/support/page.tsx
(super-admin)/super-admin/users/page.tsx
```


### Group `finance` (17)

```text
(finance)/finance/ap-aging/page.tsx
(finance)/finance/approvals/page.tsx
(finance)/finance/ar-aging/page.tsx
(finance)/finance/billing/page.tsx
(finance)/finance/budgets/page.tsx
(finance)/finance/dashboard/page.tsx
(finance)/finance/expenses/page.tsx
(finance)/finance/fee-collection/page.tsx
(finance)/finance/invoices/new/page.tsx
(finance)/finance/invoices/page.tsx
(finance)/finance/journal/page.tsx
(finance)/finance/ledger/page.tsx
(finance)/finance/payments/page.tsx
(finance)/finance/payroll/page.tsx
(finance)/finance/reports/page.tsx
(finance)/finance/trial-balance/page.tsx
(finance)/finance/wallets/page.tsx
```


### Group `corporate` (15)

```text
(corporate)/corporate/bulk-assign/page.tsx
(corporate)/corporate/card-design/page.tsx
(corporate)/corporate/card-printing/page.tsx
(corporate)/corporate/dashboard/page.tsx
(corporate)/corporate/departments/new/page.tsx
(corporate)/corporate/departments/page.tsx
(corporate)/corporate/employees/[id]/page.tsx
(corporate)/corporate/employees/new/page.tsx
(corporate)/corporate/employees/page.tsx
(corporate)/corporate/nfc-scan/page.tsx
(corporate)/corporate/qr-scan/page.tsx
(corporate)/corporate/reports/page.tsx
(corporate)/corporate/scan-logs/page.tsx
(corporate)/corporate/scan-monitor/page.tsx
(corporate)/corporate/setup/page.tsx
```


### Group `director` (15)

```text
(director)/director/audit/page.tsx
(director)/director/cafeteria/page.tsx
(director)/director/dashboard/page.tsx
(director)/director/finance/page.tsx
(director)/director/hr/page.tsx
(director)/director/inventory/page.tsx
(director)/director/library/page.tsx
(director)/director/page.tsx
(director)/director/registrars/new/page.tsx
(director)/director/registrars/page.tsx
(director)/director/reports/page.tsx
(director)/director/staff/new/page.tsx
(director)/director/staff/page.tsx
(director)/director/teachers/new/page.tsx
(director)/director/teachers/page.tsx
```


### Group `parent` (13)

```text
(parent)/parent/attendance/page.tsx
(parent)/parent/children/page.tsx
(parent)/parent/dashboard/page.tsx
(parent)/parent/messages/page.tsx
(parent)/parent/notifications/page.tsx
(parent)/parent/page.tsx
(parent)/parent/profile/page.tsx
(parent)/parent/results/page.tsx
(parent)/parent/wallet/page.tsx
parent/payment/failed/page.tsx
parent/payment/success/page.tsx
parent/payments/page.tsx
parent/receipts/page.tsx
```


### Group `registrar` (13)

```text
(registrar)/registrar/dashboard/page.tsx
(registrar)/registrar/documents/page.tsx
(registrar)/registrar/nfc/page.tsx
(registrar)/registrar/page.tsx
(registrar)/registrar/parents/page.tsx
(registrar)/registrar/promotions/page.tsx
(registrar)/registrar/qr/page.tsx
(registrar)/registrar/students/[id]/edit/page.tsx
(registrar)/registrar/students/[id]/page.tsx
(registrar)/registrar/students/import/page.tsx
(registrar)/registrar/students/new/page.tsx
(registrar)/registrar/students/page.tsx
(registrar)/registrar/transfers/page.tsx
```


### Group `teacher` (13)

```text
(teacher)/teacher/attendance/mark/page.tsx
(teacher)/teacher/attendance/page.tsx
(teacher)/teacher/attendance/scanner/page.tsx
(teacher)/teacher/dashboard/page.tsx
(teacher)/teacher/grades/enter/page.tsx
(teacher)/teacher/grades/page.tsx
(teacher)/teacher/marksheet/page.tsx
(teacher)/teacher/messages/page.tsx
(teacher)/teacher/page.tsx
(teacher)/teacher/profile/page.tsx
(teacher)/teacher/results/page.tsx
(teacher)/teacher/students/page.tsx
(teacher)/teacher/timetable/page.tsx
```


### Group `hr` (10)

```text
(hr)/hr/attendance/page.tsx
(hr)/hr/contracts/page.tsx
(hr)/hr/dashboard/page.tsx
(hr)/hr/employees/page.tsx
(hr)/hr/leave-requests/new/page.tsx
(hr)/hr/leave-requests/page.tsx
(hr)/hr/payroll/page.tsx
(hr)/hr/performance/page.tsx
(hr)/hr/recruitment/page.tsx
(hr)/hr/reports/page.tsx
```


### Group `inventory` (10)

```text
(inventory)/inventory/assets/page.tsx
(inventory)/inventory/dashboard/page.tsx
(inventory)/inventory/items/page.tsx
(inventory)/inventory/procurement/page.tsx
(inventory)/inventory/purchases/[poId]/grn/[grnId]/page.tsx
(inventory)/inventory/purchases/page.tsx
(inventory)/inventory/reports/page.tsx
(inventory)/inventory/suppliers/[supplierId]/statement/page.tsx
(inventory)/inventory/suppliers/page.tsx
(inventory)/inventory/transfers/page.tsx
```


### Group `student` (8)

```text
(student)/student/assignments/page.tsx
(student)/student/attendance/page.tsx
(student)/student/dashboard/page.tsx
(student)/student/page.tsx
(student)/student/profile/page.tsx
(student)/student/results/page.tsx
(student)/student/timetable/page.tsx
(student)/student/wallet/page.tsx
```


### Group `cafeteria` (7)

```text
(cafeteria)/cafeteria/dashboard/page.tsx
(cafeteria)/cafeteria/orders/page.tsx
(cafeteria)/cafeteria/pos/page.tsx
(cafeteria)/cafeteria/products/page.tsx
(cafeteria)/cafeteria/reports/page.tsx
(cafeteria)/cafeteria/sales/page.tsx
(cafeteria)/cafeteria/wallet/page.tsx
```


### Group `library` (7)

```text
(library)/library/books/page.tsx
(library)/library/borrow/page.tsx
(library)/library/dashboard/page.tsx
(library)/library/fines/page.tsx
(library)/library/members/page.tsx
(library)/library/reports/page.tsx
(library)/library/returns/page.tsx
```


### Group `installer` (5)

```text
(installer)/installer/branch/page.tsx
(installer)/installer/main/page.tsx
(installer)/installer/page.tsx
(installer)/installer/school/page.tsx
(installer)/installer/super-admin/page.tsx
```


### Group `auditor` (4)

```text
(auditor)/audit/dashboard/page.tsx
(auditor)/audit/logs/page.tsx
(auditor)/audit/reports/page.tsx
(auditor)/audit/security/page.tsx
```


### Group `platform` (2)

```text
platform/admin/page.tsx
platform/services/page.tsx
```


### Group `dashboard` (1)

```text
dashboard/page.tsx
```


### Group `root` (1)

```text
page.tsx
```


## 3. School ERP backend — endpoints by router file

**424 decorated HTTP routes across 55 router modules** (57 files in `app/api/v1/endpoints/`; the rest are helpers or included elsewhere). The constructed app exposes **426 route objects: 293 static + 133 parameterized**, plus the WebSocket route. Route-resolution scan: **0 shadowed static routes.**

| Router file | Routes |
|---|---|
| `finance.py` | 47 |
| `academic.py` | 43 |
| `nfc_v2.py` | 18 |
| `auth.py` | 16 |
| `students.py` | 16 |
| `procurement.py` | 15 |
| `inventory.py` | 14 |
| `hr.py` | 13 |
| `licenses.py` | 13 |
| `teachers.py` | 13 |
| `communication.py` | 11 |
| `parent_payments.py` | 11 |
| `activate.py` | 10 |
| `library.py` | 10 |
| `password_recovery.py` | 10 |
| `corporate.py` | 9 |
| `parents.py` | 9 |
| `platform_commission.py` | 8 |
| `cafeteria.py` | 7 |
| `installer.py` | 7 |
| `setup.py` | 7 |
| `dashboard.py` | 6 |
| `roles.py` | 6 |
| `sync.py` | 6 |
| `webauthn.py` | 6 |
| `branches.py` | 5 |
| `nfc.py` | 5 |
| `parent_portal.py` | 5 |
| `schools.py` | 5 |
| `staff.py` | 5 |
| `support_tickets.py` | 5 |
| `users.py` | 5 |
| `announcements.py` | 4 |
| `attendance.py` | 4 |
| `backup.py` | 4 |
| `events.py` | 4 |
| `health.py` | 4 |
| `qr.py` | 4 |
| `telegram.py` | 4 |
| `archive.py` | 3 |
| `license_authority.py` | 3 |
| `report_cards.py` | 3 |
| `student_portal.py` | 3 |
| `card_design.py` | 2 |
| `conflicts.py` | 2 |
| `currencies.py` | 2 |
| `iga.py` | 2 |
| `sequences.py` | 2 |
| `settings.py` | 2 |
| `audit_logs.py` | 1 |
| `features.py` | 1 |
| `metrics.py` | 1 |
| `reports.py` | 1 |
| `scanner.py` | 1 |
| `setup_wizard.py` | 1 |


## 4. Control Center — 8 pages, 38 backend routes

```text
customers/[id]/page.tsx
customers/page.tsx
licenses/[id]/page.tsx
licenses/page.tsx
monitoring/page.tsx
page.tsx
settings/page.tsx
updates/page.tsx
```


## 5. License Server — 22 HTTP routes

| Method | Path | Module |
|---|---|---|
| GET | `/audit` | `admin.py` |
| GET | `/dashboard` | `admin.py` |
| GET | `/schools` | `admin.py` |
| POST | `/login` | `auth.py` |
| POST | `/school/login` | `auth.py` |
| POST | `/activate` | `licenses.py` |
| POST | `/generate` | `licenses.py` |
| GET | `/ping` | `licenses.py` |
| POST | `/renew` | `licenses.py` |
| POST | `/revoke` | `licenses.py` |
| POST | `/school-verify` | `licenses.py` |
| GET | `/school/{school_id}` | `licenses.py` |
| POST | `/suspend` | `licenses.py` |
| POST | `/verify` | `licenses.py` |
| GET | `/` | `main.py` |
| POST | `/api/v1/heartbeat` | `main.py` |
| GET | `/api/v1/license/ping` | `main.py` |
| GET | `/dashboard` | `monitoring.py` |
| POST | `/report` | `monitoring.py` |
| GET | `/school/{school_id}` | `monitoring.py` |
| POST | `/register` | `schools.py` |
| GET | `/{school_id}` | `schools.py` |


## 6. Mobile app — 24 screens

```text
AnnouncementsScreen.test.tsx
AnnouncementsScreen.tsx
HomeScreen.tsx
LoginScreen.tsx
MFAScreen.test.tsx
MFAScreen.tsx
NotificationsScreen.test.tsx
NotificationsScreen.tsx
ParentPortal.test.tsx
ParentPortal.tsx
QrScanScreen.test.tsx
QrScanScreen.tsx
SchoolSelectScreen.tsx
SecurityScreen.test.tsx
SecurityScreen.tsx
StaffDashboardScreen.tsx
StaffLoginScreen.test.tsx
StaffLoginScreen.tsx
StudentPortal.test.tsx
StudentPortal.tsx
TeacherPortal.test.tsx
TeacherPortal.tsx
UpdateRequiredScreen.test.tsx
UpdateRequiredScreen.tsx
```


## 7. Database

| Item | Count |
|---|---|
| Model modules | 88 |
| `__tablename__` declarations (tables) | 121 |
| Alembic revisions | 50 |
| Heads | 1 (`g7h8i9j0k1l2`) |
| No-op downgrades | 3 |
| RLS policies | 0 |


## 8. Access model per page group

| Group | Access rule (source) |
|---|---|
| `(public)` | unauthenticated: login, activate, forgot/reset |
| `(admin)` | ADMIN + middleware token roles |
| `(super-admin)` | SUPER_ADMIN; blocked in school `APP_MODE` |
| `(director)` | DIRECTOR (+ADMIN) |
| `(finance)` | FINANCE (+ADMIN) |
| `(registrar)` | REGISTRAR (+ADMIN) |
| `(teacher)` | TEACHER (+ADMIN) |
| `(student)` | STUDENT (+ADMIN) |
| `(parent)` | PARENT (+ADMIN) |
| `(hr)`, `(inventory)`, `(library)`, `(cafeteria)` | respective staff roles |
| `(corporate)` | ZENOVA_CORPORATE_ADMIN / SUPER_ADMIN |
| `(auditor)` | AUDITOR (+ADMIN) |
| `(platform)` | SUPER_ADMIN / platform finance |
| `(legacy)` | gated; `RouteReachability.test.ts` allowlists prefixes |
