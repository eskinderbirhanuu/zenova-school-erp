# ZENOVA — Complete Page Functional Map

Route discovery: all `page.tsx` files under `frontend/src/app` (~200 routes) + per-role
sidebars in `frontend/src/config/navigation.ts` (13 role navs) + service layer
(`frontend/src/services/api.ts`) + backend routers (`backend/app/api/v1/endpoints/`, 50+ modules).

Format: PAGE · ROLE · PURPOSE · DATA/API · ACTIONS · PERMISSION · STATUS (as verified this session-series).

Status legend: ✅ VERIFIED (live UI and/or API+DB this session) · 🔧 FIXED THIS SESSION ·
✅ VERIFIED (prior session, unchanged) · ⚠️ PARTIAL · 🚫 BLOCKED (hardware/external) · ◻️ NOT IN SIDEBAR

## Core / shared

| Page | Role | Purpose | Data / API | Actions | Status |
|---|---|---|---|---|---|
| `/login` | all | Auth (email or employee-ID, MFA bootstrap, passkeys) | `/auth/login`, `/auth/mfa/*`, webauthn | sign-in, MFA setup/verify, passkey | ✅ VERIFIED — 14 accounts + full MFA cycle; hydration race documented (retry) |
| `/unauthorized` | all | 403 landing | — | back to dashboard | ✅ |
| `/parent/payment/success|failed` | PARENT | Chapa return pages | `/parent-payments` | — | ⚠️ gateway BLOCKED BY EXTERNAL SERVICE (no live Chapa) |
| `/super-admin/*` (17 pages) | SUPER_ADMIN | Licensing, schools, staff, monitoring, revenue, backups, audit | licenses/schools/platform/backup APIs | full platform control | ✅ VERIFIED (prior sessions: licenses, device-changes, audit) |

## ADMIN (`roleadmin@`)

| Page | Purpose | Data/API | Actions | Status |
|---|---|---|---|---|
| `/admin/dashboard` | School overview | `/dashboard/overview` (real counts) | view | ✅ VERIFIED |
| `/admin/students`, `/admin/students/[studentId]`, `/register` | Student lifecycle | `/students` CRUD, docs, QR | create/edit/archive/QR/ID | ✅ VERIFIED (prior) + 🔧 docs ownership gate added |
| `/admin/academic-years`, `/classes`, `/subjects`, `/timetable` | Academic structure | `/academic-*` | CRUD (writes gated `students.create`/`teachers.create`) | ✅ VERIFIED (prior) |
| `/academic/exams` (legacy) | Exam schedule + results | `/exams`, `/exam-types`, `/exam-results` | create exam, filter results | 🔧 FIXED (§10.34): was unreachable (no route-gate entry, no nav); create sent `date` not `exam_date`; Type/Subject printed UUIDs — now enriched display names + real dropdowns; reachable by ADMIN/DIRECTOR |
| `/admin/report-cards`, `/[cardId]` | Report card generate/view | `/report-cards` | generate, view PDF | ✅ (ownership gate present) |
| `/admin/branches`, `/directors`, `/school`, `/settings` | Org config | branches/staff/schools/settings | CRUD | ✅ VERIFIED (prior) |
| `/admin/announcements` | Notices | `/announcements` | create/publish/delete (`settings.manage`), read all | ✅ VERIFIED (prior) |
| `/admin/telegram` | Bot config | `/telegram` | configure | ⚠️ BLOCKED BY EXTERNAL SERVICE (no bot network) |
| `/admin/reports`, `/analytics`, `/exports`, `/audit`, `/device-changes` | Monitoring | `/reports/*`, `/audit-logs`, excel export | filter/export | ✅ VERIFIED (prior) |

## DIRECTOR (`roledirector@`)

| Page | Purpose | Data/API | Actions | Status |
|---|---|---|---|---|
| `/director/dashboard` | Oversight KPIs | `/dashboard/overview` real counts; Birr-formatted | view | ✅ VERIFIED (toNumber fix) |
| `/director/finance` | Financial oversight | finance reads (`FINANCE_REPORTS`) | view + export | ✅ VERIFIED (prior: `$`→formatCurrency, UUID→payment_number) |
| `/director/cafeteria` | Cafeteria KPIs | `/cafeteria/*` + `useCafeteriaTotals` | view | 🔧 FIXED — real totals (X-Total-Count), ETB |
| `/director/inventory` / `/library` / `/hr` | Module oversight | module reads | view | ✅ VERIFIED (this session for inventory; library dashboard fixed) |
| `/director/teachers`, `/teachers/new` | Teacher mgmt | `/teachers` CRUD (`teachers.create`) | create/assign | ✅ VERIFIED (prior: school_id fix, TCH-2026-00001) |
| `/director/staff`, `/registrars` (+ `/new`) | Staff mgmt | `/staff`, `/users` | create | ✅ VERIFIED (prior) |
| `/director/reports`, `/audit` | Reports/audit | `/reports/*`, `/audit-logs` | view | ✅ VERIFIED (prior) |

