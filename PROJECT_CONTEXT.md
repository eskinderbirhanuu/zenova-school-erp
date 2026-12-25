# ZENOVA — Project Context

**Last updated:** 2026-09-21 (GLM-5.3 engineering sessions)

## Architecture (as implemented, verified from code)

```
Control Center (control-center/)          License Server (license-server/)
  FastAPI :8000 /api/v1                     FastAPI :8001 /api/v1
  auth(JWT bearer) customers licenses       auth(admin/school JWT) licenses
  updates monitoring health partners        schools admin monitoring
  sqlite/postgres                           sqlite (zenova_cloud.db)
        │ create customer → generate_license_on_server()
        └──────────────► License Server ◄────── heartbeat (HMAC) ───────┐
                                                                         │
School ERP backend (backend/)                                            │
  FastAPI :8000 /api/v1, ~90 models, 565+ tests                          │
  license enforcement: startup .lic verify → cloud verify → Redis cache  │
  require_licensed_feature guards NFC/QR/import (backend-enforced)       │
  TenantMiddleware + JWT-derived school_id scoping                       │
        └────────────────────────────────────────────────────────────────┘

School ERP frontend (frontend/)  — Next.js, cookie+CSRF auth, tsc clean
mobile-app/ — Expo (parent/student/teacher portals)
```

## License authority (who owns what)

| Concern | Owner |
|---|---|
| Key generation & lifecycle state | License Server |
| Customer/school business records | Control Center (mirror of license state) |
| Runtime enforcement | School ERP backend (never trusts frontend) |
| Offline authority | Signed `.lic` file (RSA-2048 PSS) + env-aware grace (45/30/15/7 days) |
| Remote control | Heartbeat `ControlDirective` (suspend/force_verify) |

## Heartbeat authentication scheme (current)

```
signature = HMAC-SHA256(secret, "{timestamp}|{server_id}|" + canonical_json(body))
headers:  X-Server-ID, X-Timestamp, X-HMAC-Signature
receivers reject: stale timestamp (>10 min old), clock skew >5 min,
                  server_id mismatch, tampered body
legacy (school_code-only) signatures: accepted with warning, deprecated
```

## Secrets & configuration

- `SECRET_KEY` required (fail-fast in prod everywhere); `LICENSE_PRIVATE_KEY` env or gitignored `backend/keys/license_private.pem`; CC admin password: set `SUPER_ADMIN_PASSWORD_HASH` (bcrypt) in production — plaintext fallback is constant-time compared.
- Local data files (`*.db`) are gitignored as of 2026-09-21.

## Test suites (all executed 2026-09-21)

| Suite              | Command                                                | Result     |
| ------------------ | ------------------------------------------------------ | ---------- |
| School ERP backend | `cd backend && python -m pytest tests/`                | 572 passed |
| Control Center     | `cd control-center/backend && python -m pytest tests/` | 39 passed  |
| License Server     | `cd license-server && python -m pytest tests/`         | 11 passed  |
| Frontend types     | `cd frontend && npx tsc --noEmit`                      | 0 errors   |

## Known open items

1. Tenant contextvar layer (`core/tenant.py`) unused by services — adopt or remove (SEC-03).
2. CC license-key format differs from LS V2 format (cosmetic; both validated cross-side).
3. Live revoke-propagation drill across all three services (integration env) — UNVERIFIED.
4. Frontend module-level Playwright E2E — UNVERIFIED this cycle.

## Detailed reports

- `docs/ai-review/ZENOVA_FULL_CODE_REVIEW.md`
- `docs/ai-review/ZENOVA_IMPLEMENTATION_STATUS.md`
- `docs/ai-review/ZENOVA_SECURITY_AUDIT.md`
- `docs/ai-review/ZENOVA_LICENSE_AUDIT.md`
