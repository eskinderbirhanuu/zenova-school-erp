# STATE.md — opencode lane

Step: Phase 0 complete; Step B started. U identified & reachable via `ssh -F .ssh-config.local zenova-u` (john@john, zenova-u-* CC+license containers). Next = A1 read-only CC checks.
Last command: identity check `hostname; whoami; docker ps` on U → john / john / zenova-u-*.
Next 3 actions:
1. A1 read-only checks on real CC (U): login page by name https://www.control.zenova.test, HTTPS lock, /health, headers (CSP/cookies/HSTS), version info, unauthenticated endpoint probe (only public/health allowed).
2. Record A1 evidence in TEST_EVIDENCE/ (secret-free), update STATE/CHANGELOG/DECISIONS, commit.
3. Then A2 real license lifecycle with throwaway OC-TEST-... school on U (create → issue → check masked key → edit/extend → feature toggle → suspend → resume → revoke → audit → cleanup).
BLOCKED: none. S is OFF (prompt says do not use until user says it is back).
Notes: graphify hook dirtied graphify-out/* after commit — not mine, not staged. Untracked control-center/backend/app/services/license_status.py leftover — not mine, untouched. `.ssh-config.local` / `.ssh-known_hosts.local` git-ignored; `~/.ssh/known_hosts` not modified.
