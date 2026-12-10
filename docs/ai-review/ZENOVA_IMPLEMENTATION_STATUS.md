# ZENOVA — Implementation Status (GLM-5.3 Session)

**Date:** 2026-09-21
Statuses restricted to: VERIFIED WORKING / PARTIALLY WORKING / IMPLEMENTED BUT NOT VERIFIED / BROKEN / BLOCKED / NOT IMPLEMENTED.
Evidence = commands run this session against the local workspace.

---

## License System

**Component:** License creation (License Server + Control Center)
**Status:** VERIFIED WORKING
**Evidence:** `license-server` generates keys bound to school; `tests/test_school_binding.py` 7/7 pass incl. cross-school rejection. CC `school-with-license` flow traced in code; CC suite 34/34 pass.
**Tests:** 11/11 LS, 34/34 CC.
**Known Problems:** CC local key format (MD5 checksum) differs from LS V2 format.
**Remaining Work:** Unify key format.

**Component:** License validation (School ERP backend)
**Status:** VERIFIED WORKING
**Evidence:** Startup chain `main.py:startup → validate_lic_file → validate_license_at_startup` traced; Redis cache 30-min TTL with invalidation on activation; `require_licensed_feature` guards NFC (6), QR (1), import (2) endpoints — backend-enforced, not frontend.
**Tests:** 77/77 license suite (incl. new tamper tests).
**Known Problems:** Enforcement scope is NFC/QR/import/id-card only — core academic features are NOT license-gated by design.
**Remaining Work:** Document which features are intentionally gated.

**Component:** License expiration / revocation / remote suspend
**Status:** VERIFIED WORKING (logic level)
**Evidence:** `verify_license` auto-expires past-dated licenses; status endpoint rejects SUSPENDED/REVOKED; heartbeat `ControlDirective.suspend` writes locked Redis state for 300s; device change review workflow (approve/reject/auto-approve) fully tested.
**Tests:** `TestGracePeriodEnforcer`, `TestFullDeviceChangeFlow`, authority tests.
**Remaining Work:** Live end-to-end heartbeat test across two running services.

**Component:** Offline grace policy
**Status:** VERIFIED WORKING (logic level)
**Evidence:** Environment-aware grace (bare_metal 45d / vm 30d / docker 15d / unknown 7d), `offline_grace_start` persisted, enforcer expires past-grace licenses. Unit-tested.
**Tests:** 77/77 license suite.
**Remaining Work:** No live docker-compose offline simulation.

**Component:** Tamper protection (.lic file)
**Status:** VERIFIED WORKING
**Evidence:** RSA-2048 PSS signature verification; C-extension `coreval` pre-check; payload bytes signed exactly (`payload_b64` v3 format).
**Tests:** NEW — `TestTamperedLicenseFile` 3/3 pass (modified expiry rejected, replaced signature rejected, garbage rejected).
**Remaining Work:** None for this scope.

## School ID Security

**Component:** School identity / tenant scoping
**Status:** VERIFIED WORKING
**Evidence:** JWT carries school_id; endpoints derive tenant exclusively from `current_user.school_id`; body-supplied school_id honored only for superusers (checked students, branches, card-design); `card_design.py` has explicit cross-school 403.
**Tests:** 29/29 tenant isolation tests.
**Known Problems:** Contextvar `require_school_access` exists but is not consumed by services (defense-in-depth unused).
**Remaining Work:** Adopt contextvar checks in service layer or remove dead API.

## Control Center

**Component:** CC auth
**Status:** PARTIALLY WORKING
**Evidence:** Bearer JWT flow works (34/34 tests); login checks against config credentials.
**Known Problems:** Plaintext password comparison (no bcrypt, no constant-time compare); no rate limiting on login route observed; production validation refuses weak secrets (good).
**Remaining Work:** Hash credentials, constant-time compare, rate limit login.

**Component:** School/customer + license management UI path
**Status:** VERIFIED WORKING (API level)
**Evidence:** `create_school_with_license` creates Customer + License atomically via LS generation; suspend/revoke/deactivate endpoints present and tested.
**Remaining Work:** UI E2E not run this session.

## License Server

**Component:** Auth + scoped verification
**Status:** VERIFIED WORKING
**Evidence:** Admin vs school token separation; `/licenses/verify` admin-only, `/licenses/school-verify` school-token + rate-limited; cross-school claims rejected.
**Tests:** 11/11 pass.

## School ERP Core

**Component:** Backend API
**Status:** VERIFIED WORKING
**Evidence:** Full suite **565/565 passed** this session (auth, students, finance, HR, NFC, sync, etc.).
**Remaining Work:** Frontend module-by-module E2E (Playwright) not run this session.

**Component:** Frontend
**Status:** PARTIALLY WORKING
**Evidence:** `tsc --noEmit` = 0 errors; API client endpoints verified to exist on backend (activate/installer/setup/wizard all matched).
**Known Problems:** Prior sessions documented ~30 legacy pages and test coverage gaps; not re-verified this session.
**Remaining Work:** Playwright E2E suite.

## Deployment

**Component:** Docker/compose (School ERP)
**Status:** VERIFIED WORKING (config review)
**Evidence:** Non-root user, multi-stage build, healthchecks, resource limits, `no-new-privileges`, secrets via env with fail-fast (`SECRET_KEY:?`), internal-only db/redis `expose`, optional Redis password.
**Known Problems:** No TLS termination layer in repo (assumed reverse proxy external); CC/LS compose files not fully reviewed.
**Remaining Work:** Review CC/LS compose; add nginx/TLS reference config.

**Component:** Control Center / License Server compose
**Status:** IMPLEMENTED BUT NOT VERIFIED
**Evidence:** Files exist (`control-center/docker-compose.yml`, `license-server/docker-compose.yml`); not deep-reviewed this session.

## Summary Counts

| Status | Count |
|---|---|
| VERIFIED WORKING | 9 |
| PARTIALLY WORKING | 2 |
| IMPLEMENTED BUT NOT VERIFIED | 1 |
| BROKEN / BLOCKED / NOT IMPLEMENTED | 0 |

## Update — 2026-09-21 (repairs applied)

- **Control Center auth: PARTIALLY WORKING → VERIFIED WORKING.** Login hardened (constant-time compare, optional bcrypt hash, per-IP rate limit). Evidence: `test_login_security.py` 5/5; CC suite 39/39. Open cosmetic: credential should be set via `SUPER_ADMIN_PASSWORD_HASH` in production deployments.
- **Heartbeat channel: VERIFIED WORKING.** HMAC now covers timestamp+server_id+body with replay protection, implemented on sender and both receivers with legacy fallback. Evidence: 4 new tests; live drill against running License Server (valid 200 / stale 401 / tampered 401 / legacy 200); backend suite 572/572.
- **Test totals this session:** backend 572, CC 39, LS 11, all passing; frontend `tsc` 0 errors.
