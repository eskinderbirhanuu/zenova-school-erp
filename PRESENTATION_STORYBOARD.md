# ZENOVA School ERP — 30-Minute Video Presentation Storyboard

**Companion documents:** [PROJECT_PRESENTATION_ANALYSIS.md](PROJECT_PRESENTATION_ANALYSIS.md) (verified facts),
`presentation/subtitles.srt` (subtitles), `presentation/PRODUCTION_GUIDE.md` (assembly),
`presentation/narration.json` (narration source of truth for TTS + SRT generation).

**Production mode in this environment:** a real MP4 is assembled at 1920×1080 from
actual app screenshots captured against the live local stack, with SVG architecture
diagrams and burned-in narration. Narration audio is generated with Windows SAPI TTS;
for a broadcast-quality voiceover, record the scripts below with a human narrator.

**Integrity rule:** nothing in this storyboard presents an unimplemented feature as
working. Health records, discipline, certificates, and digital documents are absent from
the product and are only ever mentioned as roadmap items.

---

## Scene 1 — Introduction and problem statement (00:00–01:30)

**On screen:** Title slide ("ZENOVA School ERP — One System for the Whole School"), then
a problem slide (paper registers / spreadsheets / disconnected tools), then the live
login page.

**Recording:** Capture the title and problem slides full-screen; then the real login
page, typing the seeded demo email slowly.

**Files/screens:** `presentation/assets/slides/01_title.svg`, `02_problem.svg`,
`presentation/assets/screenshots/01_login.png`.

**Captions/transitions:** fade-in from black on the title; cut to login page;
lower-third caption "Live application — real login screen".

**Narration script:**

> Every school runs on information — who is enrolled, who attended, what was scored, what
> was paid, what was borrowed from the library. In many schools that information lives in
> paper registers, separate spreadsheets, and tools that don't talk to each other. The
> numbers never quite agree, and nobody can answer a parent's question with confidence.
>
> ZENOVA School ERP replaces that patchwork with one auditable, role-aware system. It is
> not a prototype: what you are watching is the actual application, running live. Over the
> next thirty minutes we will walk through its architecture, its interfaces for directors,
> administrators, teachers, and parents, the backend and database behind them, its
> security model, and an honest account of what is complete today and what is still on the
> roadmap.
>
> Let's sign in.

---

## Scene 2 — Project architecture and technologies (01:30–03:30)

**On screen:** Architecture diagram slide (three applications + license server), then the
technology-stack slide.

**Recording:** Static slides; optionally show the repository tree in a terminal.

**Files/screens:** `presentation/assets/slides/03_architecture.svg`, `04_stack.svg`;
`backend/requirements.txt`, `frontend/package.json`.

**Captions/transitions:** crossfade between slides; caption strip listing versions.

**Narration script:**

> ZENOVA is built as three cooperating applications. The customer-facing School ERP is a
> FastAPI backend with a Next.js 16 web frontend and a React Native companion app for
> parents and students. The backend runs on Python with SQLAlchemy 2 over PostgreSQL,
> Pydantic for validation, Redis for rate limiting and token blacklists, and APScheduler
> for scheduled jobs.
>
> Around the product sit two private components. A vendor Control Center — itself FastAPI
> plus Next.js — manages customers, issues licenses, publishes remote configuration, and
> monitors deployments. It is never shipped to schools. And a standalone cloud license
> server validates licenses with signed heartbeats, offline grace periods, and remote
> controls like suspension.
>
> The deployment story is deliberately flexible: one school can run ZENOVA on a VPS in
> Docker, another on Kubernetes, and another as an offline-capable LAN package. The
> frontend simply proxies to the backend at a configurable address, so the same web
> application works in every topology.

---

## Scene 3 — User interface and navigation (03:30–06:00)

**On screen:** Login page → signed-in admin dashboard; slow pan across the sidebar.

**Recording:** From the login screen, sign in with the seeded admin account; hover each
sidebar group; do not click into modules yet.

**Files/screens:** `01_login.png`, `02_login_filled.png`, `03_admin_dashboard.png`;
frontend route groups under `frontend/src/app`.

**Captions/transitions:** caption "17 route groups map 1:1 to business roles".

**Narration script:**

> The first thing you notice after signing in is that the interface is organized by role.
> The web application has two hundred forty-one pages arranged into seventeen route groups
> — admin, director, registrar, teacher, parent, student, finance, HR, library, inventory,
> cafeteria, auditor, and more. The URL structure itself tells you who a page is for,
> which makes both development and security review easier.
>
> Navigation is consistent everywhere: a sidebar for the module groups, a header with the
> signed-in user's identity, and breadcrumbs on every page. Dashboards use charts and
> summary cards; lists use tables with search and pagination; forms validate inline before
> anything is submitted. The same design system — Tailwind CSS 4 — styles every surface,
> from the registrar's import wizard to the cafeteria point of sale.
>
> This consistency matters in a school: a director who learns one screen can navigate
> them all.

