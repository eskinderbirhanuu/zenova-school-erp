# Review log (append only)

- 2026-12-27 setup: fetched all refs; ff'd working branch to `origin/integration/2026-12-26` = `b88db0c`.
  Recorded A=`b2dbcfa`, B=`7ccbcd4`, UI=`b1987dc`, main=`3fb6063`.
- R1: `git merge-tree --write-tree A B` → 283 conflicted paths. Integration tip contains all of A
  (`int..A` empty) but is **2 commits behind B** (`int..B` = 8bc1689, 7ccbcd4) — a test commit and a
  doc commit added to B after the integration merge.
- R1: per-file blob comparison over the 115 files both lines touched: 25 still identical to A,
  5 identical to B, 85 genuinely merged. Inspected every security/licence-critical one.
- R1: conflict-marker grep over the tree: none.
- R1: docker-compose.yml + control-center/docker-compose.yml carry a **duplicate `ENVIRONMENT` key**
  (both sides' default added), last-wins flips the A-15 strict default to `development` → fixed.
- R1: finance dashboard page + `role-layout.tsx` + `runtime-config.ts` kept A's version where B had
  behaviour (F-03/F-04/F-05). Only F-03 (ws URL) and the token module were clearly broken → fixed.
- R2: A-12 verified by reading signer + receiver; 165 security tests pass; gates A=12/B=17/int=19.
- R3: no private key in tree; one committed login password in TWO_MACHINE_TEST_REPORT.md:73 → rotate.
- R4: alembic 1 head (b7c9d1e5a2f4), 54 revisions, 0 orphans, merge migration fe06878765f8,
  payments idempotency cf5da0e968b4 + c7f2a9e4b1d6 in chain. Fresh upgrade BLOCKED (needs Postgres).
- R5: backend 1384 passed / 5 failed (all env); frontend 295 passed, tsc clean, eslint 13 errors
  (pre-existing); mobile 438 passed after the tokens fix; no test file deleted; 7b4a7d7 rewrote
  assertions — FinanceDashboard one is a weakened test (F-05), the other two are legitimate.
- R6: 8/8 probe checks pass with real User/Role objects. An earlier "parent can read the roster"
  alarm was a MagicMock artefact (`is_view_only` truthy) — disproved, not reported.
- R7: UI branch is 80 commits behind (merge-base ca55676) → F-09; CC fonts were CDN-loaded → fixed;
  headed Playwright tour BLOCKED (no display/docker/db), screens/ left empty on purpose.
- R8: systemd units OK except the unsubstituted template; BUILD_ID → heartbeat version field wired;
  backup path blocked by missing BACKUP_ENCRYPTION_KEY on a fresh install (F-08).
- Deliverables written: FINDINGS.md (16 items), REVIEW_REPORT.md, MUST_DO_BY_OWNER.md.
