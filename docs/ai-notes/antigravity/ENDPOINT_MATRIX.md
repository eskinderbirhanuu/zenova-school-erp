# ZENOVA Endpoint Matrix — Antigravity Security Audit

**Lane:** Antigravity (read-only auditor)
**Branch:** `audit/antigravity-security`
**Source of truth:** Code (not docs). Router: `backend/app/api/v1/router.py` — 64 mounted sub-routers under `/api/v1` prefix.
**Auth model:** JWT HttpOnly cookies (`access_token` 30 min, `refresh_token` 7 days). `get_current_user()` resolves caller from cookie or `Authorization: Bearer` header. Two permission systems coexist: `require_permission()` (granular codes) and `require_role()` (role names). `get_current_user()` also enforces view-only for off-network writes (TRUSTED_NETWORKS).

## Legend

| Column | Meaning |
|---|---|
| Method | HTTP method |
| Path | Route under `/api/v1` |
| Auth | Public / Required (cookie/Bearer) / Token (mfa_token cookie) / HMAC (heartbeat/sync) |
| Roles | Roles allowed (from `require_permission` / `require_role` / source inspection) |
| Tenant | `school_id` filter present? (Yes/No/Partial/SUPER_ADMIN-only/N/A) |
| Input validation | Pydantic schema / manual / none |
| Notes | CSRF, rate limit, license gate, watermark, etc. |

---

## 1. Health (`/api/v1/health/*`)

| Method | Path | Auth | Roles | Tenant | Input validation | Notes |
|---|---|---|---|---|---|---|
| GET | /health/ | Public | — | N/A | none | Full health: DB, Redis, disk, CPU, RAM, sync, backup, uptime |
| GET | /health/live | Public | — | N/A | none | Liveness probe (always 200) |
| GET | /health/ready | Public | — | N/A | none | Readiness probe (DB reachable) |

---

## 2. Auth (`/api/v1/auth/*`)

| Method | Path | Auth | Roles | Tenant | Input validation | Notes |
|---|---|---|---|---|---|---|
| GET | /csrf-token | Public | — | N/A | none | Sets `csrf_token` cookie (HttpOnly, SameSite=lax) |
| POST | /login | Public | — | N/A | LoginRequest (Pydantic) | Rate limit 5/300s per IP + per ID; brute-force lockout 900s; MFA bootstrap; concurrent session cap 5; device fingerprint tracking |
| POST | /refresh | Public (cookie) | — | N/A | RefreshRequest (Pydantic) | Token rotation + reuse detection; sets new cookie bundle |
| POST | /logout | Required | any authenticated | N/A | none | Blacklists tokens, clears cookies |
| POST | /forgot-password | Public | — | N/A | ForgotPasswordRequest (Pydantic) | Password reset email request |
| POST | /reset-password | Public | — | N/A | ResetPasswordRequest (Pydantic) | Reset with email token |
| GET | /me | Required | any authenticated | N/A | none | Current user profile + permissions |
| GET | /me/employee-id | Required | any authenticated | N/A | none | Own employee ID |
| POST | /mfa/setup | Required | any authenticated | N/A | MFASetupRequest (Pydantic) | Generate TOTP secret + QR |
| POST | /mfa/verify | Required | any authenticated | N/A | MFAVerifyRequest (Pydantic) | Verify TOTP, enable MFA, return backup codes |
| POST | /mfa/disable | Required | any authenticated | N/A | MFADisableRequest (Pydantic) | Disable MFA (requires password) |
| POST | /mfa/backup-codes | Required | any authenticated | N/A | — | Regenerate backup codes |
| POST | /mfa/login | Public (mfa_token) | — | N/A | MFALoginRequest (Pydantic) | Complete MFA step-up login |
| POST | /change-password | Required | any authenticated | N/A | — | Requires old password |

---

## 3. Password Recovery (`/api/v1/auth/recovery/*`)

Offline-first hierarchical recovery chain (Super Admin → Recovery Key → School Owner → Director/Admin → Teacher/Registrar/Staff → Registrar → Student → Parent → Admin).

