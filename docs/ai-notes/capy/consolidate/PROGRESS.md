# PROGRESS — consolidate into main (run started 2027-01-01)

| phase | state | evidence |
|---|---|---|
| 0 read the project, write UNDERSTANDING.md | done | `UNDERSTANDING.md` |
| 1 inventory GitHub + this PC | done | `INVENTORY.md`, `EVIDENCE/github-remote-branches.txt`, `EVIDENCE/local-inventory.json` |
| 1 rescue uncommitted work | done — 8 dirty worktrees committed to `capy/rescue-*` and pushed; 7 local-only branches pushed as `capy/rescue-*` | `INVENTORY.md` §2, `DECISIONS.md` §5 |
| 2 merge graph | done — base tip `mobile-v2/capy-2027-01-01` @ 406c401 contains 109/116 remote branches | `MERGE_GRAPH.md` |
| 3 dry-run conflicts | done — `cc-teams/freebuff-2027-01-01` clean → merged; 6 other lines conflict → left out | `CONFLICT_REPORT.md`, `NOT_MERGED.md`, `EVIDENCE/dryrun-other-lines.txt` |
| 4 candidate branch | done — `integration/main-candidate-2027-01-01` = 406c401 + secret scrub + cc-teams merge + docs | — |
| 5 secret scrub | done at tip; rotate list written | `SECRETS_TO_ROTATE.md` |
| 6 tests | see `KNOWN_FAILURES.md` and `MAIN_MERGE_REPORT.md` for counts | `EVIDENCE/test-*.txt` |
| 7 merge to main | DONE — main fast-forwarded 3fb6063 → 74f9c85 on 2027-01-01; tags pre-main-merge-2027-01-01 + main-2027-01-01-consolidated pushed | MAIN_MERGE_REPORT.md |
| 8/9 branch delete lists + deletions | DONE — 100 archive tags pushed, 100 Capy branches deleted, 33 heads remain | BRANCH_DELETE_LIST.md, DELETED.md |
| 10 docs | this folder + `BRANCHING.md` + index updates | — |
| 13 final gate | passed (see MAIN_MERGE_REPORT.md gate table) | EVIDENCE/ |
