# ZENOVA — Full Code Review (GLM-5.3 Session)

**Date:** 2026-09-21
**Scope:** Complete local project — School ERP backend, frontend, Control Center, License Server, mobile-app, deployment
**Method:** Read-only discovery → trace → test execution → targeted fix → regression → document. All evidence below is from commands actually executed this session. Nothing is claimed without a test or file trace.

---

## 1. Architecture (verified from code, not docs)

```
Control Center (FastAPI, /api/v1: auth, customers, licenses, updates, monitoring, health, partners)
    │  create customer → generate_license_on_server() → License Server
    ▼
License Server (FastAPI, /api/v1: auth, licenses, schools, admin, monitoring; SQLite zenova_cloud.db)
    │  school-verify / heartbeat (HMAC) / ping
    ▼
School ERP Backend (FastAPI, ~90 models, 565 tests)
    │  license enforcement: validate_license_at_startup + get_cached_license_status (Redis 30min)
    │  require_licensed_feature() on NFC/QR/import endpoints
    │  heartbeat_service: periodic heartbeat, applies control directives (suspend/force_verify)
    ▼
School ERP Frontend (Next.js, cookie auth + CSRF + refresh, tsc: 0 errors)
```

**License authority chain (traced end-to-end):**
1. CC `POST /customers/school-with-license` → creates Customer → calls LS `generate_license_on_server` → returns license key. VERIFIED in `control-center/backend/app/api/v1/endpoints/customers.py`.
2. LS generates + stores license bound to school; school tokens scoped per school. VERIFIED via `license-server/tests/test_school_binding.py` (7 tests pass).
3. School ERP validates at startup (`main.py:startup` → `validate_lic_file` → fallback `validate_license_at_startup`), then caches status in Redis (30 min TTL).
4. Runtime enforcement is **backend-only**: `require_licensed_feature("nfc"|"qr"|"import")` guards 10 endpoints. Frontend changes cannot bypass.
5. License state changes (suspend/revoke/expire) reach schools within one heartbeat via `ControlDirective` (suspend → Redis `license:status` locked 300s).

## 2. Components reviewed

| Component | Files traced | Status |
|---|---|---|
| License crypto (RSA-2048 PSS, v2/v3, C-extension anti-monkey-patch) | `license_crypto.py`, `license_validator.py`, `licensing/private_key.py`, `public_key.py` | Sound |
| License service (create/verify/activate/status) | `license_service.py` | Sound |
| License endpoints (13 routes) | `endpoints/licenses.py`, `license_authority.py` | Sound |
| Heartbeat + remote control | `heartbeat_service.py`, scheduler `_heartbeat_check` | Sound |
| Activation/installer wizards | `activate.py`, `installer.py`, `setup*.py` — all 14 frontend-called endpoints exist | Sound |
| Tenant isolation | endpoints scope by `current_user.school_id`; body school_id superuser-only | Sound (see §5) |
| Control Center | auth, customers, licenses (create/suspend/revoke/validate) | Works; 2 findings |
| License Server | auth (JWT admin/school), licenses (admin-verify vs school-verify), rate limits | Sound |
| Deployment | root `docker-compose.yml`, `backend/Dockerfile` | Good posture |
| Frontend API client | `services/api.ts` — cookie auth, CSRF header, refresh-on-401, 403 redirect | Sound |

## 3. Findings

| ID | Severity | Finding | Where |
|---|---|---|---|
| F-1 | MEDIUM | CC login compares plaintext password against config value with `!=` (no hash, no constant-time compare, no rate limit seen on that route) | `control-center/.../auth.py:37` |
| F-2 | MEDIUM | Heartbeat HMAC signs only `school_code` (no timestamp/payload) → captured HMAC is replayable; fail-open when secret unconfigured | `heartbeat_service.py`, `license_authority.py` |
| F-3 | LOW | `require_school_access()` / `get_current_school_id()` contextvar API is defined and wired (TenantMiddleware) but **never consumed** — isolation relies on explicit per-endpoint scoping instead | `core/tenant.py`, `main.py:116` |
| F-4 | LOW | CC `generate_secure_license_key` uses MD5 checksum + 192-bit key vs backend's 256-bit — inconsistent, cosmetic only | CC `licenses.py` |
| F-5 | LOW | Repo hygiene: `control-center/backend/_smoke.db`, `license-server/zenova_cloud.db` data files in workspace | — |
| F-6 | LOW | `.lic` with `machine_fingerprint="*"` binds to first machine that runs it (documented owner auto-activation; requires file placement = physical access) | `license_validator.py` |

## 4. Fixes performed this session

| Fix | File | Verification |
|---|---|---|
| TEST H regression tests (tampered `.lic`): modified expiry, replaced signature, garbage input — all rejected by RSA verification | `backend/tests/test_license.py` (`TestTamperedLicenseFile`) | 3/3 pass; license suite 77/77 pass |

## 5. Multi-tenant isolation (evidence)

- Endpoints derive tenant from JWT (`current_user.school_id`), never trust body/query school_id except for superusers (`students.py:37-39,211-218`, `branches.py:50`).
- `card_design.py` explicitly rejects cross-school access for non-superusers.
- 29 tenant-isolation tests pass (`tests/test_tenant_isolation.py`): students, parents, exams, finance, HR, NFC cards, bulk promote.
- No IDOR found in sampled read/write paths: object fetches include `school_id == current_user.school_id`.

## 6. Test execution (this session, actually run)

| Suite | Result |
|---|---|
| Backend full suite | **565 passed** (3m20s) |
| License + license-authority + tenant suites | 96 passed |
| License suite incl. new tamper tests | **77 passed** |
| Control Center | 34 passed |
| License Server | 11 passed |
| Frontend `tsc --noEmit` | **0 errors** |

## 7. Follow-up session (2026-09-21) — repairs applied

| ID | Fix | Files | Verification |
|---|---|---|---|
| SEC-01 | CC login: constant-time compare, optional bcrypt `SUPER_ADMIN_PASSWORD_HASH`, per-IP rate limit (10/5min → 429) | CC `endpoints/auth.py`, `config.py` | 5 new tests; CC suite 39/39 |
| SEC-02 | Heartbeat HMAC upgraded to `timestamp\|server_id\|canonical_json(body)` with replay window (5min skew / 10min stale) on sender + both receivers; legacy sig accepted w/ deprecation warning | `heartbeat_service.py`, `license_authority.py`, `license-server/main.py` | 4 new tests (10/10); live LS drill: valid 200 / stale 401 / tampered 401 / legacy 200; backend suite 572/572 |
| F-5 | `*.db/*.sqlite*` gitignored; `zenova_cloud.db` untracked (preserved on disk) | `.gitignore`, git index | `git ls-files` clean |

Remaining: F-3 (tenant contextvar adoption-or-removal — architectural decision), F-4 (CC key-format unification — cosmetic), live revoke-propagation drill across all three services (integration environment).

## 8. Remaining issues / recommended work

1. Hash + constant-time-compare CC super-admin password; add rate limit to CC `/auth/login` (F-1).
2. Sign heartbeat with timestamp+payload; fail-closed when secret expected (F-2).
3. Either consume the tenant contextvar in services (defense-in-depth) or remove it (F-3).
4. Move data files out of repo, add to `.gitignore` (F-5).
5. E2E license matrix TEST G (server-offline grace) is covered by unit tests of grace logic but not by a live cross-process run — candidate for a docker-compose integration test.
