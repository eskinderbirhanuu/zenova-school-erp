# 06 — Security Review

Reviewed against the **observed** host state (`01`) and the repository's actual configuration. Findings are ordered by what would hurt most, and each carries the concrete control the deployment plan applies.

---

## 1. Summary

The host is currently **wide open**: no firewall, password-only SSH from any LAN device, and 245 pending updates including 191 security fixes. None of that is exploited by the deployment — it is simply the starting condition, and closing it is part of Phase 6.

| Area | Current state | Target state |
|---|---|---|
| Firewall | UFW inactive, iptables ACCEPT/no rules | UFW deny-by-default, 4 LAN ports |
| SSH | password auth, all interfaces, no keys | key auth installed and tested, password auth disabled after verification |
| TLS | nothing served | LAN certificate with SAN, TLS 1.2/1.3 |
| Database | not installed | PostgreSQL on internal Docker network only, no published port |
| Secrets | none on host | generated server-side, mode 600, never in git/chat/logs |
| Patching | 245 pending | security updates applied on a schedule |
| Audit | none | ERP audit log + licence audit events + auth logs |

## 2. SSH

**Findings**

- Password authentication enabled; root login limited to keys by default (`prohibit-password`), which is acceptable.
- Port 22 answers on every interface and every LAN host may attempt it.
- No `authorized_keys` for `john`; the workstation's existing keys are not authorised.
- `fail2ban` not installed, so brute-force attempts are unthrottled.

**Controls**

1. Install the workstation public key, verify a key-only login **in a second session before** changing `sshd_config`, then disable `PasswordAuthentication` and `KbdInteractiveAuthentication`.
2. Restrict 22/tcp to the administrator workstation address (`02` §7) once it is fixed.
3. Optional: `fail2ban` with an `sshd` jail; or `sshguard`. Not required if SSH is LAN-restricted, but cheap.
4. Never place the account password in a script, a repository file or a shell history line that ships with the project. The password was used interactively for this inspection only.

**Hard rule for this project:** do not disable password auth until a key login has been proven. A headless laptop with no console access and no key means a site visit.

## 3. Firewall and port exposure

**Findings**

- UFW installed but inactive; iptables default ACCEPT with zero rules — every listening port is reachable from every LAN device.
- Docker is not installed yet, and this matters: **Docker-published ports bypass UFW's INPUT chain** (they are DNAT'd through `DOCKER-USER`). A firewall alone does not protect a published container port.

**Controls**

1. Only `22`, `80`, `443`, `8443` published on the host (`02` §4). Databases, Redis, backends, frontends and the licence server are **never** published.
2. UFW enabled with the four LAN-scoped rules before the stacks start.
3. Post-start verification: `ss -tlnp` must show no listener other than those four (plus the local DNS stub), and `docker ps --format '{{.Ports}}'` must show the same.
4. If a future change needs another published port, it requires a `DOCKER-USER` rule **and** a new security review entry — not just a UFW rule.

## 4. TLS and certificates

