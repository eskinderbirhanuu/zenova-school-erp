# ZENOVA Audit Implementation Handoff — 2026-10-29

**Purpose:** Prioritized follow-up for the findings in
[67_2026-10-29_FINDINGS_ADDENDUM.md](./67_2026-10-29_FINDINGS_ADDENDUM.md).  
**Change status:** Recommendations only; no source changes were made by the audit.

## Recommended sequence

### 1. Retire or constrain legacy heartbeat signatures — ZEN-037

1. Establish which deployed school versions still send `HMAC(school_code)` using
   deployment inventory and heartbeat logs; do not infer fleet compatibility from
   source alone.
2. Set and communicate a specific deprecation date. Track legacy-use counts without
   logging signatures or secrets.
3. If an immediate removal would break supported installations, add an explicit
   compatibility switch and expiry policy, and restrict the legacy payload to
   fields that can safely be trusted.
4. Remove the fallback after the migration window and retain a regression test that
   rejects legacy signatures.

**Acceptance:** Current clients continue to authenticate with the timestamped
body-bound format; legacy signatures cannot create or modify heartbeat records after
the announced cutoff.

### 2. Make timestamp bounds explicit — ZEN-038

Replace the compound timestamp predicate with separately named future and past
bounds. Preserve the documented five-minute sender clock tolerance and ten-minute
past replay policy only if those values are confirmed as intended.

**Acceptance tests:** Current timestamp accepted; past and future timestamps at the
allowed boundary accepted; timestamps just beyond either bound rejected; rejected
requests do not persist a heartbeat. Include naive timestamp behavior if the schema
continues accepting timezone-naive values.

### 3. Align production credential validation with hash mode — ZEN-036

Make plaintext-password length validation conditional on the hash being absent.
Test settings initialization in an isolated subprocess, since configuration
validation runs during import and may terminate the process.

**Acceptance tests:** Production with a valid bcrypt hash and no meaningful
plaintext password starts; production with plaintext only enforces the minimum;
malformed hash behavior remains fail-closed at login.

### 4. Review Control Center token hardening (non-finding)

Evaluate whether the Control Center can move its bearer token from `localStorage` to
an `HttpOnly`, `Secure`, `SameSite` cookie without breaking its API/deployment
contract. Add a CSP compatible with the shipped Next.js app and validate it in a
real browser before rollout. This is defense in depth; do not describe it as an
XSS fix unless an injection path is separately demonstrated.

## Existing-worktree and merge precautions

- The audit workspace was dirty at review time. Do not reset, stage, or reformat
  unrelated files.
- The current uncommitted `SYNC_SECRET` production hardening relates to ZEN-033;
  validate that existing change rather than replacing it with a second
  implementation.
- The current uncommitted Control Center config change adds validation for the
  upstream License Server password and is intended to address ZEN-005. Test it
  independently in production settings mode before treating ZEN-005 as resolved.
- Do not duplicate student-reference D-4 or reclassify reference-only server sync
  without a clarified replication requirement.

## Verification commands to run in an implementation task

Run focused tests in the relevant environments after implementation:

```text
backend:       python -m pytest tests/test_license_authority.py -q
control-center: python -m pytest tests/test_login_security.py -q
```

Add dedicated tests for the timestamp boundaries and production `Settings`
initialization before relying on those existing test files as coverage. Run the
broader relevant suites after the focused tests pass. No command above was run as
part of this read-only audit continuation.

## Remaining audit scope

This handoff is not a complete closeout of the original ecosystem review. Current
re-validation remains to be done for frontend forms and UI workflows, mobile auth
and staff mode, deployment/runtime headers, broader tenant enforcement, licensing
and sync behavior, and current test coverage. Earlier reports cover these areas as
historical/static reviews; their test totals and deployment claims are not current
verification.