## REGISTRAR (`roleregistrar@`)

| Page | Purpose | Data/API | Actions | Status |
|---|---|---|---|---|
| `/registrar/dashboard` | Registration hub | counts + recent students | view | ✅ VERIFIED (prior) |
| `/registrar/students`, `/students/[id]`, `/[id]/edit` | Student records | `/students` CRUD | view/edit/search/filter | ✅ VERIFIED (prior: edit page created) |
| `/registrar/students/new` | Register student | `/students` POST | create + link parent | ✅ VERIFIED (prior) |
| `/registrar/students/import` | **Excel/CSV bulk import** | `/students/import-excel` | upload→preview→validate→commit | ✅ VERIFIED (prior, real import incl. error report); re-run safe |
| `/registrar/parents` | Parent records | `/parents` (PARENT_CREATE) | create/link/unlink | ✅ VERIFIED (prior: endpoint-500 fixed) |
| `/registrar/promotions`, `/transfers` | Movement | `/students/promote`, `/transfer` | promote/transfer | ✅ VERIFIED (prior) |
| `/registrar/qr`, `/nfc` | Identity | `/qr/*`, `/nfc*` | generate/print | ✅ QR VERIFIED · NFC 🚫 BLOCKED BY HARDWARE |
| `/registrar/documents` | Document uploads | `/students/{id}/documents` | upload (type allow-list now) | 🔧 FIXED — ownership gate + content-type allow-list |

## TEACHER (`roleteacher@`)

| Page | Purpose | Data/API | Actions | Status |
|---|---|---|---|---|
| `/teacher/dashboard` | Today's classes, pending | own timetable + `/exam-results` ungraded grouping | view | 🔧 FIXED (§10.32): fabricated mock workload/`Math.random` counts + fake trend badges + hardcoded Mon–Fri chart replaced with real data (own-schedule KPI, exam-grouped ungraded list, honest "all caught up"); bare `/sections`+`/timetable` 422s eliminated |
| `/teacher/timetable` | My timetable | `/timetable/by-teacher` (subject_name enriched §10.32) | view | 🔧 FIXED (§10.32): unprofiled teacher got 404 → now honest empty list; demo teacher seeded w/ profile + 5 entries |
| `/teacher/students` | Authorized students | `/students` (staff viewer) | search/filter/profile | ✅ VERIFIED (prior) |
| `/teacher/attendance`, `/attendance/mark` | Mark attendance | `/attendance/bulk` (`attendance.mark`, window 08:00–10:00 ET, idempotency key) | mark/save/correct | ✅ VERIFIED (prior + window guard verified) |
| `/teacher/results` | Exam results | `/exam-results` + exam selector (server-side `exam_id` filter, §10.32) | view/filter | 🔧 FIXED (§10.32): was 422; live-verified all-rows + per-exam filter with real data |
| `/teacher/grades`, `/grades/enter`, `/marksheet` | Marks/grades | `/exams`, `/exam-results*` (`grades.enter`) | enter/bulk/import/export | 🔧 FIXED (§10.32, grades page): was 422; live-verified with names + dates + 🔧 marksheet own-scoped for parent/student |
| `/teacher/messages`, `/profile` | Communication/profile | `/messages`, `/teachers/me/*` | send, update | ✅ |

## FINANCE (`rolefinance@`, MFA-protected)

