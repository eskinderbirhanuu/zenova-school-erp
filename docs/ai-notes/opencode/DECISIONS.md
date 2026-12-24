# DECISIONS.md — opencode lane

- 2026-12-25: Order of work = A (state files + PROJECT_MAP + LICENSE_FLOW, commit, verify.sh baseline on W) THEN B (server identity discovery + read-only A1 checks). Reason: user instruction; docs-first is cheap and context-safe.
- 2026-12-25: Worktree already existed at `..\zenova-opencode` (branch `opencode/cc-license-hardening`, base `66a754b`). Reused it instead of recreating. One untracked leftover file `control-center/backend/app/services/license_status.py` left untouched (probably another tool's or earlier opencode work — NOT committed by me).
- 2026-12-25: IPs are not identities. Machines are identified ONLY by `hostname; whoami; cat /etc/zenova-role` + containers (`docker ps`). Confirmed addresses go into git-ignored `.ssh-config.local` (aliases zenova-u / zenova-s), never into tracked files.
- 2026-12-25: LAN SSH discovery: port 22 only, W's own /24 subnet only, users `john` and `p` tried once each. Any host not matching U/S identity = listed as unknown, not touched.
- 2026-12-25: `license-server/` vs `control-center/` overlap: both exist; LICENSE_FLOW.md documents what actually runs in Round 2/3 deploy (per docs/deploy compose), noted if docs disagree with code.
- 2026-12-25: Skills: max 3, from source repos only, pinned commit, digest ≤15 lines each in `skills-digest/`. If a skill cannot be reviewed fully it is rejected, not installed.
- 2026-12-25: verify.sh baseline recorded BEFORE any change of mine; pre-existing failures are logged as baseline, not fixed silently.
