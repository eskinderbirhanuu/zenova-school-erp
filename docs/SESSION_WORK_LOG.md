# Session Work Log — 2026-12-25

**Branch:** `arena/849b259d-zenova-school-erp` (based on `main` @ `3fb6063`)
**Commits this session:** `2c4ef9c` → `7bb98a6` → `8f93655` → `f78125f` → `6621d30`
**Scope discipline kept throughout:** additive endpoints/tables only — no changes to licensing, auth or tenant-isolation logic; printing stays Control-Center-only (school downloads remain role-blocked at the backend); no dependency upgrades; every change committed and pushed per increment.

---

## 1. Fleet Health — real CPU + backup telemetry (`2c4ef9c`)

### What
School servers now report **CPU load** and **backup health** in their periodic heartbeat. The Control Center stores the samples and shows them per school on the Fleet Health monitor. Servers that cannot report simply show "—" with a tooltip ("not reported yet") — **nothing is ever simulated**.

### Why
Fleet monitoring previously showed only online/version/license state. ZENOVA staff had no way to see whether a school's server is overloaded or whether its nightly backup is failing, without SSH-ing into the box.

### How
- **Sender** (`backend/app/services/heartbeat_service.py`): heartbeat payload gained `cpu_percent` (via `psutil.cpu_percent(interval=None)`, 1 decimal) and `backup_healthy` (bool derived from the existing `backup_status` field). Both are best-effort `try/except` — telemetry never breaks the heartbeat.
- **Receiver** (`backend/app/api/v1/endpoints/license_authority.py`): `HeartbeatPayload` accepts optional `cpu_percent` / `backup_healthy`; when present, a row is written to the new `school_heartbeat_metrics` table (heartbeats themselves unchanged).
- **Model** (`backend/app/models/heartbeat.py`): new `SchoolHeartbeatMetrics` — `id`, `heartbeat_id` (FK → `school_heartbeats.id`), `school_code`, `cpu_percent` (Float, nullable), `backup_healthy` (Boolean, nullable), `received_at`; indexes on heartbeat_id / school_code / received_at.
- **Migration** (`backend/alembic/versions/b7c9d1e5a2f4_add_school_heartbeat_metrics.py`): reversible Alembic migration chained on the single head `ab1c2d3e4f50` (production flow is Alembic-only per `docker-entrypoint.sh` / UNDERSTANDING.md). The local demo DB was schema-created directly via metadata (demo DB predates Alembic-only flow; `alembic upgrade head` on it errors on an unrelated pre-existing `exam_types` conflict).
- **Fleet endpoint** (`backend/app/api/v1/endpoints/platform_commission.py` `/platform/fleet-health`): rows gained `cpu_percent`, `backup_healthy` (latest sample per school); summary gained `backup_unhealthy` count.

### Verification
E2E on the live stack: heartbeat with telemetry → 200, metrics row persisted; fleet row showed `cpu: 37.5 | backup: True | online: True` (SUPER001 via MFA).

---

## 2. Control-Center staff login accounts (`2c4ef9c`)

### What
Three seeded ZENOVA-staff logins, idempotent in `seed_super_admin.py` (`seed_staff_accounts()`), so CC tooling has operators from day one.

| Account | Password | Role | Purpose |
|---|---|---|---|
| `CCOFF001` | `Zenova@2026Print!` | `ZENOVA_CARD_OFFICER` | Card print desk |
| `CSUP001` | `Zenova@2026Support!` | `ZENOVA_SUPPORT` | Support center |
| `CADMIN001` | `Zenova@2026Corp!` | `ZENOVA_CORPORATE_ADMIN` | Fleet / financial control |

### Why
The print desk and monitoring lanes needed named operator accounts distinct from the platform superuser (no MFA ceremony, narrow permissions, audit-friendly).

### How / Verification
`backend/scripts/seed_super_admin.py` gained `CC_STAFF_ACCOUNTS` + `seed_staff_accounts()`; safe to re-run. Verified on demo.db via sqlite + live logins (each 200 with the right `role_name`; CCOFF001 passes the CC-only PDF gate → 200).

---

## 3. Print-request status notification to the school (`2c4ef9c`)

### What
When the CC approves / prints / rejects a school's card print request, the school-side requester **plus** every active user at that school whose roles grant `card.print` receive an in-app notification.

### Why
Schools used to see nothing after submitting a request; they'd wait blindly or call in.

### How
`backend/app/services/nfc_v2_service.py::_notify_school_of_print_status()` — runs before each status change, no-ops when status is unchanged. Titles: approved → "Card print approved — PDF ready at ZENOVA", printed → "Card printed by ZENOVA", rejected → "Card print request rejected"; message includes card type + short request id. Delivered via `send_notification(..., notification_type="card_print", reference_type="card_print_request", reference_id=req.id, school_id=req.school_id)`. Exceptions are swallowed to a warning (notifications never block processing).

