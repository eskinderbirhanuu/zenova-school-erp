# Screen review — Control Center v1.2.0 candidate stack

## What was checked

- Stack: screening candidate on machine U (`zenova-ct-*` containers, image `cc-e6e8215`,
  own DB `cc_screens`, own network, Caddy proxy `127.0.0.1:28000`). The live DB was not touched.
- Seed: `scripts/cc-screens/seed_screens.py` — 13 accounts (`owner@cc-screens.et` + one per
  team, TOTP enabled), 3 customers, 4 invoices, 4 tickets, 4 print jobs, 3 incidents,
  3 leads, 3 licences, 2 heartbeats. Test data only.
- Capture: `scripts/cc-screens/shoot.mjs` (Playwright Chromium, JPEG q72).
  Desktop 1440×900 (full page), mobile 390×844 (viewport).
- Languages: en, am, om, ti — set through `localStorage["zenova-cc-lang"]` before load.
- 14 screens per language/viewport = 112 screenshots:
  `login`, `owner-menu`, `member-menu`, `teams-hub`, `team-<8 teams>`, `no-access`,
  `forbidden-portal`.
- Contact sheets (3×5): `_sheets/sheet-<lang>--<viewport>.jpg`.
- Result: `_problems.txt` = `none` (no console error, no unexpected HTTP error,
  no empty alert, member redirects worked).

## Notes on the screenshots

- `owner-menu` shows the dashboard with the sidebar: Management (8 items), Teams (Teams hub
  + 8 teams with badges), Sign Out, build stamp `v1.2.0 · e6e8215 · 2027-01-01 11:04:20 UTC`.
  On mobile the sidebar is the open drawer.
- `member-menu` is the Support member on the shared `/licenses` page: "Your team → Support",
  "Shared pages → Licenses". On mobile it is the open drawer.
- The yellow banner "License server unreachable" on the owner dashboard belongs to the
  **candidate** environment (the candidate backend cannot reach the licence server).
- The green toast in the owner-menu shot is "Signed in — Welcome to the ZENOVA Control Center".
- Mobile team portals: data tables are wider than 390 px and are cut at the right edge
  (same table component as before this work; not changed here).

## Defects found by the review and fixed (`e6e8215`, live)

1. Member sidebar: the own-team link used the "Teams hub" label → now the team name.
2. A team member who signed in landed on the owner dashboard (every API call 403, error
   toast, "Could not load licenses") → `/` now resolves `/team/me` and sends a member to
   `/team/<team>`.

Before the fix the sweep logged 2–3 expected 403/401 errors per run; after the fix `none`.

## Not covered here

- Authenticated screens of the LIVE server (owner TOTP is not available to this account).
  The live login page (build stamp + server reachability) was checked in a browser — see
  `../live-verification.txt`.
- Dark theme, other roles inside a team portal, and the `/team/staff` (Team accounts) page.

## Re-run

```
ssh -F <ssh config> -N -L 127.0.0.1:18080:127.0.0.1:28000 u    # tunnel to candidate proxy
ssh <u> "bash ~/cc-screens/candidate-up.sh <sha7>"              # start candidate stack
ssh <u> "docker exec -i -e ACCOUNTS_OUT=/tmp/cc-screens-accounts.json zenova-ct-backend \
         sh -c 'cd /app && python -'" < scripts/cc-screens/seed_screens.py
ssh <u> "docker exec zenova-ct-backend cat /tmp/cc-screens-accounts.json" > accounts.json
BASE=http://127.0.0.1:18080 ACCOUNTS=accounts.json OUT=docs/ai-notes/cc-teams/EVIDENCE/screens \
  PW_PKG=<package.json that resolves playwright> node scripts/cc-screens/shoot.mjs
python scripts/cc-screens/montage.py docs/ai-notes/cc-teams/EVIDENCE/screens
```
