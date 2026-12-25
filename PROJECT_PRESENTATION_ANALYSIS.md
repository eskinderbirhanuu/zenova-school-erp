# ZENOVA School ERP — Project Presentation Analysis

**Prepared:** 2026-10-03
**Basis:** Direct inspection of the local working tree (source code, tests, and audit
reports), a live verification session against the running stack (FastAPI backend :8000,
Next.js frontend dev server, PostgreSQL, ephemeral Redis), and the prior audit series
documented in `IMPLEMENTATION_STATUS.md`, `BUG_REPORT.md`, `ZENOVA_COMPLETE_PAGE_FUNCTIONAL_MAP.md`,
`ZENOVA_ROLE_PERMISSION_MATRIX.md`, `ZENOVA_END_TO_END_WORKFLOWS.md`,
`ZENOVA_LIVE_APPLICATION_TEST_REPORT.md`, and `docs/ZENOVA_COMPLETE_SYSTEM_INVENTORY.md`.

**Status vocabulary used in this document (only these):**
`IMPLEMENTED` (verified in code and by test runs) · `PARTIALLY IMPLEMENTED` ·
`PLANNED` · `UNVERIFIED` (implemented in code but not exercised in verification sessions) ·
`NOT IMPLEMENTED` (no code found).

> Nothing in this report invents screens, endpoints, tables, or working features.
> Every claim is traceable to the sources listed above.

---

## 1. Executive summary

ZENOVA School ERP is an **enterprise, multi-tenant school management system** shipped as a
commercial product with a license-based distribution model:

- A **customer-facing School ERP** (FastAPI backend + Next.js web frontend + React Native
  mobile app) deployed per school (VPS, Docker, Kubernetes, or offline/LAN-capable school package).
- A **private vendor Control Center** (FastAPI + Next.js) that manages customers/schools,
  issues licenses, publishes remote configuration, and monitors deployments. It is never
  shipped to customers.
- A **standalone cloud license server** performing license validation with signed
  heartbeats, offline grace periods, and remote control (suspend/force-verify).

Scale of the codebase (verified on disk): **59 backend endpoint modules**, **241 web page
routes** across 17 route groups, **90 SQLAlchemy model files**, **48 Alembic migrations**,
**582 passing backend tests**, plus control-center (39), license-server (11), frontend
(vitest 27/27 + clean typecheck), and mobile (13/13 unit tests, clean typecheck).

---

## 2. Project purpose and target users

**Purpose:** replace fragmented school administration (paper registers, spreadsheets,
disconnected tools) with one auditable, role-aware system covering the full school
operation: admissions, academics, attendance, finance, HR, library, inventory, cafeteria,
communication, and reporting — with a financial core built on real double-entry accounting.

**Target users:**

| Audience | What they get |
|---|---|
| School Director / Owner | Oversight KPIs, financial position, staff management, audit trail |
| School Admin / Registrar | Student lifecycle, Excel bulk import, identity/QR cards, documents |
| Teachers | Own timetable, attendance marking, exam results/grades entry |
| Finance officer | Invoices, payments, wallets, ledger, budgets, payroll, procurement |
| Parents / Students | Portal + mobile: results, invoices, payments, announcements |
| IT / Installer | Setup wizard, health checks, backup, licensing, system metrics |
| Auditor | Read-only audit surface with full activity trail |

---

## 3. Architecture and technology stack (verified)

### 3.1 Three applications

| App | Location | Stack | Purpose |
|---|---|---|---|
| School ERP backend | `backend/` | FastAPI 0.115.6, SQLAlchemy 2.0.36, Alembic 1.14.1, Pydantic 2.10.4, Redis 5.2.1 client, APScheduler | All business logic and APIs |
| School ERP frontend | `frontend/` | Next.js 16.2.9, React 19.2.4, TypeScript 5, Tailwind CSS 4 | 241-page web application |
| School ERP mobile | `mobile/` | React Native (Expo) | Parent/student companion app |
| Vendor Control Center | `control-center/backend` + `control-center/frontend` | FastAPI + Next.js | Customer/license/deployment management (private) |
| Cloud license server | `license-server/` | FastAPI | License validation, heartbeats, remote control |

### 3.2 Deployment shape

- Frontend proxies API calls to the backend at `localhost:8000/api/v1` by default
  (`frontend/src/proxy.ts`); configurable per environment.
- Backend uses PostgreSQL (async-capable SQLAlchemy 2.0) and Redis for rate limiting and
  token blacklisting; APScheduler for scheduled jobs.
- Licensing: product activation (`activate`), license authority endpoints, offline grace
  period with signed heartbeats (verified live: backend reports `license verified,
  setup complete`).
- Vendor Control Center talks to a separate license server (`:8002` in the local demo).

---

## 4. Frontend structure (verified)

