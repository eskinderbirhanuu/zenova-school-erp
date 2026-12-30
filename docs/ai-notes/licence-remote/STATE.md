# LICENCE-REMOTE STATE (particle1, 2026-12-28)

Branch: `licence-remote/particle1-2026-12-28`
Worktree: `C:/Users/john/zenova-lr-particle1`
Base: `origin/capy/portals-i18n-2026-12-27` @ ba462ec + 7 review cherry-picks.

## Phase status

| Phase | Status | Notes |
|---|---|---|
| 0 — one clean base | PASS | 7 review commits cherry-picked; conflicts resolved keeping both behaviours; backend 1385 passed / 5 skipped / 2 errors (both = CC `init_db` NameError, fixed); CC backend 197 passed before Phase 2 |
| 1 — licence works from anywhere | PARTIAL | root causes written; public allow-listed front door + tunnel config + status reporting implemented and proven through a live Cloudflare quick tunnel; the **named** tunnel needs the owner's domain (BLOCKED) |
| 2 — key saved, visible, copyable | PARTIAL | encrypted copy at rest, gated reveal API + audit + UI Reveal/Copy, and key re-issue/rotate (new key minted, old key revoked locally + at the authority, audited); handover PDF not built |
| 3 — Control Center team pages | PARTIAL | Finance: `invoices` + `payments` tables, create invoice, record payment, overdue, 30/60/90 renewals, revenue summary, CSV export, no licence keys for Finance. Support: `support_tickets` + `support_ticket_notes`, create/assign/status/notes. Sales: `sales_leads` + `sales_licence_requests`, pipeline lead→trial→paid, licence request approved/rejected by Finance or Owner only (Sales cannot approve its own). Printing: `print_jobs` queue with status, reprint and a batch CSV manifest. Operations: `operations_incidents` with severity/status/resolution. Developer has a read-only health view (version distribution + degraded schools, no keys). All six teams now have real tables |
| 4 — deploy to U and S | NOT STARTED | U has the public front door container running from the new Caddyfile (test), nothing else was redeployed |

## Real numbers (this branch)

* backend pytest: `1385 passed, 5 skipped, 2 errors` — the 2 errors were
  `test_school_control_channel_e2e` failing on the CC `init_db` `NameError`
  (fixed by `63897b8`-era change in `control-center/backend/app/database.py`).
* new backend tests: `backend/tests/test_public_licence_authority.py` 6 passed
  (+ the existing `test_license_status_current.py` 5 still pass).
* CC backend tests: **251 passed** (197 baseline + 12 reveal/reissue + 9 finance + 4 support + 5 sales + 13 printing/operations + 6 developer health; plus the updated team-portal contract).
* CC frontend: `tsc --noEmit` clean (exit 0) with the repo's own tsconfig.
* frontend (school) vitest / tsc: not re-run on this branch (no node_modules
  installed in the worktree; the changes made here are CC-only).

## Open / blocked

* Public **named** hostname + TLS needs a domain the owner controls and a
  Cloudflare account — see MUST_DO_BY_OWNER.md.
* School S was not reachable from W during this session (192.168.1.6 timed
  out; only U at 192.168.1.240 answered), so no deploy to S.
