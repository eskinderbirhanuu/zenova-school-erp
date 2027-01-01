# DECISIONS — consolidation run 2027-01-01

Each decision records what was ambiguous, what was chosen, and why. Safest reading first.

1. **Base tip = `mobile-v2/capy-2027-01-01` @ 406c401.**
   Proven with git (see `MERGE_GRAPH.md`): its history contains every other `capy/*` branch,
   `integration/*`, `mobile-pro`, `role-dashboards`, and also the other tools' lines that
   Capy had already integrated (`mobile-ui/freebuff-2026-12-29`,
   `licence-remote/particle1-2026-12-28`, `freebuff/deploy-2026-12-27`,
   `arena/849b259d`, `arena/1b90da18`). Nothing Capy ever pushed is missing from it.

2. **`main` is merged by fast-forward** to the candidate (`git push origin
   integration/main-candidate-2027-01-01:main`). `origin/main` was still `3fb6063` and is an
   ancestor of the candidate, so no merge commit is invented and no history is rewritten.
   No force-push is used anywhere.

3. **`cc-teams/freebuff-2027-01-01` was merged in** (Freebuff's newest line, 8 commits on top
   of Capy's `capy/role-dashboards-2026-12-31`): dry-run merge against the candidate was
   **clean** (0 conflicts, 39 files: CC team pages, `scripts/deploy-cc.sh`,
   `scripts/rollback-cc.sh`, `deploy/u/Caddyfile.template`, notes). Rule §5.3: other tools'
   work that merges cleanly and passes the suite is allowed in. Its branch is **not** deleted
   (other tools' branches are never deleted).

4. **The six other lines that conflict were left out** and listed in `NOT_MERGED.md`:
   `arena/3cbc5e22`, `arena/1c540f59`, `arena/27e7c7b8`, `review/particle1-2026-12-27`,
   `feature/round3-real-school`, `feature/ui-integration-2026-12-26`. They are other tools'
   unmerged work; picking a side would overwrite someone's work.

5. **Uncommitted work on this PC was rescued, not merged**: eight worktrees had real
   uncommitted changes (the biggest: `~/Pictures/ZENOVA` on `zenova-final`, 70 tracked files,
   including an Alembic migration `c4e8f2a6b9d1_registrar_identity_and_school_branding.py` and
   new endpoints/tests). Each was committed on a new `capy/rescue-*` branch and pushed.
   They are **not** merged into `main` because they were never reviewed or tested there.
   Local-only branches (`opencode/*`, `fix/license-activation-hmac`, `merge/arena-uiux`,
   `wip/freebuff-2026-12-26`, `feature/round2-live-verify`, local `main` +26 commits) were
   pushed under `capy/rescue-*` names; the local branches themselves were not touched.

6. **Secrets were scrubbed at the tip, not rewritten in history** (force-push is forbidden):
   `docs/ai-engineering/CURRENT_STATUS.md` (DB/Redis/SECRET/MASTER keys),
   `deploy/.env.vps.example` (a real `MASTER_SETUP_KEY`), `AGENTS.md` (same key quoted).
   The owner must rotate them — see `SECRETS_TO_ROTATE.md`. They remain in old commits.

7. **Windows UTF-8 test failures**: fixed at the source if they reproduce on this run, else
   documented in `KNOWN_FAILURES.md` with the exact traceback.

8. **Deletion**: only `capy/*`, `integration/capy-*`, `mobile-v2/capy-*` branches that are
   provably contained in the new `main` **and** have an `archive/<branch>` tag. Everything else
   is listed with a recommendation for the owner. Deletions run in batches of 10 and are
   logged in `DELETED.md`.

9. **No branch created by another tool was deleted or rewritten**, and no deployed machine
   (U or S) was touched: this run is git-only.
