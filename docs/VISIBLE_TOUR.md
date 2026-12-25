# ZENOVA Round 3 — Visible Tour on W (Windows workstation)

The visible tour is a headed Playwright run on the real Windows PC (W) against the
real Control Center (U) and the real school server (S), through the public names
(`https://www.control.zenova.test`, `https://www.highschool2.zenova.test`).
It uses the **system Chrome** (`channel: "chrome"`) and the **system certificate
store** — there is no `ignoreHTTPSErrors` in the tour script. If W does not trust
the local root CA, the run fails with a certificate error on purpose: that is a
finding, not something the script hides.

Script: `e2e/visible-tour/visible-tour.mjs` (committed).

## 1. What you (the user) must do on W once

### 1.1 Make W resolve the `.test` names

Option A — hosts file (one command, Administrator PowerShell, from the repo root):

```powershell
.\scripts\names\add-hosts-windows.ps1 -CcIp 192.168.1.2 -SchoolIp 192.168.1.6
```

The script backs up the hosts file first and adds:

| Name | IP |
|------|----|
| `www.control.zenova.test`, `control.zenova.test` | `192.168.1.2` (U) |
| `www.highschool1.zenova.test`, `highschool1.zenova.test` | `192.168.1.6` (S) |
| `www.highschool2.zenova.test`, `highschool2.zenova.test` | `192.168.1.6` (S) |

Option B — router/PC DNS: set the DNS server of W's Wi-Fi adapter (or the router
DHCP DNS) to `192.168.1.2` (U's dnsmasq), which answers the same names for every
device on the LAN. Reserve `192.168.1.2` for U and `192.168.1.6` for S in the
router DHCP table first.

Check: `Resolve-DnsName www.control.zenova.test` → `192.168.1.2`,
`Resolve-DnsName www.highschool2.zenova.test` → `192.168.1.6`.

### 1.2 Trust the local root certificate on W

Administrator PowerShell, from the repo root:

```powershell
Import-Certificate -FilePath .\deploy\certs\zenova-local-root.crt -CertStoreLocation Cert:\CurrentUser\Root
```

Close and reopen Chrome. Check: `https://www.control.zenova.test` and
`https://www.highschool2.zenova.test` open with a padlock and no warning.

### 1.3 Create the tour's own fresh school (the story needs a NEW school)

Before the run, create a new school in the Control Center UI (e.g.
`Tour School 2026-12-24`, code `TOUR-001`, plan QR yes / NFC no / ID card yes),
add its name to U's dnsmasq (`scripts/render-dnsmasq.sh` + `names.env`), copy the
licence key shown once into `tmp/tour_license.txt` (git-ignored), and add the
names to W's hosts file (or router DNS).

## 2. Configuration (untracked, never committed)

Create `tmp/visible-tour.env.json` (git-ignored):

```json
{
  "date": "2026-12-24",
  "cc_url": "https://www.control.zenova.test",
  "school_url": "https://www.tour-school.zenova.test",
  "school_code": "TOUR-001",
  "license_key_file": "tmp/tour_license.txt",
  "cc_admin": { "email": "admin@zenova.app", "password": "<CC admin password>", "totp_secret": "<BASE32 secret>" },
  "school_admin": { "email": "admin@tour.zenova.app", "password": "<chosen at activation>" },
  "teacher": { "email": "teacher@tour.zenova.app", "password": "<chosen>" }
}
```

`tmp/u_now.txt` must contain U's Unix time in seconds (`ssh john@192.168.1.2 date +%s > tmp/u_now.txt`),
because the W clock may differ and the MFA code must match U's clock.

## 3. Run

From the repo root on W (normal PowerShell, a desktop session):

```powershell
node e2e/visible-tour/visible-tour.mjs
```

## 4. What the run does

| Step | Story item | Evidence |
|------|-----------|----------|
| a | Open the Control Center, log in with MFA, show the schools list | `a-cc-schools.png` |
| b | School record and licence (key never shown unmasked in evidence) | `b-cc-school-list.png` |
| c | Open the new school: not activated, empty → activate with the real key (wrong key is covered in the B2 rehearsal, `tmp/round3-evidence/2026-12-22/school/`) | `c-school-fresh.png`, `c-school-activated.png` |
| d | Back in the Control Center: heartbeat visible | `d-cc-heartbeat.png` |
| e | Setup wizard: academic year → grades → sections → subjects → first teacher → complete | `e-wizard-complete.png` |
| f | Admin dashboard with real school data | `f-dashboard.png` |
| g | Fees page (invoice → payment → receipt is exercised end to end in B2.5 evidence `b2c-results.json`) | `g-fees.png` |
| h | Suspend from the Control Center, school shows the block message, resume | operator click + `h-cc-suspend.png` (machine check: B3 matrix row 6/7) |
| i | Enable NFC in the licence from the Control Center, school picks it up after heartbeat | operator click + `i-cc-features.png` (machine check: B3 matrix row 5) |
| j | Mobile app flow on W (Expo web export, and phone checklist) | see `docs/MOBILE_APP_TEST_PLAN.md` |

Each step shows a blue banner at the top of the page, takes a screenshot and
asserts a real condition (page text, URL). Results go to
`tmp/round3-evidence/<date>/visible-tour/results.json` and `index.html`; the
video is in `video/`. The browser stays open at the end with the Control Center
and the school in two tabs.

## 5. Honest status

- The script was **not run on W with the system trust store** in this round:
  W's hosts file and certificate store are changed by the user (sections 1.1,
  1.2), and a display session on W was not available to the agent.
- The same flows were rehearsed headless (debug TLS with
  `ignoreHTTPSErrors` and `--host-resolver-rules`) against the real U and S;
  those results are in `tmp/round3-evidence/2026-12-22/` and are reported in
  `docs/ROUND3_REPORT.md`.
- Steps h, i and j need an operator action in the Control Center UI / on the
  phone; the machine-checked equivalents are in the B3 matrix and Part D.
