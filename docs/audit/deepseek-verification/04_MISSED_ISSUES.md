# Issues Missed by Previous Audits

These findings were not present in any prior register. They were found by reading the import path,
the heartbeat receiver and the student-portal linkage together — the kind of cross-file relationship a
per-endpoint checklist misses.

Prefix `VER-` keeps them out of the canonical `ZEN-` namespace.

> **Implementation status (2026-10-30):** VER-001, VER-003 and VER-004 are **FIXED** — typed
> `StudentImportRow`, server-assigned tenant/audit fields, same-school unlinked-STUDENT validation for
> `user_id`, validate-then-insert in one transaction, and 422 when every row fails. Regression tests:
> `backend/tests/test_student_import_hardening.py` (27). VER-002 (heartbeat replay) remains open.

---

## VER-001 — Bulk student import trusts caller-supplied `user_id` and `registered_by`

- **Severity / confidence:** P2 / HIGH (source-verified; not runtime-exploited)
- **Affected component:** School ERP backend — student import
- **Files:**
  - `backend/app/api/v1/endpoints/students.py` — `bulk_import_students(data: list[dict])`
  - `backend/app/services/student_service.py:241-284` — `valid_columns` set
  - `backend/app/models/student.py:35` — `user_id = Column(String(36), ForeignKey("users.id"), nullable=True)`
  - `backend/app/api/v1/endpoints/student_portal.py:146,184` — portal resolves `Student.user_id == current_user.id`
- **What happens:** the import accepts a raw list of dicts and copies any key in `valid_columns` straight
  into `Student(**clean)`. That whitelist includes `user_id`, `registered_by`, `branch_id` and `status`.
  `school_id` and `student_id` are forced/filled by the server, and `registered_by` is only
  `setdefault`-ed — a body value wins. Nothing verifies that the supplied `user_id` belongs to the same
  school, holds the STUDENT role, or is not already linked to another student.
- **Why it matters:** `Student.user_id` is the sole join the student portal uses. A caller holding
  `STUDENT_CREATE` and the `import` licence can therefore bind a newly created student record to an
  arbitrary user account — including an account in a different school — producing cross-tenant data
  exposure to that account (its portal will resolve the imported student) and corrupted identity
  linkage. `registered_by` spoofing also weakens the audit trail.
- **Preconditions:** authenticated staff with `STUDENT_CREATE` plus a valid `import` licence. This is a
  privileged-but-plausible registrar/admin workflow, not an anonymous attack.
- **Not established:** no live request was executed; impact is derived from the source contracts above.
- **Recommended correction:** remove `user_id`/`registered_by`/`school_id`/`branch_id`/`status` from the
  accepted body; set audit fields server-side; if self-service linking is required, validate that the
  target user exists in the caller's school, has the STUDENT role, and is not already linked. Prefer a
  typed `StudentImportRow` schema over `dict`.
- **Acceptance tests:** import with `user_id` of a same-school unlinked student account links it; a
  foreign-school `user_id` is rejected (400/403) and creates no row; `registered_by` in the body is
  ignored.
- **Dependencies:** none; can be fixed independently of the other findings.

---

## VER-002 — Heartbeat signatures are replayable inside the freshness window

- **Severity / confidence:** P3 / HIGH
- **Affected component:** License authority heartbeat receiver
- **File:** `backend/app/api/v1/endpoints/license_authority.py` (`_verify_hmac`, `license_heartbeat`)
- **What happens:** the timestamped scheme verifies signature + a ±window, but there is no nonce,
  message-ID, or duplicate suppression. Every accepted request inserts a new `SchoolHeartbeat` row
  (`:262-278`). A captured request can be replayed repeatedly for as long as its timestamp remains inside
  the accepted window.
- **Combined effect with ZEN-038:** because far-future timestamps are currently accepted, a captured
  signature dated ahead can remain replayable until the receiver's clock catches up, which is longer
  than the intended ten-minute window.
- **Impact:** duplicate telemetry, inflated "online" signals, and org-side audit noise. It does not
  change licence state by itself (`_build_control` reads DB state, not the payload).
- **Recommended correction:** after ZEN-038's explicit bounds, record `(server_id, timestamp, signature
  digest)` with a short TTL and reject duplicates; or accept the same timestamp only once per server.
- **Acceptance tests:** a byte-identical second request returns 409/200-idempotent without inserting a
  second row; distinct requests still insert.

---

## VER-003 — Per-row rollback inside the import loop can discard already-staged rows

- **Severity / confidence:** P3 / MEDIUM (latent; constructor failures are rare because the whitelist
  prevents unexpected keywords)
- **File:** `backend/app/services/student_service.py:274-284`
- **What happens:** inside `for idx, data in enumerate(...)`, a failed `Student(**clean)` triggers
  `db.rollback()` and then continues. The rollback discards **all** pending inserts from earlier
  iterations, but those objects stay in `created`. At the end, `db.commit()` persists only what was added
  after the last rollback, while the response reports `len(created)` and the audit path iterates entries
  that were never persisted.
- **Impact:** response count can exceed rows actually written; a later `db.refresh()` on a discarded
  object can raise, turning a partial import into a 500. No data corruption is likely, but the reported
  result is unreliable.
- **Recommended correction:** validate each row fully before adding anything (two-phase: parse+validate
  all rows, then insert valid ones in one transaction), or use savepoints (`db.begin_nested()`) per row.
- **Acceptance tests:** one malformed row among three valid ones imports exactly the valid rows and
  reports the true count; a failure after a successful row does not lose the earlier row.

---

## VER-004 — Import reports success (HTTP 200) when every row failed

- **Severity / confidence:** INFO / HIGH
- **File:** `backend/app/api/v1/endpoints/students.py` — `bulk_import_students` return
- **What happens:** the endpoint always returns 200 with `count` and `errors`. With all rows invalid the
  response is `200 {"count": 0, "errors":[...]}` — a caller that checks only the status code records a
  successful import.
- **Impact:** silent data-loss perception in bulk onboarding; support burden.
- **Recommended correction:** return 422 when `count == 0 and errors`, or add an explicit `success`
  field; document the contract.
- **Acceptance tests:** all-invalid body → 422 (or `success:false`); partial body → 200 with both counts.

---

## Coverage note (not a finding)

`bulk_import_students` has **no test coverage** (`grep` across `backend/tests` finds no reference).
That is why VER-001/003/004 survived multiple audits. Adding import tests is the cheapest way to keep
them fixed.