- The LAN certificate carries `subjectAltName=IP:192.168.128.140` plus the optional DNS names, so modern clients match by SAN rather than the legacy CN.
- Private key `0600`, owned by root, mounted read-only into nginx.
- TLS 1.2/1.3 only; HSTS, `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, CSP, `Referrer-Policy` and `Permissions-Policy` are already in `deploy/nginx.conf` and are carried over unchanged.
- **Limitation:** a self-signed certificate cannot be validated by a device that has not imported it. Browsers show a warning; the Android APK will refuse the connection unless the certificate is trusted. Documented, accepted, and replaced by Let's Encrypt the moment a domain exists.

## 5. Secrets management

| Secret | Where it lives | Never |
|---|---|---|
| `SECRET_KEY` (JWT signing) | ERP `.env.erp`, mode 600 | committed, logged, or reused between systems |
| `DB_PASSWORD`, `REDIS_PASSWORD` | same | printed in reports |
| `MASTER_SETUP_KEY` | ERP `.env.erp` only | sent to the Control Center or the licence server |
| `SYNC_SECRET` | ERP + authority env, **identical value** | reused as an admin password |
| `HEARTBEAT_SECRET` | authority env | committed |
| `SUPER_ADMIN_PASSWORD` (authority), `CC_ADMIN_PASSWORD`, `CC_LICENSE_SERVER_ADMIN_PASSWORD` | respective env files | shipped with the image or left at the documented default |
| LAN TLS private key | `/opt/zenova/shared/ssl`, 600 | web-served, backed up unencrypted off-box |

Rules enforced by the plan:

- Every secret is generated **on the server** (`openssl rand -base64 48`), never on the workstation and never pasted into chat.
- The repository's own `docker-compose.vps.yml` contains a **hard-coded `SECRET_KEY` fallback** and `dev-db-password` / `dev-redis-password` defaults. The deployment overrides all three; the server-side env file must be checked to ensure none of those literal defaults is in effect (`04` §6.3).
- `.env*` files stay out of the image build context and out of git (already covered by `.gitignore`).
- The licence server's startup validation refuses `dev-` prefixed `HEARTBEAT_SECRET` and short secrets in production — keep that behaviour.
- Backups inherit the secrecy requirement: `umask 077`, root-only, off-box copies encrypted.

## 6. Authentication and authorisation

- ERP: JWT in HttpOnly cookies (`access_token` returned as `null` by design), CSRF token + `X-CSRF-Token` header on mutations, `/api/v1` versioned and stable.
- MFA: required for `SUPER_ADMIN`/`FINANCE`; bootstrap setup flow exists for first login. TOTP + 10 single-use backup codes.
- Offline-first password recovery chain (no email/SMS dependency) with `sudo zenova-reset-password` as the emergency path.
- Multi-school isolation is enforced by scoping every query by `school_id`; this must be re-verified on the live data (`09`), not assumed.
- Control Center: all admin endpoints require a bearer token; the licence server now mints `role: school` tokens for school logins instead of `super_admin` (previously a privilege-escalation path).
- Licence authority machine calls: HMAC (`X-Server-ID`, `X-Timestamp`, `X-HMAC-Signature`) with a 10-minute replay window; heartbeat uses HMAC over `school_code`.

## 7. Data protection

- PostgreSQL is not reachable from the LAN; only the service containers on the same Docker network can connect.
- Least privilege: the ERP's `zenova` role owns only its own database; the Control Center uses a separate database, user and volume. The licence server uses a separate SQLite file.
- No cross-system database access: the Control Center never reads the ERP database.
- Uploaded files (documents/receipts) live in the ERP's `server-data`/uploads volume, and backups are written to `/opt/zenova/erp/backups`, which is **outside** the web root and never proxied by nginx.
- Audit: ERP `audit_logs`, licence `license_audit_events`, plus systemd journal for service events.

## 8. Rate limiting and abuse

- ERP nginx: `limit_req` 30 r/s per IP on `/api/v1/`, burst 20, 429 on excess (`deploy/nginx.conf`).
- Application-level login limiter: 5 attempts / 300 s per source IP, shared across `/auth/login` and `/auth/mfa/login`, backed by Redis. Behind nginx all clients share the proxy address unless real-IP forwarding is honoured — the deployment keeps `X-Real-IP`/`X-Forwarded-For` set and the backend trusts the proxy, so this must be confirmed on the live host (one user cannot lock out the school).
- Licence server: per-endpoint limiters on school login, school registration, school-verify and monitoring report.
- CC nginx: upload size capped at 200 MB for update packages; no rate limit (admin-only surface).

## 9. Patching and maintenance

- 245 packages pending, 191 security. Apply in a maintenance window: snapshot/backup first, `apt-get upgrade`, reboot, then re-run the acceptance checks.
- `unattended-upgrades` is installed and active — restrict it to the security pocket so a surprise major upgrade cannot restart services mid-day without control.
- Kernel is `7.0.0-14-generic`; a reboot after upgrades will pick up the newest one. Confirm containers come back via the systemd units.

## 10. Residual risks accepted for LAN-only operation

| Risk | Acceptance rationale |
|---|---|
| Self-signed certificate warnings | No domain; LAN-only; documented user onboarding step |
| HTTP redirect from 80 to 443 | Standard; ACME path retained for a future domain |
| Password auth during bootstrap | Required to install the key; disabled immediately after verification |
| No WAF / IDS | Single trusted LAN, no public ingress; out of proportion for this host |
| Single disk, no RAID | Mitigated by daily dumps + off-box copies, not by redundancy |
| Laptop hardware (lid, battery, thermals) | Mitigated by logind settings; monitored by the health probe |
