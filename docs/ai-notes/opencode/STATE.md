# STATE.md — opencode lane

Step: Phase 0 done on W-side: state files, PROJECT_MAP, LICENSE_FLOW, 3 skills reviewed+digested, verify.sh baseline GREEN (selected suites) / full baseline recorded (backend 975p 5f 5s; lic-server 38p; CC 114p 2f — all pre-existing).
Last command: verify.sh → PASS 8 FAIL 0.
Next 3 actions:
1. SSH identity discovery: port-22 scan of W's /24 + old IPs; identify U (john@john + CC containers, /etc/zenova-role) vs S (p@pp + school ERP) by identity output only; write git-ignored .ssh-config.local; record reachable/blocked in STATE.
2. A1 read-only checks on confirmed CC (login page, /health, headers, unauthenticated endpoint probe).
3. A2 real license lifecycle on U with throwaway OC-TEST-... records + cleanup.
BLOCKED: none yet (SSH identity not checked yet).
Notes: graphify hook dirtied graphify-out/* after commit — not mine, not staged. Untracked control-center/.../license_status.py leftover — not mine, left untouched.
