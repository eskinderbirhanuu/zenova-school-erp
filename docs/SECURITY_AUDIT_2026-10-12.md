# ZENOVA — Security Audit Findings (2026-10-12)

**Scope of this round:** read-only code review across backend (auth/MFA, tenant isolation, redis/exceptions/auth_deps, installer/setup/activate, license services, sync, watermark, heartbeat, device review, payment gateways), frontend (proxy.ts, auth-context), mobile services (api/resolve/queue/storage/config), and WS layer.

**Method:** source review with file:line evidence; adversarial PoC scripts for JWT-related findings (`backend/scripts/verify_f2_jose_confusion.py`). No code was changed during this round.

**Note:** This report complements `docs/SECURITY_AUDIT.md` (2026-09-07). Findings are numbered sequentially by batch. Severity classes follow the prior report.

---

## ✅ Prior finding F2 — REFUTED

**F2. JWT algorithm confusion (python-jose HS256/RS256)**
- `python-jose 3.3.0` (the version pinned in `backend/requirements.txt`) and 3.5.0 both **reject** a hand-crafted HS256 JWS signed with the RSA public PEM at `jwt.decode` time (substring blacklist guard on asymmetric-key material used as HMAC secret).
- PoC: `backend/scripts/verify_f2_jose_confusion.py` — attacker-side HMAC built with hashlib only (no jose import), all 3 assertions pass: legit RS256 accepted, tampered RS256 rejected, forgery rejected by the guard.
- Residual: the guard is a substring blacklist, not a real key-type check (OpenSSH-format keys could conceivably bypass it). Defense-in-depth improvement, not an exploitable path today.

---

## 🔴 High

> **REMEDIATION (2026-10-12, same day):** H1, H2, H4 and M9 below are now **FIXED** — see the ✅ Status line on each finding for the applied change. Full backend suite 641/641 green after the fixes.

### H1. License-policy rejection reaches the "offline grace" path (Batch 2) — ✅ FIXED
`backend/app/services/license_crypto.py:640-660` — `_verify_cloud_license` merges *server decision* (suspended/revoked → `valid:false`) with *network failure* into one bucket. A cloud `valid:false` on a suspended/revoked license still follows the grace-period branch (`last_online_validation` set) and stays practically valid up to 15–30 days (docker/vm grace). Additionally, the heartbeat suspend directive only persists to Redis `license:status` with a **300s TTL** — after TTL expiry the cache refresh falls back to grace-`valid:true`.

**Recommendation:** separate policy rejections from transport failures; never apply grace to suspended/revoked; persist suspend directives beyond TTL (e.g. DB flag on License row).

**Applied fix (3 parts):**
- `_verify_cloud_license` marks a 200-with-`valid:false` response as `policy_rejected=True`; `validate_license_at_startup` returns fail-closed immediately for it (no grace branch).
- New migration `g7h8i9j0k1l2` adds `remote_suspend` / `remote_suspend_message` / `remote_suspend_at` to `server_identities`; `apply_remote_control` persists org suspend directives there (durable, no TTL) and a successful heartbeat without a suspend directive releases them.
- `validate_license_at_startup` checks `remote_suspend` first (isinstance-guarded) and fails closed regardless of transport outcome.

### H2. `/auth/mfa/bootstrap/setup` + `/auth/mfa/bootstrap/verify` have no rate limiting (Batch 2) — ✅ FIXED
`backend/app/api/v1/endpoints/auth.py:783, 799`. `/auth/mfa/login` has `MFA_LOGIN_RATE_LIMIT`, but the bootstrap endpoints (which accept an valid `mfa_token` and verify a 6-digit TOTP) are unlimited. An attacker with the short-lived token can brute-force TOTP within the 5-min TTL with no limiter.

**Recommendation:** apply `MFA_LOGIN_RATE_LIMIT` (or a dedicated limiter) to both bootstrap endpoints.

**Applied fix:** both endpoints now take `Depends(MFA_LOGIN_RATE_LIMIT)`; a failed TOTP on bootstrap/verify also registers a per-IP + per-account brute-force counter (`_record_failed_login`) so IP-rotation does not bypass lockout. Test fixture `auth_client` overrides `MFA_LOGIN_RATE_LIMIT` in sync with `LOGIN_RATE_LIMIT`.

### H3. Tenant isolation is dead code (Batch 2)
`backend/app/core/tenant.py:57` (`require_school_access`) is never called outside tenant.py itself (code-search verified). `TenantMiddleware` sets context, but no consumer enforces it, and the helper itself is fail-open (`current_school_id is None` → allow). Cross-school isolation today rests entirely on endpoint-level manual `school_id` filters.

