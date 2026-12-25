# 07 — Feature Status and End-to-End Tests

**Status vocabulary**

| Status | Meaning |
|---|---|
| **IMPLEMENTED** | UI + API + service + model paths all exist and are wired (source-verified) |
| **BROKEN** | Wired but the route cannot be reached / the operation cannot succeed (proven) |
| **PARTIAL** | Some layers exist, others are stubs, UI-only, or ungated |
| **NOT FOUND** | Claimed by documentation but absent in code |

**Runtime caveat:** no end-to-end flow was executed against a running system (no Docker, no
safe test DB). "Verified" below means *source-verified*, never *runtime-verified*. The one
exception is the executed unit/integration-style pytest suites, which use mocks, not a live DB.

---

## 1. Feature matrix

| Module | Backend | Frontend | Mobile | Status | Evidence / caveat |
|---|---|---|---|---|---|
| Authentication, MFA, WebAuthn, recovery | 16 + 6 + 10 routes | `/login`, `/super-admin/login`, MFA card, recovery pages | `LoginScreen`, `MFAScreen`, `SecurityScreen` | IMPLEMENTED | Cookie+CSRF verified in source; MFA bootstrap flow present |
| RBAC / roles / switching | `roles.py` (6), `permissions.py` (310 lines) | `auth-context.hasPermission`, nav gating | role-aware home | IMPLEMENTED | Permission union across roles; `SUPER_ADMIN` bypass |
| Students (CRUD, transfer, promote, docs, transcript) | `students.py` 16 routes | `/admin/students*`, `/registrar/students*` | `StudentPortal` | **PARTIAL — export BROKEN (ZEN-001)** | Everything works except `GET /students/export-excel` |
| Student bulk import | `POST /students/bulk-import`, `/students/import-excel` | `/registrar/students/import` | — | IMPLEMENTED | Licence-gated (`require_licensed_feature("import")`) |
| Academic structure (years, semesters, classes, sections, subjects, timetable) | `academic.py` 43 routes | `(admin)` + `(legacy)` twins | `TeacherPortal` timetable tab | IMPLEMENTED (duplicate UI, ZEN-024) | |
| Exams, marks, grades, report cards | `academic.py` exams, `report_cards.py` (3) | `/teacher/grades*`, `/admin/report-cards*` | marksheet tab | IMPLEMENTED | Grading single-source `utils/grading.py` |
| Attendance (bulk, window, fix-a-mark, export) | `attendance.py` (4) | teacher mark/fix, HR attendance | `TeacherPortal` attendance + offline queue | IMPLEMENTED | Window gate 08:00–10:00 EAT (`attendance_window_start/end`); export route reachable |
| Finance (accounts, invoices, payments, journal, ledger, trial balance, budgets, payroll, AR/AP aging) | `finance.py` 47 routes | 17 `(finance)` pages | parent pay flow | IMPLEMENTED with defects | ZEN-015 (invoice), ZEN-016 (negative payment) |
| Parent portal | `parent_portal.py` (5), `parent_payments.py` (11) | `/parent/*` 9 pages + `/parent/payments` | `ParentPortal` | IMPLEMENTED | Parent resolved via `Parent.user_id` (previous `User.parent_id` bug is fixed) |
| Student portal | `student_portal.py` (3) | `/student/*` 8 pages | `StudentPortal` | IMPLEMENTED | Finance/documents read endpoints exist |
| HR (employees, contracts, leave, payroll, performance, recruitment) | `hr.py` 13 | `(hr)` 10 pages | — | IMPLEMENTED | Known gaps in docs (contract overlap, leave balance sign) |
| Inventory + procurement + GRN + supplier statement | `inventory.py` 14, `procurement.py` 15 | `(inventory)` 10 pages | — | IMPLEMENTED | Supplier statement export route exists and is reachable |
| Library | `library.py` 10 | `(library)` 7 pages | — | IMPLEMENTED | Fine accrual still static (documented) |
| Cafeteria POS + wallet | `cafeteria.py` 7 | `(cafeteria)` 7 pages | student wallet | IMPLEMENTED | `CafeteriaOrder.total` drift risk (known) |
| Corporate cards (departments, employees, scan) | `corporate.py` 9 | `(corporate)` 15 pages | — | IMPLEMENTED, **no tenant column** (ZEN-018) | |
| NFC | `nfc.py` (5) + `nfc_v2.py` (18) | registrar NFC, corporate scans | — | IMPLEMENTED | Licence-gated; `/nfc/public/lookup` open (ZEN-020) |
| QR | `qr.py` (4), `scanner.py` (1) | registrar QR, teacher scanner | `QrScanScreen` | IMPLEMENTED | Licence-gated |
| Device changes (anti-piracy) | `licenses.py` device-change routes | `/admin/device-changes`, `/super-admin/device-changes` | — | **BROKEN (ZEN-002)** | List endpoint unreachable → page always errors |
| Announcements / messages / notifications | `announcements.py` (4), `communication.py` (11), `ws.py` (1) | notification bell + pages | `NotificationsScreen` + FCM | IMPLEMENTED | WebSocket registered and pushes by user id |
| Dashboards (15) | `dashboard.py` (6), `platform_commission.py` (8) | 15 `DashboardShell` pages + 14 widgets | role home | IMPLEMENTED | 138 frontend unit tests cover shell/widgets |
| Reports / exports | `reports.py` (1 dispatcher), export endpoints | `/admin/reports`, `/admin/exports` | — | **PARTIAL** | Students export broken (ZEN-001); invoices/payments/exam-results/attendance exports reachable |
| Backups | `backup.py` (4) | `/super-admin/backups` | — | IMPLEMENTED but **invisible + unconfirmed delete** (ZEN-011, ZEN-012) | |
| Platform / IGA | `platform_commission.py`, `iga.py`, `metrics.py` | `/platform/{admin,services}` (orphan), super-admin revenue | — | PARTIAL | Pages have zero inbound links (ZEN-011) |
| Sync (school ⇄ VPS) | `sync.py` (6), `sync_service.py`, `sync_worker.py` | — | — | IMPLEMENTED | HMAC contract test present; no live sync run |
| Licensing (local + authority + heartbeat) | `licenses.py` (13), `license_authority.py` (3), `heartbeat_service.py` | super-admin licences/schools | mobile licence lock | IMPLEMENTED | See `08` |
| Installer (school / org / branch) | `installer.py` (7), `activate.py` (10), `setup.py` (7) | `(installer)` 5 pages | — | IMPLEMENTED | ZEN-017 (weak super-admin password) |
| Feature flags | `features.py` returns `{chapa, push}` only | `useFeatures()` reads the same two | `push.ts` checks `push` | **PARTIAL (ZEN-021)** | Of the eight modules named in `AGENTS.md` only Chapa has a flag; Telebirr, NFC, QR, Library, Cafeteria, AI, SMS have none (NFC/QR are licence-gated instead) |
| Control Center | customers, licences, updates, monitoring, partners, public resolve/config | login, dashboard, customers, monitoring | resolves school via CC | IMPLEMENTED | 1 failing test (ZEN-004) |
| License Server | admin/school auth, licences, heartbeat | — | — | IMPLEMENTED | 27 tests pass |

