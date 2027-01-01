# SECRETS_TO_ROTATE — names and places only (never values)

The repository cannot be history-rewritten (no force-push), so the values below were
replaced with `<redacted>` **at the tip only**. They still exist in older commits of the
public repository until the owner rotates them. After rotating, make the repository
**private**.

| # | what leaked | where it was (tip, now scrubbed) | action |
|---|---|---|---|
| 1 | School/org Postgres DB password (`DB_PASSWORD`) | `docs/ai-engineering/CURRENT_STATUS.md` (old `.env.vps` block) | rotate on machines U and S |
| 2 | Redis password (`REDIS_PASSWORD`) | same file | rotate + restart redis/backend |
| 3 | Backend `SECRET_KEY` (signs app sessions/JWTs) | same file | generate a new random 64-char value |
| 4 | `MASTER_SETUP_KEY` (installer master key) | same file, `deploy/.env.vps.example`, `AGENTS.md` | generate a new one and re-key the installer |
| 5 | Old VM IPs / hostnames in the same block | same file | informational only |

Earlier reports also mention that a **U login password** was once in
`docs/TWO_MACHINE_TEST_REPORT.md`; that file no longer contains values at the tip (it
refers to git-ignored `.env.local-test`). Treat that password as leaked anyway and change it.

Also rotate anything that was ever pasted into notes and is not in the tree: DuckDNS
tokens, Cloudflare Tunnel token (`CLOUDFLARE_TUNNEL_TOKEN`), Cloudflare API token, the
heartbeat/sync shared secrets if they were ever in a chat screenshot.

## Licence signing keys — status

* Search for `BEGIN … PRIVATE KEY` in the tree finds only two documentation lines that
  *mention* the marker; no key material is tracked.
* The licence signing **private** key is not in the repository. Keep it that way: it must
  live only on machine U. If you suspect it was ever exposed, regenerate the key pair on U
  and redistribute the public key.
