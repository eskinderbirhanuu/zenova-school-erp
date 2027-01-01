# MUST_DO_BY_OWNER — see the Teams in the Control Center (5 steps)

1. Open the Control Center in your browser: `https://www.control.zenova.test/`
   (the `.test` names need machine U's DNS, as before).
2. **Hard reload once: Ctrl+F5.** The old login page was cached by the browser for a
   year; this releases it. After this deploy a normal reload is enough.
3. Sign in as the owner (email + password + 6-digit TOTP code).
   - In the left menu you now see **Management** (Dashboard, Schools, Licenses,
     Monitoring, Updates, Partners, Settings, Team accounts) and a new **Teams**
     section with: Teams hub, Printing, Finance, Support, Operations, Sales,
     Developer, **Director**, **Manager**.
   - A small number on an entry is a live count (for example print jobs waiting).
   - At the bottom of the menu and on the login page you see the build stamp:
     `v1.2.0 · <sha> · <build time>`.
4. Open **Teams hub** (`/teams`): one card per team with three live numbers and an
   **Open** button. Open each team once.
5. Create a team account: **Team accounts** (`/team/staff`) → email + team → the
   one-time password is shown once. The employee signs in at `/login`, must change
   the password, enrols the authenticator, and lands on their own team portal.
   A team account sees only its own portal (plus Licenses for Support/Sales and
   Monitoring for Operations). Any other URL shows the "No access" page.

## Check the version yourself

- `https://www.control.zenova.test/api/v1/version` → `{"version":"1.2.0","git_sha":"...","built_at":"..."}`
- The `git_sha` must match the SHA in the deploy log (`docs/ai-notes/deploy/LOG.md`).

## Roll back in one command

From the owner's PC, in the repository:

```
scripts/rollback-cc.sh final-20261230
```

(or any tag kept on U: `docker images | grep control-center`). The script repoints
`/home/john/zenova-deploy/docker-compose.yml`, runs `docker compose up -d`, waits for
`/api/v1/health/live` and prints the running version.

## If something looks wrong

- Blank or old page → Ctrl+F5 once more; the build stamp tells you which build you see.
- A menu entry missing → make sure you signed in as the owner (team = owner).
- A team user sees "No access" → expected on owner pages; send them to `/team/<their team>`.