---

## Scene 4 — Director/Admin dashboard and workflows (06:00–10:00)

**On screen (sequence):** Admin dashboard → Students list → Registration → Exams →
Report cards → Announcements → Audit log.

**Recording:** Click through each page slowly; open one student's record; preview one
report card; post one announcement; open the audit trail.

**Files/screens:** `03_admin_dashboard.png`, `04_admin_students.png`,
`05_admin_register.png`, `06_admin_exams.png`, `07_admin_report_cards.png`,
`08_admin_announcements.png`, `09_admin_audit.png`.

**Captions/transitions:** lower-third naming each module; fade between pages.

**Narration script:**

> The director's dashboard opens with the numbers that matter: enrollment, attendance
> today, fee collection status, and recent activity across the school.
>
> Student management is the backbone. The registrar admits a student once — capturing
> identity details, guardians, and class placement — and that record then flows
> everywhere: attendance registers, exam results, fee invoices, library membership. Bulk
> Excel import brings in a whole intake at the end of an admission season, and the system
> validates every row before committing.
>
> Academics follow the school's own structure: classes, sections, subjects, exams, and a
> timetable that teachers see on their own dashboards. When exams close, results are
> entered per subject and report cards are generated from the same data — one source of
> truth, no re-typing.
>
> Communication is built in: announcements published here reach parents in the portal and
> the mobile app. And underneath everything sits the audit trail — every significant
> action, attributed to a user, with a timestamp. When a director asks "who changed
> this?", the system answers.

---

## Scene 5 — Teacher dashboard and workflows (10:00–13:00)

**On screen (sequence):** Teacher dashboard → Attendance marking → Timetable → Results
entry.

**Recording:** Sign in as the seeded teacher; mark a register for one class; open the
timetable; enter results for one exam.

**Files/screens:** `10_teacher_dashboard.png`, `11_teacher_attendance.png`,
`12_teacher_timetable.png`, `13_teacher_results.png`.

**Captions/transitions:** caption "attendance marking is idempotent and bulk-capable".

**Narration script:**

> Teachers see only their world. The dashboard opens on today's timetable and the
> registers they need to take.
>
> Attendance is deliberately fast: mark a whole class in seconds, with bulk operations
> for common cases — and the backend treats attendance marking as idempotent, so
> re-submitting a register never double-counts a student. Beyond the web form, the
> backend exposes QR and NFC attendance endpoints, so a school can issue identity cards
> that students tap or scan. The card design and QR services are part of the product
> today; the physical NFC hardware flow depends on the devices a school deploys.
>
> The timetable shows each teacher exactly where they need to be. And when exams close,
> results are entered per subject, with grade boundaries applied consistently across the
> school. A teacher never re-keys the same data into a second system — the results they
> enter here are the results the report card prints and the parent sees.

---

## Scene 6 — Parent dashboard and workflows (13:00–15:30)

**On screen (sequence):** Parent dashboard → Results → Payments; mention the mobile app.

**Recording:** Sign in as the seeded parent; open results for the linked student; open
the payments page; optionally show the mobile app if a device/emulator is available.

**Files/screens:** `14_parent_dashboard.png`, `15_parent_results.png`,
`16_parent_payments.png`; `mobile/` app for optional capture.

**Captions/transitions:** caption "parents see only their own children's data".

**Narration script:**

> For parents, ZENOVA is a window, not a workload. The parent dashboard summarizes the
> linked student's attendance, results, and anything owed — and the portal strictly shows
> only their own children's data, enforced by the same permission system you'll see
> later.
>
> Results appear as soon as teachers publish them; report cards are the same documents
> the school prints. Invoices and payments are visible in one place, with wallet top-ups
> for the cafeteria, so a parent can settle fees from home instead of joining a queue at
> the bursar's window.
>
> The same experience ships as a React Native companion app for parents and students,
> with its own unit test suite. Announcements from the school arrive in the portal and
> the app, so the school reaches families without printing a single letter.

---

## Scene 7 — Backend, APIs, and database (15:30–18:30)

**On screen:** OpenAPI/Swagger docs, then the endpoint module list, then model and
migration counts.

**Recording:** Open `/docs` on the live backend; scroll a few endpoint groups; show the
models folder and migrations list in a terminal.

**Files/screens:** live backend OpenAPI at `http://localhost:8000/docs`;
`backend/app/api/v1/endpoints/`, `backend/app/models/`, `backend/alembic/versions/`.

