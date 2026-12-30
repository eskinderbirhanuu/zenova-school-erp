# FINAL_REPORT — capy, 2026-12-30

Branches pushed: `capy/final-2026-12-30` and `integration/capy-licence-2026-12-30`
(see the SHAs at the end; `git ls-remote` verified locally).

## DONE

* **Part A — read everything on git.** 110 remote branches fetched and mapped in
  `BRANCH_MAP.md` (96 `capy/*` — all already contained in
  `capy/portals-i18n-2026-12-27` @ 3e3b131; 8 branches still hold unique work,
  listed in the same file). `docs/ai-notes/INDEX.md` is the one-page guide for
  the next AI (which line is newest for each area, what is verified vs claimed).
* **Part B — consolidation and verification.** `capy/final-2026-12-30` is built
  on the newest capy line; no capy slice had uncommitted work. Real numbers from
  this session (not copied from old reports):
  * school backend pytest: **1380 passed, 2 failed, 5 skipped, 2 errors** on
    `capy/final-2026-12-30`; on the integration branch **1392 passed, 2 failed,
    5 skipped, 0 errors**.
    The 2 failures are `test_auth_patterns.py` hitting a Windows codec problem
    (source files contain Amharic UTF-8; the test opens them with the default
    codec). They are not caused by this work.
  * Control Center backend pytest: **197 passed** (capy line) → **253 passed**
    (merged).
  * school frontend: `tsc --noEmit` **0 errors**, `vitest run` **290 passed
    (39 files)**, `npm run build` **exit 0**.
  * CC frontend: `tsc --noEmit` **0 errors** after the i18n fix.
  * conflict markers: 0. Alembic: single head `b7c9d1e5a2f4`.
  * how to re-run: `cd backend && python -m pytest tests -q` (and the same under
    `control-center/backend`); `cd frontend && npx tsc --noEmit && npx vitest run
    && npm run build`; `cd control-center/frontend && npx tsc --noEmit`.
* **Part B4 — integration with the licence line.** Merged
  `origin/licence-remote/particle1-2026-12-28` into a scratch branch. One
  conflicting file, 3 hunks (i18n copy in the licence detail page), resolved by
  keeping both key sets and adding the Tigrinya strings. Everything else merged
  cleanly. Pushed as `integration/capy-licence-2026-12-30`.
* **Part C — Cloudflare licence audit** (`CLOUDFLARE_LICENCE_AUDIT.md`): verdicts
  1 SAFE, 2 RISK, 3 RISK, 4 SAFE to ~1,000 schools, 5 RISK, with file:line
  evidence, the capacity table computed from Cloudflare's own limits (read
  2026-12-30), replay/rate-limiting analysis, staleness window, and a ranked
  fix list. One read-only `GET /api/v1/license/ping` was made (200).
* **Part D — multi-node Control Center** (`MULTINODE_CC_ARCHITECTURE.md`):
  what breaks with two full CCs (auto-increment ids, MFA seeds keyed off
  `SECRET_KEY`, per-node nonce cache, two D1 sync timers), the recommended
  topology (one primary + read replicas serving signed statements, epoch
  fencing, shared nonce store, manual promotion), the owner summary, and a
  runnable protocol simulation `scripts/multinode_sim.py` — **all 6 scenarios
  pass**, output in `EVIDENCE/multinode_sim.log`.

## PARTIAL

* **Screenshots (headed Playwright)**: not produced today — the only running
  stack on this machine was deleted mid-session (the `zenova-test` WSL distro
  was removed by the owner before this task started) and Docker Desktop was
  stopped. Existing evidence from the capy line is still in
  `docs/ai-notes/capy/EVIDENCE/` and `docs/ui/`. Not re-taken.
* **Multi-node proof at container level**: only the protocol simulation ran.
  No replica mode exists in the Control Center yet (see `TODO_NEXT.md`).

## NOT DONE

* No code change to the Cloudflare Worker or the licence authority (the audit
  recommends signing statements on U; that touches U + Worker + school and is a
  TODO, not something to slip in silently).
* `next build` of the Control Center frontend was not run (tsc only).
* Mobile `tsc` was not run this session (no mobile change was made here; the
  node_modules junction was prepared but the check was dropped for time).

## Risks

* Cloudflare account is a single owner with manual deploys and observability
  off; the Worker is in the trust path (audit §2, §5).
* `SYNC_SECRET` can rewrite the whole licence table (audit §2) — rotate it.
* D1 staleness has no flag: a 5-minute-old (or outage-old) snapshot looks fresh.
* Two Control Centers writing (or syncing) would conflict — the rule is one
  primary (architecture §1).

## SHAs

* `capy/final-2026-12-30` — `3ef9e537f` (verified with `git ls-remote`).
* `integration/capy-licence-2026-12-30` — `7db47a90e` (verified with `git ls-remote`).
* `licence-remote/particle1-2026-12-28` was **not** touched (still `54cc921a5`).
