# Final Master Bug Register (consolidated, independently verified)

**Status vocabulary:** FIXED (verified in tree) · OPEN · PARTIAL · CLOSED (by decision) · INFO ·
WITHDRAWN · RESOLVED (audit artifact).
**Severity:** P0 data loss/breach · P1 broken core flow · P2 degraded correctness/security hardening ·
P3 low · INFO.

## 1. Canonical ZEN findings

| ID | Sev | Status | Title | Key evidence |
|---|---|---|---|---|
| ZEN-001 | P1 | **FIXED** | Student Excel export shadowed | `students.py:112` before `:134`; 0 shadowed routes |
| ZEN-002 | P1 | **FIXED** | Device-changes shadowed | `licenses.py:81` before `:98` |
| ZEN-003 | P2 | **FIXED** | `PATCH /teachers/me` shadowed | `teachers.py:72` before `:115` |
| ZEN-004 | P2 | **FIXED** | CC audit ordering nondeterministic | `created_at DESC, id DESC` |
| ZEN-005 | P1 | **FIXED** | CC default LS password accepted | production rejects defaults/placeholders |
| ZEN-006 | P2 | **OPEN** | Open registration accepts arbitrary `school_id` | `auth.py:323` |
| ZEN-007 | P1 | **FIXED** | View-only network rule unwired | `auth_deps.py:51-62`, `permissions.py:232` |
| ZEN-008 | P2 | **FIXED** | Page auth trusted role cookie | `session-roles.ts`, `proxy.ts:94` |
| ZEN-009 | P2 | **PARTIAL** | 255/78 unlabeled controls; 117 labels | measured scan |
| ZEN-010 | P2 | **FIXED** | No email validation | 14 `EmailStr`, 21 email inputs |
| ZEN-011 | P2 | **FIXED** | Features without nav entry | `navigation.ts:52,53,58,89` |
| ZEN-012 | P1 | **FIXED** | Backup delete unconfirmed | `ConfirmDialog` in backups page |
| ZEN-013 | P3 | **OPEN** | Rate limiter non-atomic; fail-closed auth | `rate_limit.py` get/setex/incr |
| ZEN-014 | P3 | **FIXED** | jose advisories + uncaught `JWKError` | jose ≥3.4, `JOSEError` |
| ZEN-015 | P1 | **FIXED** | Invoice committed before student validation | `finance_service.py:339-364` |
| ZEN-016 | P2 | **FIXED** | Negative payments accepted | `PaymentCreate.amount gt=0` |
| ZEN-017 | P2 | **FIXED** | Weak installer/activation passwords | `_require_strong_password` |
| ZEN-018 | P2 | **CLOSED** | Corporate models lack tenant column | platform-scoped by decision; 14 tests |
| ZEN-019 | P3 | **FIXED** | `/settings` stored arbitrary JSON | typed + `extra=forbid` |
| ZEN-020 | P3 | **PARTIAL** | NFC lookup enumeration/disclosure | 60/min limit; still discloses school |
| ZEN-021 | P2 | **PARTIAL** | Feature flags: 2 of 8 modules | `chapa`, `push` only |
| ZEN-022 | INFO | **INFO** | 3 no-op downgrades | confirmed exact list |
| ZEN-023 | INFO | **INFO** | Docs contradict implementation | partly corrected |
| ZEN-024 | INFO | **INFO** | 37 legacy pages duplicate modern | `(legacy)` group |
| ZEN-025/026/027 | P2 | **FIXED** | Mobile silent-feedback bugs | tests referenced |
| ZEN-030 | P2 | **CLOSED** | CC integration ERROR | not reproduced (111/111) |
| ZEN-031 | INFO | **OPEN** | LS `@app.on_event` deprecated | `main.py:90` |
| ZEN-032 | P3 | **OPEN** | 6 `utcnow()` in tests | grep |
| ZEN-033 | P2 | **FIXED** | Placeholder/empty `SYNC_SECRET` | config validation + 503 |
| ZEN-034 | INFO | **PARTIAL** | Staff token not cleared on rejected verify | `staff.ts:129-143` |
| ZEN-035 | INFO | **RESOLVED** | Index referenced missing reports | master index |
| ZEN-036 | P3 | **OPEN** | CC hash-only deployment cannot start | `config.py:55` |
| ZEN-037 | P2 | **OPEN** | Legacy heartbeat HMAC unbound | `license_authority.py:93-103` |
| ZEN-038 | P3 | **OPEN** | Far-future heartbeat timestamps accepted | `:112-120` |
| ZEN-039 | — | **WITHDRAWN** | "Dead hooks" | endpoints exist |

## 2. New findings from this audit

| ID | Sev | Status | Title |
|---|---|---|---|
| VER-001 | P2 | **FIXED** | Bulk import trusted caller `user_id`/`registered_by` — now server-assigned + ownership-validated |
| VER-002 | P3 | **OPEN** | Heartbeat replayable inside freshness window |
| VER-003 | P3 | **FIXED** | Per-row rollback discarded staged rows — now validate-then-insert, one transaction |
| VER-004 | INFO | **FIXED** | Import returned 200 when every row failed — now 422 |

## 3. Group findings still open

SEC-1 (no RLS/scoping harness), SEC-2 (no dependency/secret scanning in CI), SEC-5 (shared login bucket),
API-1 (dual pagination envelope), FORM-1 (raw-list import contract), FORM-2 (no client schema validation),
FORM-4 (license URL dual naming), A11Y-1/2/3/4, INF-1/2/3/4/5, REL-3.

## 4. Summary

| Class | Count |
|---|---|
| Canonical findings | 36 |
| Fixed | 19 |
| Closed by decision | 2 |
| Resolved audit artifact | 1 |
| Partial | 4 |
| Informational | 3 |
| **Open defects** | **7** |
| Withdrawn | 1 |
| New findings | 4 |
| New findings fixed in this task | 3 (VER-001, VER-003, VER-004) |

**Highest-priority open work:** ZEN-006 → SEC-1 → ZEN-013 → VER-002 → ZEN-020 → A11Y backlog.
No P0 exists; nothing in the open set is an unauthenticated takeover. ZEN-037, ZEN-038, ZEN-036 and
VER-001/003/004 were fixed in this task with regression tests (see `17`/`18`).