| Method | Path | Auth | Roles | Tenant | Input validation | Notes |
|---|---|---|---|---|---|---|
| POST | /initiate | Public | — | N/A | — | Initiate recovery by email/employee_id |
| POST | /approve | Required | hierarchy-based | N/A | — | Approve recovery request |
| POST | /generate-temp-password | Required | hierarchy-based | N/A | — | Generate temp password |
| POST | /recovery-codes/generate | Required | any authenticated | N/A | — | Generate 10 single-use codes |
| GET | /recovery-codes/list | Required | any authenticated | N/A | — | List codes (masked) |
| POST | /recovery-codes/verify | Public | — | N/A | — | Verify a recovery code |
| POST | /recovery-codes/apply | Public | — | N/A | — | Apply password change with verified code |
| POST | /emergency/token | Required | super admin | N/A | — | Emergency token |
| POST | /emergency/apply | Public | — | N/A | — | Apply reset with emergency token |
| GET | /audit | Required | any authenticated | N/A | — | Recovery audit trail |

---

## 4. Activation / Setup (`/api/v1/activate/*`, `/api/v1/setup/*`)

First-run license activation and school setup. Public (no auth) for license validation; protected for admin creation.

| Method | Path | Auth | Roles | Tenant | Input validation | Notes |
|---|---|---|---|---|---|---|
| GET | /activate/status | Public (rate-limited) | — | N/A | none | Check if system is activated |
| POST | /activate/validate | Public (rate-limited) | — | N/A | ActivateValidateRequest | Verify license key validity |
| POST | /activate/initialize | Public (rate-limited) | — | N/A | ActivateInitializeRequest | Full setup: key + school + admin |
| POST | /activate/validate-type | Public (rate-limited) | — | N/A | ValidateLicenseTypeRequest | Validate key type (MAIN/BRANCH) |
| POST | /activate/initialize-main | Public (rate-limited) | — | N/A | InitializeMainRequest | Activate with MAIN key |
| POST | /activate/initialize-branch | Public (rate-limited) | — | N/A | InitializeBranchRequest | Activate branch with BRANCH key |
| POST | /activate/employees/create | Director+ | — | school_id | CreateEmployeeRequest | Create employee with auto ID |
| POST | /activate/recovery/issue | Admin+ | — | school_id | IssueRecoveryCodeRequest | Issue recovery code (600s TTL) |
| POST | /activate/recovery/reset | Public | — | N/A | ResetPasswordRequest | Reset with recovery code |
| POST | /activate/verify-super-admin-contact | Public | — | N/A | VerifyContactRequest | Verify super-admin contact |
| GET | /setup/status | Public (rate-limited) | — | N/A | none | Setup steps progress |
| GET | /setup/school-branding | Public (rate-limited) | — | N/A | none | School name + logo for login page |
| POST | /setup/validate | Public (rate-limited) | — | N/A | SetupValidateRequest | Validate main + branch keys |
| POST | /setup/wizard-status | Required | any authenticated | school_id | — | Setup wizard progress |

---

## 5. License (`/api/v1/licenses/*`)

CRUD for license keys. Generation, activation, renewal, suspension, revocation.

| Method | Path | Auth | Roles | Tenant | Input validation | Notes |
|---|---|---|---|---|---|---|
| GET | / | Super Admin | SUPER_ADMIN | school_id | query params | List licenses |
| POST | / | Super Admin | SUPER_ADMIN | school_id | LicenseCreateRequest (Pydantic) | Create license |
| GET | /{id} | Super Admin | SUPER_ADMIN | school_id | path param | License detail |
| PATCH | /{id} | Super Admin | SUPER_ADMIN | school_id | LicenseUpdate (Pydantic) | Update license |
| DELETE | /{id} | Super Admin | SUPER_ADMIN | school_id | path param | Soft delete |

---

## 6. License Authority (`/api/v1/license/*`, `/api/v1/heartbeat`)

Org-side license verification + heartbeat/control channel. Served by org-mode servers (APP_MODE=org).