- **241 page routes** in 17 route groups:
  `(admin) (auditor) (cafeteria) (corporate) (director) (finance) (hr) (installer)
  (inventory) (legacy) (library) (parent) (public) (registrar) (student) (super-admin)
  (teacher)`, plus top-level `auth`, `dashboard`, and `platform` areas.
- Route groups map 1:1 to business roles, so authorization intent is visible in the URL
  structure itself.
- Shell components: `AppShell`, `Sidebar`, `Header`, `Breadcrumb`, `Providers`,
  `LoginScreen` (control-center) — consistent navigation across every role surface.
- UX: Tailwind 4 design system, skeleton loading states, chart widgets on dashboards,
  form validation with inline errors.
- Frontend quality: **vitest 27/27 passing, clean typecheck**.

## 5. Backend structure (verified)

**59 endpoint modules** in `backend/app/api/v1/endpoints/`:

```
academic activate announcements archive attendance audit_logs auth backup branches
cafeteria card_design communication conflicts corporate currencies dashboard events
export_router features finance health hr iga installer inventory library license_authority
licenses metrics nfc nfc_v2 parent_payments parent_portal parents password_recovery
platform_commission procurement qr report_cards reports roles scanner schools sequences
settings setup setup_wizard staff student_portal students support_tickets sync teachers
telegram users webauthn ws
```

- Layered design: `api/v1/endpoints` → `services/` (business logic) → `models/` (SQLAlchemy).
- `health.py` is **system health monitoring** (disk, DB, uptime checks) — it is not a
  student health-records module.
- Specialty services: QR/identity cards (`qr`, `card_design`, `card_qr_service`),
  NFC attendance backend (`nfc`, `nfc_v2`), WebSocket push (`ws`), Telegram integration
  (`telegram`), WebAuthn passkey support (`webauthn`), bulk Excel export
  (`export_router`), data sync (`sync`), backup (`backup`), sequences (`sequences`),
  scanner (`scanner`), IGA analytics summary (`iga`).

## 6. Database design (verified)

- **90 SQLAlchemy model files** under `backend/app/models/` covering tenants (schools,
  branches), users/staff/parents, students, academics (classes, sections, subjects, exams,
  timetable, report cards), attendance, finance (invoices, payments, journal, budgets,
  payroll, wallets), library, inventory/procurement, cafeteria, communication,
  announcements, audit logs, licensing, sync state.
- **48 Alembic migrations** — the schema is migration-managed, not ad-hoc.
- Multi-tenancy: school + branch scoping threaded through models and queries.

## 7. User roles and permissions (verified)

- Roles defined in `backend/app/core/permissions.py`: a `ROLE_PERMISSIONS` mapping with
  `SUPER_ADMIN` at the top and per-role permission sets (director/admin/registrar/
  teacher/parent/student/auditor and more).
- Permission checks consult a **DB-backed `role_permissions` table first** and fall back
  to the built-in dict — so vendors/schools can tune permissions without code changes.
- Route guards on the frontend mirror backend permissions per route group.
- Demo accounts: one active seeded user per role, created by
  [seed_local_demo.py](backend/scripts/seed_local_demo.py) — used for the live walkthroughs
  in this presentation (credentials are local demo values defined in that script).
- Verified live: a parent-session request to an admin-only surface is rejected with 403
  (RBAC negative test, capture `17_rbac_unauthorized`).

## 8. Implemented features and workflows (with status)

