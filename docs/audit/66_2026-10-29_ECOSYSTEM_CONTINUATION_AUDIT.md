# ZENOVA Ecosystem Audit — Continuation

**Date:** 2026-10-29  
**Status:** Source-level continuation; not an end-to-end audit closeout  
**Repository:** `eskinderbirhanuu/zenova-school-erp`  
**Branch at review:** `feature/mobile-design-audit-cleanup`  
**HEAD at review:** `ee44f8e597f26f8f0d3a321d0de868edc883720d`

This report supplements the existing audit series. It does not replace or edit any
earlier report. New findings continue the canonical sequence at **ZEN-036**.

## Executive summary

This continuation reviewed the current heartbeat HMAC receiver and sender contract,
Control Center production credential validation, browser token storage, relevant
deployment headers, and existing audit records for overlap.

Three additional source-level findings are recorded in
[67_2026-10-29_FINDINGS_ADDENDUM.md](./67_2026-10-29_FINDINGS_ADDENDUM.md):

| ID | Severity | Summary |
|---|---|---|
| ZEN-036 | LOW | Production startup requires a plaintext Control Center password even when the documented bcrypt-hash mode is configured. |
| ZEN-037 | MEDIUM | The deprecated heartbeat signature authenticates only `school_code`, leaving the rest of the heartbeat mutable and replayable. |
| ZEN-038 | LOW | The current heartbeat timestamp check does not reject timestamps arbitrarily far in the future. |

These are static-code findings. No exploit, test run, build, deployed service, or
browser session was used to verify runtime impact.

## Review record and preservation

- The working tree was already heavily modified before this continuation: **219
  `git status --short` entries** were present.
- No application, test, configuration, migration, or existing audit file was changed
  by this audit.
- Three new Markdown reports were created under `docs/audit/`; no existing audit
  report was overwritten.
- In particular, current uncommitted changes in `backend/app/api/v1/endpoints/
  license_authority.py`, its tests, and `control-center/backend/app/config.py`
  were treated as pre-existing user work and preserved.
- The Control Center config change in the working tree adds a production check for
  the upstream License Server password. Its presence is noted as a **working-tree
  mitigation** for historical ZEN-005, not as a committed or test-verified fix.
- The in-tree production rejection of missing or placeholder `SYNC_SECRET` is
  likewise treated as a current working-tree mitigation for ZEN-033. It is not
  duplicated as a new finding.

## Evidence reviewed

| Area | Evidence inspected | Result / boundary |
|---|---|---|
| Heartbeat authentication | `backend/app/api/v1/endpoints/license_authority.py`; `backend/app/services/license_authority_client.py`; `backend/tests/test_license_authority.py` | Verified current and deprecated HMAC paths, freshness predicate, request persistence, sender signing, and existing tests. No request was sent to a running service. |
| Control Center login | `control-center/backend/app/config.py`; `control-center/backend/app/api/v1/endpoints/auth.py`; `control-center/backend/tests/test_login_security.py` | Verified documented hash mode, production validation, login selection, token expiry, and current tests. Did not run the suite or construct a production process. |
| Control Center browser token | `control-center/frontend/src/app/hooks/useAuth.ts` | Verified bearer-token storage and removal in `localStorage`. No XSS sink or exploit was established. |
| Mobile staff token lifecycle | `mobile-app/App.tsx`; `mobile-app/src/services/staff.ts`; `mobile-app/src/screens/StaffDashboardScreen.tsx`; `mobile-app/src/services/staff.test.ts` | Revalidated historical ZEN-034 against current call sites: rejected verification at boot and 401/403 from dashboard requests both clear the stored token. No mobile tests were run. |
| Deployment headers | `deploy/nginx.cc.conf`; `deploy/nginx.conf`; `deploy/nginx-org.conf` | CC nginx configuration has common transport/type/frame headers but no CSP directive in that file. School/org nginx configuration does set a CSP. No deployed headers were queried. |
| Existing audit overlap | `docs/audit/05_DATABASE_AND_TENANT_ISOLATION.md`; `docs/audit/08_LICENSE_CONTROL_CENTER_OFFLINE.md`; `docs/audit/27_BUG_REGISTER_ADDENDUM.md`; `docs/audit/29_AUDIT_INDEX_MASTER.md` | Avoided duplicating the student-reference finding D-4 and existing ZEN-005/ZEN-033 records. |
| Sync behavior | `backend/app/services/sync_service.py`; `docs/APU_SYNC_ARCHITECTURE.md` | The receiver’s reference-only behavior is documented as such; it is not reported as a defect without a supported replication requirement. |

