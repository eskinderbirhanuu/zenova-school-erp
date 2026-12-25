# 27 — Bug Register Addendum (canonical IDs, collisions, new findings)

**Date:** 2026-10-26 (Session 3 — working-tree delta wrap-up)
**Status:** COMPLETE
**Relation to existing documents:** This is an **addendum** to `09_BUG_REGISTER.md`
(Stage A, canonical ZEN-001 … ZEN-027). It does **not** replace or edit it. It
resolves the finding-ID collisions that accumulated across audit sessions, gives
every new Stage-B finding a stable canonical ID, corrects two claims made in
earlier session documents, and records status changes verified against the current
working tree.

**Phase 0 compliance:** no application source, test, config, migration or
dependency file was modified; no database was touched; no server was started; no
secret values are reproduced anywhere in this document. Only new files under
`docs/audit/` were written.

Severity and confidence definitions are identical to `09_BUG_REGISTER.md` (CRITICAL /
HIGH / MEDIUM / LOW / INFORMATIONAL; CONFIRMED / HIGH CONFIDENCE / SUSPECTED /
REQUIREMENTS UNCLEAR).

---

## 1. Finding-ID policy (canonical namespace)

| Range | Owner | Rule |
|---|---|---|
| `ZEN-001` … `ZEN-027` | `09_BUG_REGISTER.md` (Stage A), agreed by `11_TEST_AND_COVERAGE_SUMMARY.md` | **Canonical. Never reused, never renumbered.** |
| `ZEN-028`, `ZEN-029` | used only as local labels in `2026-10-26_ZERO_BASELINE_AUDIT_INDEX.md` | **Retired / skipped.** Never used in the canonical namespace (they would collide with that document's labels). |
| `ZEN-030` … `ZEN-035` | this addendum | **New canonical IDs** assigned below. |
| `ZEN-FIXED-A/B/C` | `2026-10-26_ZERO_BASELINE_AUDIT_INDEX.md` | **Fix records, not findings.** They describe already-applied repairs and have no canonical ZEN number. |

Any future finding starts at **`ZEN-036`**.

---

## 2. ID collision register (label → canonical disposition)

Three documents used ZEN numbers that overlap each other. This table is the
authoritative mapping; every other document keeps its original text (edit rules
forbid rewriting them).

| Label as written | Source document | Canonical disposition |
|---|---|---|
| `ZEN-025` "CC integration tests ERROR" | `2026-10-26_ZERO_BASELINE_AUDIT_INDEX.md` §4 | **ZEN-030** (this addendum) |
| `ZEN-026` "LS uses deprecated on_event" | same | **ZEN-031** |
| `ZEN-027` "LS tests use datetime.utcnow()" | same | **ZEN-032** |
| `ZEN-028` "two-ip-setup could confuse operators" | same | **NOT CARRIED FORWARD** (guards verified — §5.2) |
| `ZEN-029` "SYNC_SECRET empty default" | same | **ZEN-033** |
| `ZEN-025/026/027` mobile UX fixes | `09_BUG_REGISTER.md`, `11_TEST_AND_COVERAGE_SUMMARY.md` | **already canonical** (unchanged) |
| `ZEN-021` "CC partner heartbeat rate limit" | `26_WORKING_TREE_DELTA_AUDIT.md` §4 | **WITHDRAWN — not substantiated** (§5.1) |
| `ZEN-022` "Staff token persistence" | `26_WORKING_TREE_DELTA_AUDIT.md` §4 | **ZEN-034**, severity downgraded to INFORMATIONAL (§4.5) |
| `ZEN-001 (Missing is_view_only …)` | `26_WORKING_TREE_DELTA_AUDIT.md` §3.1 | **Mislabel** — canonical ZEN-001 is the shadowed Excel export; the described observation belongs to the ZEN-007 family (§5.3) |
| `ZEN-FIXED-A/B/C` | session-2 index | fix records, no ID (§6) |

---

## 3. Status changes for existing findings (re-verified against the current tree)

| ID | Status | Evidence |
|---|---|---|
| ZEN-001, ZEN-002, ZEN-003 | **STILL OPEN** | Route-resolution proof re-run 2026-10-26 (recorded in `00_AUDIT_INDEX.md` §2): of 291 static routes exactly 3 are unreachable — `students/export-excel`, `licenses/device-changes`, `teachers/me`. |
| ZEN-004 | **STILL OPEN (intermittent)** | Full Control Center suite run **this session: 97 passed, exit 0** (§7) — flake not triggered; root cause (no ordering tiebreaker in `control-center/backend/app/services/audit.py:33-41`) untouched. |
| ZEN-005 | **STILL OPEN** | Re-confirmed in `26_WORKING_TREE_DELTA_AUDIT.md` §3.2 (`control-center/backend/app/config.py:24` default password, no production startup check for this field). |
| ZEN-007 | **STILL OPEN** | Re-verified this session: `grep -rn require_inside_network backend/app` returns only the definition `core/auth_deps.py:119` and the re-export `api/v1/deps.py:16,45` — no endpoint uses it. The `TenantMiddleware` noted by session 2 is a separate layer and does not wire the documented "view-only outside the school network" rule. |
| ZEN-020 | **PARTIALLY MITIGATED — not resolved** (corrects `26_WORKING_TREE_DELTA_AUDIT.md` §3.3) | See §4.6 — the lookup route moved to `nfc_v2.py:104`, gained a 60/min/IP rate limit (`nfc_v2.py:32`), but responses still distinguish registered from unregistered cards. |
| ZEN-021 | **PARTIALLY FIXED** | Session-2 verified 2 flags now exist (`feature_chapa`, `feature_push`) vs 1 before; 6 of the 8 modules named in `AGENTS.md` still have no flag. |
| ZEN-025, ZEN-026, ZEN-027 (mobile UX) | **FIXED in working tree** | Covered by `TeacherPortal.test.tsx` / `SecurityScreen.test.tsx` per `09_BUG_REGISTER.md`. Part of the uncommitted working tree — must be preserved. |

---

## 4. New canonical findings (Stage B)

### ZEN-030 — Control Center integration tests errored in one session run (not reproducible)

- **Severity / confidence:** MEDIUM (if it recurs) / **SUSPECTED** — conflicting evidence
- **Status:** **CLOSED — NOT REPRODUCED (monitor)**
- **Evidence (conflict):**
  - `2026-10-26_ZERO_BASELINE_AUDIT_INDEX.md` §2 reports a full-suite run with
    **94 passed, 3 errors** in `control-center/backend/tests/test_integration_license_server.py`
    (`test_workflow_a…`, `test_workflow_b…`, `test_workflow_c…`), attributed to fixture
    ordering between the conftest autouse transport stub and the test's transport restore.
  - **This session (2026-10-26):** the same full command
    (`cd control-center/backend && python -m pytest tests/ -q`) returned
    **97 passed, exit 0, 62.66 s**, and the integration file alone returned
    **3 passed, exit 0, 29.19 s** (§7). Stage A's re-verification round likewise
    reported 97 passed / 96+1 (ZEN-004 flake only).
- **Mechanism (source-confirmed, latent):** `tests/conftest.py:88-108` (autouse) stubs
  `httpx.AsyncHTTPTransport.handle_async_request` with
  `AsyncMock(side_effect=AssertionError("External HTTP disabled in tests"))`;
  `tests/test_integration_license_server.py:30,99` restores the real handler inside the
  `integration_env` fixture, which also spawns a real license-server subprocess
  (`proc.wait(timeout=10)` around `:85`). Any failure to spawn (port in use, slow start)
  or any fixture-ordering change would surface as errors again.
- **Impact:** if it recurs, three end-to-end licence workflows silently stop being
  exercised while the suite still looks "mostly green".
- **Verification for the future:** run the CC suite 3× consecutively; if any run errors,
  re-open this finding and capture the exact traceback.
- **Related:** `control-center/backend/tests/conftest.py`,
  `control-center/backend/tests/test_integration_license_server.py`.

### ZEN-031 — License Server uses the deprecated `@app.on_event` lifecycle hook

- **Severity / confidence:** INFORMATIONAL / CONFIRMED
- **Evidence:** `license-server/app/main.py:90` — `@app.on_event("startup")`. FastAPI/Starlette
  deprecate event handlers in favour of a single `lifespan` context manager.
- **Impact:** deprecation warnings today; removal in a future Starlette release would
  silently stop the startup routine (health/initialisation) it guards.
- **Fix:** migrate to `lifespan=` (keep behaviour identical); no API change.
- **Verification:** license-server suite still 27 passed; startup initialisation still runs
  (health endpoint 200 in tests).

### ZEN-032 — Deprecated `datetime.utcnow()` in tests (License Server + Control Center)

- **Severity / confidence:** LOW / CONFIRMED
- **Evidence:**
  - `license-server/tests/test_license_lifecycle.py:93,116,128,137,167`.
  - Observed live in this session's CC run output:
    `control-center/backend/tests/test_public_school_heartbeat.py:56` raised
    `DeprecationWarning: datetime.datetime.utcnow() is deprecated … scheduled for removal`
    (runtime: Python 3.14).
- **Impact:** tests-only today; `utcnow()` is removal-scheduled, so a future Python
  upgrade can break suites that currently pass.
- **Fix:** use `datetime.now(timezone.utc)` in the listed tests (production code already
  uses aware helpers, e.g. `license-server/app/services/license_service.py:13`).
- **Verification:** suites pass with no `utcnow` deprecation warnings.

### ZEN-033 — `SYNC_SECRET` placeholder/empty defaults can leave the control channel unauthenticated or dead

- **Severity / confidence:** MEDIUM / CONFIRMED
- **Evidence:**
  - Interpolation defaults to empty in both stacks:
    `deploy/docker-compose.org.yml:80` and `deploy/docker-compose.vps.yml:75,144` —
    `SYNC_SECRET: ${SYNC_SECRET:-}` (backend + sync worker must match the peer exactly).
  - Example env files ship a **shared, publicly-readable placeholder**:
    `deploy/.env.vps.example:40` and `deploy/.env.org.example:34` —
    `SYNC_SECRET=CHANGE_ME_SHARED_SYNC_SECRET`.
  - Receiver behaviour (`backend/app/api/v1/endpoints/license_authority.py:218-242`):
    empty secret → **503 in production** (fail-closed, "Heartbeat refused") but
    **accepted without authentication outside production** (loud warning); configured
    secret → 401 on missing/invalid HMAC.
  - Sender behaviour (`backend/app/services/heartbeat_service.py:107-112`): empty secret
    → HMAC header simply omitted.
  - Mitigation already present: `deploy/install.sh:111` generates
    `openssl rand -base64 32` into the generated `.env`.
- **Impact:** (a) a deployment created by copying the example env keeps a secret that is
  published in the repository — the HMAC then authenticates nothing, and `SYNC_SECRET`
  also signs **sync batches** (compose comment at `docker-compose.vps.yml:73-74`), so
  forgeable control-channel and sync traffic follows for anyone who can reach the host;
  (b) an env with no secret at all gets a 503-dead control channel in production, and
  because school→CC reporting is best-effort, suspension directives simply never arrive —
  visible only in logs.
- **Expected:** a known-placeholder or empty secret must never provide authentication in
  production.
- **Recommended fix:** reject `CHANGE_ME…`/short/empty `SYNC_SECRET` at production startup
  (same fail-fast pattern as `SECRET_KEY`), keep `install.sh`'s random generation, and note
  the requirement in `.env.*.example`.
- **Verification:** production startup aborts (or heartbeat 503s with an explicit log) when
  the secret is the placeholder; `test_school_control_channel_e2e.py` still green with a
  real secret.
- **Related files:** `deploy/docker-compose.org.yml`, `deploy/docker-compose.vps.yml`,
  `deploy/.env.vps.example`, `deploy/.env.org.example`, `backend/app/config.py`,
  `license-server`/org receiver in `license_authority.py`.

### ZEN-034 — Mobile staff token is stored without local expiry or rotation (downgraded)

- **Severity / confidence:** INFORMATIONAL / CONFIRMED (downgraded from the delta report's
  MEDIUM after full-file reading)
- **Evidence:** `mobile-app/src/services/staff.ts` — token persisted under
  `zenova.staffToken` (`:26`), cleared only by `clearStoredStaffToken` (`:34`, called from
  `staffLogout` `:94`); storage is `expo-secure-store` via `kv.ts:4-17`. A verification path
  exists: `verifyStaffToken()` (`:123-143`) calls `POST /auth/verify` and screens classify
  401/403 as `"expired"`.
- **Why downgraded:** the delta claim "valid indefinitely until manual logout" is
  overstated — the CC issues stateless JWTs that stop being accepted at expiry (documented
  in the file's own docstring at `:89-92`), and the stored value becomes unusable at that
  point.
- **Residual issue:** the dead credential is never proactively deleted from SecureStore
  after a rejected verify, and the app never enforces a local maximum lifetime.
- **Recommended fix:** call `clearStoredStaffToken()` when `verifyStaffToken()` returns
  `"rejected"`; optionally store the token's `exp` and treat it as expired locally.
- **Verification:** unit test — a rejected verify clears the stored key; logout still clears it.
- **Related:** `mobile-app/src/services/staff.ts`, `mobile-app/src/screens/*` (staff), tests
  in `mobile-app/src/services/__tests__/`.

### ZEN-035 — Audit documentation indexes reference reports that do not exist

- **Severity / confidence:** MEDIUM (audit traceability, not product code) / CONFIRMED
- **Evidence (verified by directory listing this session):**
  - `2026-10-26_ZERO_BASELINE_AUDIT_INDEX.md` §5 lists **7 COMPLETE reports** of which
    **none exist**: `…_BUG_REGISTER.md`, `…_ARCHITECTURE.md`, `…_TESTS.md`,
    `…_SECURITY.md`, `…_IMPL_PLAN.md`, `…_HANDOFF.md`, `…_DELTA.md`.
  - `AUDIT_INDEX_2026-10-26.md` references 4 missing files
    (`2026-10-26_01_BASELINE.md`, `…_02_CRITICAL_FINDINGS.md`,
    `…_03_COMPREHENSIVE_SUMMARY.md`, plus four "working version" `AUDIT_2026-10-26_*.md`).
  - Only `2026-10-26_00_EXECUTIVE_SUMMARY.md` and `2026-10-26_ZERO_BASELINE_AUDIT_INDEX.md`
    from that series exist on disk.
- **Impact:** the next AI can be sent to evidence that was never written; conclusions in
  those indexes (including test counts and "COMPLETE" statuses) have no surviving backing
  document.
- **Resolution:** `29_AUDIT_INDEX_MASTER.md` documents the true on-disk inventory and marks
  the missing reports as never delivered. No finding text may be invented to fill them.
- **Verification:** every file listed in the master index exists on disk.

### 4.6 ZEN-020 (existing) — status corrected: PARTIALLY MITIGATED, not resolved

The delta report (`26_WORKING_TREE_DELTA_AUDIT.md` §2.4/§3.3) marked the public NFC lookup
resolved. Re-inspection of the **current** code shows:

- The route lives at `backend/app/api/v1/endpoints/nfc_v2.py:104`
  (`GET /nfc/public/lookup`), unauthenticated by design, consumed by
  `frontend/src/services/api.ts:410`.
- **Mitigation added:** `nfc_v2.py:32` —
  `NFC_PUBLIC_LOOKUP_LIMIT = rate_limit("nfc_public_lookup", limit=60, window_seconds=60)`
  applied at `:108`.
- **Residual:** `nfc_v2_service.py:449-463` + `_school_lookup` `:415-445` return
  `"This card belongs to {school}. contact {contact}."` for a registered card versus a
  generic message for an unknown one — so the response **does** reveal whether a UID is
  registered (and which school), contradicting the function's own docstring
  ("Response does NOT reveal whether the card UID exists"). Card UIDs are stored hashed
  and no card-holder PII is returned.
- **Disposition:** original ZEN-020 stays **OPEN, partially mitigated** (rate limit added;
  enumeration still possible at ≤60/min; docstring now factually wrong).
  Product decision required: keep intentional lost-card disclosure (then fix the docstring
  and consider tightening the limit) or make responses uniform (then the anti-enumeration
  claim holds).

---

## 5. Withdrawn and corrected claims

### 5.1 Withdrawn: "CC partner heartbeat lacks a rate limit" (delta label `ZEN-021`)

`control-center/backend/app/api/v1/endpoints/partners.py:23-49` implements a per-IP,
thread-locked, in-memory limiter (`_HEARTBEAT_MAX_PER_WINDOW = 60` per
`_HEARTBEAT_WINDOW_SECONDS = 300`) that raises **429**, and it is called at `:189` before
any heartbeat processing. The core claim is therefore **not substantiated** and no ID is
assigned. Residual observations (informational only, no finding ID):

- Scoping is per-IP, not per-school: many schools behind one NAT share one bucket, and one
  misbehaving host rotating IPs is not bounded by school identity.
- The counter map `_heartbeat_hits` prunes only IPs that reappear; entries for IPs that
  never return are never removed (slow growth over long uptime).

### 5.2 Not carried forward: session-2 `ZEN-028` (two-ip-setup confusion)

`deploy/two-ip-setup.sh:1-12` is marked `TEST ONLY — NOT PART OF PRODUCTION`, refuses to
run without `ZENOVA_TWO_IP=1`, and refuses on a host that already serves a production stack
on `0.0.0.0:80/443`. The guards are adequate; no action needed.

### 5.3 Label correction: `26_WORKING_TREE_DELTA_AUDIT.md` §3.1

That section discusses `require_license` setting `is_view_only` and labels the point
`ZEN-001`. Canonical ZEN-001 is the shadowed student Excel export. The observation is about
licence-driven write blocking and belongs to the **ZEN-007** family (the still-unwired
network/view-only control). Future references should use ZEN-007.

---

## 6. Fix records already in the working tree (no canonical IDs)

From session 2, re-confirmed present in the current tree:

| Record | What it fixed | Guarding test |
|---|---|---|
| ZEN-FIXED-A | `GET /roles` leaked cross-school custom roles (`users.py` now filters `school_id IS NULL OR school_id == caller.school_id`) | `backend/tests/test_users_tenant_scope.py` |
| ZEN-FIXED-B | `PATCH /users/{id}` accepted a role from another school (same-school role validation added) | `backend/tests/test_users_tenant_scope.py` |
| ZEN-FIXED-C | QR validation not scoped to caller's school (`qr_service` passes `school_id`; scanner validates it) | `backend/tests/test_qr_tenant_scope.py` |

These are uncommitted working-tree changes and must be preserved by the implementing AI.

---

## 7. Test execution this session (Phase 12 record)

| Suite | Command | Exit | Result |
|---|---|---|---|
| Control Center (full) | `cd control-center/backend && python -m pytest tests/ -q` | **0** | **97 passed, 8 warnings, 62.66 s** |
| CC integration file (isolated) | `cd control-center/backend && python -m pytest tests/test_integration_license_server.py -q` | **0** | **3 passed, 1 warning, 29.19 s** |

Side effects reviewed beforehand: CC tests create/drop tables on the **test** SQLite
database only (`conftest.py:112-116`), mock external HTTP by default, and spawn a local
license-server subprocess for the three integration tests. No production database, no
external service, no application source touched. Runtime: Python 3.14 (deprecation
warnings visible — basis for ZEN-032).

Not executed this session (environment blockers unchanged from `00_AUDIT_INDEX.md` §5):
Playwright E2E, mobile E2E, backend/frontend full suites (last recorded green: 715 / 138).

---

## 8. Count summary

| Ledger | Count |
|---|---|
| Canonical findings now live | ZEN-001 … ZEN-027 (27) + ZEN-030 … ZEN-035 (6) = **33** |
| Retired labels (never reused) | ZEN-028, ZEN-029 |
| Withdrawn / not carried forward | 2 (delta `ZEN-021` rate-limit claim; session-2 `ZEN-028`) |
| Fix records (no ID) | 3 (ZEN-FIXED-A/B/C) |
| Corrected statuses this session | ZEN-007 still open, ZEN-020 partially mitigated, ZEN-030 closed-not-reproduced, ZEN-034 downgraded |
| Next free ID | **ZEN-036** |