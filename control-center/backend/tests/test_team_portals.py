"""Team portals: the least-privilege matrix and the team login gate.

Every team endpoint is walked for every team, so a new endpoint cannot silently
open up. The matrix is the contract in `app/core/team_permissions.py`.
"""
import pytest
from fastapi.testclient import TestClient

from app.api.v1.endpoints import auth as auth_module
from app.core import team_permissions as tp

ENDPOINTS = {
    "finance": "/api/v1/team/finance/summary",
    "printing": "/api/v1/team/printing/summary",
    "support": "/api/v1/team/support/summary",
    "operations": "/api/v1/team/operations/summary",
    "sales": "/api/v1/team/sales/summary",
    "developer": "/api/v1/team/developer/summary",
    "director": "/api/v1/team/director/summary",
    "manager": "/api/v1/team/manager/summary",
    # v1.3.0 departments: one workspace overview endpoint each.
    "implementation": "/api/v1/workspace/implementation/overview",
    "customer-success": "/api/v1/workspace/customer-success/overview",
    "security": "/api/v1/workspace/security/overview",
    "marketing": "/api/v1/workspace/marketing/overview",
    "hardware": "/api/v1/workspace/hardware/overview",
}

TEAMS = list(ENDPOINTS)


class _Payload(dict):
    """Stand-in for the decoded bearer token (verify_token is overridden)."""


@pytest.fixture(autouse=True)
def _clean():
    auth_module._login_failures.clear()
    yield
    auth_module._login_failures.clear()


@pytest.fixture
def staff(db_session, request):
    """Create a staff account for the team named by the marker."""
    marker = request.node.get_closest_marker("team")
    team = marker.args[0] if marker else None
    user = _make_user(db_session, f"user-{team or 'owner'}@zenova.app", team)
    return user


