# HANDOFF.md — opencode/cc-license-hardening

## Base
- Worktree: C:\Users\john\Pictures\zenova-opencode
- Branch: opencode/cc-license-hardening
- Base commit: 66a754b (Round 3 fix 3: refund request 500 for office-recorded payments)
- Untracked leftover NOT mine, untouched: control-center/backend/app/services/license_status.py

## Done
- Phase 0 partial: RULES.md, STATE.md, DECISIONS.md, CHANGELOG.md (this folder), PROJECT_MAP.md, LICENSE_FLOW.md written.
- License code read with targeted greps + line ranges (license-server, backend/app/licensing, backend/app/services/license_crypto.py, control-center endpoints licenses.py / partners.py / monitoring.py / auth.py / customers.py).

## In progress
- verify.sh baseline (lint, unit tests, alembic heads, secret scan, license suite) — next step.

## Next 5 steps
1. Write scripts/opencode/verify.sh; run once on W; record baseline failures in CHANGELOG + TEST_EVIDENCE/.
2. Commit phase 0 docs + script.
3. SSH identity discovery (A0): safe LAN scan port 22 on W's /24, users john/p once each, identify by hostname/whoami/zenova-role; record reachable identity in .ssh-config.local (git-ignored).
4. A1 read-only checks on confirmed CC (health, headers, unauthenticated endpoint probe).
5. A2 real license lifecycle on confirmed CC with throwaway OC-TEST-... records; clean up afterwards.

## Traps
- W = 192.168.1.3 today; 10.152.48.6 unreachable; 192.168.1.6 reachable. IPs are NOT identities — always re-verify.
- backend/app/licensing/private_key.py must never be READ for value — existence/permissions only.
- One alembic head before and after any migration I add; do not run migrations on anything but my own zenova-oc stack.
- Do not read whole license_crypto.py (45 KB) — always line ranges.
