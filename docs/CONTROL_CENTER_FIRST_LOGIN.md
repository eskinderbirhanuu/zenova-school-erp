# Control Center — first login, password and MFA (step by step)

This guide is for the owner of the ZENOVA Control Center. No passwords are
written in this file. New passwords and MFA secrets live only in the
authenticator app and in the one-time file on the server (mode 600).

## 0. What changed (and why you could not log in)

Before this change the Control Center had **no user account** and **no way to
look up the password**: it used one environment variable
(`CC_ADMIN_EMAIL` / `CC_ADMIN_PASSWORD`) set by whoever deployed it, and a
shared TOTP secret in `CC_TOTP_SECRET`. If you did not have that value, there
was nothing on screen that told you which username to use or how to enroll an
authenticator app.

Now the Control Center has a real **super admin account** in its database,
created by a command run on the server. The first login always goes through:

1. one-time password (from the server file) →
2. set your own password →
3. set up an authenticator app (QR code or manual key) →
4. save 10 one-time recovery codes (shown once).

After that, login needs your password **and** the 6-digit code from your app
(or one recovery code if the phone is lost).

## 1. Where things are

| Item | Value |
|---|---|
| Control Center URL | `https://www.control.zenova.test/` (see `docs/DOMAIN_AND_ACCESS.md` for the LAN fallback) |
| Server (U) | Ubuntu server `10.152.48.6`, SSH user `john` |
| Username | `admin@zenova.app` |
| One-time password file | `~/zenova-deploy/FIRST_LOGIN.txt` on U (symlink to `first-login/FIRST_LOGIN.txt`, owner `john`, mode 600) |
| Stack folder on U | `~/zenova-deploy` (Docker Compose project `zenova-u`) |

## 2. Read your one-time password on the server

SSH to U as `john` and run:

```bash
cd ~/zenova-deploy
cat FIRST_LOGIN.txt
```

The file shows the URL, the username `admin@zenova.app`, the one-time password
and what to do. **Delete the file after you finish the first login:**

```bash
rm -f ~/zenova-deploy/FIRST_LOGIN.txt
```

(To keep the file private, leave it readable only by you: `chmod 600`.)

## 3. Log in and set your password

1. Open the Control Center URL in a browser.
2. Email: `admin@zenova.app`.
3. Password: the one-time password from the file. Leave the authenticator code
   empty at this first step.
4. Click **Sign In**. The **Set a new password** page opens.
5. Type a new password (at least 12 characters; use at least three of:
   lowercase, uppercase, digits, symbols; it must not contain the account name)
   and confirm it.
6. Click **Save password & continue**.

The one-time password stops working after this step.

## 4. Set up your authenticator app (MFA)

1. On your phone install an authenticator app (Google Authenticator, Microsoft
   Authenticator, Authy, or any TOTP app).
2. The next page shows a **QR code** and a **manual setup key**.
   Scan the QR code with the app. If the camera does not work, type the manual
   setup key into the app (time-based, 6 digits, 30 seconds).
3. Type the 6-digit code shown by the app into **6-digit code from your app**
   and click **Verify and enable MFA**.
4. The next page shows **10 recovery codes**. They are shown **only once**.
   Save them somewhere safe (password manager or printed paper). Each code
   works for exactly one login if your phone is lost.
5. Tick **I have saved these recovery codes** and click
   **Continue to dashboard**.

From now on, every login asks for the password and the 6-digit code. You can
click **Use a recovery code instead** on the login page if the phone is lost.

## 5. If you lose your phone or your password (break-glass, server access only)

These commands run on U as `john`. They refuse to do anything if the account
does not exist, and they never print the password into logs.

**Reset the password** (creates a new one-time password in
`~/zenova-deploy/FIRST_LOGIN.txt`; MFA stays as it is):

```bash
cd ~/zenova-deploy
docker compose exec -T cc-backend python -m app.cli reset-admin-password \
  --email admin@zenova.app --owner 1000:1000
```

**Reset MFA** (removes the authenticator secret and all recovery codes; the
next login asks to enroll an authenticator app again):

