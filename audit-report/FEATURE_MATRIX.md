# FEATURE_MATRIX — feature × role

*Base: `licence-remote/particle1-2026-12-28` @ `54cc921`. The scoring unit is the **feature** (user's completion rule); role cells show who can actually use it. `T` = not tested and is **excluded** from the percentage but listed separately. `—` = no access for that role (not a defect).*

Cells: **D** Done (executed) · **P** Partial (works, incomplete or UI unverified) · **B** Broken (executed, failed) · **M** Missing (capability absent) · **T** Not tested · **—** no access.

Roles: ADM school-admin · DIR director · REG registrar · TCH teacher · FIN finance · HR · INV inventory · LIB library · CAF cafeteria · AUD auditor · PAR parent · STU student · CLN clinic · ZNV platform staff (SUPER_ADMIN).


## Authentication & access

| Feature | ADM | DIR | REG | TCH | FIN | HR | INV | LIB | CAF | AUD | PAR | STU | CLN | ZNV | Note |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Email/password login | D | D | D | D | D | D | D | D | D | D | D | D | — | D | all 12 seeded accounts logged in (parent + student included) |
| MFA (TOTP) for FINANCE / SUPER_ADMIN | — | — | — | — | P | — | — | — | — | — | — | — | — | P | bootstrap-only setup; no lost-device recovery (SEC-03) |
| MFA first-login enrolment | — | — | — | — | P | — | — | — | — | — | — | — | — | P | /auth/mfa/bootstrap/{setup,verify} only |
| Promoting a user to SUPER_ADMIN | — | — | — | — | — | — | — | — | — | — | — | — | — | B | instantly requires MFA -> account locked out (SEC-03, observed) |
| Password reset | P | P | P | P | P | — | — | — | — | — | P | P | — | — | forgot-password 200 with an identical body for unknown emails; reset 200, token single-use (400 on replay); no SMTP -> nothing is delivered (AUTH-02) |
| Role-based endpoint enforcement | P | P | P | P | P | P | P | P | P | P | — | — | — | P | 54 GETs x 11 roles; 5 over-permissive cases (SEC-04) |
| CSRF protection | D | D | — | — | D | — | — | — | — | — | — | — | — | D | cookie+header pair required, mismatch rejected |
| Login rate limiting | D | D | — | — | D | — | — | — | — | — | — | — | — | D | 429 RL_001 after 5 attempts |
| Session revocation / logout-all | M | — | — | — | — | — | — | — | — | — | — | — | — | M | no logout-all endpoint; refresh token issued before a password reset still refreshes afterwards (AUTH-01) |

**Authentication & access — 9 features:** D=3 P=4 B=1 M=1 · untested=0 → score = (3 + 0.5×4) / 9 = **56%**

## Students

| Feature | ADM | DIR | REG | TCH | FIN | HR | INV | LIB | CAF | AUD | PAR | STU | CLN | ZNV | Note |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| List + search + pagination | D | D | D | D | D | D | D | D | D | D | — | — | — | D | 200 for all 11 roles; 24 ms at 2 015 rows |
| Create student (single) | D | D | D | — | — | — | — | — | — | — | — | — | — | — | 201; 422 on missing required fields |
| Edit student | P | P | P | — | — | — | — | — | — | — | — | — | — | — | endpoint present, UI not exercised |
| Delete / archive student | B | — | B | — | — | — | — | — | — | — | — | — | — | — | admin DELETE 200 (deleted successfully) yet GET/list/transcript still return the student; REGISTRAR 403 (DATA-03) |
| BULK import from CSV | D | — | D | — | — | — | — | — | — | — | — | — | — | — | dry_run 3/5 accepted + per-row duplicate/invalid kinds |
| BULK import from XLSX | — | — | P | — | — | — | — | — | — | — | — | — | — | — | parser exists; UI preview is a placeholder (UI-03) |
| Import template download | — | — | P | — | — | — | — | — | — | — | — | — | — | — | /students/import-template 200 |
| National ID (mandatory national ID) | M | — | M | — | — | — | — | — | — | — | — | — | — | — | no column/schema field (DATA-01) |
| Photo upload | M | — | M | — | — | — | — | — | — | — | — | — | — | — | photo_url string only, no upload endpoint (DATA-01) |
| ID card preview | P | — | P | — | — | — | — | — | — | — | — | — | — | — | card-design + print-request endpoints; UI not exercised |
| ID card reprint | P | — | P | — | — | — | — | — | — | — | — | — | — | — | POST /nfc/print-request 201 for ADMIN (card.print); REGISTRAR 403; actual printing is Control-Center-only and was not executed |
| NFC card assign | — | — | P | — | — | — | — | — | — | — | — | — | — | — | 24 nfc endpoints incl. /nfc/assign; no UI caller (API-01) |
| Parent/student data scoping (own children only) | D | — | — | — | — | — | — | — | — | — | D | D | — | — | foreign absence + invoice invisible to parent/student |
| QR generation / scanning | — | — | P | P | — | — | — | — | — | — | — | — | — | — | /qr/* present; end-to-end not exercised |

**Students — 14 features:** D=4 P=7 B=1 M=2 · untested=0 → score = (4 + 0.5×7) / 14 = **54%**

## Academic

| Feature | ADM | DIR | REG | TCH | FIN | HR | INV | LIB | CAF | AUD | PAR | STU | CLN | ZNV | Note |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Academic year / term setup | D | D | P | — | — | — | — | — | — | — | — | — | — | — | seeded via API; /periods 200 |
| Branches | D | D | — | — | — | — | — | — | — | — | — | — | — | — | branch MAIN created against the MAIN licence key |
| Classes / sections / subjects | D | D | D | — | — | — | — | — | — | — | — | — | — | — | Grade 5 / A / MATH5 created |
| Timetable | D | — | D | P | — | — | — | — | — | — | — | — | — | — | slot created (Mon 08:00-08:40) and listed per section; /timetable/by-teacher returns [] (no teacher assigned) |
| Attendance capture | D | — | D | D | — | — | — | — | — | — | — | — | — | — | bulk 201 created:1, duplicate blocked 201 created:0; hard-blocked outside 08:00-10:00 Ethiopian with 403 PERM_001 (ATT-01) |
| Marks / exam results entry | P | — | P | B | — | — | — | — | — | — | — | — | — | — | TEACHER 403 (permission students.create) ACAD-01; same student+exam accepted twice ACAD-02 |
| Report cards | P | P | P | P | — | — | — | — | — | — | D | D | — | — | generated 73.0% / B+ and 91.0% / A+; parent and student see their own card only; card stores no scores -> it re-computes (ACAD-04) |
| Promotion / progression | P | P | — | — | — | — | — | — | — | — | — | — | — | — | 200 after set-current, grade_id moves, history row; 500 when no academic year is flagged current (ACAD-03) |
| Analytics / trial balance dashboards | P | P | — | — | — | — | — | — | — | P | — | — | — | — | /reports/*, /analytics/* 200 |
| Full school-year flow (setup -> promotion) | P | — | — | — | — | — | — | — | — | — | — | — | — | — | class/section/subject -> exam -> marks -> card -> promotion executed; no year rollover, no attendance backfill |

**Academic — 10 features:** D=6 P=4 B=0 M=0 · untested=0 → score = (6 + 0.5×4) / 10 = **80%**

## Finance

| Feature | ADM | DIR | REG | TCH | FIN | HR | INV | LIB | CAF | AUD | PAR | STU | CLN | ZNV | Note |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Fee structures | — | P | — | — | P | — | — | — | — | — | — | — | — | — | /fee-structures 200; assignment not exercised |
| Invoice creation (line-based) | — | — | — | — | D | — | — | — | — | — | — | — | — | — | 201 INV-2026-00001, total computed from lines |
| Payment recording | — | — | — | — | D | — | — | — | — | — | — | — | — | — | 201 PAY-2026-00001 200.00 |
| Payment idempotency | — | — | — | — | D | — | — | — | — | — | — | — | — | — | same idempotency_key -> same payment id |
| Overpayment guard | — | — | — | — | D | — | — | — | — | — | — | — | — | — | 400 would-exceed-invoice-balance |
| Concurrent payment safety | — | — | — | — | D | — | — | — | — | — | — | — | — | — | 8 parallel -> exactly one 60.00 payment |
| Receipts / printing | — | — | — | — | M | — | — | — | — | — | — | — | — | — | receipts are only created by the Chapa parent-payment flow; a cash payment leaves 0 receipt rows and no route exists to issue/print one (FIN-02) |
| Payroll runs | — | — | — | — | P | B | — | — | — | — | — | — | — | — | FINANCE: create 200 (draft) + approve 200; HR receives 403 on both (HR-01) |
| Journal entries / ledger | — | P | — | — | P | — | — | — | — | P | — | — | — | — | list read; posting not exercised |
| Budgets | — | P | — | — | P | — | — | — | — | — | — | — | — | — | list read only |
| Aging / receivables | — | P | — | — | P | — | — | — | — | — | — | — | — | — | /invoices/aging 200; dashboard computes real buckets |
| Parent-side fee payment | — | — | — | — | M | — | — | — | — | — | M | — | — | — | 11 /parent-payments endpoints, no UI caller |
| Refunds / credit notes | — | — | — | — | M | — | — | — | — | — | P | — | — | — | no school-side refund or credit note; /parent-payments/refund/* needs an online payment and a parent profile (FIN-03) |

**Finance — 13 features:** D=5 P=6 B=0 M=2 · untested=0 → score = (5 + 0.5×6) / 13 = **62%**

## HR

| Feature | ADM | DIR | REG | TCH | FIN | HR | INV | LIB | CAF | AUD | PAR | STU | CLN | ZNV | Note |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Staff directory | D | D | — | P | D | D | P | P | P | D | — | — | — | D | /staff 200 for every role (SEC-04) |
| Leave requests | P | P | — | — | — | P | — | — | — | — | — | — | — | — | list 200; approval flow not exercised |
| Contracts | — | P | — | — | — | P | — | — | — | — | — | — | — | — | list read |
| Performance reviews | — | P | — | — | — | P | — | — | — | — | — | — | — | — | list read |
| Recruitment | — | — | — | — | — | M | — | — | — | — | — | — | — | — | GET /recruitment 200 (empty); POST 405 - no way to create a vacancy or applicant (HR-02) |
| Payroll processing | — | — | — | — | P | B | — | — | — | — | — | — | — | — | HR 403 on /payroll-runs; no payslip/PDF; journal not verified |

**HR — 6 features:** D=1 P=4 B=0 M=1 · untested=0 → score = (1 + 0.5×4) / 6 = **50%**

## Library

| Feature | ADM | DIR | REG | TCH | FIN | HR | INV | LIB | CAF | AUD | PAR | STU | CLN | ZNV | Note |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Catalogue / books | P | — | — | — | — | — | — | P | — | — | — | — | — | — | /library/books 200 |
| Members | — | — | — | — | — | — | — | P | — | — | — | — | — | — | list read |
| Issue / return | — | — | — | — | — | — | — | D | — | — | — | — | — | — | borrow 200 -> return 200 -> availability restored |
| Fines | — | — | — | — | — | — | — | P | — | — | — | — | — | — | /library/fines 200 |
| Library reports | — | — | — | — | — | — | — | D | — | — | — | — | — | — | /reports/library returns real borrowing stats after the test borrow/return |

**Library — 5 features:** D=2 P=3 B=0 M=0 · untested=0 → score = (2 + 0.5×3) / 5 = **70%**

## Inventory

| Feature | ADM | DIR | REG | TCH | FIN | HR | INV | LIB | CAF | AUD | PAR | STU | CLN | ZNV | Note |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Items / assets | P | — | — | — | — | — | P | — | — | — | — | — | — | — | /inventory/items, /assets 200 |
| Suppliers | — | — | — | — | — | — | P | — | — | — | — | — | — | — | list read |
| Stock movements | — | — | — | — | — | — | P | — | — | — | — | — | — | — | list read |
| Purchase orders / requests | — | — | — | — | P | — | D | — | — | — | — | — | — | — | PO-2026-00001 created, submitted, approved, received; supplier_id stays NULL (INV-01) |
| Goods received note (GRN) | — | — | — | — | — | — | D | — | — | — | — | — | — | — | POST /purchase-orders/{id}/receive 200 -> goods_receipts row + receipts[] in the PO payload the GRN page reads |

**Inventory — 5 features:** D=2 P=3 B=0 M=0 · untested=0 → score = (2 + 0.5×3) / 5 = **70%**

## Cafeteria

| Feature | ADM | DIR | REG | TCH | FIN | HR | INV | LIB | CAF | AUD | PAR | STU | CLN | ZNV | Note |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Products / menu | D | — | — | — | — | — | — | — | D | — | — | — | — | — | product created 200 and listed back |
| Orders / POS | — | — | — | — | — | — | — | — | P | — | — | — | — | — | list read; POS UI not exercised |
| Wallet / top-up | — | — | — | — | D | — | — | — | P | — | — | — | — | — | top_up 50 -> balance 50, payment 20 -> 30, overspend 400; needs finance perms, and an invalid type returns 500 (VAL-01) |
| Sales reports | — | P | — | — | — | — | — | — | P | — | — | — | — | — | /reports/cafeteria 200 |

**Cafeteria — 4 features:** D=2 P=2 B=0 M=0 · untested=0 → score = (2 + 0.5×2) / 4 = **75%**

## Parent portal

| Feature | ADM | DIR | REG | TCH | FIN | HR | INV | LIB | CAF | AUD | PAR | STU | CLN | ZNV | Note |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Parent login / account provisioning | — | — | — | — | — | — | — | — | — | — | P | — | — | — | login works; provisioning needed a direct DB user row (no UI path exercised) |
| Child results | — | — | — | — | — | — | — | — | — | — | D | — | — | — | own child 73.0%/B+; a second child's card is not returned |
| Child attendance | — | — | — | — | — | — | — | — | — | — | D | — | — | — | sees own child's absence, not another student's |
| Fees & payment history | — | — | — | — | — | — | — | — | — | — | D | — | — | — | /parent-portal/invoices scoped: 1 child invoice, other child's invoice absent |
| Messages / notifications | — | — | — | — | — | — | — | — | — | — | P | — | — | — | inbox 200 (empty); POST /messages 403 - parents cannot write (MSG-01) |
| Access from outside the LAN | — | — | — | — | — | — | — | — | — | — | T | — | — | — | no public host/DNS in the sandbox (NOT_TESTED) |

**Parent portal — 6 features:** D=3 P=2 B=0 M=0 · untested=1 → score = (3 + 0.5×2) / 5 = **80%**

## Student portal

| Feature | ADM | DIR | REG | TCH | FIN | HR | INV | LIB | CAF | AUD | PAR | STU | CLN | ZNV | Note |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Student login | — | — | — | — | — | — | — | — | — | — | — | P | — | — | login works; provisioning needed a direct DB user row |
| Timetable | — | — | — | — | — | — | — | — | — | — | — | P | — | — | /timetable requires section_id; the student page has no section source, so it cannot call it |
| Results | — | — | — | — | — | — | — | — | — | — | — | D | — | — | own results + own report card 200 |
| Assignments | — | — | — | — | — | — | — | — | — | — | — | B | — | — | GET 200 total=0; POST 405; no create UI anywhere -> the list can never fill (ACAD-05) |
| Wallet / finance summary | — | — | — | — | — | — | — | — | — | — | — | P | — | — | /student-portal/finance 200 (billed/paid totals); wallet balance null |

**Student portal — 5 features:** D=1 P=3 B=1 M=0 · untested=0 → score = (1 + 0.5×3) / 5 = **50%**

## Clinic

| Feature | ADM | DIR | REG | TCH | FIN | HR | INV | LIB | CAF | AUD | PAR | STU | CLN | ZNV | Note |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Clinic role & permissions | M | — | — | — | — | — | — | — | — | — | — | — | M | — | no CLINIC role, no clinic page group (DATA-02) |
| Visits / medication / referrals | M | — | — | — | — | — | — | — | — | — | — | — | M | — |  |
| Medical notes on student | P | — | P | — | — | — | — | — | — | — | — | — | — | — | free-text field only, no workflow |

**Clinic — 3 features:** D=0 P=1 B=0 M=2 · untested=0 → score = (0 + 0.5×1) / 3 = **17%**

## Communications

| Feature | ADM | DIR | REG | TCH | FIN | HR | INV | LIB | CAF | AUD | PAR | STU | CLN | ZNV | Note |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Announcements | P | P | — | — | — | — | — | — | — | — | — | — | — | — | list read |
| Direct messages | P | — | — | P | — | — | — | — | — | — | — | — | — | — | /messages 200 |
| Push / in-app notifications | P | — | — | — | — | — | — | — | — | — | — | — | — | — | 7 endpoints, no UI caller (API-01) |
| SMS / Telegram channel | B | — | — | — | — | — | — | — | — | — | — | — | — | — | POST /telegram/bot/connect with any token 500s when api.telegram.org is unreachable; no SMS endpoint exists at all (COM-01) |

**Communications — 4 features:** D=0 P=3 B=1 M=0 · untested=0 → score = (0 + 0.5×3) / 4 = **38%**

## Localisation

| Feature | ADM | DIR | REG | TCH | FIN | HR | INV | LIB | CAF | AUD | PAR | STU | CLN | ZNV | Note |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| English | D | D | D | D | D | D | D | D | D | D | D | D | D | D | default copy on every page |
| Amharic | P | P | P | P | P | — | — | — | — | — | P | P | — | P | 58/251 pages = 23% (UI-01) |
| Tigrinya | M | M | M | M | M | — | — | — | — | — | M | M | — | M | 0/251 pages in this base (UI-01) |
| Afaan Oromoo (extra) | P | P | — | — | — | — | — | — | — | — | — | — | — | — | 74 files; not a stated requirement |
| Ethiopian calendar | P | P | P | — | — | — | — | — | — | — | — | — | — | — | lib/ethiopian-date.ts exists; page coverage unverified |
| ETB currency formatting | D | D | — | — | D | — | — | — | — | — | — | — | — | D | formatCurrency in live dashboards |

**Localisation — 6 features:** D=2 P=3 B=0 M=1 · untested=0 → score = (2 + 0.5×3) / 6 = **58%**

## Licensing & Control Center

| Feature | ADM | DIR | REG | TCH | FIN | HR | INV | LIB | CAF | AUD | PAR | STU | CLN | ZNV | Note |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Activate on empty DB | D | — | — | — | — | — | — | — | — | — | — | — | — | D | 201 on a fresh database |
| Wrong key / wrong school | — | — | — | — | — | — | — | — | — | — | — | — | — | D | rejected |
| Already bound (branch level) | — | — | — | — | — | — | — | — | — | — | — | — | — | D | 409 |
| Reuse on a second machine | — | — | — | — | — | — | — | — | — | — | — | — | — | B | 201 on both machines (LIC-01) |
| Expired licence enforcement | — | — | — | — | — | — | — | — | — | — | — | — | — | B | valid:true + writes allowed (LIC-02) |
| Suspended licence -> read-only | — | — | — | — | — | — | — | — | — | — | — | — | — | D | 403 writes / 200 reads |
| Reactivate clears the cache | — | — | — | — | — | — | — | — | — | — | — | — | — | B | up to 30 min stale (LIC-04) |
| Revoke -> recovery | — | — | — | — | — | — | — | — | — | — | — | — | — | B | irreversible; DB surgery (LIC-03) |
| Renewal with a new key | — | — | — | — | — | — | — | — | — | — | — | — | — | D | active to 2028-12-31, 732 days |
| Offline grace + expiry | — | — | — | — | — | — | — | — | — | — | — | — | — | P | grace enforced; anchor resettable (LIC-06) |
| Clock rollback protection | — | — | — | — | — | — | — | — | — | — | — | — | — | D | blocked with clear message |
| Offline .lic signature verification | — | — | — | — | — | — | — | — | — | — | — | — | — | D | self-signed + tampered rejected |
| Heartbeat to Control Center | — | — | — | — | — | — | — | — | — | — | — | — | — | B | 404 on the configured path (LIC-05) |
| Remote lock / unlock from CC | — | — | — | — | — | — | — | — | — | — | — | — | — | D | CC suspend -> school 403 writes; release -> 201 after next beat |
| Heartbeat authentication at the Control Center | — | — | — | — | — | — | — | — | — | — | — | — | — | B | unauthenticated; version + server_id spoofable (SEC-06) |
| CC offline -> school keeps working (fail-open) | — | — | — | — | — | — | — | — | — | — | — | — | — | D | ConnectError logged, writes 201 |
| Multiple CC nodes + failover | — | — | — | — | — | — | — | — | — | — | — | — | — | T | not executed |

**Licensing & Control Center — 17 features:** D=9 P=1 B=6 M=0 · untested=1 → score = (9 + 0.5×1) / 16 = **59%**

## Operations

| Feature | ADM | DIR | REG | TCH | FIN | HR | INV | LIB | CAF | AUD | PAR | STU | CLN | ZNV | Note |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Backup create | B | — | — | — | — | — | — | — | — | — | — | — | — | — | fails out of the box (OPS-02) |
| Backup restore | B | — | — | — | — | — | — | — | — | — | — | — | — | — | psql --no-owner (OPS-01) |
| Backup permission model | B | — | — | — | — | — | — | — | — | — | — | — | — | — | school admin 403 on restore (OPS-03) |
| Migrations on empty DB | D | — | — | — | — | — | — | — | — | — | — | — | — | — | 54 migrations -> b7c9d1e5a2f4 |
| Migrations on upgrade path | D | — | — | — | — | — | — | — | — | — | — | — | — | — | 43 -> 54 applied on a seeded DB; data intact, app boots, /health 200 |
| Monitoring / health | P | — | — | — | — | — | — | — | — | — | — | — | — | P | /health/*, /metrics present |
| Offline sync queue health / backlog alert | B | — | — | — | — | — | — | — | — | — | — | — | — | — | enum mismatch -> pending=-1, backlog alert can never fire (OPS-05) |
| One-command install (clean Ubuntu) | T | — | — | — | — | — | — | — | — | — | — | — | — | — | no Docker; scripts reviewed only |
| Update / rollback | D | — | — | — | — | — | — | — | — | — | — | — | — | — | alembic downgrade -1 x3 then upgrade head on the seeded DB: clean, 123 tables, data intact |
| Performance with 2 000 students | D | — | — | — | — | — | — | — | — | — | — | — | — | — | 24 ms list, 29 ms dashboard |

**Operations — 10 features:** D=4 P=1 B=4 M=0 · untested=1 → score = (4 + 0.5×1) / 9 = **50%**

## Mobile app

| Feature | ADM | DIR | REG | TCH | FIN | HR | INV | LIB | CAF | AUD | PAR | STU | CLN | ZNV | Note |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Build / compile | — | — | — | D | — | — | — | — | — | — | D | D | — | — | npm ci + tsc clean + 438/438 tests |
| Login against the school backend | — | — | — | — | — | — | — | — | — | — | T | T | — | — | no device/emulator in sandbox |
| Amharic | — | — | — | — | — | — | — | — | — | — | P | P | — | — | Language = en|am only; 3 translated files |
| Tigrinya | — | — | — | — | — | — | — | — | — | — | M | M | — | — | not in the type union |
| Offline behaviour | — | — | — | — | — | — | — | — | — | — | — | T | — | — |  |

**Mobile app — 5 features:** D=1 P=1 B=0 M=1 · untested=2 → score = (1 + 0.5×1) / 3 = **50%**

## Code quality

| Feature | ADM | DIR | REG | TCH | FIN | HR | INV | LIB | CAF | AUD | PAR | STU | CLN | ZNV | Note |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Backend test suite | — | — | — | — | — | — | — | — | — | — | — | — | — | P | 1397/1399 |
| Control Center test suite | — | — | — | — | — | — | — | — | — | — | — | — | — | P | 247/253 |
| Frontend test suite | — | — | — | — | — | — | — | — | — | — | — | — | — | D | 295/295 vitest |
| Frontend lint | — | — | — | — | — | — | — | — | — | — | — | — | — | B | 12 ESLint errors (BUILD-01) |
| Type checks | — | — | — | — | — | — | — | — | — | — | — | — | — | D | tsc clean (frontend + mobile) |
| School frontend production build | — | — | — | — | — | — | — | — | — | — | — | — | — | D | next build --webpack: 244 static pages, 72 s, 0 warnings |
| Control Center frontend build | — | — | — | — | — | — | — | — | — | — | — | — | — | D | next build: 9 routes, 6.5 s |
| Dependency security | — | — | — | — | — | — | — | — | — | — | — | — | — | B | pip-audit + npm audit findings (SEC-01/02) |
| Docs match reality | — | — | — | — | — | — | — | — | — | — | — | — | — | P | docs claim features/installs not present in this base |

**Code quality — 9 features:** D=4 P=3 B=2 M=0 · untested=0 → score = (4 + 0.5×3) / 9 = **61%**

---

## Overall completion

* **Features listed:** 131
* **D=49 · P=51 · B=16 · M=10 · T=5**
* **Assessed features:** 126 (untested excluded)
* **Completion = (D + 0.5×P) / assessed = (49 + 0.5×51) / 126 = 59.1%**
* **Untested:** 5 of 131 features (4%) — each one appears in `NOT_TESTED.md`

### Module ranking (lowest completion first)

| Module | Score | D | P | B | M | untested |
|---|---|---|---|---|---|---|
| Clinic | 17% | 0 | 1 | 0 | 2 | 0 |
| Communications | 38% | 0 | 3 | 1 | 0 | 0 |
| HR | 50% | 1 | 4 | 0 | 1 | 0 |
| Student portal | 50% | 1 | 3 | 1 | 0 | 0 |
| Operations | 50% | 4 | 1 | 4 | 0 | 1 |
| Mobile app | 50% | 1 | 1 | 0 | 1 | 2 |
| Students | 54% | 4 | 7 | 1 | 2 | 0 |
| Authentication & access | 56% | 3 | 4 | 1 | 1 | 0 |
| Localisation | 58% | 2 | 3 | 0 | 1 | 0 |
| Licensing & Control Center | 59% | 9 | 1 | 6 | 0 | 1 |
| Code quality | 61% | 4 | 3 | 2 | 0 | 0 |
| Finance | 62% | 5 | 6 | 0 | 2 | 0 |
| Library | 70% | 2 | 3 | 0 | 0 | 0 |
| Inventory | 70% | 2 | 3 | 0 | 0 | 0 |
| Cafeteria | 75% | 2 | 2 | 0 | 0 | 0 |
| Academic | 80% | 6 | 4 | 0 | 0 | 0 |
| Parent portal | 80% | 3 | 2 | 0 | 0 | 1 |

### How to read the two percentages in SUMMARY.md

* **Feature completion** (this file): what fraction of listed capabilities is Done/Partial.
* **Role coverage** (below): for each role, how many of the features it *can* reach are Done.

| Role | Reachable features | D | P | B | M | T |
|---|---|---|---|---|---|---|
| ADM | 55 | 21 | 21 | 6 | 6 | 1 |
| DIR | 30 | 11 | 18 | 0 | 1 | 0 |
| REG | 27 | 8 | 15 | 1 | 3 | 0 |
| TCH | 15 | 5 | 8 | 1 | 1 | 0 |
| FIN | 29 | 13 | 12 | 0 | 4 | 0 |
| HR | 11 | 4 | 4 | 2 | 1 | 0 |
| INV | 10 | 5 | 5 | 0 | 0 | 0 |
| LIB | 10 | 5 | 5 | 0 | 0 | 0 |
| CAF | 9 | 4 | 5 | 0 | 0 | 0 |
| AUD | 7 | 4 | 3 | 0 | 0 | 0 |
| PAR | 19 | 8 | 6 | 0 | 3 | 2 |
| STU | 17 | 6 | 6 | 1 | 2 | 2 |
| CLN | 3 | 1 | 0 | 0 | 2 | 0 |
| ZNV | 41 | 20 | 9 | 9 | 2 | 1 |
