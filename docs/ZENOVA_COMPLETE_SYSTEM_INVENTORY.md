# ZENOVA Complete System Inventory

> Updated: 2026-10-02. Component map with verification status from the 2026-10-02 test runs (backend 582, CC 39, license-server 11, frontend/mobile typechecks clean, mobile unit tests 13/13, Android export success).

## Applications

| Component | Path | Stack | Purpose | Status |
|---|---|---|---|---|
| School ERP backend | `backend/` | FastAPI, SQLAlchemy, SQLite/Postgres, Redis | Single source of truth: auth (login/MFA/refresh/logout/CSRF), students, staff, attendance (bulk + idempotency), finance (invoices/payments/Chapa/wallet), library, academics, documents, notifications (in-app + WS + FCM push), report cards, audit logs | Tests 582 passed |
| Web frontend | `frontend/` | React/TS | Full web ERP for staff/director | `tsc --noEmit` clean |
| Control Center | `control-center/` | FastAPI | Central management: customers/schools, public branding (`/api/v1/public/*`), remote config (version gates, maintenance) | Tests 39 passed |
| License Server | `license-server/` | FastAPI | Cloud license validation + HMAC heartbeat; `role: school` tokens | Tests 11 passed |
| APU mobile app | `mobile-app/` | Expo 57 / RN 0.86 / TS | One app, many schools: boot → school resolve → branded login → role-aware dashboards (PARENT/STUDENT/TEACHER) + notifications, security, offline attendance queue, push | `tsc` clean, 13/13 unit tests, Android export success |

## Key modules (backend)

- **Auth**: `endpoints/auth.py` (login, refresh, MFA login/bootstrap, logout with token blacklist + Redis session delete), CSRF middleware in `main.py`, session cap (Redis, max 5).
- **Attendance**: `attendance.py` (bulk with `X-Idempotency-Key`, `AttendanceBatch`), window re-checked server-side on replay.
- **Finance**: `invoice.py`, `payment.py` (school-scoped unique numbers + idempotency keys), `parent_payments.py`, Chapa gated by `FEATURE_CHAPA` (see `ZENOVA_PAYMENT_INTEGRATION_AUDIT.md`).
- **Notifications**: `communication.py` (user-scoped reads for PARENT/STUDENT), `ws.py` (token-only WS), `services/fcm_relay.py` (school-scoped prefs/devices, token prune), `push_devices` table.
- **Security**: `report_cards.py` ownership gate (`_resolve_accessible_student_ids`/`_require_card_access`), `student_scoping.py`, card-QR school-scoped resolution (`card_qr_service.py`), staff creation with secure temp passwords (`staff.py` — see `ZENOVA_SECURITY_AUDIT.md`).
- **Library**: `library.py`, `library_member.py`, `library_fine.py` (issue/return workflow; behavioral tests run in backend suite).

## Cross-cutting

- **Tenant isolation**: `school_id` present on effectively all tenant models; authorization enforced server-side per `ZENOVA_ROLE_PERMISSION_MATRIX.md`; known exceptions tracked in `ZENOVA_SECURITY_AUDIT.md`.
- **Docs**: `docs/` (APU set, 17 files) + root audit reports (`ZENOVA_*.md`, `BUG_REPORT.md`, `IMPLEMENTATION_STATUS.md`).
- **Deployment**: `docker-compose.yml`, `render.yaml`, `k8s/`, `deploy/` modes (`school`/`cc`/`license`), `nginx/`.

## Verification commands

```bash
cd backend && ../.venv312/Scripts/python.exe -m pytest tests/ -q
cd control-center/backend && ../../.venv312/Scripts/python.exe -m pytest tests/ -q
cd license-server && ../.venv312/Scripts/python.exe -m pytest tests/ -q
cd frontend && npm run type-check
cd mobile-app && npx tsc --noEmit && node --test scripts/storage.test.cjs scripts/isolation.test.cjs scripts/cache-hook.test.cjs
```