| Page | Purpose | Data/API | Actions | Status |
|---|---|---|---|---|
| `/finance/dashboard` | Financial position | finance reads | view | ✅ VERIFIED (prior) |
| `/finance/billing`, `/invoices`, `/invoices/new`, `/create-invoice` | Invoicing | `/invoices` CRUD | create/send/track | ✅ VERIFIED (prior) |
| `/finance/payments`, `/record-payment` | **Payments** | `/payments` POST (idempotency, journal, audit) | record payment | ✅ VERIFIED — Journey B live this session (PAY-2026-00003, no duplicate on replay, invoice 3500→4500.50, JE-2026-00003) |
| `/finance/wallets` | Student wallets | `/wallets` read + `/wallet/{id}/transactions` write | top-up/withdraw | 🔧 FIXED — ETB + envelope unwrap |
| `/finance/ledger`, `/journal`, `/create-journal` | Accounting | journal/accounts APIs | post entries | ✅ VERIFIED (prior) |
| `/finance/expenses`, `/payroll`, `/budgets`, `/reports` | Cost control | expenses/payroll/budget/reports APIs | manage | ✅ VERIFIED (prior) |

## STUDENT (`rolestudent@`)

| Page | Purpose | Data/API | Actions | Status |
|---|---|---|---|---|
| `/student/dashboard` | Own overview | `/student-portal/dashboard` (own only) | view | ✅ VERIFIED (§10.31 live walk) |
| `/student/attendance` | Own attendance | portal API | view | ✅ VERIFIED (§10.31 live walk) + 🔧 `/attendance` own-scoped |
| `/student/results` | Own grades | `/exam-results` (no `exam_id` since §10.31, self-scoped) | view | 🔧 FIXED (§10.31 — was a guaranteed 422; rows name-enriched, live-verified) |
| `/student/assignments`, `/timetable` | Academics | portal + academic reads (own-scoped) | view | ✅ VERIFIED (§10.31 live walk) |
| `/student/wallet` | Own wallet | `/wallet/{own}` | view | 🔧 FIXED (§10.31: `$` → `Br`) |
| `/student/profile` | Own profile | portal dashboard | view | ✅ VERIFIED (§10.31 live walk) |

## PARENT (`roleparent@`)

| Page | Purpose | Data/API | Actions | Status |
|---|---|---|---|---|
| `/parent/dashboard` | Multi-child overview | `/parent-portal/dashboard` (2 linked children) | select child, view | ✅ VERIFIED live (§10.31 re-walk; scoped: Test Amde Kid + Abebe Kebede only) |
| `/parent/children` | Children list | portal API | view | ✅ VERIFIED (§10.31 re-walk) |
| `/parent/attendance` | Children attendance | portal API | view | ✅ VERIFIED (§10.31 re-walk) |
| `/parent/results` | Children grades | `/exam-results` (no `exam_id` since §10.31, child-scoped) | view | 🔧 FIXED (§10.31 — was a guaranteed 422; live-verified with real rows for both children) |
| `/parent/wallet` | Wallet transactions | `/wallet/{own}` | view | ✅ VERIFIED (§10.31; currency `$` → `Br`) |
| `/parent/payments` | Payment center | `/parent-payments/*`, `/config/features` | top-up (Chapa), view | 🔧 FIXED (§10.31: amount no longer silently falls back to full balance; child "View Details" no longer dead-404s; receipt download is a real PDF blob). Gateway itself 🚫 BLOCKED BY EXTERNAL SERVICE |
| `/parent/receipts` | Receipts | `/parent-payments/receipts` | download PDF | 🔧 FIXED (§10.31: download handler read PDF as JSON — now blob download) |
| `/parent/messages`, `/notifications`, `/profile` | Communication | `/messages`, `/notifications`, portal profile | send/read/edit | ✅ VERIFIED (§10.31 re-walk; profile edit persists) |

## LIBRARY (`rolelibrary@`)

| Page | Purpose | Data/API | Actions | Status |
|---|---|---|---|---|
| `/library/dashboard` | Circulation KPIs | books/borrowings/fines | view | ✅ VERIFIED (§10.33: real 7-day trend, real activity feed, real top borrowers, "Currently Borrowed"=4) |
| `/library/books` | Catalogue | `/library/books` CRUD (`library.manage`) | create/edit/search, category filter by id | ✅ VERIFIED (§10.33: filter fixed, Add Book dialog wired, real fields) |
| `/library/members` | Members | `/library/members` (dict rows) | view | ✅ VERIFIED (§10.33: 12 seeded rows, 500 fixed) |
| `/library/borrow` | Issue book | `/library/borrowings` POST | issue (duplicate-loan guard 400s) | ✅ VERIFIED (§10.33: correct payload, availability pre-check, Out badge) |
| `/library/returns` | Return book | `/library/borrowings/{id}/return` | return → auto-fine if overdue | ✅ VERIFIED (§10.33: Active/Returned tabs, real fields, Return button works end-to-end, Br 26.00 auto-fine live) |
| `/library/fines` | Fines | `/library/fines` | view/mark paid | ✅ VERIFIED (ETB, auto-fine accrual verified) |
| `/library/reports` | Circulation reports | `/reports/library` | view | ✅ VERIFIED (3 library reports, real data) |

