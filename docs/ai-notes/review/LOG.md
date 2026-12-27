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