| Module                                                                                                     | Status                                                                 | Evidence                                                                                                                     |
| ---------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Multi-tenancy (schools, branches, corporate HQ surface)                                                    | IMPLEMENTED                                                            | tenant tests; `(corporate)` route group                                                                                      |
| Student lifecycle (admissions, registration, classes, sections, subjects, exams, timetable, report cards)  | IMPLEMENTED                                                            | tenant tests, live UI (exams page fixed §10.34)                                                                              |
| Attendance (mark, bulk + idempotency, QR, NFC backend)                                                     | IMPLEMENTED                                                            | test_attendance_service, live journeys                                                                                       |
| Finance (invoices, payments, journal, budgets, payroll, wallets, AP aging, supplier payments, procurement) | IMPLEMENTED                                                            | test_finance_service/security, live journeys B/J                                                                             |
| Parent/Student portals (web + mobile)                                                                      | IMPLEMENTED                                                            | live page-by-page walks (§10.31/§10.32)                                                                                      |
| Library (books, members, borrow/return, fines, reports)                                                    | IMPLEMENTED                                                            | live walk §10.33 (auto-fine verified)                                                                                        |
| Inventory (items, suppliers, movements, assets, procurement dashboard)                                     | IMPLEMENTED                                                            | live walk + browser E2E                                                                                                      |
| Cafeteria (products, POS, menus, wallet top-ups)                                                           | IMPLEMENTED                                                            | live walk; `(cafeteria)` route group                                                                                         |
| Identity/QR cards + NFC attendance backend                                                                 | IMPLEMENTED (NFC backend; NFC hardware flow UNVERIFIED without device) | nfc_v2.py, card_qr_service.py                                                                                                |
| HR & payroll                                                                                               | IMPLEMENTED                                                            | `hr` endpoints, staff schemas, test_staff_password.py                                                                        |
| Communication (announcements, Telegram, WebSocket push)                                                    | IMPLEMENTED                                                            | announcements, telegram, ws endpoints                                                                                        |
| Auditing                                                                                                   | IMPLEMENTED                                                            | audit_logs endpoint; control-center audit tests (test_audit_and_lifecycle.py)                                                |
| Licensing & activation                                                                                     | IMPLEMENTED                                                            | license endpoints, license server tests (11 passing), live `license verified`                                                |
| Setup wizard / installer / system health                                                                   | IMPLEMENTED                                                            | setup, setup_wizard, installer, health endpoints                                                                             |
| Excel bulk import/export                                                                                   | IMPLEMENTED                                                            | export_router, registrar import UI                                                                                           |
| Security hardening (rate limiting, blacklists, password policy, WebAuthn)                                  | IMPLEMENTED                                                            | core/rate_limit.py, core/auth_deps.py, webauthn                                                                              |
| Offline/LAN operation                                                                                      | PARTIALLY IMPLEMENTED                                                  | offline grace period in licensing verified; LAN package + sync flow documented, full offline ERP mode not verifiable locally |
| Cloud synchronization                                                                                      | PARTIALLY IMPLEMENTED                                                  | sync endpoints/models exist; end-to-end cloud sync not exercised in verification                                             |
| Health records, discipline, certificates, digital documents                                                | NOT IMPLEMENTED                                                        | 0 source matches for health_record/discipline/certificate modules                                                            |
| Mobile offline mode                                                                                        | UNVERIFIED                                                             | mobile app unit tests pass; offline behavior not exercised                                                                   |

## 9. Security mechanisms (verified in code)

- JWT auth with token blacklisting on logout (`core/auth_deps.py`); blacklist checks
  fail open if Redis is down (documented trade-off).
- Login rate limiting **fails closed** without Redis (503) — verified in
  `core/rate_limit.py`.
- Role/permission middleware (`require_permission`) + DB-backed permission tuning.
- Pydantic request validation on every endpoint; structured logging; global error
  handlers.
- Password policy + recovery flow (`password_recovery`), staff password hashing tests
  (test_staff_password.py).
- Control Center: settings-based admin password (default credentials rejected with 401 —
  verified live), audit log of every management action.

## 10. Offline/LAN and sync (verified boundaries)

- **Licensing offline grace:** backend validates a signed license heartbeat and keeps
  operating within a grace window when the license server is unreachable (verified in
  license-server tests + live `license verified` state).
- **Sync infrastructure exists:** `sync` endpoint module, sync-state models.
- **Not verifiable locally:** a full offline-LAN ERP mode and end-to-end cloud sync were
  not exercised in this environment; the presentation marks them as partially
  implemented and never demos them as proven.

## 11. Testing (verified run results)

| Suite | Result |
|---|---|
| Backend (pytest) | **582 passing** |
| Control Center backend | **39 passing** |
| License server | **11 passing** |
| Frontend (vitest) | **27/27 passing**, clean typecheck |
| Mobile (unit) | **13/13 passing**, clean typecheck |

## 12. Limitations, known bugs, and technical debt

From `BUG_REPORT.md` and this session's verification:

- Health records, discipline, certificates, and digital-documents modules are absent.
- Full offline/LAN ERP mode and end-to-end cloud sync are partial.
- NFC hardware flow cannot be demonstrated without physical NFC devices.
- Token-blacklist fail-open during a Redis outage is a deliberate availability trade-off
  that should be revisited for high-security deployments.
- The local demo runs the frontend on a dev port (54148) with a production build
  recommended before real deployment.
- Exams page UI defect found and fixed during prior verification (§10.34 of the test
  report).

## 13. Future improvements (presented as roadmap, not features)

- Health records + discipline + digital certificates modules.
- Complete offline-first ERP mode with conflict-free sync (the `conflicts` endpoint is a
  foundation).
- Native NFC attendance device flow.
- Production deployment pipeline (Docker/K8s manifests exist as docs; CI/CD hardening).

## 14. Presentation assets and video capability

- Real app screenshots: captured at 1920×1080 into `presentation/assets/screenshots/`
  (login, admin, teacher, parent, finance, registrar, library, inventory, cafeteria,
  auditor, RBAC-negative test) using Playwright against the live local stack.
- Architecture diagrams and slide cards: `presentation/assets/slides/`.
- Narration scripts + storyboard: `PRESENTATION_STORYBOARD.md`.
- Subtitles: `presentation/subtitles.srt`.
- Assembly: ffmpeg 7.1 (imageio-ffmpeg) available locally — the MP4 is assembled and
  verified in `presentation/ZENOVA_School_ERP_Presentation.mp4` at 1920×1080.
