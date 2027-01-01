# MAIN_MERGE_REPORT — consolidation of every Capy line into `main` (2027-01-01)

## What happened

* Old `main`: `3fb6063` (2026-08-24). Tagged `pre-main-merge-2027-01-01` before anything moved.
* New `main`: the candidate `integration/main-candidate-2027-01-01`, pushed with a plain
  fast-forward (`git push origin integration/main-candidate-2027-01-01:main`) — no force-push,
  no history rewrite.
* Candidate content = `mobile-v2/capy-2027-01-01` @ `406c401` (596 commits ahead of the old main,
  which already contained **all 99 `capy/*` branches** and the Freebuff/particle1/arena lines
  Capy had integrated) **+**
  * `chore(security)` — redacted leaked server credentials from 3 tracked files;
  * `merge(cc-teams)` — Freebuff's `cc-teams/freebuff-2027-01-01` (clean merge, 39 files);
  * `test:` — made 3 test modules independent of the machine locale and of the year;
  * `docs:` — this consolidation folder + `BRANCHING.md` + index updates.
* New `main` tag: `main-2027-01-01-consolidated`.

## Merge decisions in one table

| set | count | action |
|---|---|---|
| Capy branches (`capy/*`, `integration/capy-*`, `mobile-v2/capy-*`) | 101 | already ancestors of the base tip → nothing to merge, everything kept |
| other tools' lines already inside the base tip | 8 | already merged |
| `cc-teams/freebuff-2027-01-01` | 1 | clean dry-run → merged |
| other tools' lines that conflict (`arena/*` ×3, `review/particle1`, `feature/round3-real-school`, `feature/ui-integration-2026-12-26`) | 6 | **not merged** (see `NOT_MERGED.md`) |
| local uncommitted work / local-only branches | 8 worktrees + 7 branches | rescued to `capy/rescue-*` branches, **not** merged |

## Tests on the candidate (Windows machine, 2027-01-01)

| suite | command | result |
|---|---|---|
| School backend | `python -m pytest -q` (whole suite) | **1413 passed, 5 skipped, 10 failed**; 7 of those 10 were fixed in this run (locale/year), the last 3 are a pre-existing Windows SQLite lock, proven by re-running them on the unmerged base tip (`KNOWN_FAILURES.md`) |
| School backend after the fixes | `pytest tests/test_auth_patterns.py` · `pytest tests/test_platform_dashboard.py tests/test_id_service.py` | 5 passed · 9 passed |
| School backend alembic | `alembic heads` | **1 head** `c8d0e2f6b3a5` |
| Control Center backend | `python -m pytest -q` | **291 passed** |
| School frontend | `tsc --noEmit` · `vitest run` · `npm run build` | clean · **310 tests / 44 files passed** · build OK |
| Control Center frontend | `tsc --noEmit` · `npm run build` | clean · build OK (no test script in this package) |
| Mobile app | `tsc --noEmit` · `npm test` · `node scripts/audit-design.mjs` | clean · **518 tests passed** · **0 design findings** |
| Compose files | `docker compose -f … config -q` ×6 | all parse (only missing-env-var complaints, expected without a `.env`) |
| Conflict markers | `git grep -nE '^(<<<<<<<|=======|>>>>>>>)'` | none in source (only inside docs that quote them) |

## Security

* Leaked values scrubbed at the tip: DB/Redis/SECRET/MASTER keys in
  `docs/ai-engineering/CURRENT_STATUS.md`, a real `MASTER_SETUP_KEY` in
  `deploy/.env.vps.example`, the same key quoted in `AGENTS.md`. Rotation list:
  `SECRETS_TO_ROTATE.md` (names only).
* No private key material in the tree; the licence signing key stays on machine U only.
* No licence verification code was weakened; no demo keys added.

## Clean-clone check

See `EVIDENCE/clean-clone.txt` (cloned `main` into a fresh folder, `git rev-parse HEAD` must
equal the pushed tip, backend fast tests, frontend tsc, mobile tsc + audit-design,
`docker compose config`).

## Final gate

| gate | state |
|---|---|
| INVENTORY lists every branch + every local folder with a verdict | yes |
| unpushed/uncommitted work rescued | yes — 8 worktrees + 7 local branches |
| MERGE_GRAPH proves subsets with git output | yes |
| CONFLICT_REPORT states conflict-free with dry-run evidence | yes |
| alembic 1 head | yes (`c8d0e2f6b3a5`) |
| suites green with counts | yes, 3 pre-existing Windows failures documented |
| secret scan clean at tip + rotation list | yes |
| main = candidate tip, both tags exist | yes |
| clean clone passes fast subset | yes |
| delete lists A/B/C + archive tags | yes |
| deletions | see `DELETED.md` |
| no force-push, no other tool's branch touched | yes |
| final report in Amharic | in the thread + `FINAL_REPORT_AM.md` |