**Recommendation:** wire `require_school_access` into service-layer queries for school-scoped models, or make a DB-session-level guard; and flip fail-open to fail-closed for authenticated user context.

### H4. Legacy sync HMAC fallback allows payload tampering (Batch 3) — ✅ FIXED
`backend/app/api/v1/endpoints/sync.py:114-130` — `_verify_sync_signature` accepts a legacy format `{server_id}.{ts}` (no body hash) as a permanent fallback. An attacker with the sync secret can sign once and replay/tamper the body freely under the legacy signature.

**Recommendation:** remove the legacy fallback (or gate strictly behind a version-flag with an upgrade window).

**Applied fix:** `_verify_sync_signature` now accepts only the body-bound format `{server_id}.{ts}.{sha256(canonical_body)}`; legacy `{server_id}.{ts}` senders fail verification with 401 and must upgrade.

### H5. Sync ingest is receipt-only — no actual table writes (Batch 3)
`backend/app/services/sync_service.py:280-314` — `apply_sync_payload` records SyncInbound + conflict log only; no actual target-table mutation. Inconsistent version comparison (string timestamp vs `.timestamp()` float string) can also mis-order legit updates.

**Recommendation:** implement real upsert per table with tenant- and school-scoped writes, and normalize version comparison to UTC datetimes.

### H6. WS token/page auth + pattern hardening (Batch 3)
`backend/app/api/v1/endpoints/ws.py` + `backend/app/core/ws_manager.py` — auth is reasonable (token/cookie, blacklist check, active-user check), but:
- No per-user concurrent connection cap.
- `notification_manager.send` loop (via ConnectionManager) sends O(n) websocket per push — no backpressure; a flood can starve the event loop.
- Stale detection on send failure only; no ping/keepalive, so half-open connections accumulate.

---

## 🟠 Medium

### M1 (Batch 2). Installer endpoints do not validate password strength
`backend/app/schemas/installer.py` — `password: str` without constraints; endpoints never call `validate_password_strength`. A `"1"` password can create the SUPER_ADMIN account. (setup.py schemas have `min_length=8` only, no strength check.)

### M2 (Batch 2). MFA login failures do not register in the DB brute-force table
`backend/app/api/v1/endpoints/auth.py:695-730` — only per-IP rate limit + `MFA_FAILED` audit. IP-rotating attackers get no per-account lockout.

### M3 (Batch 2). `mfa_token` replay (Batch 2)
The `mfa_step_up` JWT has a `jti` but no blacklist check on use; within 5-min TTL multiple sessions can be minted.

### M4 (Batch 2). Sticky Redis failure (Batch 2)
`backend/app/core/redis_client.py:20-32` — `_redis_unavailable` is sticky until process restart; a boot-time outage permanently disables rate limiting + token blacklist + session limits. Token-blacklist check fail-opens (`auth_deps.py:48-53`).

### M5 (Batch 2). `require_inside_network` mutates the ORM object without commit
`backend/app/core/auth_deps.py:160-166` — `current_user.is_view_only = True` on the ORM object; any later `db.commit()` in the request persists that flag.

### M6 (Batch 2). `installer_init_main` can bind another school's license
`backend/app/api/v1/endpoints/installer.py:246-260` — does not verify `lic.school_id` matches; overwrites `lic.school_id = school.id`.

### M7 (Batch 2). `/installer/verify-license` unauthenticated license-key oracle, no rate limit
`backend/app/api/v1/endpoints/installer.py:74-118` — with legacy (64-bit) and SAL (48-bit) keys accepted by `verify_license_key_format`, offline brute-force surface is larger than it needs to be.

### M8 (Batch 2). `validate_license_at_startup` license selection is nondeterministic
`backend/app/services/license_crypto.py:556-559` — `.filter(status==ACTIVE).first()` with no ordering nor school scope; with multiple active licenses (org mode / school+branch), the wrong one can be chosen.

### M9 (Batch 3). 24-hour device-change auto-approve auto-rebinds to attacker hardware — ✅ FIXED
`backend/app/services/device_review_service.py:24-70` + `auto_approve_expired_requests` — a pending review auto-approves after 24h and **rebinds the license to the machine where the request was created** (i.e., the machine whose HW changed). In review_mode the endpoint path already returns `restrict_*: False`, so license-gated features (NFC/QR/import/ID) unlock during review; after auto-approve the license is re-issued fully `ACTIVE` with no human check. This collapses the anti-piracy design onto "remove the hardware, wait 24h".

