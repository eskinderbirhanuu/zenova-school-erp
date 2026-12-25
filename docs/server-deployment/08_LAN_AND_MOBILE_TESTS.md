# 08 — LAN and Mobile Tests

**Status: plan — to be executed in Phase 8, after deployment.** Results go into `09_DEPLOYMENT_RESULTS.md`.

Test target: `https://192.168.128.140` (ERP) and `https://192.168.128.140:8443` (Control Center), from devices on `192.168.128.0/24`.
Every device must use the **server's LAN address**, never `localhost` and never `127.0.0.1`.

## 1. Devices

| Device | Role | Notes |
|---|---|---|
| Windows PC `192.168.128.157` | Administrator workstation | Full admin flows + Control Center |
| Second computer on the same LAN | Ordinary staff client | Proves it is not machine-specific |
| Physical Android phone on the same Wi-Fi | Parent/student/teacher portal | APK build from `mobile-app/` |
| Server itself | Control comparison | `curl` from the host for baseline responses |

## 2. Pre-checks (per device)

- [ ] `ping 192.168.128.140` succeeds
- [ ] `https://192.168.128.140` loads (certificate warning accepted or certificate trusted)
- [ ] no DNS/name resolution dependency: the URL is the raw IP
- [ ] device has no cached service worker from a previous deployment (hard reload / clear site data)

## 3. ERP web checks (per browser device)

| # | Check | Pass condition |
|---|---|---|
| W1 | Login page renders (not a blank/black screen) | form visible, no console errors on hydration |
| W2 | Login as admin | lands on the admin dashboard |
| W3 | Role-based navigation | admin sees admin menu; teacher/parent/student see only their own |
| W4 | Dashboard widgets load | metrics populate, no "Something went wrong" |
| W5 | Student search | results render, pagination works |
| W6 | Attendance | mark/fix within the Ethiopian-time window (08:00–10:00 EAT), or expect the documented 403 outside it |
| W7 | File upload | document uploads and appears in the student record |
| W8 | File download / PDF viewing | report card opens in the browser viewer |
| W9 | Notifications | bell shows items; WebSocket connects (`wss://192.168.128.140/api/v1/ws`) |
| W10 | Session persistence | reload and a new tab keep the session; logout clears it |
| W11 | Unauthorised access | a parent URL typed by an admin (or vice versa) is redirected, not served |
| W12 | Direct API call without cookies | `401`, never data |

## 4. Android checks

Install the release APK (`mobile-app/android/app/build/outputs/apk/release/app-release.apk`) and:

| # | Check | Pass condition |
|---|---|---|
| A1 | School resolution | enter School ID → branding (logo/colours) loads from the Control Center |
| A2 | Login over LAN | succeeds against `https://192.168.128.140`, **not** localhost |
| A3 | TLS | connection accepted (certificate trusted/installed on the device) — record the exact behaviour |
| A4 | Role home | correct grid for parent/student/teacher |
| A5 | Dashboard/portal data | children, invoices, results load |
| A6 | Student search (teacher) | roster loads for an assigned subject/section |
| A7 | Attendance marking | works in-window; offline queue drains when back online |
| A8 | File upload/download | receipt/document opens in the device viewer |
| A9 | Notifications | in-app inbox loads; push only if `FEATURE_PUSH` is enabled |
| A10 | Session persistence | app killed and reopened keeps the session (refresh token) |
| A11 | Wrong password | rejected, no session created |
| A12 | Unauthorised role | parent cannot open teacher endpoints (403) |

## 5. Control Center checks

- [ ] `https://192.168.128.140:8443` loads and requires login
- [ ] the school appears in the customer list with its licence state
- [ ] licence suspend → ERP rejects within one cache TTL; renew → ERP accepts
- [ ] update/audit pages load
- [ ] **negative:** `http://192.168.128.140:8001` and `:8002` are **not** reachable from any LAN device

## 6. Network isolation checks

| # | Check | Expected |
|---|---|---|
| N1 | `nmap`/`nc` from the Windows PC to 5432, 6379, 8000, 8001, 8002 | closed / filtered |
| N2 | `ss -tlnp` on the server | only 22, 80, 443, 8443 (+ DNS stub) |
| N3 | router port-forward table | no rule pointing at `192.168.128.140` |
| N4 | server suspends? | close the lid → SSH stays alive (logind fix in effect) |
| N5 | reboot | all 12 containers healthy without manual action |

## 7. Recording results

For each row: **PASS / FAIL / SKIP** plus one line of evidence (status code, screenshot name, log excerpt without secrets). A skipped row needs a reason; "could not test" is a finding, not a pass.