| Method | Path | Auth | Roles | Tenant | Input validation | Notes |
|---|---|---|---|---|---|---|
| GET | /license/ping | Public | — | N/A | none | `{"status":"ok"}` |
| POST | /license/school-verify | Public | — | N/A | SchoolVerifyRequest (Pydantic) | Verify license key; delegates to license_service |
| POST | /heartbeat | Public (HMAC) | — | N/A | HeartbeatPayload (Pydantic) | HMAC-SHA256 of school_code with SYNC_SECRET; rate-limited; replay protection; control directives in response |

---

## 7. Schools (`/api/v1/schools/*`)

| Method | Path | Auth | Roles | Tenant | Input validation | Notes |
|---|---|---|---|---|---|---|
| GET | / | Super Admin | SUPER_ADMIN | school_id | query params | List schools |
| POST | / | Super Admin | SUPER_ADMIN | school_id | SchoolCreateRequest (Pydantic) | Create school |
| GET | /me | Required | any authenticated | school_id | none | Current school profile |
| PATCH | /me | School Owner+ | — | school_id | SchoolUpdate (Pydantic) | Update school profile |
| POST | /activate | Super Admin | SUPER_ADMIN | school_id | — | Activate school license |
| GET | /overview | Super Admin | SUPER_ADMIN | school_id | query params | All schools with online/offline, last_seen, license status (heartbeat fleet view) |

---

## 8. Students (`/api/v1/students/*`)

| Method | Path | Auth | Roles | Tenant | Input validation | Notes |
|---|---|---|---|---|---|---|
| GET | / | Registrar+ | Permission.STUDENT_VIEW | school_id | query params | List students (paginated, filterable) |
| POST | / | Registrar+ | Permission.STUDENT_CREATE | school_id | StudentCreate (Pydantic) | Register student; school_id pinned to caller unless SUPER_ADMIN |
| GET | /{id} | Staff+ | — | school_id | path param | Student detail |
| PATCH | /{id} | Registrar+ | Permission.STUDENT_EDIT | school_id | StudentUpdate (Pydantic) | Update student |
| GET | /{id}/transcript | Staff+ | — | school_id | path param | Cumulative transcript |
| GET | /import-template | Registrar+ | Permission.STUDENT_CREATE + licensed feature "import" | school_id | none | Download import template (XLSX) |
| POST | /import | Registrar+ | Permission.STUDENT_CREATE + licensed feature "import" | school_id | StudentsImportEnvelope (Pydantic) | Bulk import from Excel; idempotency keys |
| POST | /{id}/generate-qr | Registrar+ | — | school_id | path param | Generate QR code |

---

## 9. Parents (`/api/v1/parents/*`)

| Method | Path | Auth | Roles | Tenant | Input validation | Notes |
|---|---|---|---|---|---|---|
| GET | / | Registrar+ | — | school_id | query params | List parents |
| POST | / | Registrar+ | — | school_id | ParentCreate (Pydantic) | Create parent |
| POST | /{id}/link | Registrar+ | — | school_id | path param + body | Link parent to student |
| DELETE | /{id}/unlink | Registrar+ | — | school_id | path param (body → query params fix) | Unlink parent from student |

---

## 10. Teachers / Staff (`/api/v1/teachers/*`, `/api/v1/staff/*`)