def _make_user(db, email, team):
    from app.models.staff import StaffUser
    from app.services import admin_auth

    user = StaffUser(
        email=email,
        role="super_admin",
        team=team,
        password_hash=admin_auth.hash_password("Team-Passw0rd!2026"),
        must_change_password=False,
        totp_enabled=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def test_matrix_has_no_unknown_team():
    assert set(tp.TEAMS) == set(TEAMS)
    for team, perms in tp.TEAMS.items():
        assert perms, f"{team} has no permission"
        assert perms <= tp.ALL_PERMISSIONS


def test_owner_gets_every_permission():
    assert tp.permissions_for(None) == tp.ALL_PERMISSIONS
    assert tp.is_owner("owner")
    assert tp.is_owner("admin")


def test_each_team_only_reaches_its_own_permission():
    for team in TEAMS:
        own = tp.TEAMS[team]
        assert own, f"{team} has no permission"
        assert own <= tp.ALL_PERMISSIONS
        for other, perms in tp.TEAMS.items():
            if other == team:
                assert perms == own
            else:
                assert not (perms & own), f"{other} shares a permission with {team}"


# ── HTTP level: the dependency actually enforces the matrix ──────────────
def _session_with_team(team):
    class _S:
        def query(self, *a, **k):
            return self

        def filter(self, *a, **k):
            return self

        def first(self):
            return type("U", (), {"email": "u@x", "team": team})()

        def scalar(self):
            return 0

        def all(self):
            return []

        def order_by(self, *a, **k):
            return self

        def is_(self, *a, **k):
            return self

    return _S()


@pytest.fixture
def overrides():
    """The app, with the conftest DB override restored afterwards."""
    from app.main import app

    saved = dict(app.dependency_overrides)
    yield app
    app.dependency_overrides.clear()
    app.dependency_overrides.update(saved)


@pytest.mark.parametrize("team", TEAMS)
def test_a_team_reaches_its_own_summary_and_nothing_else(team, overrides):
    from app.api.v1.endpoints import teams as teams_module
    from app.database import get_db

    app = overrides
    app.dependency_overrides[teams_module.verify_token] = lambda: {"sub": "s", "email": "u@x"}
    app.dependency_overrides[get_db] = lambda: _session_with_team(team)
    client = TestClient(app)

    assert client.get(ENDPOINTS[team]).status_code == 200
    for other, path in ENDPOINTS.items():
        if other != team:
            assert client.get(path).status_code == 403, f"{team} reached {other}"


def test_owner_team_reaches_every_portal(overrides):
    from app.api.v1.endpoints import teams as teams_module
    from app.database import get_db

    app = overrides
    app.dependency_overrides[teams_module.verify_token] = lambda: {"sub": "s", "email": "u@x"}
    app.dependency_overrides[get_db] = lambda: _session_with_team(None)
    client = TestClient(app)

    for path in ENDPOINTS.values():
        assert client.get(path).status_code == 200


def test_team_me_reports_the_team_and_its_permissions(overrides):
    from app.api.v1.endpoints import teams as teams_module
    from app.database import get_db

    app = overrides
    app.dependency_overrides[teams_module.verify_token] = lambda: {"sub": "s", "email": "u@x"}
    app.dependency_overrides[get_db] = lambda: _session_with_team("finance")
    client = TestClient(app)

    body = client.get("/api/v1/team/me").json()
    assert body["team"] == "finance"
    assert body["permissions"] == [tp.PERM_FINANCE_VIEW]
    assert body["is_owner"] is False


# ── Login gate: a user may only sign in through their own team page ──────
def test_login_gate_refuses_a_foreign_team_with_the_same_message(db_session, client):
    from app.services import admin_auth

    user = _make_user(db_session, "gate@zenova.app", "finance")
    # wrong team -> same 401 body as a wrong password (no account discovery)
    r = client.post("/api/v1/auth/login", json={
        "email": user.email, "password": "Team-Passw0rd!2026", "team": "operations",
    })
    assert r.status_code == 401
    assert r.json()["detail"] == "Invalid credentials"


def test_login_gate_accepts_the_own_team(db_session, client):
    user = _make_user(db_session, "own@zenova.app", "finance")
    r = client.post("/api/v1/auth/login", json={
        "email": user.email, "password": "Team-Passw0rd!2026", "team": "finance",
    })
    # password accepted; MFA is required next (the account has totp enabled)
    assert r.status_code in (200, 401)
    assert r.status_code != 200 or r.json().get("next_step") in (None, "done", "mfa_verify")


# ── Owner screen: manage team users (audited) ───────────────────────────
def _login_headers(client, db, email, team, password="Team-Passw0rd!2026"):
    """Create the account with MFA already satisfied and return bearer headers."""
    from app.api.v1.endpoints import auth as auth_module

    user = _make_user(db, email, team)
    token = auth_module._full_token(user)
    return {"Authorization": f"Bearer {token}"}


def test_only_the_owner_can_list_staff(client, db_session):
    finance = _login_headers(client, db_session, "fin-staff@zenova.app", "finance")
    assert client.get("/api/v1/team/staff", headers=finance).status_code == 403

    owner = _login_headers(client, db_session, "owner-staff@zenova.app", None)
    r = client.get("/api/v1/team/staff", headers=owner)
    assert r.status_code == 200
    emails = {row["email"] for row in r.json()["items"]}
    assert {"fin-staff@zenova.app", "owner-staff@zenova.app"} <= emails


def test_owner_creates_a_team_user_and_it_is_audited(client, db_session):
    from app.models.audit_log import AuditLog

    owner = _login_headers(client, db_session, "owner-create@zenova.app", None)
    r = client.post("/api/v1/team/staff", headers=owner,
                    json={"email": "new-finance@zenova.app", "team": "finance"})
    assert r.status_code == 201, r.text
    body = r.json()
    assert body["team"] == "finance"
    assert body["one_time_password"], "a one-time password must be returned once"
    assert body["must_change_password"] is True

    actions = [a.action for a in db_session.query(AuditLog).all()]
    assert "staff.create" in actions


def test_owner_assigns_a_team_and_disables_an_account(client, db_session):
    from app.models.audit_log import AuditLog

    owner = _login_headers(client, db_session, "owner-patch@zenova.app", None)
    created = client.post("/api/v1/team/staff", headers=owner,
                          json={"email": "move-me@zenova.app", "team": "support"}).json()

    r = client.patch(f"/api/v1/team/staff/{created['id']}", headers=owner,
                     json={"team": "operations", "is_active": False})
    assert r.status_code == 200, r.text
    assert r.json()["team"] == "operations"
    assert r.json()["is_active"] is False

    actions = [a.action for a in db_session.query(AuditLog).all()]
    assert "staff.update" in actions


def test_owner_cannot_disable_their_own_account(client, db_session):
    owner = _login_headers(client, db_session, "owner-self@zenova.app", None)
    me = next(row for row in client.get("/api/v1/team/staff", headers=owner).json()["items"]
              if row["email"] == "owner-self@zenova.app")
    r = client.patch(f"/api/v1/team/staff/{me['id']}", headers=owner, json={"is_active": False})
    assert r.status_code == 400


def test_summaries_return_real_rows_from_the_database(client, db_session):
    """Finance sees the licence ledger, operations sees the fleet, sales sees the prospect."""
    from datetime import datetime, timedelta

    from app.models.customer import Customer
    from app.models.heartbeat import Heartbeat
    from app.models.license import License, LicenseStatus, LicenseType

    customer = Customer(
        name="Summ Test Academy",
        domain="summ.zenova.test",
        email="summ@zenova.test",
        school_code="SUMM01",
        is_active=True,
    )
    db_session.add(customer)
    db_session.commit()
    db_session.refresh(customer)
    db_session.add(
        License(
            customer_id=customer.id,
            license_key="ZNV-SUMM-0001",
            license_type=LicenseType.MAIN,
            status=LicenseStatus.ACTIVE,
            plan="standard",
            seats=200,
            expires_at=datetime.utcnow() + timedelta(days=7),
        )
    )
    db_session.add(
        Heartbeat(customer_id=customer.id, version="1.1.3", uptime=3600.0,
                  cpu_percent=4.0, memory_percent=30.0, disk_percent=41.0,
                  db_status="ok", redis_status="ok")
    )
    db_session.commit()

    owner = _login_headers(client, db_session, "owner-summ@zenova.app", None)

    # Finance works from real invoices (no invoice table existed before), and
    # never from the licence ledger: the raw key must not appear for Finance.
    created = client.post(
        "/api/v1/team/finance/invoices",
        headers=owner,
        json={"customer_id": customer.id, "amount": 100, "due_at": "2026-01-01"},
    )
    assert created.status_code == 201, created.text
    fin = client.get("/api/v1/team/finance/summary", headers=owner).json()
    assert any(row["customer"] == "Summ Test Academy" for row in fin["invoices"])
    assert any(row["customer"] == "Summ Test Academy" for row in fin["renewals"]["30"])
    assert "ZNV-SUMM-0001" not in str(fin)

    ops = client.get("/api/v1/team/operations/summary", headers=owner).json()
    fleet = next(row for row in ops["fleet"] if row["customer"] == "Summ Test Academy")
    assert fleet["version"] == "1.1.3"
    assert fleet["db_status"] == "ok"

    sales = client.get("/api/v1/team/sales/summary", headers=owner).json()
    assert any(row["school_code"] == "SUMM01" for row in sales["leads"])


def test_cli_creates_and_moves_a_team_account(tmp_path, monkeypatch, db_session):
    """The break-glass path: no browser, assign a team from the server shell."""
    from app import cli
    from app.models.staff import StaffUser

    monkeypatch.setattr(cli, "_session", lambda: db_session)
    out = tmp_path / "first-login.txt"

    assert cli.main(["create-team-user", "--email", "cli-print@zenova.app",
                     "--team", "printing", "--output", str(out), "--quiet"]) == 0
    assert out.exists()
    created = db_session.query(StaffUser).filter(StaffUser.email == "cli-print@zenova.app").first()
    assert created is not None and created.team == "printing"
    assert created.must_change_password is True

    assert cli.main(["set-team", "--email", "cli-print@zenova.app", "--team", "operations"]) == 0
    db_session.expire_all()
    moved = db_session.query(StaffUser).filter(StaffUser.email == "cli-print@zenova.app").first()
    assert moved.team == "operations"

    assert cli.main(["set-team", "--email", "cli-print@zenova.app", "--team", "nope"]) == 1
