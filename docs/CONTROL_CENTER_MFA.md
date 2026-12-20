# Control Center MFA (TOTP) — design and operation

Status: implemented and covered by automated tests. Live verification on U is
recorded in `docs/TWO_MACHINE_TEST_REPORT.md`.

> **Update 2026-12-20 — per-account first-login flow (preferred).** The
> Control Center now has DB-backed staff accounts created with
> `python -m app.cli create-admin --email admin@zenova.app`. Each account has
> its own Fernet-encrypted TOTP secret, 10 bcrypt-hashed one-time recovery
> codes, forced password change at first login and per-account lockout. The
> enrollment is done in the browser (QR code + manual key) — see
> `docs/CONTROL_CENTER_FIRST_LOGIN.md`. The shared-secret environment mode
> described below still works when the database has **no** super admin
> (rollout compatibility) and is what the automated legacy tests cover.

## Goal

A leaked Control Center admin password must not be enough to issue, renew,
suspend or revoke school licences. The Control Center has one environment-based
admin account (no user table), so the second factor is a shared RFC 6238 TOTP
secret held by the operator's authenticator app.

## Design

- **Secret:** `SUPER_ADMIN_TOTP_SECRET` (base32, at least 16 characters, A-Z and
  2-7). In `production` the backend refuses to start when it is missing or
  malformed (`control-center/backend/app/config.py`), in the same way it
  requires a strong `LICENSE_SERVER_ADMIN_PASSWORD`.
- **Login:** `POST /api/v1/auth/login` accepts `{email, password, totp_code}`.
  The password is checked first, then the 6-digit code. Missing, malformed,
  wrong or already-used codes answer `401 Invalid authenticator code` and count
  as a failed login against the existing per-IP rate limit (10 failures / 5
  minutes → `429`).
- **Verifier:** `control-center/backend/app/services/totp.py` uses only the
  Python standard library (HMAC-SHA1, 30 s step, 6 digits, ±1 step window for
  clock drift). A code accepted once is rejected again inside its step
  (in-memory replay cache).
- **UI:** the login screen has an "Authenticator code (6 digits)" field and
  sends it as `totp_code`; a wrong code shows a generic message that does not
  reveal whether the password or the code was wrong.
- **Enrolment (manual, one admin):** generate a secret on a trusted machine,
  add it to the authenticator app as a time-based key, set it in the U host's
  `.env` as `CC_TOTP_SECRET` (the compose file passes it as
  `SUPER_ADMIN_TOTP_SECRET`), then recreate the backend container.

  ```bash
  python -c "import base64, secrets; print(base64.b32encode(secrets.token_bytes(20)).decode().rstrip('='))"
  ```

  Do not write the secret into a document, ticket or chat. Keep the U `.env`
  file mode 600.

## Limits (documented, not hidden)

- There is one shared admin identity, so TOTP does not give per-staff accounts
  or per-person audit trails. Per-user accounts are a larger change.
- No backup codes. If the authenticator is lost, an administrator with access
  to the U host rotates `CC_TOTP_SECRET` and re-enrols.
- The replay cache is in memory and resets on restart; the 30-second window is
  short and the login rate limit still applies.
- TOTP is sent in the request body. On the current plain-HTTP LAN path it can
  be observed by someone on the same network. This is why the LAN HTTPS plan in
  `docs/E2E_TEST_RUNBOOK.md` is the next step.

## Tests

- `control-center/backend/tests/test_totp_mfa.py`: RFC 6238 test vectors,
  replay rejection, missing/wrong code refusal, password still required.
- `control-center/backend/tests/test_config_guards.py`: production refuses a
  missing or malformed TOTP secret.