## INVENTORY (`roleinventory@`)

| Page | Purpose | Data/API | Actions | Status |
|---|---|---|---|---|
| `/inventory/dashboard` | Stock KPIs | items/suppliers/movements + real chart | view | 🔧 FIXED (rewritten, Br 44,196.00 matches DB) |
| `/inventory/items` (+ legacy `/add-item`) | Stock items | `/inventory/items` CRUD | create/edit/search | 🔧 FIXED — dead add-link replaced with working form; verified end-to-end |
| `/inventory/categories`, `/stock-movement` | Structure/movement | categories + movements APIs | create/move stock | ✅ (backend verified; UI forms) |
| `/inventory/suppliers` | Vendors | `/inventory/suppliers` | create | 🔧 FIXED — real fields + working form |
| `/inventory/transfers` | Movements history | `/inventory/stock-movements` | view | 🔧 FIXED — real movement data |
| `/inventory/purchases` | Stock received | derived from in-movements | view | 🔧 FIXED — honest "Stock Received" + est. value |
| `/inventory/assets` | Asset register | `/inventory/assets` | view | 🔧 FIXED — crash (envelope) + serializer category/location + ETB |
| `/inventory/reports` | Reports | `/reports/inventory` | view | ✅ VERIFIED (live values) |

## CAFETERIA (`rolecafeteria@`)

| Page | Purpose | Data/API | Actions | Status |
|---|---|---|---|---|
| `/cafeteria/dashboard` | Sales overview | orders/products + totals + real feed | view | 🔧 FIXED (rewritten; mock data removed) |
| `/cafeteria/pos` | Point of sale | `/cafeteria/orders` POST + wallets/students pickers | checkout cash/wallet (stock decrement, balance debit) | 🔧 FIXED — crash + wallet payment verified live |
| `/cafeteria/products` | Menu | products CRUD | create/edit | 🔧 FIXED — stock/ETB/edit form verified |
| `/cafeteria/orders` | Order queue | orders + PATCH status | advance status | 🔧 FIXED — workflow reachable + dropdown verified |
| `/cafeteria/sales`, `/reports`, `/wallet` | Sales/finance | orders, `/reports/cafeteria`, `/wallets` (read) | view | 🔧 FIXED — real data, ETB, 403→read access |

## HR (`rolehr@`) and AUDITOR (`roleauditor@`)

HR: dashboard, employees, contracts (+new), attendance (+mark), leave-requests (+new),
performance, recruitment, payroll, reports — ✅ VERIFIED (9 pages, prior session; `hr.manage` gated).
AUDITOR: `/audit/dashboard`, `/logs`, `/security`, `/reports` — ✅ VERIFIED (4 pages, prior; `audit.view`).

## Known partial pages (honest status)

- `/library/dashboard` borrowing-trend chart — seeded/illustrative (inventory & cafeteria use real charts; library queued).
- `/inventory/purchases` — "estimated value" (no purchase-order cost entity exists).
- Corporate module (`/corporate/*`) — backend corporate APIs present & permission-gated; walkthrough limited (no corporate demo tenant seeded).
- Chapa online payments / Telegram — architecture present; blocked by external services.
- Teacher dashboard/grades/results and legacy academic-exams pages call the same relaxed `/exam-results` contract (§10.31); teacher pages walked and fixed in §10.32 — the legacy academic exams page was then walked and fixed in §10.34 (it is now the exam-schedule surface for that contract).
- `/dashboard` (`src/app/dashboard/page.tsx`) — §10.35 finding: legacy overview duplicate of the role dashboards that no role can reach and no nav links (unwired; allowlisted in the §10.35 route-reachability guard).
- Rest of the legacy `(legacy)` route-group tree (gradebook, timetable-editor, promotion, sections, classes, subjects, timetable, bulk-import, calendar, communications, payroll-budget, procurement, reports, settings, users) — deliberately gated from every role (§10.34/§10.35) until walked; gradebook and timetable-editor are the likeliest future audit targets.
- Route reachability is now guarded by `frontend/src/test/RouteReachability.test.ts` (§10.35): every page route must be public, reachable by a role's prefixes, or explicitly allowlisted with a reason — a new unreachable page fails the suite instead of shipping invisible.
