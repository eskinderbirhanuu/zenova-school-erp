# Contract tests — ZENOVA mobile app vs live school stack + Control Center

Verifies **every endpoint the app calls** (`mobile-app/src/services/*`) against
the real backend: status codes, response shapes (compared to the app's
TypeScript interfaces), error envelopes (401/403/404/422/429), auth
requirements, CSRF rules and tenant isolation.

## One-command re-run

```bash
cd mobile-app
npm run test:contract
```

Prerequisites:

- The school stack is reachable (default `http://localhost:19480`; override via
  the secrets file `stack_url`).
- The Control Center is reachable (secrets `cc`, `https://192.168.1.240`) and
  its local root CA is trusted by Node:

```bash
export NODE_EXTRA_CA_CERTS=/path/to/zenova-local-root.crt   # never disable TLS
```

- Secrets file at `%TEMP%\opencode\oca_app_test_secret.json` (Windows default;
  override with `--secrets <path>` or `ZENOVA_APP_E2E_SECRETS`). It holds
  session cookies, fixture ids and throwaway credentials — mode 0600, never
  committed, never printed.
- Clear the school stack's Redis rate-limit keys before a run
  (`redis-cli --scan --pattern 'ratelimit:*' | xargs del`) — all requests share
  one peer IP behind nginx.

## Suites (order matters)

| suite | covers |
|---|---|
| `auth` | login / me / refresh / logout / csrf-token, 401 envelopes |
| `parent` | parent-portal + parent-payments endpoints, make-payment |
| `student` | student-portal dashboard/finance/documents, assignments, exams, QR |
| `teacher` | subjects/roster/timetable/attendance/marksheet, attendance window |
| `notifications` | notifications/messages/announcements/config features |
| `mfa` | setup/verify/backup-codes/disable + MFA login + FINANCE bootstrap |
| `cc` | CC public config/resolve/partners + staff login/verify/monitoring |
| `isolation-errors` | cross-tenant 404s, 403 PERM_001, 404/422/400/401 shapes, 402/500 notes |
| `ratelimit-last` | 429 via 11 invalid refresh attempts — **must be last** |

`ratelimit-last` trips the `ratelimit:auth:<ip>` bucket (10/60s), which
self-expires after 60 seconds. The login limiter (5/300s) is deliberately
never tripped.

## Fixtures

- `fixtures/provision_isolation.py` — idempotent tenant-isolation + MFA fixture
  provisioner; run inside the school backend container (`docker cp` + `docker
  exec`), needs a spec JSON with passwords/emails, prints one JSON line of ids.
- CC staff fixture: throwaway `StaffUser` (role `super_admin`, TOTP enabled)
  provisioned directly in the CC database; credentials live only in the secrets
  file under `cc.staff`.

## Exit codes

`0` all checks pass · `1` any check failed · `2` setup error (missing secrets,
unknown suite, ratelimit-last not last).

## Notes

- 402 `Payment Required`: no backend code path produces it — documented N/A.
- 500: envelope `{detail:"Internal server error", code:INTERNAL_SERVER_ERROR,
  request_id}` per the global exception handler; no intentional trigger.
- `GET /qr/{uuid}` itself has no licence gate (the QR feature gates
  `/qr/generate*` and `/students/me/qr`); recorded honestly.
