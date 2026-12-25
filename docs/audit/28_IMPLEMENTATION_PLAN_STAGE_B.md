# 28 — Implementation Plan, Stage B (addendum for the next AI)

**Date:** 2026-10-26
**Status:** COMPLETE (planning only — this plan was **not** executed by the auditor)
**Relation to existing documents:** extends `10_IMPLEMENTATION_PLAN.md` (Stage A,
tasks T-01…T-2x, findings ZEN-001…ZEN-024). Stage A's plan is **not replaced**; its
phases still come first. Stage B adds tasks `TB-01…TB-06` for the findings created
or re-verified in the delta round (`27_BUG_REGISTER_ADDENDUM.md`, ZEN-030…ZEN-035).

**Reading order before touching code:**
`00_AUDIT_INDEX.md` → `09_BUG_REGISTER.md` → `27_BUG_REGISTER_ADDENDUM.md` →
`10_IMPLEMENTATION_PLAN.md` → this file → `12_NEXT_AI_HANDOFF.md`.

---

## 0. Rules for every task (from Phase 15 of the audit brief)

1. Verify current `git status` first; preserve **all** pre-existing uncommitted changes
   (the working tree carried ~133 changed/new files at audit time, including shipped fixes —
   see §1).
2. Work on **one** approved task at a time; do not start the next until the current task's
   acceptance criteria are met.
3. Read all relevant files before editing; make the **smallest justified change**.
4. Preserve the architecture; no unrelated rewrites, refactors or redesigns.
5. Add or update tests with every behavioural change.
6. Execute safe tests and report the **real** command, exit code and output. Never claim a
   pass that did not run; if a suite cannot run, say so.
7. Review every diff for unrelated changes and accidental secret exposure.
8. Stop and ask when a requirement is ambiguous — several tasks below carry an explicit
   **DECISION** marker.
9. Report exactly which files changed and why.
10. Never modify or "clean up" the audit documents under `docs/audit/` — they are the
    evidence record.

---

## 1. Working-tree state the next AI must preserve

Already present as **uncommitted** changes (do not reset, stash, or overwrite):

| Change | Guarding tests |
|---|---|
| ZEN-FIXED-A/B/C — tenant-scope fixes in `users.py`, `qr_service.py`/scanner | `backend/tests/test_users_tenant_scope.py`, `test_qr_tenant_scope.py` |
| Mobile UX fixes ZEN-025/026/027 (`TeacherPortal.tsx`, `SecurityScreen.tsx`) | `TeacherPortal.test.tsx`, `SecurityScreen.test.tsx` |
| Heartbeat / control channel (`license_authority.py`, `heartbeat_service.py`, `control_center_service.py`) | `test_license_authority.py`, `test_school_control_channel_e2e.py`, `test_control_center_service.py` |
| Org deployment stack (`docker-compose.org.yml`, `nginx-org.conf`, systemd units, `two-ip-setup.sh`) | manual/CI — no unit coverage |

**Status of Stage A findings at the end of this audit** (re-verified 2026-10-26):

| Finding | Status | Note |
|---|---|---|
| ZEN-001 / ZEN-002 / ZEN-003 (shadowed routes) | **open** | Stage A tasks T-04…T-06 remain the fix |
| ZEN-004 (CC audit ordering flake) | **open, intermittent** | CC suite 97 passed this session; guard test (T-03) + tiebreaker (T-12) still required |
| ZEN-007 (view-only control unwired) | **open** | `require_inside_network` still only defined + re-exported |
| ZEN-020 (public NFC lookup) | **open, partially mitigated** | see TB-02 |
| ZEN-021 (feature flags) | **partially fixed** (2 flags) | Stage A plan item still applies to the remaining 6 modules |
| ZEN-FIXED-A/B/C, ZEN-025…027 | fixed in tree | preserve; they are part of the baseline |

---

## 2. Stage B tasks

### TB-01 — Harden `SYNC_SECRET` (ZEN-033) — **Priority P0 (security)**

- **Problem/evidence:** `deploy/docker-compose.org.yml:80` and
  `deploy/docker-compose.vps.yml:75,144` default `SYNC_SECRET` to empty; the example envs
  ship the publicly known placeholder `SYNC_SECRET=CHANGE_ME_SHARED_SYNC_SECRET`
  (`deploy/.env.vps.example:40`, `deploy/.env.org.example:34`). The receiver
  (`license_authority.py:218-242`) only checks that the secret is **non-empty**, so a
  placeholder deployment authenticates heartbeats **and sync batches** with a secret
  published in the repository; an empty secret yields a fail-closed but silent 503-dead
  control channel in production.
- **Related findings:** ZEN-033 (new), touches the ZEN-007/heartbeat family only indirectly.
- **Files likely to change:** `backend/app/config.py` (settings validation),
  `backend/app/api/v1/endpoints/license_authority.py` (defence in depth),
  `deploy/.env.vps.example`, `deploy/.env.org.example` (comment warning),
  optionally `deploy/install.sh` (already generates a random secret — keep it).
- **Expected behaviour:** in production, an empty, placeholder, or too-short `SYNC_SECRET`
  fails fast at startup with a clear message (same pattern as `SECRET_KEY`); outside
  production the existing warn-and-accept behaviour stays for local stacks.
- **Acceptance criteria:** starting with `ENVIRONMENT=production` and the placeholder value
  aborts with an actionable error; a real random secret starts normally;
  `test_school_control_channel_e2e.py` remains green.
- **Tests required:** new settings-validation test (placeholder rejected in production,
  accepted in dev) + the existing control-channel e2e.
- **Dependencies:** none. **Security considerations:** this is an authentication-secret
  check — do not log the secret; do not weaken the existing HMAC verification.
