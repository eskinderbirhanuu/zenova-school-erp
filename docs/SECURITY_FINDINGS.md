# Security findings — secrets and rotation

No secret value is repeated in this file. Files are named only so the owner can
rotate the leaked value. Do not commit credentials, keys or tokens.

## Rotation required for tracked files

- `ROTATE: .env.local-test` — local test environment file (untracked, chmod 600) holds SSH, Control Center, licence and school passwords/tokens used in the two-machine run. Rotate the U login password and test admin passwords; keep the file out of git.
- `ROTATE: deploy/.license-e2e-key` — local E2E key file in the working tree; added to `.gitignore`, rotate if it was ever shared.
- `ROTATE: backend/app/services/license_crypto.py` — earlier history contains a fallback fingerprint/secret constant path; verify the production deployment uses its own keys and rotate any test keys from this run.
- `ROTATE: docs/SECURITY_FINDINGS.md` — this file only lists file names; no values.
- `ROTATE: docs/ai-engineering/2026-08-24_ENGINEERING_REPORT.md` — earlier revision contained a plaintext test login/password; the value was removed on 2026-12-19, rotate the password if the host is still reachable.

## Checked during item 14 (no leak found)

- Customer image: `/app/keys` absent, no `*.pem` in the image, `coreval.so` loads.
- Container logs: zero private-key markers (`BEGIN PRIVATE KEY`, `BEGIN RSA PRIVATE KEY`, `license_private.pem`).
- Repository: no tracked `.pem`, `.key` or `.p12` files; `release/verify-package.sh` only contains marker strings for its scan.
- Unauthenticated admin endpoints return 401; state-changing school endpoints require CSRF; CC public heartbeat is rate-limited (60 per 300 s).

## Not covered

- TLS between W and U was plain HTTP on the LAN; do not expose ports 8001/8002/3001 beyond the test LAN.
- MFA is not implemented on the Control Center; protect the admin account with a strong password and network isolation.
- Test credentials in `tmp/` (SSH helper, tokens, licence keys) are untracked; delete `tmp/` artifacts after the test.
