# LOG — capy, 2026-12-30

* 08:10 Part A: `git fetch --prune` all 110 remote branches; computed
  contained/unique against `capy/portals-i18n-2026-12-27` (101 contained, 8
  unique, `main` + `integration` contained). Wrote `BRANCH_MAP.md` + `INDEX.md`.
* 09:00 Part B: branch `capy/final-2026-12-30` created from 3e3b131.
  Backend pytest 1380 passed / 2 failed / 5 skipped / 2 errors (855 s).
  Frontend tsc 0 errors, vitest 290 passed, `npm run build` exit 0.
  CC backend 197 passed.
* 09:10 Part C: Cloudflare limits read from developers.cloudflare.com
  (Workers 100k req/day, 10 ms CPU; D1 5 M reads, 100k writes/day, 5 GB).
  Wrote `CLOUDFLARE_LICENCE_AUDIT.md`. One read-only GET /ping (200).
* 09:15 Part D: `scripts/multinode_sim.py` written and run — all 6 scenarios
  pass, log in `EVIDENCE/multinode_sim.log`. Wrote `MULTINODE_CC_ARCHITECTURE.md`.
* 09:20 Part B4: merged `licence-remote/particle1-2026-12-28` into
  `integration/capy-licence-2026-12-30`; 1 conflicting file (3 hunks, i18n),
  resolved keeping both; fixed the Oromo keys that landed in the `ti` object.
  Merged tree: backend 1392 passed / 2 failed (same platform ones) / 5 skipped,
  CC backend 253 passed, CC frontend tsc clean.
* 09:45 Docs written and pushed.

## 2026-12-30 (later) — mobile school-select screen

The owner still saw the old "Enter School ID / Local server address / Resolve
school / manual address" screen: that screen is fixed only on
`mobile-ui/freebuff-2026-12-29` (new `SchoolSelectScreen`, the old fields moved
into the "Advanced settings" sheet). Merged that line into
`integration/capy-licence-2026-12-30` (0 conflicts, head `ab97a572e`).
Checks on the merged tree: mobile `npm test` **490 passed**, `tsc --noEmit`
clean.

## 2026-12-30 late — coordinated deploy of the consolidated branch

* Source `integration/capy-licence-2026-12-30` @ 0c7d2a6 packed on U (`zf-src`),
  four images built (`final-20261230`): control-center-backend,
  control-center-frontend, zenova/backend, zenova/frontend (all OK).
* U: compose images switched, `up -d cc-backend cc-frontend`; cc-backend and
  cc-frontend healthy; `/api/v1/health/live` 200, `/team/finance` 200, 13
  licences in the DB.
* S: images shipped (196 MB), both stacks moved to `final-20261230`
  (`zenova-1.1.0` backend+frontend, `zenova-app-1` backend); all containers
  healthy. Verified: `verify: True`, `hb: ok`, authority =
  zenova-licence-api.zenova-licence.workers.dev for both schools.
* Mobile: release APK built from the consolidated branch
  (`gradlew assembleRelease`, 98 MB) at `C:/Users/john/Pictures/zenova-app-2026-12-30.apk`.
* The owner's folder `C:/Users/john/Pictures/zenova` was switched to a local
  branch `zenova-final` tracking the integration branch (his uncommitted changes
  are in `git stash`, one untracked doc moved to
  `C:/Users/john/Pictures/zenova-local-backup-20261230/`).
