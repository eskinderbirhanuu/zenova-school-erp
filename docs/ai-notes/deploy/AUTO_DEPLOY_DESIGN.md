# AUTO_DEPLOY_DESIGN — pull-based deploy on U (design only, NOT enabled)

## Idea

A systemd timer on U polls GitHub for a **signed release tag** and, when it sees a
new one, runs the same steps as `scripts/cc-deploy.sh` (backup → build → candidate →
switch → verify → rollback on failure). No inbound connection to U, so nothing has
to be exposed on the LAN.

## Shape

```
zenova-cc-autodeploy.timer (every 5 min)
  └─ zenova-cc-autodeploy.service
       └─ /home/john/bin/cc-autodeploy.sh
            1. git ls-remote --tags origin 'v*'                     (read-only)
            2. pick the highest tag not yet deployed (state file)
            3. verify the tag signature: git verify-tag --raw <tag> (GPG key pinned in
               /home/john/.zenova/release-signing.pub — a *release* key, never the
               licence signing key which stays in the licence server)
            4. refuse if: working tree dirty, backup older than the tag, candidate
               smoke test fails, or the tag is not an ancestor of `main`
            5. run the deploy steps; on any failure run rollback-cc.sh <prev-tag>
            6. append to ~/zenova-deploy/cc-deploy.log and notify the owner
```

## Requirements before it could be enabled

- A release signing key pair; the private key stays off U (on the owner's PC or an
  offline key), the public key pinned on U.
- The git fetch on U needs a read-only deploy key for the private repo (today the
  repository is public over HTTPS).
- Disk guard: keep the last 3 image tags, prune older ones with an explicit
  `docker image rm` (never `docker system prune`).
- A lock file so two runs cannot overlap, and a maintenance note in the UI.

## Risks

| Risk | Mitigation |
|---|---|
| A bad tag deploys unattended | Candidate stack + smoke test + automatic rollback to the previous tag |
| Signed-tag verification key leaks | Key belongs to release signing only; licence signing key is never used |
| Database changes cannot be rolled back automatically | CC uses additive idempotent `ALTER`s; a backup is taken before every run and kept |
| Network flap on the LAN | `git ls-remote` failure = no action, next timer tick tries again |
| Unattended change surprises the owner | Dry-run mode first (`CC_AUTODEPLOY=dry-run`) writes the log only |

GitHub-hosted runners cannot reach U on the LAN, so the trigger must be pull-based
like this, not a GitHub Actions deploy job.
