# Phase 10 — Control Center, Licensing & Synchronization Audit (2026-10-29)

## 1. Control Center (org mode)

- **Stack:** FastAPI backend (38 endpoints) + Next.js frontend; deploy via `docker-compose.cc.yml` behind nginx HTTPS.
- **Auth:** `HTTPBearer(auto_error=False)` with explicit 401 handling; all admin endpoints require bearer; frontend sends it. Session tests: `test_security_apu.py` 5/5 historically.
- **APU public API:** resolve + remote config (verified in code; active-customer-only gating; `local_url`/`local_url_label` fields with idempotent column migration `_ensure_customer_branding_columns`).
- **Schools overview:** `GET /api/v1/schools/overview` surfaces online/offline (from heartbeats), last_seen, version, license status — powers org UI StatusBadge columns.
- **Runtime CC override (R5 closed):** mobile `controlCenterUrl()` getter + SecureStore override; all 4 CC-consuming services migrated to the getter.
- **Config validation:** CC `config.py:19-60` production validation (ZEN-005 mitigation) present in working tree (uncommitted user work — preserved).

## 2. Licensing (three-way model)

| Actor | Role | Evidence |
|---|---|---|
| License Server (Render) | Public cloud issuer/verifier for internet-connected deployments | `license-server/` (23 endpoints, security tests, Render config) |
| Org/CC as authority | Offline-capable authority: school-verify + heartbeat contract | `license_authority.py` + school-side client |
| School backend | Verifies at startup (cloud OR local DB fallback), caches status in Redis (TTL 1800s), enforces license-gated features (NFC/QR/import) | `license_service.py`, `validate_license_at_startup` |

- License lifecycle: create (with school link, case-insensitive type, 409 on duplicate) → verify → heartbeat (1h) → suspend/force_verify directives → school applies via Redis. `SchoolHeartbeat` persistence gives org an audit trail of school status over time.
- **Env aliasing trap:** compose passes `ZENOVA_LICENSE_SERVER`, Settings reads `LICENSE_SERVER_URL` — compose mapping now bridges them (`LICENSE_SERVER_URL: ${ZENOVA_LICENSE_SERVER:-…}`); the dual-name remains a config footgun (also FORM-4).
- **Redis staleness trap:** after license-server URL fixes, stale `license:status` must be cleared (DEL or backend restart) — documented ops runbook item.
- Self-signed HTTPS breaks httpx verify — org nginx proxies license/heartbeat over internal HTTP (SEC-4 trade-off).

## 3. Synchronization (honest state)

- **Implemented:** mobile attendance offline queue with FIFO replay + idempotency keys (`attendance_batch`), read-path caching with freshness badges, FCM push as realtime-ish channel, WS notifications for parent/student/teacher.
- **Not implemented (documented as such):** the general APU sync engine (mobile↔CC↔school durable sync, device/session management, analytics) — `docs/APU_SYNC_ARCHITECTURE.md:70` reference-only; CC `sync_service.py` is a receiver surface, not an engine; sync-worker container has no engine code to run. Any "offline-first ERP" claim is aspirational. **This is the single largest architecture gap** and heads the roadmap (17, Stage 6).

## 4. Update strategy & multi-IP topology

- Per-school update: download → backup → install → migrate (reversible) → health check → restart → rollback on error (AGENTS.md; `deploy.sh school` implements this).
- Two-IP topology (`ZENOVA_TWO_IP_SETUP_PLAN.md`): school physical server + org VM with DHCP caveat; nginx reload needed when backend IP changes (DHCP) — operational fragility documented; recommend static lease or compose-network-only resolution (17).
- Installer one-command path (`deploy/install.sh`) with images dir or registry; compose env-file gotcha (`--env-file` required for interpolation) documented.

## 5. Integration risks

| ID | Severity | Risk |
|---|---|---|
| INT-1 | MEDIUM | Dual license-authority modes (Render LS vs org) — configs must pin one; mixing produces cache/verify ambiguity. Validate at startup which mode is active. |
| INT-2 | MEDIUM | Mobile update gating depends on CC config availability; non-blocking fallback is good, but `minimum_version` enforcement must be tested against a real CC before APU fleet rollout. |
| INT-3 | LOW | Heartbeat 1h interval + 300s suspend TTL window: a school that misses heartbeats keeps full access up to ~1h past suspension — acceptable trade-off; document SLA. |
| INT-4 | LOW | Org heartbeat acceptance without HMAC when secret unset (SEC-3 cross-ref). |
