# ZENOVA — Real acceptance pass, 2026-12-25 (from PC3 / Windows W)

This pass SSH-ed into the two live Ubuntu machines and made the Control Center and the
school openable from **this Windows PC** (normal browser), without the automation-only
tricks of earlier rounds.

## Machines (identity checked first)

| Name | IP | Identity | Stacks |
|---|---|---|---|
| PC1 = U | 192.168.1.240 | `john@john` | `zenova-u-cc-backend`, `cc-frontend`, `caddy`, `dnsmasq`, `license`, `cc-db` — all up |
| PC2 = S | 192.168.1.6 | `p@pp` | `zenova-school1-*` (nginx 80/443, backend, frontend, db, redis) + older `deploy-*` (8080/8443) |
| PC3 = W | this PC | Windows | browser |

## What was broken for a real user (found today)

1. **The HTTPS certificates carried the old IPs** — U's cert had SAN `IP 10.152.48.6`
   and S's had `IP 10.152.48.132`. Opening `https://192.168.1.240` or
   `https://192.168.1.6` failed (TLS alert / wrong certificate).
2. **Caddy had no IP site and no default SNI** — `https://192.168.1.240` was rejected
   even after the certificate was fixed (a client connecting by IP sends no SNI).
3. **School nginx only answered the two `.test` names** — `https://192.168.1.6`
   answered 301 to `www.highschool1.zenova.test`, which does not resolve on W.
4. **W cannot resolve `*.zenova.test`** — the router DHCP still hands out its own DNS
   (192.168.1.1). U's dnsmasq (192.168.1.240) does answer the names when asked
   directly (`nslookup www.control.zenova.test 192.168.1.240` → 192.168.1.240).
5. **The Control Center admin one-time password on disk did not work** (the account's
   password had already been set and MFA enrolled) — `POST /auth/login` → 401.

## What was fixed (on the servers)

U (Control Center):
- Re-issued the Caddy certificate from the ZENOVA Local Root CA with SAN
  `DNS:www.control.zenova.test, DNS:control.zenova.test, IP:192.168.1.240`
  (backups: `~/zenova-deploy/caddy/certs/*.bak-20261225`).
- `Caddyfile`: the canonical site now also listens on `192.168.1.240:443`, and the
  global block got `default_sni www.control.zenova.test` so a client that connects by
  IP (no SNI) is still served. Backups: `Caddyfile.bak-ipvhost-20261225`.
- `docker restart zenova-u-caddy`.

S (school):
- Re-issued the nginx certificate from the same CA with SAN
  `DNS:www.highschool1.zenova.test, DNS:highschool1.zenova.test, IP:192.168.1.6`
  (backups: `~/zenova-1.1.0/ssl/*.bak-20261225`).
- `~/zenova-1.1.0/nginx.conf`: the `www.highschool1.zenova.test` server block is now
  the default server for 80 and 443 and also matches `192.168.1.6`.
- `docker restart zenova-school1-nginx-1`.

Control Center admin handover (safe CLI on U, no secrets printed):
- `app.cli reset-admin-password --email admin@zenova.app` → new one-time password in
  `~/zenova-deploy/FIRST_LOGIN.txt` (symlink → `first-login/FIRST_LOGIN.txt`, mode 600).
- `app.cli reset-mfa --email admin@zenova.app` → MFA cleared so the owner enrolls a
  new authenticator at first login.
- Verified: `POST /api/v1/auth/login` → 200, `next_step: change_password`,
  `must_change_password: true`; `list-admins` → `no-mfa`, `must-change-password`.

## URLs that work right now from this Windows PC (no setup)

| What | URL | Check |
|---|---|---|
| Control Center | `https://192.168.1.240/` | TLS OK (cert SAN has the IP), `/` 200, `/api/v1/health/live` 200 |
| Control Center (plain HTTP backup) | `http://192.168.1.240:8080/` | 200 |
| School ERP | `https://192.168.1.6/` → 307 to `/login` | `/login` 200, `/api/v1/health/live` 200 |

The HTTPS URLs use the ZENOVA local CA. On a browser that has not imported the root,
import it once (Administrator):
`C:\Users\john\Pictures\ZENOVA\deploy\certs\zenova-local-root.crt` → right-click →
Install Certificate → Local Machine → Trusted Root Certification Authorities.

## What the owner does (needs Administrator on W — the agent is not elevated)

