# INDEX — where things are (written 2026-12-30, for the next AI)

Start from **`capy/final-2026-12-30`** (built on `capy/portals-i18n-2026-12-27` @ 3e3b131,
the newest consolidation of every `capy/*` slice). Everything below is factual as of
2026-12-30 08:00 UTC; branch heads move, so re-check with `git ls-remote`.

## Lines of work

| area | newest branch | state |
|---|---|---|
| i18n (am/om/ti), portals, mobile screens | `capy/portals-i18n-2026-12-27` | 96 `capy/*` slices all merged into it; every slice is an ancestor (see BRANCH_MAP.md) |
| licence-remote: public licence authority, CC team pages, key reveal | `licence-remote/particle1-2026-12-28` (head 54cc921) | 38 commits unique to that line; notes in `docs/ai-notes/licence-remote/` |
| deploy scripts / backups on U and S | `freebuff/deploy-2026-12-27` | 16 unique commits |
| mobile UI | `mobile-ui/freebuff-2026-12-29` | 7 unique commits |
| arena.ai reviews | `arena/27e7c7b8-…`, `arena/1b90da18-…` | 10 + 8 unique commits |
| independent review findings | `review/particle1-2026-12-27` | 4 unique commits |
| production | `main` (3fb6063, 2026-08-24) | old, do not use as a base |

## What is verified vs claimed

Verified by running code (numbers below are from the reports in each folder, not re-run today):
* `licence-remote` line: backend pytest 1385 passed / 5 skipped; CC backend 251 passed;
  hand-rolled Worker tests; the Worker answered a signed verify and heartbeat from outside.
* `capy` line: i18n key coverage 100 % for am/om/ti; browser screenshots under
  `docs/ai-notes/capy/EVIDENCE/`.

Claimed but NOT verified by code in the repo:
* Cloudflare dashboard facts (6 manual deployments, observability disabled, 289
  invocations/24 h) come from the owner's screenshots, not from an API call.
* Whether a second Cloudflare account member/2FA exists: UNKNOWN.

## Licence authority as it exists today (from the repo + owner's dashboard)

* Cloudflare Worker `zenova-licence-api` (Python) at
  `https://zenova-licence-api.zenova-licence.workers.dev`, one D1 binding `DB`
  (database `zenova-licence`), tables `licences` and `school_heartbeats`.
* Routes: `GET /api/v1/license/ping`, `POST /api/v1/license/school-verify`,
  `POST /api/v1/heartbeat`, `POST /api/v1/licence-sync` — see
  `cloudflare/licence-worker/src/main.py`.
* The 5-minute sync that feeds D1 lives on machine U (`zenova-licence-sync.timer`).
* Schools keep an ordered `ZENOVA_AUTHORITY_URLS` (Worker first, LAN fallbacks).
* Audit and risks: `docs/ai-notes/capy/CLOUDFLARE_LICENCE_AUDIT.md`.
* Multi-node Control Center design + simulation: `docs/ai-notes/capy/MULTINODE_CC_ARCHITECTURE.md`.

## Branches from this round (2027-01-01)

| area | branch | notes |
|---|---|---|
| Control Center teams in the main menu (v1.2.0) | `cc-teams/freebuff-2027-01-01` (base `origin/capy/role-dashboards-2026-12-31` @ `1041320`) | `docs/ai-notes/cc-teams/` — `ROOT_CAUSE.md`, `DECISIONS.md`, `PROGRESS.md`, `STATE.md`, `BACKEND_GAPS.md`, `MUST_DO_BY_OWNER.md`; deploy: `scripts/deploy-cc.sh`, `scripts/rollback-cc.sh`, `deploy/u/Caddyfile.template`, log in `docs/ai-notes/deploy/LOG.md` |

## Where to write

`docs/ai-notes/capy/` only (STATE, LOG, DECISIONS, FINAL_REPORT, TODO_NEXT,
MUST_DO_BY_OWNER, BRANCH_MAP, INTEGRATION_NOTES). i18n material goes in `docs/i18n/`.
Screenshots in `docs/ui/capy-2026-12-30/`.

## Integration

`integration/capy-licence-2026-12-30` merges the licence-remote line into
`capy/final-2026-12-30`; conflict list and resolutions: `INTEGRATION_NOTES.md`.

---

## 2027-01-01 — one line again

`main` now holds every Capy line, the Freebuff/particle1 work Capy had integrated and
Freebuff's CC team pages (fast-forward on 2027-01-01; old main tagged
`pre-main-merge-2027-01-01`, new main tagged `main-2027-01-01-consolidated`).
Read `docs/ai-notes/capy/consolidate/MAIN_MERGE_REPORT.md` first, then `BRANCHING.md` at the
repo root. `mobile-v2/capy-2027-01-01` is no longer "the newest line" — `main` is.

## 2027-01-02 — Control Center v1.3.0 UI rebuild (Freebuff)

Own branch `cc-ui/freebuff-2027-01-02` (commits `cb8e79c` backend, `9cf4384` frontend). Notes:
`docs/ai-notes/freebuff/CC_UI_2027_01_02.md`; design system:
`docs/design/control-center-2026/DESIGN.md`. 13 team dashboards + rebuilt owner pages.