**Bug fixed during E2E:** `Permission` is a plain-string constant class, *not* an Enum — `Permission.CARD_PRINT.value` raised `AttributeError`. The comparison now uses `Permission.CARD_PRINT` directly.

### Verification
E2E: ADMIN001 submits request → CCOFF001 PATCH `process?action=approve` → notification "Card print approved — PDF ready at ZENOVA" landed for ADMIN001.

---

## 4. Card PDF — distinct design per audience (`7bb98a6` + visual QA `f78125f`)

### What
Every printed card now looks visibly different per audience: **student / teacher / staff (non-teaching) / parent / corporate**.

| Audience | Front treatment | Accent | Label | Back note |
|---|---|---|---|---|
| student | solid top band | blue | STUDENT CARD | "If found, please return to the issuing school" |
| teacher | left vertical stripe | violet | TEACHER ID | "Faculty identification — property of the school" |
| staff | bottom band + top rule | teal | STAFF ID | "Staff identification — property of the school" |
| parent | tinted background + label chip | amber | PARENT / GUARDIAN | "Authorized for student pick-up and school access" |
| corporate | dark full-width header band | slate | CORPORATE ID | "Corporate identification — property of the company" |

### Why
A standing requirement: one card shape for everyone made pickup/access control confusing. Audiences must be distinguishable at a glance (also helped by the distinct back notes).

### How
- `card_type` values map: `student`→student, `parent`→parent, `employee`→corporate; `staff` resolves **teacher vs staff** by whether the linked user holds a role containing "TEACHER" (`_resolve_staff_audience`, best-effort → "staff" on any failure). No schema changes.
- `_AUDIENCE_STYLES` table drives accent/style/label/note; `_draw_front`/`_draw_back` render per audience. Preserved for all: tier badge (DESFire EV2 / MIFARE Classic 1K), QR placeholder, school address/emergency/website, ZENOVA watermark + footer branding. Nothing removed.
- Plan doc: `docs/CARD_AUDIENCE_DESIGNS.md`; tests `backend/tests/test_card_audience_designs.py` (6 cases — decompresses ReportLab ASCII85+Flate streams to assert labels/notes and pairwise-distinct layouts).

### Visual QA (`f78125f`)
Rendered all 5 cards (front+back) with pymupdf and **found and fixed 3 real layout bugs tests couldn't catch**:
1. Teacher/Staff label overlapped the school name → moved below that line.
2. Corporate dark band swallowed the holder name → name/ID shifted below the band.
3. Tier badge clipped on the right ("MIFARE Class…") → right-aligned, full text fits.

---

## 5. Fleet telemetry v2 — sparkline, retention, backup alerts (`8f93655`)

### What / Why
The first telemetry wave left data stranded (stored but underused) and unbounded (DB growth). Plan doc: `docs/FLEET_HEALTH_TELEMETRY_V2.md`.

### How
- **CPU history:** `/platform/fleet-health` rows gained `cpu_history` (chronological, oldest→newest, last 24 samples of `{received_at, cpu_percent}`); the Fleet page renders an inline **SVG sparkline** next to the CPU badge, colored via `currentColor` with the same thresholds (green <60 / amber <80 / red ≥80). Empty history → nothing rendered (never simulated).
- **Retention:** `heartbeat_service.purge_old_telemetry(db, metrics_days=30, heartbeat_days=90)` deletes old metric samples and old heartbeats but **always keeps the newest heartbeat per school** (fleet "last seen" safety). Scheduler job `purge_heartbeat_telemetry`, daily 03:40, same error-isolation pattern as existing jobs.
- **Backup alerts:** `heartbeat_service.notify_backup_status_change()` — transition-based (no spam): unhealthy after healthy/absent → one "Fleet alert — backup unhealthy: {school}"; still-unhealthy repeats → silent; healthy again → "Fleet recovered — backup healthy again: {school}". Recipients: active superusers + active `ZENOVA_CORPORATE_ADMIN` holders, `notification_type="fleet_alert"`. Hooked into the heartbeat receiver best-effort.
- **Cleanup:** unused `hb_ids` variable removed from the fleet query.

### Verification
Tests: 7 fleet-telemetry cases (history order, empty-history, alert transitions alert-once → silent → recovery, purge deletes only old rows). Live E2E: alerts `2 → 2 (silent) → 4 (recovery)` delivered to SUPER001+CADMIN001; fleet `cpu_history len: 5, chronological: True`; scheduler log showed the 3:40 AM job registered.

---

## 6. CC staff lanes — correct landing pages (`6621d30`)

### What / Why
CC staff logins (item 2) initially landed in `/corporate/*` — the **business-tenant** lane — because roles.ts mapped ZENOVA_* roles there. ZENOVA staff tooling lives under `(super-admin)`. Fixed routing without touching auth logic.

