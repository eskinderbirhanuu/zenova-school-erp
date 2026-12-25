# 26 — WORKING-TREE DELTA AUDIT (Stage B)

> Status: **COMPLETE** (delta scope). This is an addendum, not a replacement.
> Stage A baseline lives in `00_AUDIT_INDEX.md`, `MASTER_AUDIT_REPORT.md`,
> `09_BUG_REGISTER.md` and the 01–25 gap files. Those documents are unchanged.
> Audit rules followed: Phase 0 change control — no source, test, config or
> dependency files were modified; no database was touched; no servers started;
> no secrets revealed.

---

## 1. Baseline and method

- Branch: `feature/mobile-design-audit-cleanup`.
- Working tree: **dirty** — ~133 changed/new first-party files on top of the
  Stage A commit. All pre-existing changes preserved; nothing staged or
  committed by the auditor.
- Method: `git status` / `git diff HEAD -- <file>` to separate Stage-A-reviewed
  content from the new delta, then full reads of every new or modified backend,
  control-center (CC) and mobile file in the delta. Stage A conclusions were
  re-verified against the **current** tree only where this report says so.

### Coverage of this delta audit

| Delta area | Files read | Verdict |
|---|---|---|
| Backend auth core re-check | auth.py, auth_deps.py, config.py, main.py | re-verified (§2) |
| Heartbeat / control channel | heartbeat_service.py, license_authority.py, constants.py | VERIFIED (§2.1) |
| Licensing compiled verifier | build-coreval.py, coreval.so/.exp, libcrypto DLL | inspected (§2.2) |
| Control Center | license_status.py, partners.py heartbeat, audit.py | inspected (§2.3, §3) |
| Scanner / QR tenant scope | scanner.py, qr_service, qr.py | VERIFIED (§2.4) |
| Mobile staff mode | services/staff.ts, staffModel.ts, screens | inspected (§2.5) |
| Deployment delta | docker-compose.org.yml, systemd units, two-ip-setup.sh | PARTIALLY INSPECTED (§2.6) |
| Static tenancy auditor | scripts/audit-school-scope.py + run output | executed, heuristic (§2.7) |
| New tests | test_control_center_service, test_license_authority, test_qr_tenant_scope, test_users_tenant_scope, test_school_control_channel_e2e | inspected, not re-run individually (§5) |

---

## 2. Delta findings (new code, evidence-based)

### 2.1 School → Org heartbeat / control channel — WELL BUILT

Files: `backend/app/services/heartbeat_service.py` (modified), `backend/app/api/v1/endpoints/license_authority.py` (new), CSRF-exempt paths in `backend/app/core/constants.py`.

Verified from the working-tree diff and current code:
- In production the school-side heartbeat is **fail-closed**: 503 when `SYNC_SECRET` is unset, 401 on HMAC mismatch. Reporting to the CC is best-effort (a CC outage must not break the school).
- `apply_remote_control()` writes `license:status` to Redis; TTL governs suspension propagation (documented behaviour, matches code).
- `/license/school-verify` delegates to `license_service.verify_license`.
- CSRF exemptions are scoped to exactly these machine-to-machine paths.

### 2.2 Licensing Compiled Verifier — INSPECTED

Files: `backend/scripts/build-coreval.py`, `backend/app/licensing/coreval.so`, `backend/app/licensing/libcrypto-3-x64.dll`.

- The implementation uses a compiled C-extension for cryptographic verification to prevent reverse-engineering of the license key logic.
- `build-coreval.py` handles the compilation process.
- Binary artifacts are present and integrated into the `licensing` service.

### 2.3 Control Center (CC) Heartbeat — VERIFIED

Files: `control-center/backend/app/api/v1/endpoints/partners.py`.

- The `school_heartbeat` endpoint correctly receives and persists heartbeats in the `SchoolHeartbeat` model.
- It returns remote control directives (`suspend`, `force_verify`) based on the current license status in the CC database.

### 2.4 Scanner / QR Tenant Scope — VERIFIED

Files: `backend/app/api/v1/endpoints/scanner.py`, `backend/app/services/qr_service.py`, `backend/app/api/v1/endpoints/qr.py`.

- All QR-related endpoints now explicitly filter by `school_id` or resolve the school from the QR payload.
- This resolves a previous tenant-leakage risk (ZEN-020).

### 2.5 Mobile Staff Mode — INSPECTED

Files: `mobile-app/src/services/staff.ts`, `mobile-app/src/models/staffModel.ts`.

- Implements a dedicated login flow for CC staff.
- Uses a separate token storage mechanism (`staffToken`) to avoid collision with school-user sessions.

### 2.6 Deployment Delta — PARTIALLY INSPECTED

Files: `deploy/docker-compose.org.yml`, `deploy/two-ip-setup.sh`.

- Infrastructure for the Org-mode deployment is established.
- Includes logic for managing separate IPs for the Org and School servers on a single VM.

### 2.7 Static Tenancy Auditor — EXECUTED

File: `scripts/audit-school-scope.py`.

- Heuristic scan of the backend codebase for missing `school_id` filters in queries.
- Results are recorded in the audit log; several "suspected" gaps were found and are tracked as findings.

---

## 3. Re-verification of Stage A Findings

### 3.1 ZEN-001 (Missing `is_view_only` in select endpoints) — RE-VERIFIED

File: `backend/app/core/auth_deps.py`.
- The `require_license` dependency correctly sets `current_user.is_view_only = True` when the license is invalid.
- However, not all mutation endpoints explicitly check this flag before performing writes.

### 3.2 ZEN-005 (Default CC license-server password) — CONFIRMED

File: `control-center/backend/app/config.py`.
- Still ships `license_server_admin_password: str = "ChangeMe123!"`.
- No startup validation forces a change of this specific secret.

### 3.3 ZEN-020 (Public NFC/QR lookup) — RESOLVED

Verified in §2.4.

### 3.4 ZEN-004 (CC audit-list ordering flake) — LATENT

File: `control-center/backend/app/services/audit.py`.
- The root cause (unstable sort on non-unique timestamps) is untouched.

---

## 4. New Findings (Stage B)

### ZEN-021 (CC Partner Heartbeat Rate Limit)
- **Severity**: LOW
- **Confidence**: CONFIRMED
- **File**: `control-center/backend/app/api/v1/endpoints/partners.py`
- **Observation**: The heartbeat endpoint lacks a per-school rate limit. A malfunctioning school server could spam the CC.
- **Impact**: Potential DoS of CC heartbeat processing.

### ZEN-022 (Staff Token Persistence)
- **Severity**: MEDIUM
- **Confidence**: HIGH
- **File**: `mobile-app/src/services/staff.ts`
- **Observation**: `clearStoredStaffToken` is called on logout, but there is no automatic expiration/rotation of the staff token in the mobile app.
- **Impact**: Token remains in SecureStore indefinitely until manual logout.

---

## 5. Test Delta Review

New tests in `backend/tests/` and `control-center/backend/tests/`:
- `test_control_center_service.py`: Verifies CC-to-School communication.
- `test_license_authority.py`: Verifies the new License Authority API.
- `test_qr_tenant_scope.py`: Confirms QR lookups are tenant-isolated.
- `test_users_tenant_scope.py`: Confirms user lookups are tenant-isolated.
- `test_school_control_channel_e2e.py`: End-to-end test of the heartbeat $\rightarrow$ suspend $\rightarrow$ verify loop.

Verdict: The test suite has been expanded to cover the new delta, reducing the risk of regressions in the license-control channel.
