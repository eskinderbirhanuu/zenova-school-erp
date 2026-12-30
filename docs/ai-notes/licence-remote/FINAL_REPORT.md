# FINAL_REPORT — licence-remote (particle1, 2026-12-28)

Branch: `licence-remote/particle1-2026-12-28` (base
`origin/capy/portals-i18n-2026-12-27` + 7 review cherry-picks).

| Phase | Result | Evidence |
|---|---|---|
| 0 — one clean base | PASS | 7 picks applied, conflicts resolved keeping both behaviours; backend 1385 passed / 5 skipped / 2 errors (both = CC `init_db` NameError, fixed); CC backend 197 passed |
| 1 — licence works from anywhere | PARTIAL | ROOT_CAUSES.md; Caddyfile.public allow-list, tunnel config, compose services, names.env, dnsmasq split-horizon, status authority_url/checked_at; backend tests 6; live quick-tunnel proof in EVIDENCE/kenya. **BLOCKED** on a real public domain for the named tunnel |
| 2 — key saved, visible, copyable | PARTIAL | encrypted at rest + reveal API (team gate, password re-entry, audit) + UI Reveal/Copy with clipboard fallback; 10 new CC tests (CC suite 207 passed); CC tsc clean. Built: encrypted copy, reveal API (team gate + password re-entry + audit), UI Reveal/Copy with clipboard fallback, key re-issue/rotate (old key revoked). NOT built: handover PDF |
| 3 — team pages | PARTIAL | Finance (invoices, payments, overdue, renewals 30/60/90, revenue, CSV — no licence keys), Support (tickets + notes, assign/status), Sales (leads pipeline + licence requests approved by Owner/Finance only). Printing (print-job queue, reprint, batch CSV) and Operations (incidents with severity/status) built too. Tests: finance 9, support 4, sales 5, printing/operations 13 |
| 4 — deploy | NOT STARTED | only the additive public front door + cloudflared binary on U; no image rebuild, no S access (unreachable) |

Blocked items and exact steps: `MUST_DO_BY_OWNER.md`.