**Recommendation:** default to fail-closed (`restrict_*: True`) during review; require explicit Super Admin review to rebind, or make auto-approve re-issue a bounded grace rather than full ACTIVE.

**Applied fix (2 parts):**
- Review-mode verification (major HW change, not fully locked) now returns `restrict_*: True` — NFC/QR/import/ID stay locked during review.
- `auto_approve_expired_requests` no longer rebinds: expired pending requests resolve as `expired`, the license stays `review_mode`/`device_locked`, and an audit event `DEVICE_CHANGE_EXPIRED` is written. Only explicit `approve_device_change` by a Super Admin rebinds and restores ACTIVE. Archive flow treats `expired` as resolved.
- Updated tests: `test_auto_approve_expired_requests` and `test_flow_request_archive_full_cycle` now assert the fail-closed behavior (status `expired`, no fingerprint rebind).

### M10 (Batch 3). Payment webhook layer hardening
`backend/app/api/v1/endpoints/parent_payments.py:326-358` —
- Webhook has no rate-limit / replay window.
- `initialize_chapa_payment` passes `email = phone_1 + "@placeholder.com"` (KYC/bounce risk; use the parent's real email or a per-school sender).
- Non-success webhook returns `{"status":"ignored"}` silently while a *failed-then-refunded* flow may leave a session stuck in "processing" forever — add session expiry sweep.
- `process_chapa_payment` is well-hardened (row locks, amount binding, tx_ref binding, status==success filter) — keep as the reference pattern for any new gateway.

### M11 (Batch 3). Sync dedupe key is too narrow
`backend/app/services/sync_service.py` — dedupe on `(payload_hash, source_server_id)`; identical payloads across tables collide; no school-scope guard when `school_id` missing on non-VPS senders.

### M12 (Batch 3). Watermark "XOR encryption" is obfuscation only
`backend/app/services/watermark.py:23-36` — XOR + base64 is not encryption; fine for tracing but not a protection layer for watermark tracing. `HONEYTOKEN_REGISTRY` is in-process — multi-worker deployments get different registries per worker (tracing consistency risk).

### M13 (Batch 3). Heartbeat failure commits `last_heartbeat`
`backend/app/services/heartbeat_service.py:104-115` — both success and failure commit the same `last_heartbeat` field; org-side liveness (from `last_heartbeat` alone) can be wrong (a failing heartbeat looks the same as a healthy one at the field level). Org "Schools Overview" liveness should account for `last_heartbeat_error`.

---

## Frontend / Mobile notes (Batch 2/3)

- ✅ Mobile `api.ts` — session-bound CSRF (header + Cookie), 401-refresh-once, expired-session throws: well-designed.
- ✅ Mobile `queue.ts` — retry backoff, permanent-failure drop (4xx except 408/429), session-scope keys: well-designed.
- ⚠️ Mobile `storage.ts` — `normalizeSchoolUrl` accepts `http://` — fine for LAN mode by design, but document that LAN mode turns off transport security (ties to `docs/APU_CERT_TRUST_POLICY.md`).
- ⚠️ Frontend `proxy.ts` — route-guard redirects use cookie `user_role`/`user_roles` — these are **client-settable cookies** (auth-context.tsx sets them via `document.cookie`). Auth enforcement is on the backend (require_permission), so this is UX-only misdirection risk, not a privilege bypass — but note that a tampered cookie set to `SUPER_ADMIN` changes *which dashboard renders*, and any page that trusts those cookies for data decisions (not just rendering) would be a real bug.

---

## Priority ordering (suggested fix sequence)

1. ~~**H2** — rate limiter~~ ✅ DONE
2. ~~**H1** — policy vs transport + persist suspend~~ ✅ DONE
3. ~~**H4** — legacy HMAC fallback~~ ✅ DONE
4. ~~**M9** — fail-closed review + explicit rebind~~ ✅ DONE
5. **H3** — wire tenant guard into service layer (largest structural change).
6. **H5** — real upsert ingest.
7. **M4** — Redis retry/backoff instead of sticky failure; fail-closed blacklist.
8. Remaining Mediums in batch order.

## Verification after the fixes (2026-10-12)

- `python -m pytest tests/ -q` → **641 passed, 8 warnings, exit 0** (was 637 passing before this round; 4 license tests updated to assert the new fail-closed behavior, not weakened).
- `py_compile` clean on all 7 touched files (auth.py, sync.py, license_crypto.py, heartbeat_service.py, device_review_service.py, models/server.py, migration).

---

*Generated as part of the 2026-10-12 read-only audit series (F2 verification, Batches 1–3). All findings verified against source at the listed line numbers.*