---

## 2. Flows that were traced endpoint-by-endpoint (source-verified, not executed)

| Flow | Trace | Verdict |
|---|---|---|
| Registrar registers a student | `(registrar)/students/new` → `POST /students` → `StudentCreate` → tenant pinning → `create_student` → `StudentResponse` | Consistent; no duplicate prevention |
| Student spreadsheet export | `/registrar/students` button → `GET /students/export-excel` → **routed to `get_student`** | **Broken (ZEN-001)** |
| Finance records a payment | `/finance/payments` → `POST /payments` (idempotency key required) → invoice lock + overpayment guard + journal entry | Consistent; negative amount allowed (ZEN-016) |
| Finance creates an invoice | `/finance/invoices/new` → `POST /invoices` → lines summed → commit → student lookup | **Commit before validation (ZEN-015)** |
| Teacher marks attendance offline | `TeacherPortal` queue → `POST /attendance/bulk` with `X-Idempotency-Key` → `attendance_batch` replay guard | Consistent; window gate applies |
| Parent pays an invoice | `ParentPortal` → parent-payments create-session → Chapa callback → `payment-session` status polling | Wired; Chapa webhook not exercised |
| Admin views device changes | nav → `/admin/device-changes` → `licenseService.deviceChanges()` → **routed to `get_license`** | **Broken (ZEN-002)** |
| Super admin downloads a backup | `/super-admin/backups` (no nav link) → `GET /backups` → download URL | Reachable only by typing the URL (ZEN-011) |
| Installer activates a school server | `/installer/school` → `POST /installer/verify-license` → `POST /installer/initialize-main` | Master-key/licence gates present |
| Licence suspend propagates | CC suspend → heartbeat response `{suspend}` → `apply_remote_control` → durable flag on `server_identities` + Redis lock | Code path present; multi-service drill unverified |

---

## 3. End-to-end tests that exist but were **not** executed here

| Suite | What it covers | Blocker |
|---|---|---|
| `frontend/e2e/*.spec.ts` (10 files) | auth setup, admin, dashboard, login, nfc, payments, registrar, student, teacher, parent | Playwright needs a running frontend+backend+DB; Docker daemon unavailable |
| `mobile-app/scripts/e2e/run-all.mjs` (4 suites) | portals (27 checks), MFA (13), teacher (17), attendance (2) | Needs a live stack; also seeds data |
| `deploy/e2e-verify.sh` | In-container verification of a deployed stack | Needs docker compose stack |
| `.github/workflows/e2e.yml` | CI variant of the Playwright suite (pg16 + redis + seed) | Not run locally (no Docker) |

Recorded history in `AGENTS.md` says these suites have passed on a live stack, but **this audit
does not inherit those results** — they are prior claims, not measurements made here.

---

## 4. Feature-level defects

1. **ZEN-001** — student export unreachable (HIGH).
2. **ZEN-002** — device-changes list unreachable (HIGH).
3. **ZEN-015** — invoice persisted before student validation (HIGH).
4. **ZEN-012** — backup deletion has no confirmation (HIGH).
5. **ZEN-011** — 4 features invisible in navigation (MEDIUM).
6. **ZEN-021** — feature-flag architecture only 2/8 implemented (MEDIUM).
7. **ZEN-024** — 20 reachable legacy duplicates (architecture/UX debt).

---

## 5. What is definitely *not* proven

- That any page renders its data correctly (no browser).
- That any mutation persists correctly (no DB).
- That offline/sync recovers correctly (no two-node environment).
- That licensing degrades gracefully on a real school server (no deployment).
