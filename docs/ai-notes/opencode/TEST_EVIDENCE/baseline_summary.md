# verify.sh baseline — 2026-12-25 (before any change by opencode lane)

Branch: opencode/cc-license-hardening, base 66a754b, worktree C:\Users\john\Pictures\zenova-opencode

## verify.sh (selected license suites)
| check | result |
|---|---|
| branch | opencode/cc-license-hardening (base 66a754b) |
| alembic | PASS — 1 head (c7f2a9e4b1d6) |
| lint (changed .py only) | PASS (repo-wide ruff baseline = 447 errors in backend/app, pre-existing) |
| secrets | PASS — no private-key material / tracked .env in worktree; no *.pem*.key*.p12*.jks files |
| lic-tests (10 backend license/heartbeat files) | PASS — 184 passed |
| lic-server | PASS — 38 passed |
| cc-tests (7 CC license/security files) | PASS — 57 passed |
| cc-audit (test_audit_and_lifecycle.py standalone) | PASS — 10 passed |

## Full-suite baseline BEFORE my changes (pre-existing failures, NOT fixed by me)
- backend tests: **975 passed, 5 failed, 5 skipped** (384s) → baseline_pytest_full.txt
  - FAILED tests/test_mobile_logout_e2e.py::test_mobile_logout_revokes_bearer_access_token
  - FAILED tests/test_mobile_logout_e2e.py::test_mobile_logout_revokes_refresh_token_sent_in_json_body
  - FAILED tests/test_school_control_channel_e2e.py::TestSchoolControlChannelEndToEnd::test_registration_to_heartbeat_to_suspension_to_mobile_lock
  - FAILED tests/test_school_control_channel_e2e.py::TestSchoolControlChannelEndToEnd::test_public_heartbeat_persists_the_schools_presence
  - FAILED tests/test_student_response_null_status.py::test_student_search_result_coalesces_null_status
- license-server tests: **38 passed** → baseline_pytest_license_server.txt
- control-center/backend tests: **114 passed, 2 failed** (108s) → baseline_pytest_cc.txt
  - FAILED tests/test_admin_bootstrap_mfa.py::TestFirstLoginFlow::test_full_flow_bootstrap_to_dashboard
  - FAILED tests/test_public_school_heartbeat.py::TestPublicSchoolHeartbeat::test_known_school_is_recorded

## Known test-isolation quirk
- control-center tests/test_audit_and_lifecycle.py passes alone (10 passed) and in the full CC run, but
  fails when run after the 7 CC license/security files in one pytest command. Pre-existing; verify.sh runs
  it standalone as `cc-audit`.
