"""Control Center first login: CLI bootstrap, forced password change, MFA
enrollment (TOTP + one-time recovery codes), recovery login and lockout."""
import json
import os
import stat
import time

import pytest
from fastapi.testclient import TestClient

from app import cli
from app.api.v1.endpoints import auth as auth_module
from app.config import settings
from app.models.audit_log import AuditLog
from app.models.staff import StaffUser
from app.services import admin_auth, totp

ADMIN_EMAIL = "admin@zenova.app"
STRONG_NEW_PASSWORD = "Brand-New-Passw0rd!2026"


@pytest.fixture(autouse=True)
def _clean_auth_state():
    auth_module._login_failures.clear()
    totp.reset_replay_cache()
    yield
    auth_module._login_failures.clear()
    totp.reset_replay_cache()


@pytest.fixture
def client():
    from app.main import app

    return TestClient(app)


def _bearer(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def _login(client, email, password, **extra):
    return client.post("/api/v1/auth/login", json={"email": email, "password": password, **extra})


def _next_code(secret: str, step_offset: int = 0) -> str:
    """TOTP code for now + step_offset*30s (stays inside the ±1 step window)."""
    return totp.totp_code(secret, timestamp=time.time() + step_offset * 30)


class TestBootstrapHelper:
    def test_bootstrap_creates_first_admin_and_refuses_second(self, db_session):
        user, password = admin_auth.bootstrap_admin(db_session, ADMIN_EMAIL)
        assert user.email == ADMIN_EMAIL
        assert user.role == "super_admin"
        assert user.must_change_password is True
        assert user.totp_enabled is False
        assert len(password) == 20
        assert admin_auth.verify_password(password, user.password_hash)

        with pytest.raises(ValueError) as exc:
            admin_auth.bootstrap_admin(db_session, "second@zenova.app")
        assert "already exists" in str(exc.value)
        assert db_session.query(StaffUser).count() == 1

    def test_password_generator_has_required_classes(self):
        for _ in range(20):
            pw = admin_auth.generate_password()
            assert any(c.isupper() for c in pw)
            assert any(c.islower() for c in pw)
            assert any(c.isdigit() for c in pw)
            assert any(c in "!@#%+=" for c in pw)

    def test_validate_new_password_rules(self):
        assert admin_auth.validate_new_password("short", ADMIN_EMAIL)
        assert admin_auth.validate_new_password("alllowercase1234", ADMIN_EMAIL)
        assert admin_auth.validate_new_password("Password12345", ADMIN_EMAIL, "Password12345")
        assert admin_auth.validate_new_password("admin-New-Passw0rd!", ADMIN_EMAIL)
        assert admin_auth.validate_new_password(STRONG_NEW_PASSWORD, ADMIN_EMAIL) is None


class TestCliBootstrap:
    def test_create_admin_writes_owner_only_file_and_refuses_second(self, db_session, tmp_path, monkeypatch, capsys):
        monkeypatch.setattr(cli, "_session", lambda: db_session)
        out = tmp_path / "FIRST_LOGIN.txt"

        rc = cli.main(["create-admin", "--email", ADMIN_EMAIL, "--output", str(out), "--quiet"])
        assert rc == 0
        text = out.read_text(encoding="utf-8")
        assert ADMIN_EMAIL in text
        assert "Password:" in text
        assert "--quiet" in capsys.readouterr().out
        if os.name != "nt":
            assert stat.S_IMODE(out.stat().st_mode) == 0o600

        password = [ln for ln in text.splitlines() if ln.startswith("Password:")][0].split(":", 1)[1].strip()
        assert len(password) == 20
        user = admin_auth.find_user(db_session, ADMIN_EMAIL)
        assert admin_auth.verify_password(password, user.password_hash)

        # Second create must refuse and must not create another account.
        rc2 = cli.main(["create-admin", "--email", "other@zenova.app", "--output", str(out)])
        assert rc2 == 1
        assert db_session.query(StaffUser).count() == 1
        assert "already exists" in capsys.readouterr().err

    def test_cli_without_quiet_prints_password_once(self, db_session, tmp_path, monkeypatch, capsys):
        monkeypatch.setattr(cli, "_session", lambda: db_session)
        out = tmp_path / "first.txt"
        rc = cli.main(["create-admin", "--email", ADMIN_EMAIL, "--output", str(out)])
        assert rc == 0
        stdout = capsys.readouterr().out
        password = [ln for ln in out.read_text(encoding="utf-8").splitlines()
                    if ln.startswith("Password:")][0].split(":", 1)[1].strip()
        assert password in stdout

    def test_reset_password_and_reset_mfa_cli(self, db_session, tmp_path, monkeypatch, capsys):
        monkeypatch.setattr(cli, "_session", lambda: db_session)
        admin_auth.bootstrap_admin(db_session, ADMIN_EMAIL)
        out = tmp_path / "FIRST_LOGIN.txt"
        assert cli.main(["reset-admin-password", "--email", ADMIN_EMAIL, "--output", str(out), "--quiet"]) == 0
        text = out.read_text(encoding="utf-8")
        assert "password reset" in text
        user = admin_auth.find_user(db_session, ADMIN_EMAIL)
        assert user.must_change_password is True

        user.totp_secret = "encrypted-placeholder"
        user.totp_enabled = True
        user.recovery_codes = json.dumps(["hash1"])
        user.failed_attempts = 4
        db_session.commit()
        assert cli.main(["reset-mfa", "--email", ADMIN_EMAIL]) == 0
        db_session.refresh(user)
        assert user.totp_enabled is False
        assert user.totp_secret == ""
        assert user.recovery_codes == "[]"
        assert user.failed_attempts == 0

    def test_cli_reports_missing_admin(self, db_session, monkeypatch):
        monkeypatch.setattr(cli, "_session", lambda: db_session)
        rc = cli.main(["status"])
        assert rc == 2
        rc = cli.main(["reset-admin-password", "--email", "nobody@zenova.app"])
        assert rc == 1


class TestFirstLoginFlow:
    def test_full_flow_bootstrap_to_dashboard(self, client, db_session):
        user, one_time = admin_auth.bootstrap_admin(db_session, ADMIN_EMAIL)

        # 1. First login: password accepted, but only a password-change token is issued.
        r = _login(client, ADMIN_EMAIL, one_time)
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["must_change_password"] is True
        assert body["next_step"] == "change_password"
        setup_token = body["access_token"]

        # The setup token cannot reach protected endpoints.
        assert client.get("/api/v1/customers", headers=_bearer(setup_token)).status_code == 401
        assert client.post("/api/v1/auth/verify", headers=_bearer(setup_token)).status_code == 401

        # 2. Password change: wrong current password and weak passwords are rejected.
        r = client.post("/api/v1/auth/change-password", headers=_bearer(setup_token),
                        json={"current_password": "wrong", "new_password": STRONG_NEW_PASSWORD})
        assert r.status_code == 400
        r = client.post("/api/v1/auth/change-password", headers=_bearer(setup_token),
                        json={"current_password": one_time, "new_password": "weak"})
        assert r.status_code == 400
        r = client.post("/api/v1/auth/change-password", headers=_bearer(setup_token),
                        json={"current_password": one_time, "new_password": one_time})
        assert r.status_code == 400

        r = client.post("/api/v1/auth/change-password", headers=_bearer(setup_token),
                        json={"current_password": one_time, "new_password": STRONG_NEW_PASSWORD})
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["next_step"] == "mfa_setup"
        mfa_token = body["access_token"]
        db_session.refresh(user)
        assert user.must_change_password is False

        # The one-time password no longer works.
        assert _login(client, ADMIN_EMAIL, one_time).status_code == 401

        # 3. MFA setup: secret, otpauth URI and QR SVG.
        r = client.post("/api/v1/auth/mfa/setup", headers=_bearer(mfa_token))
        assert r.status_code == 200, r.text
        setup = r.json()
        secret = setup["secret"]
        assert len(secret) >= 16
        assert setup["otpauth_uri"].startswith("otpauth://totp/")
        assert ADMIN_EMAIL.replace("@", "%40") in setup["otpauth_uri"] or ADMIN_EMAIL in setup["otpauth_uri"]
        assert "secret=" in setup["otpauth_uri"]
        # The QR SVG must be a complete standalone SVG (xmlns) so the browser
        # renders it from a data URL in an <img> element.
        assert setup["qr_svg"].lstrip().startswith("<svg")
        assert 'xmlns="http://www.w3.org/2000/svg"' in setup["qr_svg"]

        # Password-change scope cannot start MFA setup.
        r = _login(client, ADMIN_EMAIL, STRONG_NEW_PASSWORD)
        assert r.json()["next_step"] == "mfa_setup"

        # 4. Confirm: wrong code rejected, valid code enables MFA and returns recovery codes.
        r = client.post("/api/v1/auth/mfa/confirm", headers=_bearer(mfa_token), json={"code": "000000"})
        assert r.status_code == 400
        r = client.post("/api/v1/auth/mfa/confirm", headers=_bearer(mfa_token),
                        json={"code": _next_code(secret, 0)})
        assert r.status_code == 200, r.text
        body = r.json()
        codes = body["recovery_codes"]
        assert len(codes) == 10
        assert len(set(codes)) == 10
        access_token = body["access_token"]
        assert client.get("/api/v1/customers", headers=_bearer(access_token)).status_code == 200

        # DB state: secret encrypted at rest, recovery codes stored as hashes only.
        db_session.refresh(user)
        assert user.totp_enabled is True
        assert user.totp_secret and secret not in user.totp_secret
        stored = json.loads(user.recovery_codes)
        assert len(stored) == 10
        assert all(code not in stored for code in codes)
        assert all(h.startswith("$2") for h in stored)

        # 5. Next login requires the second factor.
        r = _login(client, ADMIN_EMAIL, STRONG_NEW_PASSWORD)
        assert r.status_code == 401
        assert "authenticator" in r.json()["detail"].lower()
        r = _login(client, ADMIN_EMAIL, STRONG_NEW_PASSWORD, totp_code="000000")
        assert r.status_code == 401
        r = _login(client, ADMIN_EMAIL, STRONG_NEW_PASSWORD, totp_code=_next_code(secret, 1))
        assert r.status_code == 200, r.text
        assert r.json()["next_step"] == "done"
        full = r.json()["access_token"]
        assert client.get("/api/v1/customers", headers=_bearer(full)).status_code == 200

        # 6. A recovery code works once, then is dead.
        r = _login(client, ADMIN_EMAIL, STRONG_NEW_PASSWORD, recovery_code=codes[0])
        assert r.status_code == 200, r.text
        assert client.post("/api/v1/auth/verify", headers=_bearer(r.json()["access_token"])).status_code == 200
        r = _login(client, ADMIN_EMAIL, STRONG_NEW_PASSWORD, recovery_code=codes[0])
        assert r.status_code == 401
        assert "recovery" in r.json()["detail"].lower()
        db_session.refresh(user)
        assert len(json.loads(user.recovery_codes)) == 9

        # 7. Audit trail recorded the sensitive steps (no secrets in details).
        actions = {a.action for a in db_session.query(AuditLog).all()}
        assert {"auth.password_changed", "auth.mfa_setup_started", "auth.mfa_enrolled", "auth.login"} <= actions
        for row in db_session.query(AuditLog).all():
            assert STRONG_NEW_PASSWORD not in (row.detail or "")
            assert codes[0] not in (row.detail or "")
            assert secret not in (row.detail or "")

    def test_env_admin_disabled_once_db_admin_exists(self, client, db_session):
        admin_auth.bootstrap_admin(db_session, ADMIN_EMAIL)
        r = _login(client, settings.super_admin_email, settings.super_admin_password)
        assert r.status_code == 401

    def test_env_admin_still_works_without_db_admin(self, client):
        r = _login(client, settings.super_admin_email, settings.super_admin_password)
        assert r.status_code == 200, r.text
        token = r.json()["access_token"]
        assert client.get("/api/v1/customers", headers=_bearer(token)).status_code == 200
        me = client.get("/api/v1/auth/me", headers=_bearer(token))
        assert me.status_code == 200
        assert me.json()["legacy_env_admin"] is True

    def test_mfa_confirm_code_cannot_be_replayed_for_login(self, client, db_session):
        admin_auth.bootstrap_admin(db_session, ADMIN_EMAIL)
        user = admin_auth.find_user(db_session, ADMIN_EMAIL)
        user.password_hash = admin_auth.hash_password(STRONG_NEW_PASSWORD)
        user.must_change_password = False
        db_session.commit()
        r = _login(client, ADMIN_EMAIL, STRONG_NEW_PASSWORD)
        assert r.json()["next_step"] == "mfa_setup"
        token = r.json()["access_token"]
        secret = client.post("/api/v1/auth/mfa/setup", headers=_bearer(token)).json()["secret"]
        code = totp.totp_code(secret)
        assert client.post("/api/v1/auth/mfa/confirm", headers=_bearer(token), json={"code": code}).status_code == 200
        # Same code inside the same 30-second step is a replay and must fail.
        r = _login(client, ADMIN_EMAIL, STRONG_NEW_PASSWORD, totp_code=code)
        assert r.status_code == 401


class TestLockoutAndBreakGlass:
    def test_account_locks_after_repeated_wrong_passwords(self, client, db_session, monkeypatch, capsys):
        monkeypatch.setattr(settings, "admin_lockout_attempts", 3)
        monkeypatch.setattr(settings, "admin_lockout_minutes", 15)
        user, one_time = admin_auth.bootstrap_admin(db_session, ADMIN_EMAIL)

        for _ in range(3):
            r = _login(client, ADMIN_EMAIL, "wrong-password")
            assert r.status_code == 401
        db_session.refresh(user)
        assert user.failed_attempts == 3
        assert user.locked_until is not None

        # Even the correct password is refused while locked.
        r = _login(client, ADMIN_EMAIL, one_time)
        assert r.status_code == 429
        assert "locked" in r.json()["detail"].lower()
        actions = [a.action for a in db_session.query(AuditLog).all()]
        assert "auth.account_locked" in actions

        # After the lock expires, login works again.
        from datetime import timedelta

        user.locked_until = admin_auth.utcnow() - timedelta(minutes=1)
        db_session.commit()
        r = _login(client, ADMIN_EMAIL, one_time)
        assert r.status_code == 200

        # CLI reset clears the lock too.
        user.locked_until = admin_auth.utcnow() + timedelta(minutes=10)
        user.failed_attempts = 3
        db_session.commit()
        admin_auth.reset_admin_password(db_session, ADMIN_EMAIL)
        db_session.refresh(user)
        assert user.locked_until is None and user.failed_attempts == 0

    def test_wrong_mfa_codes_count_towards_lockout(self, client, db_session, monkeypatch):
        monkeypatch.setattr(settings, "admin_lockout_attempts", 3)
        user, _ = admin_auth.bootstrap_admin(db_session, ADMIN_EMAIL)
        user.password_hash = admin_auth.hash_password(STRONG_NEW_PASSWORD)
        user.must_change_password = False
        db_session.commit()
        r = _login(client, ADMIN_EMAIL, STRONG_NEW_PASSWORD)
        token = r.json()["access_token"]
        secret = client.post("/api/v1/auth/mfa/setup", headers=_bearer(token)).json()["secret"]
        assert client.post("/api/v1/auth/mfa/confirm", headers=_bearer(token),
                           json={"code": _next_code(secret, 0)}).status_code == 200

        for _ in range(3):
            r = _login(client, ADMIN_EMAIL, STRONG_NEW_PASSWORD, totp_code="000000")
            assert r.status_code == 401
        db_session.refresh(user)
        assert user.locked_until is not None
        r = _login(client, ADMIN_EMAIL, STRONG_NEW_PASSWORD, totp_code=_next_code(secret, 1))
        assert r.status_code == 429

    def test_reset_password_keeps_mfa_and_requires_it_after_change(self, client, db_session):
        user, _ = admin_auth.bootstrap_admin(db_session, ADMIN_EMAIL)
        user.password_hash = admin_auth.hash_password(STRONG_NEW_PASSWORD)
        user.must_change_password = False
        db_session.commit()
        r = _login(client, ADMIN_EMAIL, STRONG_NEW_PASSWORD)
        token = r.json()["access_token"]
        secret = client.post("/api/v1/auth/mfa/setup", headers=_bearer(token)).json()["secret"]
        confirm = client.post("/api/v1/auth/mfa/confirm", headers=_bearer(token),
                              json={"code": _next_code(secret, 0)})
        assert confirm.status_code == 200

        # Break-glass password reset (CLI).
        new_one_time = admin_auth.reset_admin_password(db_session, ADMIN_EMAIL)[1]
        db_session.refresh(user)
        assert user.totp_enabled is True and user.must_change_password is True

        r = _login(client, ADMIN_EMAIL, new_one_time)
        assert r.json()["next_step"] == "change_password"
        r = client.post("/api/v1/auth/change-password", headers=_bearer(r.json()["access_token"]),
                        json={"current_password": new_one_time, "new_password": "Another-Strong-Passw0rd!7"})
        assert r.status_code == 200
        body = r.json()
        assert body["next_step"] == "mfa_verify"
        verify_token = body["access_token"]
        # mfa_verify-scope token is not a full token yet.
        assert client.get("/api/v1/customers", headers=_bearer(verify_token)).status_code == 401
        r = client.post("/api/v1/auth/mfa/verify", headers=_bearer(verify_token),
                        json={"totp_code": _next_code(secret, 1)})
        assert r.status_code == 200, r.text
        assert client.get("/api/v1/customers", headers=_bearer(r.json()["access_token"])).status_code == 200

        # Break-glass MFA reset: next login goes straight to enrollment, old secret gone.
        admin_auth.reset_admin_mfa(db_session, ADMIN_EMAIL)
        r = _login(client, ADMIN_EMAIL, "Another-Strong-Passw0rd!7")
        assert r.status_code == 200
        assert r.json()["next_step"] == "mfa_setup"
        db_session.refresh(user)
        assert user.totp_enabled is False and user.recovery_codes == "[]"

    def test_grouped_recovery_codes_match_format(self):
        codes = [admin_auth.generate_recovery_code() for _ in range(20)]
        for code in codes:
            left, right = code.split("-")
            assert len(left) == 5 and len(right) == 5
        assert len(set(codes)) == 20
