# DEPLOY_REPORT — licence-remote (particle1)

Status: **no production deploy was performed in this session.**

What is running on U because of this session:

* container `zenova-u-licence-public` (caddy:2-alpine) on
  `zenova-u_default`, bound to `127.0.0.1:8088` only, config =
  `deploy/caddy/Caddyfile.public` (copied to `~/zenova-deploy/caddy/`).
* `~/bin/cloudflared 2026.12.2` (binary only, no service installed).
* A **temporary** quick tunnel (`trycloudflare.com`, stopped after the test).

Nothing on U or S was rebuilt, restarted, migrated or replaced. The repo
compose (`deploy/control-center/docker-compose.yml`) gained the same
`licence-public` service and an optional `cloudflared` profile for a later
clean deploy.

Verified (see `EVIDENCE/kenya/public-tunnel-test.txt`):

| check | result |
|---|---|
| `GET https://<quick>/api/v1/license/ping` | `{"status":"ok"}` |
| `GET https://<quick>/api/v1/admin/schools` | 404 |
| `GET https://<quick>/` (CC UI) | 404 |
| `POST /api/v1/license/school-verify` unsigned | 401 "School token or X-HMAC-Signature required" |
| security headers | HSTS, nosniff, X-Frame-Options present |

Not verified yet: a real school activating over a **named** public hostname
(needs the owner's domain — MUST_DO_BY_OWNER.md), CC rebuild with the Phase 2
changes, and anything on S.