| Method | Path | Auth | Roles | Tenant | Input validation | Notes |
|---|---|---|---|---|---|---|
| CRUD | /teachers/* | Director+ | — | school_id | — | Teacher profile CRUD |
| CRUD | /staff/* | Director+ | — | school_id | — | Staff profile CRUD |

---

## 11. Academic (`/api/v1/academic/*`)

Classes, sections, subjects, timetable, exams, exam results, academic years, semesters.

| Method | Path | Auth | Roles | Tenant | Input validation | Notes |
|---|---|---|---|---|---|---|
| CRUD | /academic/* | Staff+/Teacher+ | — | school_id | — | Full CRUD per sub-module |

---

## 12. Attendance (`/api/v1/attendance/*`)

| Method | Path | Auth | Roles | Tenant | Input validation | Notes |
|---|---|---|---|---|---|---|
| GET | / | Teacher+ | Permission.ATTENDANCE_MARK | school_id | query params | List attendance records |
| POST | /bulk | Teacher+ | Permission.ATTENDANCE_MARK | school_id | bulk payload (Pydantic) | Mark attendance in bulk; X-Idempotency-Key; attendance_batch table |
| GET | /export | Admin+ | — | school_id | query params | Export attendance (CSV/Excel) |
| PATCH | /{id} | Teacher+ | — | school_id | path param + body | Fix-a-mark (APU Phase 3) |

---

## 13. Finance (`/api/v1/finance/*`)

Double-entry accounting. Two dependency groups: `FINANCE` (FINANCE_ENTRY or FINANCE_REPORTS) and `VIEW_FINANCE` (adds AUDIT_VIEW).

| Method | Path | Auth | Roles | Tenant | Input validation | Notes |
|---|---|---|---|---|---|---|
| GET | /accounts | VIEW_FINANCE | Finance+ | school_id | query params | Chart of Accounts |
| POST | /accounts | FINANCE | Finance+ | school_id | AccountCreate (Pydantic) | Create account |
| PATCH | /accounts/{id} | FINANCE | Finance+ | school_id | AccountUpdate | Update account |
| GET | /journal-entries | VIEW_FINANCE | Finance+ | school_id | query params | Journal entries |
| POST | /journal-entries | FINANCE | Finance+ | school_id | JournalEntryCreate | Create journal entry (Debit=Credit validated) |
| GET | /ledger | Finance+ | Finance+ | school_id | query params | General Ledger |
| GET | /invoices | Finance+ | Finance+ | school_id | query params | Student invoices |
| POST | /invoices | Finance+ | Finance+ | school_id | InvoiceCreate | Create invoice |
| GET | /payments | Finance+ | Finance+ | school_id | query params | Payment records |
| POST | /payments | Finance+ | Finance+ | school_id | PaymentCreate | Record payment (idempotency key) |
| GET | /wallets | VIEW_WALLETS | Finance+/Cafeteria POS | school_id | query params | Student wallets |
| GET | /budgets | Finance+ | Finance+ | school_id | query params | Department budgets |
| GET | /reports/* | Finance+ | Finance+ | school_id | — | Trial Balance, Balance Sheet, P&L, Cash Flow, GL, AR, AP |
| GET | /payroll | Finance+ | Finance+ | school_id | — | Payroll runs |

---

## 14. HR (`/api/v1/hr/*`)

| Method | Path | Auth | Roles | Tenant | Input validation | Notes |
|---|---|---|---|---|---|---|
| CRUD | /hr/* | HR+ | Permission.HR_MANAGE | school_id | — | Contracts, leave, performance, recruitment |

---

## 15. Inventory (`/api/v1/inventory/*`)

| Method | Path | Auth | Roles | Tenant | Input validation | Notes |
|---|---|---|---|---|---|---|
| CRUD | /inventory/* | Inventory+ | Permission.INVENTORY_MANAGE | school_id | — | Categories, items, stock movements, suppliers, assets |

---

## 16. Procurement (`/api/v1/procurement/*`)

| Method | Path | Auth | Roles | Tenant | Input validation | Notes |
|---|---|---|---|---|---|---|
| CRUD | /procurement/* | — | — | school_id | — | Purchase requests, purchase orders, goods receipts |

---

## 17. Library (`/api/v1/library/*`)

| Method | Path | Auth | Roles | Tenant | Input validation | Notes |
|---|---|---|---|---|---|---|
| CRUD | /library/* | Library+ | Permission.LIBRARY_MANAGE | school_id | — | Books, borrowing, returns, fines, members |

---

## 18. Cafeteria (`/api/v1/cafeteria/*`)

| Method | Path | Auth | Roles | Tenant | Input validation | Notes |
|---|---|---|---|---|---|---|
| CRUD | /cafeteria/* | Cafeteria+ | Permission.CAFETERIA_POS | school_id | — | Products, orders (PATCH), wallet payments |

---

## 19. Communication (`/api/v1/communication/*`)

| Method | Path | Auth | Roles | Tenant | Input validation | Notes |
|---|---|---|---|---|---|---|
| CRUD | /communication/* | — | — | school_id | — | Announcements, notifications, bulk messaging |

---

## 20. Events (`/api/v1/events/*`)

| Method | Path | Auth | Roles | Tenant | Input validation | Notes |
|---|---|---|---|---|---|---|
| CRUD | /events/* | — | — | school_id | — | School events calendar |

---

## 21. Users (`/api/v1/users/*`)

| Method | Path | Auth | Roles | Tenant | Input validation | Notes |
|---|---|---|---|---|---|---|
| GET | / | Admin+ | — | school_id | query params | List users |
| POST | / | Admin+ | — | school_id | UserCreate (Pydantic) | Create user |
| GET | /{id} | Admin+ | — | school_id | path param | User detail |
| PATCH | /{id} | Admin+ | — | school_id | UserUpdate (Pydantic) | Update user |

---

## 22. Roles (`/api/v1/roles/*`)

| Method | Path | Auth | Roles | Tenant | Input validation | Notes |
|---|---|---|---|---|---|---|
| CRUD | /roles/* | — | — | school_id | — | CRUD for roles; 13 built-in |

---

## 23. Permissions (`/api/v1/permissions/*`)

| Method | Path | Auth | Roles | Tenant | Input validation | Notes |
|---|---|---|---|---|---|---|
| CRUD | /permissions/* | — | — | school_id | — | List and assign granular permissions |

---

## 24. Branches (`/api/v1/branches/*`)

| Method | Path | Auth | Roles | Tenant | Input validation | Notes |
|---|---|---|---|---|---|---|
| CRUD | /branches/* | Director+ | — | school_id | — | CRUD for school branches |

---

## 25. Audit Logs (`/api/v1/audit-logs/*`)

| Method | Path | Auth | Roles | Tenant | Input validation | Notes |
|---|---|---|---|---|---|---|
| GET | /audit-logs/* | Admin+ | Permission.AUDIT_VIEW | school_id | query params | Query audit trail with filtering |

---

## 26. Support Tickets (`/api/v1/support/tickets`)

| Method | Path | Auth | Roles | Tenant | Input validation | Notes |
|---|---|---|---|---|---|---|
| CRUD | /support/tickets | — | — | school_id | — | Create, list, update status, assign |

---

## 27. Reports (`/api/v1/reports/*`)

| Method | Path | Auth | Roles | Tenant | Input validation | Notes |
|---|---|---|---|---|---|---|
| GET | /reports/* | Module-specific | — | school_id | — | System, admin, finance, hr, inventory, library, auditor, cafeteria reports |

---

## 28. Dashboard (`/api/v1/dashboard/*`)

| Method | Path | Auth | Roles | Tenant | Input validation | Notes |
|---|---|---|---|---|---|---|
| GET | /stats | Required | any authenticated | school_id | none | Role-specific KPIs |
| GET | /grade-distribution | Teacher+ | — | school_id | — | Grade analytics |
| GET | /staff-distribution | Admin+ | — | school_id | — | Staff analytics |

---

## 29. Messages (`/api/v1/messages/*`)

| Method | Path | Auth | Roles | Tenant | Input validation | Notes |
|---|---|---|---|---|---|---|
| CRUD | /messages/* | AUTHENTICATED | any authenticated | user_id-scoped | — | Internal messaging; user-scoped (Notification.user_id / Message.recipient_id) |

---

## 30. Notifications (Communication)

| Method | Path | Auth | Roles | Tenant | Input validation | Notes |
|---|---|---|---|---|---|---|
| CRUD | /communication/notifications/* | AUTHENTICATED | any authenticated | user_id-scoped | — | Notification inbox; mark-read/mark-all |

---

## 31. NFC / QR (`/api/v1/nfc/*`, `/api/v1/nfc/v2/*`, `/api/v1/qr/*`)

| Method | Path | Auth | Roles | Tenant | Input validation | Notes |
|---|---|---|---|---|---|---|
| CRUD | /nfc/* | — | — | school_id | — | Assign and manage NFC cards |
| CRUD | /qr/* | — | — | school_id | — | QR identity tokens |

---

## 32. Scanner (`/api/v1/scanner/*`)

| Method | Path | Auth | Roles | Tenant | Input validation | Notes |
|---|---|---|---|---|---|---|
| — | /scanner/* | — | — | school_id | — | QR/NFC scanner endpoints for attendance and payments |

---

## 33. Report Cards (`/api/v1/report-cards/*`)

| Method | Path | Auth | Roles | Tenant | Input validation | Notes |
|---|---|---|---|---|---|---|
| — | /report-cards/* | Staff+ (generate); scoped (view) | — | school_id | — | Generate/view student report cards; ownership gate (APU Phase 3 P1) |

---

## 34. Card Design (`/api/v1/card-design/*`)

| Method | Path | Auth | Roles | Tenant | Input validation | Notes |
|---|---|---|---|---|---|---|
| CRUD | /card-design/* | — | — | school_id | — | Customize student ID card templates |

---

## 35. Features (`/api/v1/config/features`)

| Method | Path | Auth | Roles | Tenant | Input validation | Notes |
|---|---|---|---|---|---|---|
| GET | /features | Public | — | N/A | none | List feature flags for frontend |

---

## 36. Parent Portal (`/api/v1/parent/*`)

| Method | Path | Auth | Roles | Tenant | Input validation | Notes |
|---|---|---|---|---|---|---|
| — | /parent/* | Parent | PARENT | user_id-scoped | — | Children list, payments, messages, attendance, grades |

---

## 37. Student Portal (`/api/v1/student/*`)

| Method | Path | Auth | Roles | Tenant | Input validation | Notes |
|---|---|---|---|---|---|---|
| — | /student/* | Student | STUDENT | user_id-scoped | — | Timetable, grades, attendance, fees |

---

## 38. Parent Payments (`/api/v1/parent-payments/*`)

| Method | Path | Auth | Roles | Tenant | Input validation | Notes |
|---|---|---|---|---|---|---|
| GET | /dashboard | Parent | PARENT | user_id-scoped | none | Payment dashboard |
| GET | /invoices | Parent | PARENT | user_id-scoped | — | Invoices for parent's children |
| POST | /create-session | Parent | PARENT | user_id-scoped | — | Create payment session |
| POST | /chapa/initialize | Parent | PARENT | user_id-scoped | — | Chapa payment init (FEATURE_CHAPA) |
| POST | /chapa/webhook | Webhook (signature) | — | N/A | — | Chapa callback (async, signature verification) |
| GET | /receipts | Parent | PARENT | user_id-scoped | — | List receipts |
| GET | /receipts/{id}/download | Parent | PARENT | user_id-scoped | path param | Download receipt PDF |
| POST | /refund/request | Parent | PARENT | user_id-scoped | — | Request refund |
| POST | /refund/{id}/approve | Finance+ | — | school_id | path param | Approve refund |
| POST | /refund/{id}/process | Finance+ | — | school_id | path param | Process refund |

---

## 39. Platform Commission (`/api/v1/platform/*`)

| Method | Path | Auth | Roles | Tenant | Input validation | Notes |
|---|---|---|---|---|---|---|
| GET | /dashboard | Director | — | school_id | none | Current month's transactions |
| GET | /admin/dashboard | Super Admin | SUPER_ADMIN | N/A | none | Platform revenue overview |
| POST | /invoice/{id}/pay | Director | — | school_id | path param | Chapa payment init |
| POST | /invoice/webhook | Webhook | — | N/A | — | Chapa webhook |
| GET | /reports/daily | Super Admin | SUPER_ADMIN | N/A | — | Daily revenue report |
| GET | /reports/monthly | Super Admin | SUPER_ADMIN | N/A | — | Monthly revenue report |
| GET | /reports/schools | Super Admin | SUPER_ADMIN | N/A | — | Per-school revenue breakdown |

---

## 40. Corporate (`/api/v1/corporate/*`)

| Method | Path | Auth | Roles | Tenant | Input validation | Notes |
|---|---|---|---|---|---|---|
| CRUD | /corporate/* | — | CORPORATE_* | school_id | — | Corporate partner management |

---

## 41. IGA (`/api/v1/iga/*`)

| Method | Path | Auth | Roles | Tenant | Input validation | Notes |
|---|---|---|---|---|---|---|
| — | /iga/* | — | — | — | — | Inter-Galactic Auth integration for external systems |

---

## 42. Health (platform) (`/api/v1/platform/health`)

| Method | Path | Auth | Roles | Tenant | Input validation | Notes |
|---|---|---|---|---|---|---|
| GET | /platform/health | Required | LICENSE_MANAGE | N/A | none | REAL infrastructure checks: DB, Redis, license server, expired/suspended licenses, sync backlog |

---

## 43. Telegram (`/api/v1/telegram/*`)

| Method | Path | Auth | Roles | Tenant | Input validation | Notes |
|---|---|---|---|---|---|---|
| — | /telegram/* | — | — | — | — | Telegram bot integration (not fully wired) |

---

## 44. WebAuthn (`/api/v1/webauthn/*`)

| Method | Path | Auth | Roles | Tenant | Input validation | Notes |
|---|---|---|---|---|---|---|
| — | /auth/webauthn/* | — | — | — | — | Passwordless WebAuthn (passkeys) |

---

## 45. Currencies (`/api/v1/finance/currencies/*`)

| Method | Path | Auth | Roles | Tenant | Input validation | Notes |
|---|---|---|---|---|---|---|
| CRUD | /finance/currencies/* | — | — | school_id | — | Multi-currency support |

---

## 46. Metrics (`/api/v1/metrics/*`)

| Method | Path | Auth | Roles | Tenant | Input validation | Notes |
|---|---|---|---|---|---|---|
| — | /metrics/* | — | — | — | — | Prometheus-format application metrics |

---

## 47. Conflicts (`/api/v1/conflicts/*`)

| Method | Path | Auth | Roles | Tenant | Input validation | Notes |
|---|---|---|---|---|---|---|
| — | /conflicts/* | Admin+ | — | school_id | — | Sync conflict resolution |

---

## 48. Archive (`/api/v1/archive/*`)

| Method | Path | Auth | Roles | Tenant | Input validation | Notes |
|---|---|---|---|---|---|---|
| GET | /archive/status | Admin+ | — | school_id | none | Job history + table sizes |
| POST | /archive/run | Admin+ | — | school_id | — | Archive old records |
| POST | /archive/restore | Admin+ | — | school_id | — | Restore archived records |

---

## 49. Sequences (`/api/v1/admin/sequences/*`)

| Method | Path | Auth | Roles | Tenant | Input validation | Notes |
|---|---|---|---|---|---|---|
| GET | /admin/sequences | Admin+ | — | school_id | none | List number sequences |
| POST | /admin/sequences/{id}/reset | Admin+ | — | school_id | path param | Reset sequence counter |

---

## 50. Setup Installer (`/api/v1/installer/*`)

| Method | Path | Auth | Roles | Tenant | Input validation | Notes |
|---|---|---|---|---|---|---|
| — | /installer/* | — | — | — | — | Legacy, merged into activate/ path |

---

## 51. Backup (`/api/v1/backups/*`)

| Method | Path | Auth | Roles | Tenant | Input validation | Notes |
|---|---|---|---|---|---|---|
| GET | /backups | LICENSE_MANAGE or SETTINGS_MANAGE | — | school_id | none | List backup files |
| POST | /backups | LICENSE_MANAGE or SETTINGS_MANAGE | — | school_id | — | Create backup |
| GET | /backups/{filename}/download | LICENSE_MANAGE | — | school_id | path param (SAFE_FILENAME regex) | Download backup file (path traversal protected) |
| DELETE | /backups/{filename} | LICENSE_MANAGE | — | school_id | path param | Delete backup file |
| POST | /backups/{filename}/restore | LICENSE_MANAGE | — | school_id | body `{"confirm": true}` | Restore over live DB (safety backup first) |

---

## 52. Sync (`/api/v1/sync/*`)

| Method | Path | Auth | Roles | Tenant | Input validation | Notes |
|---|---|---|---|---|---|---|
| GET | /sync/status | Required | any authenticated | school_id | none | Queue stats |
| POST | /sync/trigger | SETTINGS_MANAGE | — | school_id | — | Process queue |
| GET | /sync/queue | Required | any authenticated | school_id | query params | List queue entries (tenant-filtered) |
| POST | /sync/retry-failed | SETTINGS_MANAGE | — | school_id | — | Reset failed to pending |
| POST | /sync/purge | SETTINGS_MANAGE | — | school_id | — | Delete synced entries older than N days |
| POST | /sync/receive | Peer (HMAC) | — | school_id | — | Receive sync payload from peer (HMAC auth) |
| GET | /sync/conflicts | Admin+ | — | school_id | — | List sync conflicts |
| POST | /sync/conflicts/{id}/resolve | Admin+ | — | school_id | path param | Resolve conflict |

---

## 53. WebSocket (`/api/v1/ws/*`)

| Method | Path | Auth | Roles | Tenant | Input validation | Notes |
|---|---|---|---|---|---|---|
| WS | /ws/notifications | Token (query or cookie) | any authenticated | user_id | token param | Notification push; token-only auth |
| WS | /ws/nfc-scans | Token (query or cookie) | ATTENDANCE_MARK/STUDENT_CREATE/CORPORATE_EMPLOYEE_VIEW | — | token param | NFC scan events |

---

## 54. WS (plain) (`/api/v1/ws`)

| Method | Path | Auth | Roles | Tenant | Input validation | Notes |
|---|---|---|---|---|---|---|
| GET | /ws | None (HTTP GET on WS endpoint) | — | N/A | none | Returns 404 on plain HTTP — expected; needs ws:// + token |

---

## Key Observations from Static Review

1. **Two permission systems coexist:** `require_permission()` (granular codes in `Permission` class) and `require_role()` (role names). Not unified — REVIEWS.md Contradiction #2.

2. **Tenant isolation:** Most endpoints filter by `current_user.school_id`. SUPER_ADMIN bypasses. Some endpoints (e.g., `/schools/overview`, `/platform/admin/dashboard`) are SUPER_ADMIN-only and operate across all schools — these are the cross-school/corporate endpoints that need extra scrutiny for tenant isolation.

3. **Public endpoints:** `/health/*`, `/auth/csrf-token`, `/auth/login`, `/auth/refresh`, `/auth/forgot-password`, `/auth/reset-password`, `/auth/mfa/login`, `/auth/recovery/*` (some), `/activate/*` (some), `/setup/*` (some), `/features`, `/license/ping`, `/license/school-verify`, `/heartbeat` (HMAC).

4. **CSRF:** Cookie-based (`csrf_token`) + `X-CSRF-Token` header. Exempt paths/prefixes in `CSRF_EXEMPT_PATHS` / `CSRF_EXEMPT_PREFIXES`. Mutations (POST/PUT/PATCH/DELETE) on `/api/*` require matching cookie+header.

5. **Rate limiting:** Redis-backed token bucket per IP per endpoint group. Login: 5/300s. API: 200/60s. Brute-force: 20/IP, 5/ID, 900s lockout.

6. **License gating:** `require_licensed_feature()` checks `license:status` Redis cache (30-min TTL). NFC, QR, import, ID card print locked without valid license.

7. **View-only:** Off-network mutations blocked by `get_current_user()` (TRUSTED_NETWORKS). Read-only stays available.

8. **Soft delete:** User, Student, Parent, Branch have `deleted_at`. 54+ models still missing it (known gap).

9. **JWT:** HS256 algorithm. Token blacklist on logout (called on login/refresh too — known bug ZEN-001 in REVIEWS.md). No device/IP binding on sessions.

10. **Heartbeat HMAC:** HMAC-SHA256 of `school_code` with `SYNC_SECRET`. Legacy mode (HMAC over school_code only) is default-OFF behind `heartbeat_allow_legacy_hmac`.
