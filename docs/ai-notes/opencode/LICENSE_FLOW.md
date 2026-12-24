# LICENSE_FLOW.md — ZENOVA license lifecycle (Amharic prose, English code/paths)

## 1. Who signs / who verifies
- **Signs (issues):** Control Center / license server (the authority). Only it holds the **private key** (RSA-2048, LICENSE_PRIVATE_KEY env var or backend/keys/license_private.pem for dev). Signing happens in `backend/app/licensing/coreval.c` (compile-time embedded public key is for *verification*, not signing; private key is used server-side at issue time via license_service.py + license_crypto.py).
- **Verifies:** School ERP side. It holds only the **public key** (embedded in coreval.c at compile time; public_key.py loader). School verifies every license file locally with RSA-PSS SHA-256 (`verify_license_file`), never trusts a signature it did not verify itself.
- **Authority double-check:** `validate-public` (CC) and `license_authority_client.verify_license_remote` (school) query the authority at `/api/v1/license/ping` + `/license/school-verify` (HMAC-SHA256 when SYNC_SECRET set). Authority answer wins over local copy for features/expiry/extend.
- **Key placement scan:** private key must exist ONLY on U (CC/license server). School side / customer package / mobile app must contain no private-key material. verify.sh scans for this (found/not found + path only).

## 2. Token fields
License key shape (issued by authority): `ZNV-{TYPE}-{base58(32 random bytes)}-{CRC32(base58)}` — e.g. `ZNV-M-ABCD...-1A2B3C4D`.
- TYPE first letter: M(main), B, O, T. Everything else → M.
- NOT derived from school_id; binding is stored `school_code`, checked at verification (`verify_license`).
- Payload (verified signature): school_id, school_code, school_name, valid_from, valid_until, max_users, max_branches, plan, features dict, license_type, machine_fingerprint, status.
- License DB row (SchoolLicense / License): key, school_id, school_code, school_name, status (ACTIVE/SUSPENDED/REVOKED/EXPIRED/PENDING), valid_from, valid_until, license_type, max_users, max_branches, plan, features(JSON), machine_fingerprint, last_verified_at, offline_grace_start, last_online_validation.
- Audit event per transition: action (issue/activate/suspend/reactivate/revoke/renew/expire), previous_status/new_status, actor, detail, timestamp.

## 3. Heartbeat request/response
- School → Control Center: POST `/api/v1/schools/heartbeat` (partners.py), unauthenticated, rate-limited. Fields: school_code, domain, version, server_id, db_status, redis_status.
- Unknown school → `{"found": False}`. Known school → updates last_seen_at, writes Heartbeat row, replies:
  `{"found": True, "school_code", "is_active", "license_status", "features", "control": {"suspend": bool, "force_verify": bool, "message": str}}`.
- Suspend directive when: customer not active OR licence_state in (suspended, revoked, expired).
- School applies control via `apply_remote_control()` (heartbeat_service.py): writes `license:status` to Redis (300s TTL for suspend; delete cache for force_verify); school then enforces view-only/restriction locally.

## 4. Grace / offline rules
- Grace: school keeps working for N days after offline/expiry depending on environment (ENVIRONMENT_GRACE_DAYS in license_crypto.py). `clock_rollback_detected` (tolerance 24h via `last_online_validation` high-water mark) rejects clock-turned-back attacks.
- Offline within grace: last known valid state honored (cached features/status).
- Offline beyond grace: falls to view-only / blocked. `validate_license_at_startup` runs on boot; `refresh_license_from_authority` re-adopts authority expiry/seats when reachable again.
- `restrict_flags_for_features`: missing/empty entitlements = legacy (all on); feature present=false → restricted (`restrict_nfc` etc.).

## 5. Fingerprint
- `get_machine_fingerprint()` (license_crypto.py): collects hostname, DMI, MAC, VM hypervisor prefixes, Windows wmic + PowerShell probes. Encoded via `encode_hardware_components`.
- `activate_license` binds key to ONE machine fingerprint: a second machine activating same key → "Already bound to different hardware" refused/flagged.
- `match_fingerprint` compares stored vs current with threshold.

## 6. What the school stores
- Customer row (id, name, school_code, domain, is_active, version, last_seen_at, agent_server_id).
- Latest License row per customer + one `.lic` file (payload_b64 + signature, verified by coreval).
- Redis cache `license:status` (300s TTL) for suspend/force_verify directives.
- No private key; no admin credentials at school (heartbeat is unauthenticated public).

## 7. Order of operations (install → activate → heartbeat → use)
1. Installer creates school, issues license key from authority (stored, masked in UI).
2. School boots → `validate_license_at_startup` → local verify (public key) → if expired/not yet valid → try authority refresh → else grace/view-only.
3. Every heartbeat → CC replies with control directive + features; school applies suspend/resume/force_verify and refreshes cached flags.
4. Feature gates (nfc/qr/import/id_card) enforced per license entitlements; any attempt on a restricted feature → 403/human block message.