- **Regression risks:** low; operators with a deliberately custom secret must not be broken
  (only reject empty/placeholder/`CHANGE_ME…`-prefixed/short values).
- **Verification:** `cd backend && python -m pytest tests/test_school_control_channel_e2e.py tests/<new test> -q`
  → exit 0; compose config still interpolates.

### TB-02 — Decide and implement the ZEN-020 public-lookup disposition — **Priority P1 (DECISION)**

- **Problem/evidence:** `nfc_v2.py:104-114` (60/min/IP rate limit at `:32`) returns
  `"This card belongs to {school} …"` for registered cards and a generic message otherwise
  (`nfc_v2_service.py:415-463`), contradicting the docstring's anti-enumeration claim.
- **DECISION needed from the human:** is school/contact disclosure to an unauthenticated
  finder **intended product behaviour** (lost-card return flow), or must responses be
  uniform?
- **Files likely to change:** `backend/app/services/nfc_v2_service.py`,
  `backend/app/api/v1/endpoints/nfc_v2.py`, tests under `backend/tests/`.
- **Expected behaviour (either branch):** if disclosure is intended → fix the docstrings to
  match reality and consider lowering the limit; if not → return one uniform message for
  found/not-found and keep the rate limit.
- **Acceptance criteria:** docstring and behaviour agree; a test asserts the chosen
  response contract (uniformity or controlled disclosure); rate limit still enforced.
- **Tests required:** unit test for `public_lookup_card` (registered vs unregistered UID,
  hashed lookup, no card-holder PII) + rate-limit dependency test.
- **Regression risks:** frontend `api.ts:410` consumes this route — keep the response shape
  (`{card_uid, message}`).
- **Verification:** `cd backend && python -m pytest tests/ -q` → 715+ passed.

### TB-03 — License Server: migrate `@app.on_event` to `lifespan` (ZEN-031) — **Priority P2**

- **Problem/evidence:** `license-server/app/main.py:90` uses the deprecated
  `@app.on_event("startup")`.
- **Files:** `license-server/app/main.py` (only).
- **Expected behaviour:** identical startup initialisation, implemented via a `lifespan`
  context manager passed to `FastAPI(...)`.
- **Acceptance criteria:** `cd license-server && python -m pytest tests/ -q` → 27 passed;
  no `on_event` remains; startup routine demonstrably runs (health/readiness test).
- **Tests required:** none new if the suite already covers startup behaviour; otherwise add
  one lifespan smoke test.
- **Regression risks:** low; do not move any other startup logic (DB init, key loading)
  out of scope.

### TB-04 — Replace deprecated `datetime.utcnow()` in tests (ZEN-032) — **Priority P2**

- **Problem/evidence:** `license-server/tests/test_license_lifecycle.py:93,116,128,137,167`;
  `control-center/backend/tests/test_public_school_heartbeat.py:56` (warning observed
  live under Python 3.14).
- **Files:** the two test files above (no production code).
- **Expected behaviour:** `datetime.now(timezone.utc)`; identical assertions.
- **Acceptance criteria:** both suites pass; running them emits no `utcnow`
  `DeprecationWarning`.
- **Regression risks:** near zero — keep naive/aware comparisons inside the tests
  consistent (the codebase has a history of naive/aware TypeErrors).

### TB-05 — Mobile staff token hygiene (ZEN-034) — **Priority P3**

- **Problem/evidence:** `mobile-app/src/services/staff.ts:123-143` classifies a rejected
  token as `"expired"` but never deletes it from SecureStore; only logout clears it (`:94`).
- **Files:** `mobile-app/src/services/staff.ts`, the staff screens that consume
  `verifyStaffToken()`, plus their tests.
- **Expected behaviour:** a rejected verify clears the stored staff token so the app cannot
  keep presenting a dead session; optional: persist `exp` and treat locally expired tokens
  as signed out.
- **Acceptance criteria:** unit test — `"rejected"` ⇒ `zenova.staffToken` key removed;
  existing staff login/logout/fleet tests still green (`cd mobile-app && npm test`).
- **Regression risks:** low; do not change the login flow or the token key name.

### TB-06 — Monitor ZEN-030 (no code) — **Priority P3 (verification only)**

- **Problem/evidence:** three CC integration tests errored in one session run but passed
  this session (full suite 97 passed; isolated 3 passed). Mechanism and re-open criteria are
  documented in `27_BUG_REGISTER_ADDENDUM.md` §4 (ZEN-030).
- **Action:** before/after any CC test-infra change, run
  `cd control-center/backend && python -m pytest tests/ -q` **3× consecutively** and record
  exit codes. If any run errors, re-open ZEN-030 with the traceback.
- **Acceptance:** three consecutive exit-0 runs recorded in the task report.

---

## 3. Ordering and dependencies

```
Stage A:  T-01 (baseline) → T-02/T-03 (guards) → T-04…T-08 (Phase 1) → rest of 10_IMPLEMENTATION_PLAN.md
Stage B:  TB-01 (independent, do early — security)
          TB-02 (independent — needs human DECISION first)
          TB-03, TB-04 (independent, cheap hygiene; can follow any Phase 1 task)
          TB-05 (independent, mobile only)
          TB-06 (continuous, verification)
```

No Stage B task depends on another. **TB-01 should precede any production deployment of
the org/school stacks**, because it governs heartbeat and sync authentication.

## 4. Explicit prohibitions

- Do **not** execute this plan wholesale, rewrite modules, upgrade dependencies (except the
  one named by Stage A's T-13), or "clean up" files not named by a task.
- Do **not** renumber or edit any `ZEN-` ID; new findings start at **ZEN-036**.
- Do **not** run migrations against any database you have not been explicitly authorised to
  touch; do not test against production or real school records.
- Do **not** claim any fix works without a recorded command, exit code and output.