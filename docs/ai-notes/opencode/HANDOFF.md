# HANDOFF.md — opencode/cc-license-hardening

## Base
- Worktree: C:\Users\john\Pictures\zenova-opencode
- Branch: opencode/cc-license-hardening
- Base commit: 66a754b (Round 3 fix 3: refund request 500 for office-recorded payments)
- Untracked leftover NOT mine, untouched: control-center/backend/app/services/license_status.py

## Done
- Phase 0: state files (RULES/STATE/DECISIONS/HANDOFF/CHANGELOG/SKILLS_LOG), PROJECT_MAP.md, LICENSE_FLOW.md, 3 reviewed skills (trailofbits/skills @ c8b88217) + digests, scripts/opencode/verify.sh + baseline (GREEN 8/0; full baseline pre-existing failures recorded in TEST_EVIDENCE/baseline_summary.md).
- U identity confirmed via `ssh -F .ssh-config.local zenova-u` (john@john; containers zenova-u-cc-backend, zenova-u-license, zenova-u-cc-frontend, zenova-u-caddy, zenova-u-cc-db, zenova-u-dnsmasq). Alias + pinned host key in git-ignored `.ssh-config.local` / `.ssh-known_hosts.local`; `~/.ssh/known_hosts` untouched.
- A1 read-only checks on real CC (U): 14/14 PASS; evidence in docs/ai-notes/opencode/TEST_EVIDENCE/a1/. Findings F-A1-1..5 in A1_REPORT.md.

## In progress
- A2 real license lifecycle on U with throwaway `OC-TEST-...` school — needs authenticated CC admin access (find if documented test login exists; else BLOCKED with exact ask for user).

## Next 5 steps
1. Check docs for a documented CC test login / bootstrap path; otherwise BLOCKED (need admin email+password or bootstrap) and continue A3.
2. A2 on U (throwaway school OC-TEST-<date>-1) when login available: create school, issue license (QR yes, NFC no), masked key check, edit/extend, feature toggle, suspend/resume/revoke, audit entries, PATCH propagation; clean up via API.
3. A3: commit pytest license crypto suite with throwaway key pair (tamper list per prompt), fix real bugs minimally.
4. A4 binding tests (one key = one school = one fingerprint; concurrent activation; replay; brute-force rate limit/audit) on own stack.
5. A5 heartbeat tests (duplicate/out-of-order/partial/slow/timeouts/DNS/TLS, offline grace, failover, verify response contains school name+school code).

## Traps
- IPs are not identities. Re-check identity at every SSH session (`hostname; whoami; docker ps`). W's LAN is 192.168.1.0/24; U is at 192.168.1.2 via alias only (never hardcode IPs in tracked files).
- W DNS does not resolve CC names; use curl `--resolve` with hostname + `--cacert deploy/certs/zenova-local-root.crt --ssl-no-revoke` (Schannel cannot check revocation of local CA).
- CC `/login` is 404; login screen is rendered client-side at `/` (title "ZENOVA Directorate").
- CC login rate limit 5/300s per IP; do not burn attempts.
- Never read `.env*`, private keys, or `~/.ssh` key files. `.ssh-config.local` is git-ignored.
- verify.sh full-suite baseline pre-existing failures: backend 5 failed/975 passed, CC 2 failed/114 passed; license-server 38 passed. `test_audit_and_lifecycle.py` fails only when run after other CC license tests (run standalone as `cc-audit` in verify.sh).
- graphify hook dirties graphify-out/* after commit — never stage it.
