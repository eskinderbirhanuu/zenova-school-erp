# ROLLBACK — licence-remote (particle1)

Everything new on U is additive and reversible:

```bash
# stop and remove the public front door (nothing else depends on it)
docker rm -f zenova-u-licence-public
# stop the tunnel if it is running
pkill -x cloudflared || true
sudo systemctl disable --now zenova-licence-tunnel 2>/dev/null || true
```

Nothing was deleted, migrated or overwritten on U or S in this session, so
no database rollback is needed. Code rollback = the branch
`licence-remote/particle1-2026-12-28` was never merged; do not merge it to
revert (or revert its merge commit). The only change already live on U is the
Caddyfile copy at `~/zenova-deploy/caddy/Caddyfile.public` (unused once the
container is removed).

If a future deploy of this branch is rolled back: drop
`licenses.license_key_encrypted` (the plaintext `license_key` column is
unchanged, so old code keeps working) — no data is lost.