**Captions/transitions:** captions "59 endpoint modules", "90 SQLAlchemy models",
"48 Alembic migrations".

**Narration script:**

> Under the interface sits a layered backend. FastAPI endpoints delegate to services,
> which own the business logic, which talk to the database through SQLAlchemy models.
> There are fifty-nine endpoint modules — from auth and students to finance, library,
> inventory, cafeteria, procurement, and licensing — and every one of them is documented
> automatically in the OpenAPI schema you see here, which doubles as an interactive
> test bench.
>
> The database is deliberately relational: ninety model files covering schools and
> branches, users and roles, students, academics, attendance, finance, library,
> inventory, cafeteria, communication, and audit. The schema evolves through forty-eight
> Alembic migrations — never through hand-edited tables — so every deployment can upgrade
> safely and repeatably.
>
> Specialty services round it out: QR identity cards, NFC attendance, WebSocket push,
> Telegram integration, WebAuthn passkeys, bulk Excel export, backup, and a sync
> subsystem.

---

## Scene 8 — Authentication, permissions, and security (18:30–21:00)

**On screen:** The RBAC negative test (parent denied on an admin surface), then the
permissions module, then the rate-limiting code.

**Recording:** Show `17_rbac_unauthorized.png`; open `backend/app/core/permissions.py`
and `backend/app/core/rate_limit.py` in an editor; show a 403/401 response live if
possible.

**Files/screens:** `17_rbac_unauthorized.png`; `backend/app/core/permissions.py`,
`backend/app/core/rate_limit.py`, `backend/app/core/auth_deps.py`.

**Captions/transitions:** caption "permission checks consult the DB first, then fall
back to the built-in role map".

**Narration script:**

> Security in ZENOVA is layered. Authentication is JWT-based, and logging out adds the
> token to a blacklist so a leaked token dies immediately. Login rate limiting protects
> the sign-in endpoint — and it is engineered to fail closed: if the rate-limit store is
> unavailable, the server refuses logins rather than waving everyone through. Token
> blacklist checks, by contrast, fail open to preserve availability during a store
> outage — a deliberate trade-off, documented in the code.
>
> Authorization is role- and permission-based. Every request passes through a permission
> middleware; permission sets live in a database table that can be tuned per school, and
> fall back to the built-in role map when no override exists. What you see here is the
> proof, not a promise: a parent session requesting an admin-only surface is rejected
> with 403 — the UI shows the denial gracefully, and the audit trail records the
> attempt.
>
> Add Pydantic validation on every endpoint, structured logging, a password policy with
> recovery, WebAuthn passkey support, and a Control Center whose admin password is
> settings-based and rejects default credentials — and the picture is a system designed
> to be audited.

---

## Scene 9 — Offline/LAN operation and synchronization (21:00–24:00)

**On screen:** Licensing flow slide (heartbeat + grace period), then the sync subsystem
in code; honest-boundaries slide.

**Recording:** Show the license endpoints and license-server tests; show `sync`
endpoints/models in a terminal.

**Files/screens:** `presentation/assets/slides/09_offline.svg`;
`backend/app/api/v1/endpoints/sync.py`, `license-server/` tests.

**Captions/transitions:** caption "licensing offline grace: verified; full offline ERP
mode: partial".

**Narration script:**

> Schools don't always have reliable internet, so ZENOVA was built for that reality —
> but let's be precise about what is proven today.
>
> Licensing is the strongest part: the backend validates a signed heartbeat from the
> license server and keeps operating within a documented grace window when the license
> server is unreachable. That behavior is covered by the license server's automated
> tests and was verified live in this environment.
>
> A sync subsystem exists — endpoints and sync-state models — designed to reconcile
> local operations with the cloud when connectivity returns, including a conflicts
> handler for concurrent edits. What is not verifiable in this environment is a complete
> offline-LAN ERP mode with end-to-end cloud sync exercised on real hardware, so the
> presentation marks that as partially implemented.
>
> We would rather show you a system that works than promise one that doesn't.

---

## Scene 10 — Additional modules and integrations (24:00–26:00)

**On screen (sequence):** Finance dashboard/invoices → Library → Inventory → Cafeteria
POS → Auditor dashboard → Control Center login.

**Recording:** Sign in as the seeded finance user for finance pages; sign in as admin for
library, inventory, cafeteria, auditor; show the Control Center login page only
(its admin password is settings-based — do not display it).

**Files/screens:** `18_finance_dashboard.png`, `19_finance_invoices.png`,
`20_finance_payments.png`, `22_library_dashboard.png`, `23_library_returns.png`,
`24_inventory_dashboard.png`, `25_cafeteria_pos.png`, `26_auditor_dashboard.png`;
Control Center at `http://localhost:3001`.

