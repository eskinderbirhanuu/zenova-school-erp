# DECISIONS — capy, 2026-12-30

1. **Base = `capy/portals-i18n-2026-12-27` (3e3b131).** Every `capy/*` branch was
   already an ancestor, so no cherry-picks were needed; the 2 failing
   `test_auth_patterns.py` tests and their Windows codec cause were recorded
   rather than silently "fixed" (changing a test to make it pass is not allowed
   by the repo rules and the defect is platform-only).
2. **Merge the licence line on a scratch branch**, as the prompt required
   (`integration/capy-licence-2026-12-30`), never pushing to the other tool's
   branch. Conflict policy: keep both sides' intent — the licence line's real
   team tables/endpoints win in their area; capy's i18n keys win in the copy
   tables; both key sets were kept.
3. **Tigrinya strings were written for the new licence actions** (reveal/handover/
   reissue) because `pick()` returns the whole language object and the licence
   branch had no `ti` block.
4. **No Cloudflare change.** The audit is read-only; the "sign statements on U"
   fix is a TODO behind a flag, not a silent edit.
5. **Multi-node proof is a protocol simulation, not a container stack.** Docker
   Desktop is stopped on this workstation and the 5-node compose build is out of
   this session's budget; the doc says so plainly instead of implying a full-stack
   run happened.
6. **Screenshots not re-taken**: no running school stack exists on this machine
   (the WSL distro used on 2026-12-29 was removed by the owner).