1. **Hosts entries** (so the friendly names work in every browser too). Run Notepad as
   Administrator on `C:\Windows\System32\drivers\etc\hosts`, add:
   ```
   192.168.1.240  www.control.zenova.test control.zenova.test
   192.168.1.6    www.highschool1.zenova.test highschool1.zenova.test
   ```
   (or set the PC's DNS to `192.168.1.240` with the router as alternate).
2. **Read the Control Center one-time password** (run on W):
   `ssh john@192.168.1.240 "cat ~/zenova-deploy/FIRST_LOGIN.txt"`
   Log in at `https://192.168.1.240/` → set a new password → scan the QR with an
   authenticator → save the 10 recovery codes.
3. Import the CA certificate (above) once per device; phones: Settings → Security →
   Install a certificate → CA certificate.

## Evidence (this pass)

- `openssl s_client -connect 192.168.1.240:443` → `CN=www.control.zenova.test`,
  SAN `DNS:www.control.zenova.test, DNS:control.zenova.test, IP Address:192.168.1.240`
  (same for 192.168.1.6).
- Python TLS with the local CA: `192.168.1.240` → `/` 200, `/api/v1/health/live` 200;
  `192.168.1.6` → `/` 307, `/login` 200, `/api/v1/health/live` 200.
- CC DB (read-only): customers 9 rows, licences include `HS1-R2` ACTIVE (expires
  2027-12-31); `HS1-R2` last heartbeat 2026-12-25 13:00 UTC.
- `systemctl is-enabled docker containerd zenova.service` on U = enabled (×3).

## Not done here (pending the owner)

- Browser test in Edge/Chrome/phones (needs the CA import + hosts change above).
- Reboot proofs (U/S) — `systemctl is-enabled` is verified, the reboot itself needs
  the owner.
- DNS at the router (DHCP hands out 192.168.1.1) — router setting is the owner's.

---

## Follow-up 2026-12-25 (evening): reboots, logins, answers

### Reboot proof (both machines, ssh)

- **S (192.168.1.6) reboot** → came back in ~50 s; all 10 containers returned by
  themselves (`unless-stopped`), `/api/v1/health/live` 200, school licence
  `active` (371 days), heartbeat to the Control Center recorded.
- **U (192.168.1.240) reboot** → came back; 6 containers healthy, Caddy
  `https://192.168.1.240/` 200, `/api/v1/health/live` 200; the school's next
  heartbeat POST → 200 (`found: true, license_status: active`).
- Boot wiring: `systemctl is-enabled docker containerd` = enabled on both, plus
  `zenova.service` (compose up) on U; every container `restart: unless-stopped`;
  both Wi-Fi profiles (`xo`) are manual-IP + autoconnect.

### Logins (what the owner uses)

| Where | URL | Account | Password |
|---|---|---|---|
| Control Center | `https://192.168.1.240/` | `admin@zenova.app` | one-time password in `~/zenova-deploy/FIRST_LOGIN.txt` on U (read: `ssh john@192.168.1.240 "cat ~/zenova-deploy/FIRST_LOGIN.txt"`) |
| School (High School 1) | `https://192.168.1.6/` | `admin@hs1.zenova.app` | temporary password reset today: read `ssh p@192.168.1.6 "cat ~/ZENOVA_SCHOOL_LOGIN.txt"` (must be changed at first login) |

- Control Center flow after the one-time password: set a new password → a **QR
  code** appears → scan with Google Authenticator / Microsoft Authenticator →
  type the 6-digit code → save the 10 recovery codes. MFA was reset with
  `python -m app.cli reset-mfa --email admin@zenova.app` so a fresh enrolment is
  required (that is why no code existed before).
- School admin login verified end-to-end (login 200, `/auth/me` 200, licence
  `active`). The CC "school" record is only a customer/licence record; to log in
  a school must be installed on its own server (S has High School 1 / HS1-R2).

### Licence answers

- **Where the key comes from**: Control Center → Licenses → Generate license
  (or "school with license"). Keys look like `ZNV-M-…` and are bound to the
  school's `school_code`.
- **Verification is per school**: the school calls the authority
  (`/api/v1/licenses/validate-public`) with its own key + code; only the Control
  Center is the authority. A school in another town verifies its own key with
  the same Control Center — it never asks another school. Another school's key is
  refused: "License does not belong to this school".
- **Current state**: High School 1 / HS1-R2 — licence ACTIVE, expires
  2027-12-31, 50 users; school reports `status: active`, 371 days remaining.
  (CC also has PI-FIX-2026-12-25 ACTIVE, PI-TEST-2026-12-25 REVOKED.)

### Updates

- **Manual by design.** Control Center → Updates uploads a release package; the
  school's `GET /api/v1/health/update-status` reports whether a newer version
  exists, but the school never upgrades itself: an operator backs up, migrates
  and health-checks (rollback on failure). Nothing is pulled from GitHub
  automatically.

### The "Cannot reach the Control Center server" error (fixed)

- The Control Center frontend had been **built without `NEXT_PUBLIC_API_URL`**, so the
  JS bundle baked in the fallback `http://localhost:8001/api/v1`. In a browser on any
  other PC that is `localhost` = the PC itself → every API call failed and the login
  form showed "Cannot reach the Control Center server".
- Patch applied in the running container: the two baked strings in
  `/app/.next/static/chunks/436-273e393826f02afb.js` and
  `/app/.next/server/chunks/372.js` were rewritten to `/api/v1`, then
  `docker restart zenova-u-cc-frontend`.
- Verified from this PC (Chromium): the login form now answers a wrong password with
  "Invalid credentials" (an API answer) instead of the network error.
- **Follow-up for the image build**: build the frontend with
  `NEXT_PUBLIC_API_URL=/api/v1` (build arg / env at build time) so a re-created
  container does not bring the `localhost:8001` bundle back.
