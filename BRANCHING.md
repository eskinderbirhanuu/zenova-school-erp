# BRANCHING — how ZENOVA branches work from 2027-01-01

The repository grew to **117 remote branches** because every AI tool and every small task
created its own long-lived branch off an old `main` (which had not moved since 2026-08-24).
This file is the rule that stops that from happening again.

1. **`main` is the release line.** After the 2027-01-01 consolidation it holds every Capy
   line, the integrated Freebuff / particle1 work and the CC team pages. Nothing else is
   "the latest".
2. **Every tool works on its own short branch:** `<tool>/<topic>-<YYYY-MM-DD>`
   (`capy/…`, `freebuff/…`, `cc-teams/…`, `arena/…`, `opencode/…`). Never commit directly to
   `main`.
3. **Merge to `main` only through an `integration/*` branch** (e.g.
   `integration/capy-licence-2026-12-30`) with tests green:
   `alembic heads` = 1, school backend pytest, CC backend pytest, frontend tsc/test/build,
   mobile tsc/test/audit-design.
4. **Rebase or merge `main` in often.** A branch that sits 500 commits behind is not
   mergeable any more.
5. **Archive tags instead of long-lived branches:** `archive/<branch-name>` points at the
   tip of a branch before it is deleted. Every deleted Capy branch has one.
6. **Never force-push** any shared branch, `main` included. Never rewrite pushed history.
7. **Other tools' branches are theirs to delete.** A tool only deletes branches whose name
   carries its own prefix.
8. **Secrets never go in the tree**, not even in `docs/ai-notes/`. Use `<redacted>` and name
   the variable instead. `.gitignore` already blocks `.env*`, `*.pem`, `*.key`, `*.apk`,
   local databases and build output.
9. **One Alembic head.** When two lines add a migration, add a merge migration
   (`alembic merge heads`); never edit an old migration.

Consolidation details: `docs/ai-notes/capy/consolidate/MAIN_MERGE_REPORT.md`.