**Captions/transitions:** lower-third naming each module; caption "vendor-only — never
shipped to schools" over the Control Center.

**Narration script:**

> Beyond the core, ZENOVA covers the whole operation. The finance module is a real
> double-entry accounting core: invoices and payments, a general journal, budgets,
> payroll, wallets, accounts-payable aging, and supplier payments tied to procurement.
> That means the director's financial dashboards are built on postings, not estimates.
>
> The library tracks books, members, borrowing and returns, and computes fines
> automatically — verified live: a late return produced its fine without any manual
> entry. Inventory manages items, suppliers, stock movements, and assets, with a
> procurement dashboard connecting purchasing to finance. The cafeteria runs a point of
> sale with menus and wallet top-ups, so a student's lunch is deducted from the same
> wallet a parent tops up.
>
> For oversight, an auditor role gets a dedicated read-only surface over the full
> activity trail. And the vendor Control Center — the login page you see here — is the
> private tool that manages customers and licenses; it is never shipped to schools.

---

## Scene 11 — Testing, limitations, and future roadmap (26:00–28:00)

**On screen:** Test-results slide (suite counts), then limitations slide, then roadmap
slide.

**Recording:** Static slides; optionally run the backend test suite live and show the
passing summary.

**Files/screens:** `presentation/assets/slides/11_testing.svg`, `12_roadmap.svg`;
`BUG_REPORT.md`, `IMPLEMENTATION_STATUS.md`.

**Captions/transitions:** caption "582 backend tests passing"; crossfades.

**Narration script:**

> A product is only as trustworthy as its tests. ZENOVA carries five hundred eighty-two
> passing backend tests, thirty-nine in the Control Center, eleven on the license
> server, twenty-seven frontend tests with a clean typecheck, and thirteen mobile tests,
> also with a clean typecheck. Coverage spans finance security, attendance idempotency,
> tenancy isolation, audit trails, and license lifecycle.
>
> Now the honest part. Health records, discipline tracking, certificates, and digital
> documents are not implemented — there is no code for them, and we will not pretend
> otherwise. Full offline-LAN operation and end-to-end cloud sync are partial: the sync
> subsystem and the licensing grace period exist and are tested, but a complete offline
> mode exercised on real hardware is still ahead. The NFC hardware flow depends on
> physical devices.
>
> The roadmap follows directly from those gaps: health records and certificates first,
> then completing offline-first sync on the conflicts foundation that already exists,
> then the native NFC device flow and a hardened production deployment pipeline.

---

## Scene 12 — Complete workflow demonstration and conclusion (28:00–30:00)

**On screen:** Rapid montage of the full admission-to-report-card workflow, then the
closing slide.

**Recording:** Play the montage: admit a student → mark attendance → enter results →
generate report card → invoice issued → parent sees it. Then the closing slide.

**Files/screens:** `04_admin_students.png`, `11_teacher_attendance.png`,
`13_teacher_results.png`, `07_admin_report_cards.png`, `19_finance_invoices.png`,
`16_parent_payments.png`, `presentation/assets/slides/13_outro.svg`.

**Captions/transitions:** 2-second caption per step naming the workflow stage; slow
fade to the closing slide; fade to black.

**Narration script:**

> Let's close the loop. A student is admitted once. Attendance is marked in seconds.
> Results are entered per subject. The report card is generated from that same data. The
> invoice is issued from the same financial core. And the parent sees all of it in the
> portal and the mobile app — with every step attributed in the audit trail.
>
> One system. Role-aware, auditable, tested, and honest about its boundaries. That is
> ZENOVA School ERP. Thank you for watching.

---

## Scene index

| # | Time | Scene | Primary assets |
|---|---|---|---|
| 1 | 00:00–01:30 | Introduction & problem | slides 01–02, 01_login |
| 2 | 01:30–03:30 | Architecture & stack | slides 03–04 |
| 3 | 03:30–06:00 | UI & navigation | 01–03 screenshots |
| 4 | 06:00–10:00 | Director/Admin workflows | 03–09 screenshots |
| 5 | 10:00–13:00 | Teacher workflows | 10–13 screenshots |
| 6 | 13:00–15:30 | Parent workflows | 14–16 screenshots |
| 7 | 15:30–18:30 | Backend, APIs & database | live /docs, models, migrations |
| 8 | 18:30–21:00 | Auth & security | 17_rbac, permissions/rate-limit code |
| 9 | 21:00–24:00 | Offline/LAN & sync | slide 09, sync code, license tests |
| 10 | 24:00–26:00 | Additional modules | 18–26 screenshots, CC login |
| 11 | 26:00–28:00 | Testing & roadmap | slides 11–12 |
| 12 | 28:00–30:00 | Full workflow & close | montage, slide 13 |
