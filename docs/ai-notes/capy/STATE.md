# CAPY STATE (updated 2026-12-30)

## Branches

* `capy/final-2026-12-30` — newest capy line (base `capy/portals-i18n-2026-12-27`
  @ 3e3b131) + the 2026-12-30 docs/audit/simulation.
* `integration/capy-licence-2026-12-30` — the same plus the merged
  `licence-remote/particle1-2026-12-28` line (team tables, reveal/reissue,
  Cloudflare Worker, heartbeat). **Green.**

## Earlier capy work (still true on both branches)

* TASK 1 old school login restored: DONE (code + tests).
* TASK 2 team portals (the capy version): superseded on the integration branch
  by the licence line's real tables (invoices, payments, support_tickets,
  sales_leads/licence_requests, print_jobs, operations_incidents, developer
  health). On `capy/final-2026-12-30` alone the old "no table yet" pages remain.
* TASK 3 am/om/ti everywhere: DONE (285/285 files, docs/i18n/TIGRINYA.md).

## Verified today (2026-12-30)

| check | capy/final-2026-12-30 | integration branch |
|---|---|---|
| school backend pytest | 1380 passed, 2 failed, 5 skipped, 2 errors | 1392 passed, 2 failed, 5 skipped |
| CC backend pytest | 197 passed | 253 passed |
| school frontend tsc / vitest / build | 0 err / 290 passed / exit 0 | not re-run |
| CC frontend tsc | n/a | 0 errors |
| conflict markers | 0 | 0 |
| alembic heads | one (`b7c9d1e5a2f4`) | one |

The 2 failures are `test_auth_patterns.py` reading UTF-8 Amharic source with the
Windows default codec (`UnicodeDecodeError: 'charmap'`). Platform-only.

## New documents this round

`BRANCH_MAP.md`, `../INDEX.md`, `CLOUDFLARE_LICENCE_AUDIT.md`,
`MULTINODE_CC_ARCHITECTURE.md`, `INTEGRATION_NOTES.md`, `FINAL_REPORT.md`,
`TODO_NEXT.md`, `MUST_DO_BY_OWNER.md`, `EVIDENCE/multinode_sim.log`,
`scripts/multinode_sim.py`.

## Still open

See `TODO_NEXT.md` (signed statements, replica mode, stale flag, deploy SHA,
verify cache, Workers Logs). Screenshots were not re-taken (no running stack on
this machine today).
