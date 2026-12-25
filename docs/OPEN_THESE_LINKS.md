# Open these links — what to look at on W (2026-12-25)

Everything below was checked on 2026-12-25 from W (Windows PC, 192.168.1.5).
No password, licence key or token is written in this file. Credential files are named by path only.

## 1. Right now (the browser window that is left open)

The tour browser window stays open on W with two tabs. It was started with a name→IP map
and a certificate pin for this window only (W's DNS and trust store were NOT changed):

| Tab | Page | What you should see |
|---|---|---|
| 1 | Control Center — `https://www.control.zenova.test` | Dashboard, logged in as `admin@zenova.app` (health "OK", schools list, licences). Blue banner: "ZENOVA Control Center — left open for you". |
| 2 | Real school — `https://www.highschool1.zenova.test/login` | Login page of High School 1 (existing school). Log in with your own school admin account. |

If that window was closed, reopen the pages with:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\prove-it\open-tabs.ps1
```

(`open-tabs.ps1` opens the Control Center and the school in your normal Chrome/Edge. It needs
section 3 below once, because it does not use the tour's private name map.)

## 2. URLs by name (the normal way)

| What | URL by name | Expected today (verified) |
|---|---|---|
| Control Center UI | `https://www.control.zenova.test` | 200, login page; after login dashboard |
| Control Center alias | `https://control.zenova.test` | UI 301 → `www.control.zenova.test`; `/api/*` answered directly |
| Control Center health (public) | `https://www.control.zenova.test/api/v1/health/live` → `{"status":"ok"}`, `/api/v1/health/ready` → `{"status":"ok","database":"ok"}` | 200 |
| School UI (existing school) | `https://www.highschool1.zenova.test` | 200, login page |
| School alias | `https://highschool1.zenova.test` | 301 → `www.highschool1.zenova.test` |

The throwaway test school `www.pi-test.zenova.test:8444` was used for the licence tests and
was **removed** at the end of the run (`~/zenova-pi-test` on S is deleted).

## 3. Backup URLs by IP (when names do not resolve)

| What | URL by IP | Status |
|---|---|---|
| Control Center UI + API | `http://192.168.1.240:8080/` (plain HTTP, LAN only, bound to the LAN IP) | **WORKS** — added today by a Caddy site `http://192.168.1.240:8080` on U (`~/zenova-deploy/caddy/Caddyfile`, backup `Caddyfile.bak-prove-it-20261225`). Checked from W: UI 200, `/api/v1/health/live` 200, `/api/v1/health/ready` 200. No DNS, no certificate needed. |
| School UI (existing school) | — | **NOT AVAILABLE by raw IP.** `https://192.168.1.6/` answers 301 to the name `https://www.highschool1.zenova.test/`, and `http://192.168.1.6/` redirects to HTTPS on the same IP. There is no IP-only school URL; use the name + hosts entry (section 4) as the backup. |
| School (throwaway stack) | `https://192.168.1.6:8444` | Removed with the throwaway stack. |

## 4. If the names do not open on W (one-time, as Administrator)

W currently uses the router DNS (`192.168.1.1`), which does not know the `.test` names, and
W's certificate store does not trust the ZENOVA local root CA. The agent did not change
either. Run this script yourself (right-click PowerShell → Run as administrator, from the repo root):

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\prove-it\setup-w-names-and-ca.ps1 `
  -ControlCenterIp 192.168.1.240 -SchoolIp 192.168.1.6
```

It backs up nothing into git; it adds hosts entries (`www.control.zenova.test`,
`control.zenova.test` → 192.168.1.240; `www.highschool1.zenova.test`,
`highschool1.zenova.test` → 192.168.1.6) only if missing, imports
`deploy\certs\zenova-local-root.crt` (public root only) into the machine Trusted Root
store, and flushes the DNS cache. Alternative to the hosts file: set W's DNS server to
`192.168.1.240` (U runs dnsmasq on 192.168.1.240:53 and answers these names), but the
certificate import is still needed for a padlock.

## 5. Accounts and where the credentials are (paths only)

| Account | Where the credentials are |
|---|---|
| Control Center admin `admin@zenova.app` | `tmp/prove-it/cc_admin_creds.json` on W (git-ignored): `email`, `password`, `totp_secret` (add it to an authenticator app as a TOTP secret), `recovery_codes`. **The admin password and MFA were reset for this tour**, so the old password no longer works. |
| Control Center first-login one-time password | `tmp/prove-it/FIRST_LOGIN.txt` — already consumed (the admin completed first login); stale. |
| School admin (existing High School 1) | Your own password — not stored by the agent. |
| Throwaway school `PI-TEST-2026-12-25` and its role accounts | Removed with the throwaway stack; `tmp/prove-it/pi-test.json` / `pi_role_creds.json` were deleted. |

## 6. Evidence folder

`tmp/prove-it/2026-12-25/` on W (git-ignored):

- `bootstrap/` — Control Center visible tour: 16 screenshots + `video/` + `results.json` + `index.html` (open `index.html` in a browser).
- `activate/` — fresh school activation through the browser (8 screenshots + `results.json`).
- `matrix/results-matrix.md`, `results-post.md`, `results-setup-roles.md` — licence test tables from the real U + real S run.
- `roles/` — role login tour screenshots + `results.json` (see the report for the final status).

Reports: `docs/PROVE_IT_REPORT.md` (summary + claims table), `docs/VISIBLE_TOUR.md` (how the tour works and how to rerun it).
