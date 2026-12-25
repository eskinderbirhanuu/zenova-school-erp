# ZENOVA Antigravity — Secrets Requiring Rotation

**Lane:** Antigravity (read-only auditor)
**Rule:** Record only file path, line range, secret type, and "ROTATE". Never record
secret values. Never copy or print secret contents.

## Locations containing secrets (paths only)

| # | File path | Line range | Secret type | Action |
|---|---|---|---|---|
| 1 | `backend/.env` | 1-19 | DATABASE_URL password, SECRET_KEY, MASTER_SETUP_KEY, ALLOWED_ORIGINS | ROTATE |
| 2 | `backend/.env.example` | 1-50 | DATABASE_URL password template, SECRET_KEY template | ROTATE |
| 3 | `deploy/.env.vps.example` | 1-50 | DB_PASSWORD, REDIS_PASSWORD, SECRET_KEY, SYNC_SECRET, MASTER_SETUP_KEY, ZENOVA_LICENSE_KEY | ROTATE |
| 4 | `deploy/.env.cc.example` | 1-50 | CC_DB_PASSWORD, CC_SECRET_KEY, CC_ADMIN_PASSWORD | ROTATE |
| 5 | `deploy/.env.school.example` | 1-50 | DB_PASSWORD, REDIS_PASSWORD, SECRET_KEY, SYNC_SECRET, ZENOVA_LICENSE_KEY | ROTATE |
| 6 | `deploy/.env.org.example` | 1-50 | DB_PASSWORD, REDIS_PASSWORD, SECRET_KEY, SYNC_SECRET | ROTATE |
| 7 | `deploy/docker-compose.vps.yml` | environment blocks | DB_PASSWORD, REDIS_PASSWORD, SECRET_KEY, SYNC_SECRET references | ROTATE |
| 8 | `deploy/docker-compose.cc.yml` | environment blocks | CC_DB_PASSWORD, CC_SECRET_KEY references | ROTATE |
| 9 | `deploy/install.sh` | — | Generates `.env.vps` with random passwords | ROTATE |
| 10 | `security-tests/.env.local-test` | 1-30 | DATABASE_URL password, SECRET_KEY, SYNC_SECRET, MASTER_SETUP_KEY (test-only, gitignored) | ROTATE |
| 11 | `docs/README.md` | Login Credentials table | Super admin email + password, demo license keys | ROTATE |
| 12 | `docs/README.md` | Demo Licenses table | Main + branch license keys | ROTATE |
| 13 | `backend/app/config.py` | KNOWN_WEAK_KEYS | Known weak/placeholder SECRET_KEY values | ROTATE |
| 14 | `backend/app/config.py` | KNOWN_PLACEHOLDER_SYNC_SECRETS | Known placeholder SYNC_SECRET values | ROTATE |
| 15 | `control-center/backend/` | — | Control Center backend secrets (separate .env) | ROTATE |
| 16 | `license-server/` | — | License server secrets | ROTATE |

## Notes
- `security-tests/.env.local-test` is gitignored (`*.env.local` + `.env.local-test` patterns).
- `deploy/.env.vps`, `deploy/.env.cc`, `deploy/.env.license` are gitignored.
- Production `.env` files must never be committed — only `.example` templates are tracked.
- README.md contains committed demo credentials and license keys — these must be rotated and
  removed from tracked documentation before any production release.