## Current-scope conclusions

### Heartbeat and remote control

The sender signs the timestamp, server identity, and canonical JSON body. The receiver
also checks that the header server ID matches the body server ID and verifies the HMAC.
Two limitations remain in the receiver implementation: the legacy fallback validates
only the school code, and the current timestamp predicate does not bound future
timestamps. The server derives returned control directives from its own license and
school records; this review did **not** establish that either issue permits arbitrary
license-state changes.

The receiver’s production behavior for a missing or placeholder shared secret has
been hardened in the pre-existing working-tree changes. This continuation does not
claim that the change has been merged or that the production startup path has been
executed.

### Mobile staff-session revalidation

The residual cleanup claim in historical ZEN-034 is no longer accurate for the
current app flow. On cold start, a rejected `verifyStaffToken()` result calls
`staffLogout()` before routing to school selection. While the staff dashboard is
open, either fleet endpoint returning 401/403 also calls `staffLogout()` before
sign-in recovery. An unreachable Control Center is intentionally treated as an
offline condition and does not erase the token. This confirms source call-site
cleanup, not a test-run or runtime result; ZEN-034 should not be re-reported as an
active unhandled-rejection issue on this evidence.

### Control Center credentials and session

The Control Center explicitly documents `SUPER_ADMIN_PASSWORD_HASH` as a production
alternative to plaintext. However, its production startup check still requires
`SUPER_ADMIN_PASSWORD` to be at least 12 characters regardless of whether a hash is
set. A hash-only environment using the default/empty plaintext field therefore fails
the stated contract at startup. Existing login tests cover hash-based login, but do
not cover production settings initialization in hash-only mode.

The browser stores the bearer token in `localStorage`; backend access tokens have a
60-minute default lifetime. This increases the impact of a same-origin script
injection if one exists. No injection path was established in this review, so this is
recorded as a hardening observation, not a confirmed exploitable vulnerability.
`deploy/nginx.cc.conf` does not set a Content-Security-Policy header. This is also a
defense-in-depth observation, not proof of an XSS issue.

### Existing findings and exclusions

- Student `grade_id`, `section_id`, and `academic_year_id` validation remains the
  already-recorded D-4 issue in
  [05_DATABASE_AND_TENANT_ISOLATION.md](./05_DATABASE_AND_TENANT_ISOLATION.md).
  It is not assigned another ID here.
- Historical ZEN-005 concerns the default upstream License Server credential. A
  production check for this credential is present in the **uncommitted** change to
  `control-center/backend/app/config.py`; it has not been validated in production
  mode and should not be called resolved until that change is tested and merged.
- ZEN-033’s missing/placeholder `SYNC_SECRET` mitigation is present in the current
  working tree. This report does not re-open the same claim.
- `/sync/receive` persisting an inbound reference record rather than applying a
  domain update is not classified as a defect: the sync architecture document calls
  server-to-server sync reference-only.

## Coverage limits and unfinished scope

This is not a fresh line-by-line audit of the repository. Earlier reports contain the
broader architecture, forms, frontend, API, tenant-isolation, license, mobile, and
test reviews; they remain dated evidence and should not be mistaken for current
runtime verification. The following work was **not** performed in this continuation:

- No full re-review of frontend forms, all UI routes, mobile authentication/staff
  mode, or all tenant-scoped endpoints.
- No deployment or infrastructure validation, live HTTP checks, database inspection,
  browser walkthrough, performance measurement, or end-to-end workflow.
- No test, build, type-check, or linter was run.
- No claim is made that the worktree is clean or that uncommitted mitigations are
  present in a deployed build.

Recommended implementation and verification sequencing is in
[68_2026-10-29_IMPLEMENTATION_HANDOFF.md](./68_2026-10-29_IMPLEMENTATION_HANDOFF.md).