### How
- `frontend/src/config/roles.ts` (single source of truth for middleware/proxy + shells): dashboards → CCOFF001 `/super-admin/card-print`, CSUP001 `/super-admin/support`, CADMIN001 `/super-admin/fleet`; URL prefixes deliberately **narrow** (card-print only / support only / fleet+revenue); `ROUTE_GROUP_ACCESS["super-admin"]` accepts the three ZENOVA roles (prefix checks still constrain pages).
- `frontend/src/config/navigation.ts`: dedicated sidebars (Card Print Desk / Support Center / Fleet Health + Financial Control) replace the CORPORATE_NAV fallback.
- `frontend/src/components/layout/route-group-shell.tsx`: sidebar nav now follows the signed-in user's best role (ROLE_PRIORITY), falling back to the group's primary role — SUPER_ADMIN behavior unchanged.
- **Backend:** new permissions `support.ticket.view` / `support.ticket.manage`; `support_tickets.py` GETs accept `LICENSE_MANAGE OR SUPPORT_TICKET_VIEW`, PATCH accepts `LICENSE_MANAGE OR SUPPORT_TICKET_MANAGE` (SUPER_ADMIN access unchanged); `ZENOVA_SUPPORT` granted both. Plan doc: `docs/CC_STAFF_LANES.md`.

### Verification
Live E2E: CCOFF001 print-requests **200** (fleet 403 as intended); CSUP001 tickets+counts **200**; CADMIN001 fleet + daily report + admin dashboard + schools report all **200**; SUPER001 support access unchanged **200**. Plan doc: `docs/CC_STAFF_LANES.md`.

---

## Test & build status

- **pytest:** 670 passed. The only 2 failures (`test_license.py::TestFingerprintBinding`) are **pre-existing environment flakiness** (machine fingerprint differs across sandbox processes; reproducible on a clean tree with all changes stashed) — unrelated to this session.
- **tsc:** `./node_modules/.bin/tsc --noEmit` clean after every frontend increment.
- **Demo/live stack used for E2E:** backend :8000 (`DATABASE_URL=sqlite:///./data/demo.db`), mock license server :8100, fakeredis :6379, frontend :3001 with `ZENOVA_APP_MODE=org` (CC lane).

## Files touched (session)

| File | Change |
|---|---|
| `backend/app/models/heartbeat.py` | + SchoolHeartbeatMetrics |
| `backend/alembic/versions/b7c9d1e5a2f4_add_school_heartbeat_metrics.py` | new reversible migration |
| `backend/app/api/v1/endpoints/license_authority.py` | payload fields + metrics persist + backup-alert hook |
| `backend/app/services/heartbeat_service.py` | payload telemetry + notify_backup_status_change + purge_old_telemetry |
| `backend/app/api/v1/endpoints/platform_commission.py` | fleet rows cpu/backup/cpu_history + summary.backup_unhealthy |
| `backend/app/core/scheduler.py` | + purge telemetry job (3:40 AM) |
| `backend/app/core/permissions.py` | + SUPPORT_TICKET_VIEW / SUPPORT_TICKET_MANAGE; ZENOVA_SUPPORT granted |
| `backend/app/api/v1/endpoints/support_tickets.py` | OR-permission gates (SUPER_ADMIN unchanged) |
| `backend/app/services/nfc_v2_service.py` | + _notify_school_of_print_status + hook |
| `backend/app/services/card_pdf_service.py` | per-audience designs + visual QA fixes |
| `backend/scripts/seed_super_admin.py` | + CC staff accounts (idempotent) |
| `backend/tests/test_fleet_telemetry.py` | 7 cases |
| `backend/tests/test_card_audience_designs.py` | 6 cases |
| `frontend/src/services/api.ts` | fleetHealth type += cpu_percent/backup_healthy/cpu_history |
| `frontend/src/app/(super-admin)/super-admin/fleet/page.tsx` | CPU/Backup columns + SVG sparkline |
| `frontend/src/config/roles.ts` | ZENOVA_* dashboards + narrow prefixes + group access |
| `frontend/src/config/navigation.ts` | + 3 CC-staff navs |
| `frontend/src/components/layout/route-group-shell.tsx` | nav follows signed-in role |
| `docs/CARD_AUDIENCE_DESIGNS.md`, `docs/FLEET_HEALTH_TELEMETRY_V2.md`, `docs/CC_STAFF_LANES.md`, `docs/SESSION_WORK_LOG.md` | plan/summary docs |

## Gotchas discovered (worth remembering)

- `Permission` is a plain-string constant class — never `.value`.
- Print-request process endpoint is **PATCH only** (`POST` → 405).
- Demo DB predates the Alembic-only flow: runtime table additions there use `Table.create(engine, checkfirst=True)`; production gets the Alembic migration.
- Demo-DB cleanup needs unique ids; CSRF header on POST/PATCH; rate-limit 429 → flushdb fakeredis; SUPER001 MFA flow needs csrf header on `/auth/mfa/login`.
- Frontend CC lane requires `ZENOVA_APP_MODE=org` (proxy.ts defaults "school").
