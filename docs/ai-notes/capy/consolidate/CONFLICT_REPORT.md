# CONFLICT_REPORT — will the merge into `main` conflict?

**Answer: NO.** Merging the chosen Capy tip (`mobile-v2/capy-2027-01-01` @ 406c401) into
`main` is a **fast-forward**: `main` (`3fb6063`) is an ancestor of the tip, `main` has 0
commits that the tip lacks (`git rev-list --left-right --count origin/main...origin/mobile-v2/capy-2027-01-01`
= `0  596`). A fast-forward cannot conflict.

Proof chain:

1. `git merge-base origin/main <every branch>` = `3fb6063e` for **all 116** remote branches →
   `main` never moved since every line forked; the only possible conflicts are *between*
   parallel lines.
2. `git rev-list origin/mobile-v2/capy-2027-01-01` contains the tip commit of **109/116**
   branches → every Capy line is already inside the base tip. Nothing Capy did is missing.
3. The remaining 7 lines were dry-run merged into the candidate in a scratch worktree
   (`git merge --no-commit --no-ff`, list conflicts, `git merge --abort`). Log:
   `EVIDENCE/dryrun-other-lines.txt`.

| line | owner | dry-run result | decision |
|---|---|---|---|
| `cc-teams/freebuff-2027-01-01` | Freebuff | **clean** (39 files, 0 conflicts) | merged into the candidate |
| `arena/3cbc5e22-zenova-school-erp` | Arena | conflicts in 23 files (behavior, chat, portals, views, timetable, i18n) | left out |
| `arena/1c540f59-zenova-school-erp` | Arena | conflicts in 5 files (installer, compose, `install.sh`, install doc) | left out |
| `arena/27e7c7b8-zenova-school-erp` | Arena | conflicts in 3 files (runtime-config, mobile tokens, library returns) | left out |
| `review/particle1-2026-12-27` | particle1 | conflicts in 3 files (CC frontend Dockerfile, runtime-config test, mobile tokens) | left out |
| `feature/round3-real-school` | Freebuff/owner | conflicts in 3 Freebuff notes | left out |
| `feature/ui-integration-2026-12-26` | owner | conflicts in 1 Freebuff note | left out |

Nothing was dropped from Capy's work. The left-out lines are other tools' independent
work; details, conflicting files and who should resolve them are in `NOT_MERGED.md`.

## Alembic safety

* `backend/alembic`: **1 head** (`c8d0e2f6b3a5`) on the candidate (evidence
  `EVIDENCE/alembic-heads.txt`). No two lines added competing heads in the merged set.
* Control Center backend has no Alembic chain (SQLAlchemy `create_all` + idempotent ALTERs).
* No old migration was edited. No merge migration was needed.

## i18n JSON / lockfiles

No side-by-side conflicts occurred, because the base tip already contains every i18n slice
(96 `capy/i18n-*` branches are ancestors). `package-lock.json` files are unchanged by the
two extra commits (secret scrub + cc-teams merge); `cc-teams` touched no lockfile.

## History/rewrite safety

Run log: only ordinary pushes (`git push origin <new branch>`, `git push origin
integration/main-candidate-2027-01-01:main`, `git push origin <tag>`, `git push origin --delete`
for fully-contained Capy branches). No `--force`, no `--force-with-lease`, no amend of a
pushed commit.
