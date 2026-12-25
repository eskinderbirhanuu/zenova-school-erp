# 08 — License, Control Center, and Offline Operation

## 1. Components (as implemented)

| Component | Port (dev) | Responsibility (verified) |
|---|---|---|
| School ERP backend | 8000 | Runtime enforcement: local licence table → cloud authority → Redis cache; `require_licensed_feature` on NFC/QR/import routes |
| License Server (`license-server/`) | 8001 | Admin + school auth, licence lifecycle, heartbeat receiver (HMAC) |
| Control Center (`control-center/`) | 8000/3001 | Customer/school records, licence mirror, update channel, fleet view (`/monitoring`), public resolve/config for the mobile app |
| Mobile app | — | Resolves school via CC `POST /public/schools/resolve`, reads branding/features, applies licence lock |

`GET /config/features` exposes only `{chapa, push}` — the licence/feature distinction matters:
NFC, QR and import are **licence-gated**, not flag-gated (ZEN-021).

## 2. Licence enforcement path (source-verified)

```
request → require_licensed_feature("nfc"|"qr"|"import")
        → get_cached_license_status()          # Redis key license:status, TTL 1800 s
        → on miss: validate_license_at_startup(db)
              • server_identities.remote_suspend → immediate invalid (fail-closed, durable)
              • local License row (type/status/valid_until)
              • cloud verify via license_authority_client.verify_license_remote()
              • transport failure only → offline grace window
              • Redis setex(1800)
        → invalid + restrict_<feature> → 403 "View only mode…"
```

Verified details:

- Grace window is environment-aware: `ENVIRONMENT_GRACE_DAYS` with a default of 7
  (`license_crypto.py:154-158`); the documented 45/30/15/7 ladder is implemented in that map.
  Only **transport** failures may enter grace; a contract/validation failure does not.
- Naive/aware datetime handling has been normalised (`is_past`, `as_utc`) — this was a real
  500-producing bug class previously; the current code paths read correctly.
- Suspension survives a Redis flush because it is persisted on `server_identities`
  (`ab1c2d3e4f50` / `g7h8i9j0k1l2` migrations).
- Cache TTL 1800 s means a manual licence change can take up to 30 minutes to take effect
  unless `invalidate_license_cache()` runs (it is called by installer/activate paths).

## 3. Heartbeat / remote control

- School → authority/CC heartbeat every hour (`HEARTBEAT_INTERVAL_HOURS = 1`).
- Response may carry `{suspend, force_verify, message}`; `apply_remote_control()` persists the
  suspend flag (`heartbeat_service.py:34-75`), sets the Redis lock, and drops the licence cache
  on `force_verify`.
- HMAC contract: `X-Server-ID`, `X-Timestamp`, `X-HMAC-Signature` over
  `timestamp|server_id|canonical_json(body)`; legacy school-code-only signatures accepted with
  a warning. Contract tests: `tests/test_sync_signature_contract.py`,
  `tests/test_school_control_channel_e2e.py` (both green).
- CC persists every heartbeat (`school_heartbeats`) and derives the fleet view
  (`/monitoring`, columns Online/Version/Licence).

## 4. Control Center contract findings

| # | Finding | Evidence | Severity |
|---|---|---|---|
| **ZEN-004** | `/api/v1/licenses/audit` returns "newest first" ordered only by `created_at DESC`. `AuditLog.created_at` is `server_default=func.now()` (second granularity in SQLite), so events written in the same second tie and ordering is **nondeterministic**. Reproduced: the full CC suite fails `test_license_lifecycle_is_audited` with `assert 'license.suspend' == 'license.revoke'`, while the same test **passes in isolation**. Operators reading "the latest licence action" can be shown the wrong event. | `control-center/backend/app/services/audit.py:33-41`; `app/models/audit_log.py:18`; failure output recorded in `11` | HIGH |
| **ZEN-005** | `license_server_admin_password` defaults to `"ChangeMe123!"` and production validation only checks `secret_key` and `super_admin_password`, so a deployment that forgets the variable authenticates to the License Server with a **known default**. | `control-center/backend/app/config.py:24,42-62`; `services/license_server_service.py:28` | HIGH |
| — | CC `secret_key` weak/default values are rejected in production (`config.py:42-52`) | — | OK |
| — | CC `verify_token` uses `HTTPBearer(auto_error=False)` and admin endpoints require a bearer token (fix already landed per `AGENTS.md`) | — | OK |
| — | LS school login mints `role: school` tokens (not `super_admin`) — verified in `license-server/app/api/v1/endpoints/auth.py` | — | OK |
| — | LS `super_admin_password` comparison uses `==` rather than a constant-time compare | `license-server/.../auth.py:30-33` | LOW |

## 5. Offline operation — what is true

| Claim | Assessment |
|---|---|
| School keeps working without internet for the grace period | **Plausible but unverified at runtime.** The code path exists (grace + signed `.lic`), the cache is local, and licence checks fail to "view-only" rather than to an error. No offline drill was performed in this audit. |
| Offline grace is environment-aware (45/30/15/7 days) | **Verified in code**, not in behaviour |
| A suspended licence cannot be escaped by disconnecting | **Verified in code**: `remote_suspend` is checked before any validity path and is durable |
| Redis outage does not break login | **False by design**: auth/login rate limits are `fail_closed=True`, so a Redis outage returns 503 for all logins (ZEN-013). This is a deliberate anti-brute-force trade-off that should be an explicit operational decision. |
| Frontend works on an offline LAN | Fonts are self-hosted via `next/font`; the runtime config and API are served from nginx on the same host. No external CDN is required by the app shell. **Source-level only.** |
| Mobile app works offline | Parent/student read paths cache via `useCachedResource` and the teacher attendance queue replays; **not exercised** here. |

## 6. Documented-vs-actual mismatches in this area

1. `docs/ARCHITECTURE.md` says the school validates against the **Control Center**
   (`POST /api/v1/license/validate`). Actual runtime authority is the **License Server**
   (`/license/school-verify`), and the Control Center is used for fleet/update reporting
   (ZEN-023 / C1 in `01`).
2. `docs/DRY_RUN_CHECKLIST.md` expects `admin@zenova.app` to log in after a deploy; a fresh
   install has no admin until `/installer/*` runs with `MASTER_SETUP_KEY` + a valid
   `SUPER_ADMIN` licence (already noted in `AGENTS.md`).
3. Repo ships several pre-built image tarballs (`zenova-backend-v5.tar`, `zenova-frontend-fe11*.tar`)
   whose contents cannot be proven to match the current source — the audit did **not** compare them.

## 7. Tests in this area

| Suite | Result |
|---|---|
| `backend/tests/test_license*.py`, `test_license_authority*.py`, `test_sync*.py`, `test_school_control_channel_e2e.py` | Included in the 715 passing backend tests |
| `license-server/tests` | **27 passed** |
| `control-center/backend/tests` | **96 passed, 1 failed** (ZEN-004) — the same command re-run gave **97 passed**, so this suite is flaky, not deterministically red |
| Multi-service revoke-propagation drill | **Not executed** (needs 3 running services) |
| Offline/grace drill | **Not executed** |
