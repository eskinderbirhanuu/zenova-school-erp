# Two-machine licence test plan

Machines:
- U (Ubuntu, 10.152.48.6): Control Center + licence server (+ Postgres).
- W (Windows, 10.152.48.210): School ERP customers installed through
  `school-erp/install.sh`, plus a second independent school stack.

Baseline tests (recorded before fixes, logs in `tmp/baseline/`):
- school backend 1013 passed; Control Center backend 127 passed; licence server 39 passed.

Matrix (evidence is recorded in `docs/TWO_MACHINE_TEST_REPORT.md`):

| # | Test | Evidence to capture |
|---|---|---|
| 1 | Create "Test School 1" in Control Center UI/API; issue licence (plan, seats, modules, expiry) | UI/API response (key redacted), licence rows on U |
| 2 | Activate W with the key through installer; verify CC shows active, machine bound, heartbeat from W IP | installer replies, CC fleet/heartbeat row, logs |
| 3 | Feature gates: licensed features work; unlicensed blocked with clear message | API calls for NFC/QR/import/ID card with licence and without module |
| 4 | Student limit: exceed seat limit | 409 error text, counts |
| 5 | Wrong key, tampered key, other-school key, malformed key | each reply text (no stack trace/secrets) |
| 6 | Heartbeat picks up CC change (extend expiry / reduce modules) | CC change, school state/log after forced heartbeat |
| 7 | Suspend / resume from CC | school lock response/flag, data still present, resume restores |
| 8 | Expiry + grace period view-only | authority expiry, school status/banner, view-only reads vs blocked writes |
| 9 | Offline: stop authority/unreachable network; inside window keeps working, after reconnect syncs; reboot W | grace message, recovery, reboot result |
| 10 | Control Center restart/reboot on U; W recovers | container restart/health, W verification after |
| 11 | Clone: copy licence to second instance/machine | policy result and message |
| 12 | Second school: create Test School 2, independent stack, own key; keys cannot cross schools | two stacks, two licences, isolation, cross-key rejection |
| 13 | Time skew on W (minutes/hours) | licence check message, clock-rollback refusal |
| 14 | Security: no private key on school; rate limits; no secrets in logs/responses; admin login required; LAN-only exposure | image check, 429 test, grep logs, unauthenticated 401 |
| 15 | App path: `POST /api/v1/public/schools/resolve` resolves Test School 1 to W's API URL | resolve JSON, gap if W local URL is missing |

Test-only settings: none added to production builds. The only test actions are API
calls and database updates on Machine U used to shorten expiry/grace windows.
