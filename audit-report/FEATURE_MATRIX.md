# FEATURE_MATRIX — feature × role

*Base: `licence-remote/particle1-2026-12-28` @ `54cc921`. The scoring unit is the **feature** (user's completion rule); role cells show who can actually use it. `T` = not tested and is **excluded** from the percentage but listed separately. `—` = no access for that role (not a defect).*

Cells: **D** Done (executed) · **P** Partial (works, incomplete or UI unverified) · **B** Broken (executed, failed) · **M** Missing (capability absent) · **T** Not tested · **—** no access.

Roles: ADM school-admin · DIR director · REG registrar · TCH teacher · FIN finance · HR · INV inventory · LIB library · CAF cafeteria · AUD auditor · PAR parent · STU student · CLN clinic · ZNV platform staff (SUPER_ADMIN).


## Authentication & access

| Feature | ADM | DIR | REG | TCH | FIN | HR | INV | LIB | CAF | AUD | PAR | STU | CLN | ZNV | Note |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Email/password login | D | D | D | D | D | D | D | D | D | D | T | T | — | D | 10 school accounts + SUPER_ADMIN logged in |
| MFA (TOTP) for FINANCE / SUPER_ADMIN | — | — | — | — | P | — | — | — | — | — | — | — | — | P | bootstrap-only setup; no lost-device recovery (SEC-03) |
| MFA first-login enrolment | — | — | — | — | P | — | — | — | — | — | — | — | — | P | /auth/mfa/bootstrap/{setup,verify} only |
| Promoting a user to SUPER_ADMIN | — | — | — | — | — | — | — | — | — | — | — | — | — | B | instantly requires MFA -> account locked out (SEC-03, observed) |
| Password reset | T | T | T | T | T | — | — | — | — | — | T | T | — | — | no mail/SMS provider in sandbox |
| Role-based endpoint enforcement | P | P | P | P | P | P | P | P | P | P | — | — | — | P | 54 GETs x 11 roles; 5 over-permissive cases (SEC-04) |
| CSRF protection | D | D | — | — | D | — | — | — | — | — | — | — | — | D | cookie+header pair required, mismatch rejected |
| Login rate limiting | D | D | — | — | D | — | — | — | — | — | — | — | — | D | 429 RL_001 after 5 attempts |
| Session revocation / logout-all | T | — | — | — | — | — | — | — | — | — | — | — | — | T | not executed |

**Authentication & access — 9 features:** D=3 P=3 B=1 M=0 · untested=2 → score = (3 + 0.5×3) / 7 = **64%**

## Students

| Feature | ADM | DIR | REG | TCH | FIN | HR | INV | LIB | CAF | AUD | PAR | STU | CLN | ZNV | Note |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| List + search + pagination | D | D | D | D | D | D | D | D | D | D | — | — | — | D | 200 for all 11 roles; 24 ms at 2 015 rows |
| Create student (single) | D | D | D | — | — | — | — | — | — | — | — | — | — | — | 201; 422 on missing required fields |
| Edit student | P | P | P | — | — | — | — | — | — | — | — | — | — | — | endpoint present, UI not exercised |
| Delete / archive student | T | — | T | — | — | — | — | — | — | — | — | — | — | — | destructive - deliberately not executed |
| BULK import from CSV | D | — | D | — | — | — | — | — | — | — | — | — | — | — | dry_run 3/5 accepted + per-row duplicate/invalid kinds |
| BULK import from XLSX | — | — | P | — | — | — | — | — | — | — | — | — | — | — | parser exists; UI preview is a placeholder (UI-03) |
| Import template download | — | — | P | — | — | — | — | — | — | — | — | — | — | — | /students/import-template 200 |
| National ID (mandatory national ID) | M | — | M | — | — | — | — | — | — | — | — | — | — | — | no column/schema field (DATA-01) |
| Photo upload | M | — | M | — | — | — | — | — | — | — | — | — | — | — | photo_url string only, no upload endpoint (DATA-01) |
| ID card preview | P | — | P | — | — | — | — | — | — | — | — | — | — | — | card-design + print-request endpoints; UI not exercised |
| ID card reprint | — | — | T | — | — | — | — | — | — | — | — | — | — | — | not executed |
| NFC card assign | — | — | P | — | — | — | — | — | — | — | — | — | — | — | 24 nfc endpoints incl. /nfc/assign; no UI caller (API-01) |
| Parent/student data scoping (own children only) | D | — | — | — | — | — | — | — | — | — | D | D | — | — | foreign absence + invoice invisible to parent/student |
| QR generation / scanning | — | — | P | P | — | — | — | — | — | — | — | — | — | — | /qr/* present; end-to-end not exercised |

**Students — 14 features:** D=4 P=6 B=0 M=2 · untested=2 → score = (4 + 0.5×6) / 12 = **58%**

## Academic

| Feature | ADM | DIR | REG | TCH | FIN | HR | INV | LIB | CAF | AUD | PAR | STU | CLN | ZNV | Note |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Academic year / term setup | D | D | P | — | — | — | — | — | — | — | — | — | — | — | seeded via API; /periods 200 |
| Branches | D | D | — | — | — | — | — | — | — | — | — | — | — | — | branch MAIN created against the MAIN licence key |
| Classes / sections / subjects | D | D | D | — | — | — | — | — | — | — | — | — | — | — | Grade 5 / A / MATH5 created |
| Timetable | T | — | T | T | — | — | — | — | — | — | — | — | — | — | pages exist, not exercised |
| Attendance capture | P | — | P | P | — | — | — | — | — | — | — | — | — | — | /attendance + /attendance/bulk present; not exercised normally |
| Marks / exam results entry | — | — | P | P | — | — | — | — | — | — | — | — | — | — | /exam-results(+bulk) present; not exercised |
| Report cards | — | T | T | T | — | — | — | — | — | — | — | — | — | — |  |
| Promotion / progression | P | P | — | — | — | — | — | — | — | — | — | — | — | — | /promotions present, no UI caller |
| Analytics / trial balance dashboards | P | P | — | — | — | — | — | — | — | P | — | — | — | — | /reports/*, /analytics/* 200 |
| Full school-year flow (setup -> promotion) | T | — | — | — | — | — | — | — | — | — | — | — | — | — | blocked at marks/report-cards/promotion |

**Academic — 10 features:** D=3 P=4 B=0 M=0 · untested=3 → score = (3 + 0.5×4) / 7 = **71%**

## Finance

| Feature | ADM | DIR | REG | TCH | FIN | HR | INV | LIB | CAF | AUD | PAR | STU | CLN | ZNV | Note |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Fee structures | — | P | — | — | P | — | — | — | — | — | — | — | — | — | /fee-structures 200; assignment not exercised |
| Invoice creation (line-based) | — | — | — | — | D | — | — | — | — | — | — | — | — | — | 201 INV-2026-00001, total computed from lines |
| Payment recording | — | — | — | — | D | — | — | — | — | — | — | — | — | — | 201 PAY-2026-00001 200.00 |
| Payment idempotency | — | — | — | — | D | — | — | — | — | — | — | — | — | — | same idempotency_key -> same payment id |
| Overpayment guard | — | — | — | — | D | — | — | — | — | — | — | — | — | — | 400 would-exceed-invoice-balance |
| Concurrent payment safety | — | — | — | — | D | — | — | — | — | — | — | — | — | — | 8 parallel -> exactly one 60.00 payment |
| Receipts / printing | — | — | — | — | T | — | — | — | — | — | — | — | — | — |  |
| Payroll runs | — | — | — | — | P | P | — | — | — | — | — | — | — | — | list 200; run not executed |
| Journal entries / ledger | — | P | — | — | P | — | — | — | — | P | — | — | — | — | list read; posting not exercised |
| Budgets | — | P | — | — | P | — | — | — | — | — | — | — | — | — | list read only |
| Aging / receivables | — | P | — | — | P | — | — | — | — | — | — | — | — | — | /invoices/aging 200; dashboard computes real buckets |
| Parent-side fee payment | — | — | — | — | M | — | — | — | — | — | M | — | — | — | 11 /parent-payments endpoints, no UI caller |
| Refunds / credit notes | — | — | — | — | T | — | — | — | — | — | — | — | — | — |  |

**Finance — 13 features:** D=5 P=5 B=0 M=1 · untested=2 → score = (5 + 0.5×5) / 11 = **68%**

## HR

| Feature | ADM | DIR | REG | TCH | FIN | HR | INV | LIB | CAF | AUD | PAR | STU | CLN | ZNV | Note |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Staff directory | D | D | — | P | D | D | P | P | P | D | — | — | — | D | /staff 200 for every role (SEC-04) |
| Leave requests | P | P | — | — | — | P | — | — | — | — | — | — | — | — | list 200; approval flow not exercised |
| Contracts | — | P | — | — | — | P | — | — | — | — | — | — | — | — | list read |
| Performance reviews | — | P | — | — | — | P | — | — | — | — | — | — | — | — | list read |
| Recruitment | — | — | — | — | — | T | — | — | — | — | — | — | — | — |  |
| Payroll processing | — | — | — | — | T | T | — | — | — | — | — | — | — | — |  |

**HR — 6 features:** D=1 P=3 B=0 M=0 · untested=2 → score = (1 + 0.5×3) / 4 = **62%**

## Library

| Feature | ADM | DIR | REG | TCH | FIN | HR | INV | LIB | CAF | AUD | PAR | STU | CLN | ZNV | Note |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Catalogue / books | P | — | — | — | — | — | — | P | — | — | — | — | — | — | /library/books 200 |
| Members | — | — | — | — | — | — | — | P | — | — | — | — | — | — | list read |
| Issue / return | — | — | — | — | — | — | — | T | — | — | — | — | — | — |  |
| Fines | — | — | — | — | — | — | — | P | — | — | — | — | — | — | /library/fines 200 |
| Library reports | — | — | — | — | — | — | — | T | — | — | — | — | — | — |  |

**Library — 5 features:** D=0 P=3 B=0 M=0 · untested=2 → score = (0 + 0.5×3) / 3 = **50%**

## Inventory

| Feature | ADM | DIR | REG | TCH | FIN | HR | INV | LIB | CAF | AUD | PAR | STU | CLN | ZNV | Note |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Items / assets | P | — | — | — | — | — | P | — | — | — | — | — | — | — | /inventory/items, /assets 200 |
| Suppliers | — | — | — | — | — | — | P | — | — | — | — | — | — | — | list read |
| Stock movements | — | — | — | — | — | — | P | — | — | — | — | — | — | — | list read |
| Purchase orders / requests | — | — | — | — | P | — | P | — | — | — | — | — | — | — | 9 PO endpoints; creation not exercised |
| Goods received note (GRN) | — | — | — | — | — | — | T | — | — | — | — | — | — | — |  |

**Inventory — 5 features:** D=0 P=4 B=0 M=0 · untested=1 → score = (0 + 0.5×4) / 4 = **50%**

## Cafeteria

| Feature | ADM | DIR | REG | TCH | FIN | HR | INV | LIB | CAF | AUD | PAR | STU | CLN | ZNV | Note |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Products / menu | P | — | — | — | — | — | — | — | P | — | — | — | — | — | /cafeteria/products 200 |
| Orders / POS | — | — | — | — | — | — | — | — | P | — | — | — | — | — | list read; POS UI not exercised |
| Wallet / top-up | — | — | — | — | T | — | — | — | T | — | — | — | — | — |  |
| Sales reports | — | P | — | — | — | — | — | — | P | — | — | — | — | — | /reports/cafeteria 200 |

**Cafeteria — 4 features:** D=0 P=3 B=0 M=0 · untested=1 → score = (0 + 0.5×3) / 3 = **50%**

## Parent portal

| Feature | ADM | DIR | REG | TCH | FIN | HR | INV | LIB | CAF | AUD | PAR | STU | CLN | ZNV | Note |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Parent login / account provisioning | — | — | — | — | — | — | — | — | — | — | P | — | — | — | login works; provisioning needed a direct DB user row (no UI path exercised) |
| Child results | — | — | — | — | — | — | — | — | — | — | T | — | — | — |  |
| Child attendance | — | — | — | — | — | — | — | — | — | — | D | — | — | — | sees own child's absence, not another student's |
| Fees & payment history | — | — | — | — | — | — | — | — | — | — | D | — | — | — | /parent-portal/invoices scoped: 1 child invoice, other child's invoice absent |
| Messages / notifications | — | — | — | — | — | — | — | — | — | — | T | — | — | — |  |
| Access from outside the LAN | — | — | — | — | — | — | — | — | — | — | T | — | — | — | no public host/DNS in the sandbox (NOT_TESTED) |

**Parent portal — 6 features:** D=2 P=1 B=0 M=0 · untested=3 → score = (2 + 0.5×1) / 3 = **83%**

## Student portal

| Feature | ADM | DIR | REG | TCH | FIN | HR | INV | LIB | CAF | AUD | PAR | STU | CLN | ZNV | Note |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Student login | — | — | — | — | — | — | — | — | — | — | — | P | — | — | login works; provisioning needed a direct DB user row |
| Timetable | — | — | — | — | — | — | — | — | — | — | — | T | — | — |  |
| Results | — | — | — | — | — | — | — | — | — | — | — | T | — | — |  |
| Assignments | — | — | — | — | — | — | — | — | — | — | — | T | — | — |  |
| Wallet / finance summary | — | — | — | — | — | — | — | — | — | — | — | P | — | — | /student-portal/finance 200 (billed/paid totals); wallet balance null |

**Student portal — 5 features:** D=0 P=2 B=0 M=0 · untested=3 → score = (0 + 0.5×2) / 2 = **50%**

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
| SMS / Telegram channel | T | — | — | — | — | — | — | — | — | — | — | — | — | — | no live provider in sandbox |

**Communications — 4 features:** D=0 P=3 B=0 M=0 · untested=1 → score = (0 + 0.5×3) / 3 = **50%**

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
| Update / rollback | T | — | — | — | — | — | — | — | — | — | — | — | — | — |  |
| Performance with 2 000 students | D | — | — | — | — | — | — | — | — | — | — | — | — | — | 24 ms list, 29 ms dashboard |

**Operations — 10 features:** D=3 P=1 B=4 M=0 · untested=2 → score = (3 + 0.5×1) / 8 = **44%**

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
* **D=37 · P=47 · B=13 · M=7 · T=27**
* **Assessed features:** 104 (untested excluded)
* **Completion = (D + 0.5×P) / assessed = (37 + 0.5×47) / 104 = 58.2%**
* **Untested:** 27 of 131 features (21%) — each one appears in `NOT_TESTED.md`

### Module ranking (lowest completion first)

| Module | Score | D | P | B | M | untested |
|---|---|---|---|---|---|---|
| Clinic | 17% | 0 | 1 | 0 | 2 | 0 |
| Operations | 44% | 3 | 1 | 4 | 0 | 2 |
| Library | 50% | 0 | 3 | 0 | 0 | 2 |
| Inventory | 50% | 0 | 4 | 0 | 0 | 1 |
| Cafeteria | 50% | 0 | 3 | 0 | 0 | 1 |
| Student portal | 50% | 0 | 2 | 0 | 0 | 3 |
| Communications | 50% | 0 | 3 | 0 | 0 | 1 |
| Mobile app | 50% | 1 | 1 | 0 | 1 | 2 |
| Students | 58% | 4 | 6 | 0 | 2 | 2 |
| Localisation | 58% | 2 | 3 | 0 | 1 | 0 |
| Licensing & Control Center | 59% | 9 | 1 | 6 | 0 | 1 |
| Code quality | 61% | 4 | 3 | 2 | 0 | 0 |
| HR | 62% | 1 | 3 | 0 | 0 | 2 |
| Authentication & access | 64% | 3 | 3 | 1 | 0 | 2 |
| Finance | 68% | 5 | 5 | 0 | 1 | 2 |
| Academic | 71% | 3 | 4 | 0 | 0 | 3 |
| Parent portal | 83% | 2 | 1 | 0 | 0 | 3 |

### How to read the two percentages in SUMMARY.md

* **Feature completion** (this file): what fraction of listed capabilities is Done/Partial.
* **Role coverage** (below): for each role, how many of the features it *can* reach are Done.

| Role | Reachable features | D | P | B | M | T |
|---|---|---|---|---|---|---|
| ADM | 52 | 17 | 18 | 4 | 5 | 8 |
| DIR | 30 | 11 | 16 | 0 | 1 | 2 |
| REG | 27 | 6 | 13 | 0 | 3 | 5 |
| TCH | 15 | 4 | 7 | 0 | 1 | 3 |
| FIN | 29 | 12 | 10 | 0 | 2 | 5 |
| HR | 11 | 4 | 5 | 0 | 0 | 2 |
| INV | 10 | 3 | 6 | 0 | 0 | 1 |
| LIB | 10 | 3 | 5 | 0 | 0 | 2 |
| CAF | 9 | 3 | 5 | 0 | 0 | 1 |
| AUD | 7 | 4 | 3 | 0 | 0 | 0 |
| PAR | 17 | 5 | 3 | 0 | 3 | 6 |
| STU | 16 | 3 | 4 | 0 | 2 | 7 |
| CLN | 3 | 1 | 0 | 0 | 2 | 0 |
| ZNV | 41 | 20 | 9 | 9 | 1 | 2 |