```bash
cd ~/zenova-deploy
docker compose exec -T cc-backend python -m app.cli reset-mfa --email admin@zenova.app
```

**Check the state** (never shows secrets):

```bash
cd ~/zenova-deploy
docker compose exec -T cc-backend python -m app.cli status
docker compose exec -T cc-backend python -m app.cli list-admins
```

If you already have a password but lost the phone: run `reset-mfa ...`, log in
with your password, and enroll the new phone (no password change is needed
after `reset-mfa`).

## 6. First-time setup from scratch (new server)

Only needed when the database has no super admin yet. The command **refuses**
to create a second super admin; use `reset-admin-password` for an existing one.

```bash
cd ~/zenova-deploy
docker compose exec -T cc-backend python -m app.cli create-admin \
  --email admin@zenova.app --owner 1000:1000
```

This writes the one-time password to `~/zenova-deploy/FIRST_LOGIN.txt`
(mode 600) and prints it once to the terminal unless you add `--quiet`.

## 7. Safety rules that are enforced

- **Setup tokens are limited.** After the one-time password, the server issues a
  token that can only change the password or set up MFA. It cannot open
  customers, licences or monitoring.
- **MFA is required.** A correct password alone never opens the Control Center
  after enrollment.
- **Recovery codes** are stored as bcrypt hashes only; each one is removed the
  first time it is used.
- **The TOTP secret** is encrypted in the database with a key derived from
  `SECRET_KEY`; a database dump alone does not reveal it.
- **Lockout:** 5 wrong password or code attempts lock the account for 15
  minutes (`ADMIN_LOCKOUT_ATTEMPTS`, `ADMIN_LOCKOUT_MINUTES`). The server also
  keeps the per-IP login rate limit (10 failed logins in 5 minutes → HTTP 429).
- **Audit:** password change, MFA setup/enrollment, login (with method) and
  account lockout are written to the Control Center audit log — never with
  passwords, codes or secrets.
- **A second super admin cannot be created by the CLI.** One super admin
  account exists today; the `--email` value is non-secret and is
  `admin@zenova.app`.
- **The old environment admin is switched off** once a database super admin
  exists. `CC_ADMIN_EMAIL` / `CC_ADMIN_PASSWORD` / `CC_TOTP_SECRET` are kept
  only so existing deployments without a database admin keep working until
  they run `create-admin`.

## 8. Not included (honest limits)

- Only one super admin account exists (no separate named staff accounts yet).
  The database has a `role` column ready for that next step.
- No self-service "forgot password" over email or SMS (offline-first design):
  recovery needs server access as shown above.
- Recovery codes are not regenerated automatically; after 10 uses (or if you
  suspect they leaked) run `reset-mfa` and enroll again.

## 9. Proof

Browser proof on the live server (Playwright, headless Chromium), 10/10 steps
passed on 2026-12-20. Screenshots in `docs/ui/cc-login/`:

| File | Shows |
|---|---|
| `01-login.png` | Login page |
| `02-set-new-password.png` | Forced password change after the one-time password |
| `03-mfa-setup.png` | QR code + manual setup key |
| `04-recovery-codes.png` | 10 recovery codes (shown once) |
| `05-dashboard.png` | Dashboard after enrollment |
| `06-dashboard-after-totp-login.png` | Login with password + TOTP code |
| `07-password-only-refused.png` | Password-only login refused ("Authenticator code required") |
| `08-dashboard-after-recovery-login.png` | Login with a one-time recovery code |
| `09-mfa-verify-after-reset.png` | MFA step after a CLI password reset |
| `10-dashboard-after-cli-reset.png` | Dashboard after the reset flow |

The MFA key and recovery codes visible in the screenshots were revoked at the
end of the test by `reset-admin-password` + `reset-mfa`; `FIRST_LOGIN.txt` was
then regenerated with a fresh one-time password for the owner.

Automated tests: `control-center/backend/tests/test_admin_bootstrap_mfa.py`
(15 tests: bootstrap, CLI idempotency, password rules, MFA setup/confirm,
recovery-code single use, lockout, break-glass resets, audit, env fallback).
