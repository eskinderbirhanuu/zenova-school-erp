# STATE.md — opencode lane

Step: Phase 0 complete; A1 complete (read-only checks on U, 14/14 PASS) with findings F-A1-1..5. Next = A2 real license lifecycle on U with throwaway `OC-TEST-...` school.
Last command: A1 probes from W against U via curl --resolve + local root CA → all checks green; evidence in TEST_EVIDENCE/a1/.
Next 3 actions:
1. Find/confirm CC admin login path for A2 (auth.py login + first-login MFA bootstrap). If credentials must come from user: mark BLOCKED with exact command/request, then proceed to A3 crypto pytest on own stack.
2. A2: create throwaway school/customer `OC-TEST-...`, issue license (QR yes, NFC no), check masked key, edit/extend, feature toggle, suspend/resume/revoke, audit log entries, PATCH propagation; cleanup via app API.
3. A3: commit pytest license crypto suite (tampered payload/signature, wrong key, swapped public key, truncated/oversized/malformed/unicode/null-byte, replay, cross-school, expired, not-yet-valid, far-future, clock rollback, algorithm confusion) with throwaway key pair.
BLOCKED (potential): CC admin credentials for A2 unless a documented test login exists in repo docs.
Notes: U = confirmed via `ssh -F .ssh-config.local zenova-u` (john@john, zenova-u-* containers). S is OFF (not probed). `.ssh-config.local`/`.ssh-known_hosts.local` git-ignored. W DNS does not resolve CC names — use `--resolve`/curl with `--cacert deploy/certs/zenova-local-root.crt --ssl-no-revoke`. Findings: F-A1-1 missing CSP, F-A1-2 X-Powered-By, F-A1-3 cert SAN old IP, F-A1-4 Server: Caddy on :80, F-A1-5 W DNS.
Untouched: graphify-out dirty files, control-center/backend/app/services/license_status.py (untracked leftover).
