"""Control Center employees: hire, profile, recovery, and their own dashboard.

An employee is a ``StaffUser`` with a team (finance, printing, support,
operations, sales, developer) plus a profile (full name, job title). The owner
hires them, issues a one-time password, and the employee signs in at their team
page, completes the first-login steps (password change, MFA) and lands on the
team dashboard. A team account never reaches the owner console API.
"""
import time

import pytest
from fastapi.testclient import TestClient

from app.api.v1.endpoints import auth as auth_module
from app.models.audit_log import AuditLog
from app.models.staff import StaffUser
from app.services import admin_auth, totp

PASSWORD = "Team-Passw0rd!2026"
NEW_PASSWORD = "Brand-New-Employee!2026"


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


def _make_staff(db, email, team, *, full_name="", title="", totp_enabled=True):
    user = StaffUser(
        email=email,
        role="super_admin",
        team=team,
        full_name=full_name,
        title=title,
        password_hash=admin_auth.hash_password(PASSWORD),
        must_change_password=False,
        totp_enabled=totp_enabled,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def _headers_for(user) -> dict:
    return _bearer(auth_module._full_token(user))


def _next_code(secret: str) -> str:
    return totp.totp_code(secret, timestamp=time.time())


# ── Hiring: profile on create, edit, and the employee's own view ──────────


def test_owner_hires_an_employee_with_profile(client, db_session):
    owner = _make_staff(db_session, "owner-hire@zenova.app", None)
    res = client.post(
        "/api/v1/team/staff",
        headers=_headers_for(owner),
        json={
            "email": "Hana.Finance@zenova.app",
            "team": "finance",
            "full_name": "Hana Bekele",
            "title": "Finance Officer",
        },
    )
    assert res.status_code == 201, res.text
    body = res.json()
    assert body["email"] == "hana.finance@zenova.app"
    assert body["team"] == "finance"
    assert body["full_name"] == "Hana Bekele"
    assert body["title"] == "Finance Officer"
    assert body["one_time_password"]

    me = client.get("/api/v1/team/me", headers=_headers_for(
        db_session.query(StaffUser).filter_by(email="hana.finance@zenova.app").one()
    )).json()
    assert me["team"] == "finance"
    assert me["team_title"] == "Finance"
    assert me["full_name"] == "Hana Bekele"
    assert me["title"] == "Finance Officer"
    assert me["is_owner"] is False
    assert me["permissions"] == ["finance.view"]


def test_owner_edits_profile_and_bad_values_are_refused(client, db_session):
    owner = _make_staff(db_session, "owner-edit@zenova.app", None)
    employee = _make_staff(db_session, "edit-me@zenova.app", "printing",
                           full_name="Old Name", title="Operator")

    res = client.patch(
        f"/api/v1/team/staff/{employee.id}",
        headers=_headers_for(owner),
        json={"full_name": "New Name", "title": "Print Supervisor", "team": "operations"},
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["full_name"] == "New Name"
    assert body["title"] == "Print Supervisor"
    assert body["team"] == "operations"

    too_long = client.patch(
        f"/api/v1/team/staff/{employee.id}",
        headers=_headers_for(owner),
        json={"full_name": "x" * 121},
    )
    assert too_long.status_code == 400

    unknown_team = client.patch(
        f"/api/v1/team/staff/{employee.id}",
        headers=_headers_for(owner),
        json={"team": "not-a-team"},
    )
    assert unknown_team.status_code == 400

    actions = [row.action for row in db_session.query(AuditLog).all()]
    assert "staff.update" in actions


def test_owner_can_only_use_the_staff_screen_when_owner(client, db_session):
    employee = _make_staff(db_session, "not-owner@zenova.app", "finance")
    owner = _make_staff(db_session, "owner-only@zenova.app", None)

    assert client.get("/api/v1/team/staff", headers=_headers_for(employee)).status_code == 403
    assert client.get("/api/v1/team/staff", headers=_headers_for(owner)).status_code == 200


# ── Recovery: new one-time password and MFA reset ─────────────────────────


def test_owner_resets_an_employee_password_and_mfa(client, db_session):
    owner = _make_staff(db_session, "owner-reset@zenova.app", None)
    employee = _make_staff(db_session, "lost-phone@zenova.app", "support",
                           full_name="Dawit Support")

    reset = client.post(
        f"/api/v1/team/staff/{employee.id}/reset-password",
        headers=_headers_for(owner),
    )
    assert reset.status_code == 200, reset.text
    body = reset.json()
    assert body["one_time_password"]
    assert body["must_change_password"] is True
    db_session.expire_all()
    refreshed = db_session.get(StaffUser, employee.id)
    assert admin_auth.verify_password(body["one_time_password"], refreshed.password_hash)

    mfa = client.post(
        f"/api/v1/team/staff/{employee.id}/reset-mfa",
        headers=_headers_for(owner),
    )
    assert mfa.status_code == 200, mfa.text
    db_session.expire_all()
    refreshed = db_session.get(StaffUser, employee.id)
    assert refreshed.totp_enabled is False
    assert refreshed.totp_secret in ("", None)

    actions = [row.action for row in db_session.query(AuditLog).all()]
    assert "staff.reset_password" in actions
    assert "staff.reset_mfa" in actions

    # Only the owner can reset another account.
    other = _make_staff(db_session, "other-team@zenova.app", "sales")
    denied = client.post(f"/api/v1/team/staff/{employee.id}/reset-password",
                         headers=_headers_for(other))
    assert denied.status_code == 403


# ── The owner console API is closed to team employees ─────────────────────


@pytest.mark.parametrize("team", ["finance", "printing", "support", "operations", "sales", "developer"])
def test_team_employee_cannot_call_the_owner_console_api(client, db_session, team):
    employee = _make_staff(db_session, f"{team}-console@zenova.app", team)
    headers = _headers_for(employee)

    for path in (
        "/api/v1/customers",
        "/api/v1/licenses",
        "/api/v1/licenses/audit",
        "/api/v1/monitoring/dashboard",
        "/api/v1/updates",
        "/api/v1/health/services",
    ):
        res = client.get(path, headers=headers)
        assert res.status_code == 403, f"{team} reached {path}: {res.status_code}"

    # Its own dashboard still answers.
    own = client.get(f"/api/v1/team/{team}/summary", headers=headers)
    assert own.status_code == 200


def test_owner_and_legacy_env_admin_keep_the_console_api(client, db_session, admin_token):
    owner = _make_staff(db_session, "owner-console@zenova.app", None)
    for headers in (_headers_for(owner), _bearer(admin_token)):
        assert client.get("/api/v1/customers", headers=headers).status_code == 200
        assert client.get("/api/v1/monitoring/dashboard", headers=headers).status_code == 200
        assert client.get("/api/v1/health/services", headers=headers).status_code == 200


def test_support_still_reveals_a_key_but_finance_does_not(client, db_session):
    """The reveal route keeps its own team allow-list, separate from the console gate."""
    from datetime import datetime, timedelta, timezone

    from app.models.customer import Customer
    from app.models.license import License, LicenseStatus, LicenseType

    customer = Customer(
        name="Employee Reveal School",
        school_code="EMP-REV-1",
        domain="emp-rev-1.zenova.test",
        email="emp-rev@zenova.test",
    )
    db_session.add(customer)
    db_session.commit()
    db_session.refresh(customer)
    licence = License(
        customer_id=customer.id,
        license_key="ZNV-M-EMPLOYEE-REVEAL-KEY-0001",
        license_type=LicenseType.MAIN,
        status=LicenseStatus.ACTIVE,
        plan="standard",
        seats=10,
        expires_at=datetime.now(timezone.utc) + timedelta(days=365),
    )
    db_session.add(licence)
    db_session.commit()
    db_session.refresh(licence)

    support = _make_staff(db_session, "support-reveal@zenova.app", "support")
    finance = _make_staff(db_session, "finance-reveal@zenova.app", "finance")

    ok = client.post(f"/api/v1/licenses/{licence.id}/reveal",
                     headers=_headers_for(support), json={"password": PASSWORD})
    assert ok.status_code == 200, ok.text

    denied = client.post(f"/api/v1/licenses/{licence.id}/reveal",
                         headers=_headers_for(finance), json={"password": PASSWORD})
    assert denied.status_code == 403


# ── Onboarding: first login from the team page lands on the team dashboard ─


def test_new_employee_completes_first_login_and_lands_in_their_team(client, db_session):
    # The owner hires a finance employee; the account starts with a one-time password.
    user, one_time_password = admin_auth.create_team_user(
        db_session, "new-hire@zenova.app", "finance",
        full_name="Meron New Hire", title="Junior Accountant",
    )
    assert user.must_change_password is True

    # Wrong team page is refused with the same answer as a wrong password.
    wrong = client.post("/api/v1/auth/login", json={
        "email": "new-hire@zenova.app", "password": one_time_password, "team": "printing",
    })
    assert wrong.status_code == 401
    assert wrong.json()["detail"] == "Invalid credentials"

    # Own team page: password accepted, first step is the password change.
    step1 = client.post("/api/v1/auth/login", json={
        "email": "new-hire@zenova.app", "password": one_time_password, "team": "finance",
    })
    assert step1.status_code == 200, step1.text
    assert step1.json()["next_step"] == "change_password"
    setup_token = step1.json()["access_token"]

    step2 = client.post("/api/v1/auth/change-password", headers=_bearer(setup_token), json={
        "current_password": one_time_password, "new_password": NEW_PASSWORD,
    })
    assert step2.status_code == 200, step2.text
    assert step2.json()["next_step"] == "mfa_setup"
    setup_token = step2.json()["access_token"]

    setup = client.post("/api/v1/auth/mfa/setup", headers=_bearer(setup_token))
    assert setup.status_code == 200, setup.text
    secret = setup.json()["secret"]

    confirm = client.post("/api/v1/auth/mfa/confirm", headers=_bearer(setup_token),
                          json={"code": _next_code(secret)})
    assert confirm.status_code == 200, confirm.text
    body = confirm.json()
    assert body["team"] == "finance"
    assert body["is_owner"] is False
    assert len(body["recovery_codes"]) == 10
    token = body["access_token"]

    # The employee's own dashboard is reachable; the owner console is not.
    me = client.get("/api/v1/team/me", headers=_bearer(token)).json()
    assert me["team"] == "finance"
    assert me["full_name"] == "Meron New Hire"
    assert client.get("/api/v1/team/finance/summary", headers=_bearer(token)).status_code == 200
    assert client.get("/api/v1/customers", headers=_bearer(token)).status_code == 403


def test_full_login_response_carries_team_and_owner_flag(client, db_session):
    owner = _make_staff(db_session, "owner-login@zenova.app", None)
    secret = admin_auth.get_or_create_pending_totp_secret(owner)
    db_session.commit()
    res = client.post("/api/v1/auth/login", json={
        "email": owner.email, "password": PASSWORD,
        "totp_code": _next_code(secret),
    })
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["team"] == "owner"
    assert body["is_owner"] is True


def test_cli_create_team_user_accepts_profile(tmp_path, monkeypatch, db_session):
    from app import cli

    monkeypatch.setattr(cli, "_session", lambda: db_session)
    out = tmp_path / "employee.txt"
    code = cli.main([
        "create-team-user", "--email", "cli-employee@zenova.app", "--team", "printing",
        "--name", "Bekele Print", "--title", "Press Operator",
        "--output", str(out), "--quiet",
    ])
    assert code == 0
    created = db_session.query(StaffUser).filter_by(email="cli-employee@zenova.app").one()
    assert created.team == "printing"
    assert created.full_name == "Bekele Print"
    assert created.title == "Press Operator"
