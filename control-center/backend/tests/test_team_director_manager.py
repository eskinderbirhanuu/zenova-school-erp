"""Director + Manager teams, the Teams hub overview, and the public version endpoint.

The matrix contract: a new endpoint must be reachable by the team that owns its
permission and by nobody else (owner always). Negative tests are the point.
"""
from __future__ import annotations

import pytest

from app.core import team_permissions as tp

# Every portal endpoint added in 1.2.0: (method, path, team that owns it)
NEW_ENDPOINTS = [
    ("GET", "/api/v1/team/overview", None),                     # owner only
    ("GET", "/api/v1/team/director/summary", "director"),
    ("GET", "/api/v1/team/manager/summary", "manager"),
    ("PATCH", "/api/v1/team/manager/tickets/{ticket_id}/assign", "manager"),
    ("PATCH", "/api/v1/team/manager/print-jobs/{job_id}/assign", "manager"),
]

ALL_TEAMS = sorted(tp.TEAMS)


def _user(db, email, team=None):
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


def _auth(db, email, team=None):
    from app.api.v1.endpoints import auth as auth_module

    user = _user(db, email, team)
    return {"Authorization": f"Bearer {auth_module._full_token(user)}"}, user


def _seed_school(db, code="DIR01"):
    from app.models.customer import Customer

    customer = Customer(
        name=f"Director Test Academy {code}",
        domain=f"dir-{code.lower()}.zenova.test",
        email=f"dir-{code.lower()}@zenova.test",
        school_code=code,
        is_active=True,
    )
    db.add(customer)
    db.commit()
    db.refresh(customer)
    return customer


# ── Permission matrix ───────────────────────────────────────────────────────
def test_director_and_manager_exist_in_the_matrix():
    assert "director" in tp.TEAMS and "manager" in tp.TEAMS
    assert tp.TEAMS["director"] == frozenset({tp.PERM_EXEC_VIEW})
    assert tp.TEAMS["manager"] == frozenset({tp.PERM_MGMT_VIEW, tp.PERM_MGMT_ACT})
    assert tp.TEAM_TITLES["director"] == "Director"
    assert tp.TEAM_TITLES["manager"] == "Manager"


def test_new_teams_share_no_permission_with_any_other_team():
    for team, perms in tp.TEAMS.items():
        for other, other_perms in tp.TEAMS.items():
            if team == other:
                continue
            shared = perms & other_perms
            assert not shared, f"{team} and {other} both hold {shared}"


def test_director_and_manager_cannot_reveal_license_keys():
    assert tp.can_reveal_license_key("director") is False
    assert tp.can_reveal_license_key("manager") is False
    assert tp.can_reveal_license_key("support") is True
    assert tp.can_reveal_license_key(None) is True


def test_owner_holds_every_new_permission():
    for perm in (tp.PERM_EXEC_VIEW, tp.PERM_MGMT_VIEW, tp.PERM_MGMT_ACT):
        assert tp.team_allows(None, perm)


# ── HTTP matrix: each new endpoint is closed to every other team ────────────
@pytest.mark.parametrize("method,path,owner_team", NEW_ENDPOINTS)
def test_new_endpoint_is_denied_to_every_other_team(client, db_session, method, path, owner_team):
    customer = _seed_school(db_session, f"NEG{abs(hash(path)) % 900 + 100}")
    for team in ALL_TEAMS:
        if team == owner_team:
            continue
        headers, _ = _auth(db_session, f"neg-{team}-{abs(hash(path)) % 9000}@zenova.app", team)
        url = path
        body = None
        if "{ticket_id}" in path or "{job_id}" in path:
            url = path.replace("{ticket_id}", "1").replace("{job_id}", "1")
            body = {"assigned_to": "x@zenova.app"}
        res = client.request(method, url, headers=headers, json=body)
        assert res.status_code == 403, f"{team} reached {method} {path} -> {res.status_code}"
        assert "detail" in res.json()


# ── Director: read-only executive overview ─────────────────────────────────
def test_director_summary_reads_real_tables_and_never_exposes_a_key(client, db_session):
    customer = _seed_school(db_session, "DIRSUM")
    owner, _ = _auth(db_session, "owner-dirsum@zenova.app", None)
    assert client.post("/api/v1/team/finance/invoices", headers=owner, json={
        "customer_id": customer.id, "amount": 500, "due_at": "2025-01-01",
    }).status_code == 201
    assert client.post("/api/v1/team/printing/jobs", headers=owner, json={
        "item": "ID cards", "quantity": 40, "customer_id": customer.id,
    }).status_code == 201

    headers, _ = _auth(db_session, "director-sum@zenova.app", "director")
    res = client.get("/api/v1/team/director/summary", headers=headers)
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["read_only"] is True
    assert body["schools"]["total"] >= 1
    assert body["revenue"]["billed"] >= 500
    assert body["revenue"]["outstanding"] >= 500
    assert body["print_backlog"]["queued"] >= 1
    assert "version_adoption" in body and "fleet" in body
    assert "license_key" not in res.text


def test_director_cannot_write_anything(client, db_session):
    headers, _ = _auth(db_session, "director-nowrite@zenova.app", "director")
    customer = _seed_school(db_session, "DIRNW")
    # Every write route of the other portals must refuse the Director.
    assert client.post("/api/v1/team/finance/invoices", headers=headers, json={
        "customer_id": customer.id, "amount": 10, "due_at": "2026-12-31",
    }).status_code == 403
    assert client.post("/api/v1/team/printing/jobs", headers=headers, json={
        "item": "x", "quantity": 1,
    }).status_code == 403
    assert client.post("/api/v1/team/support/tickets", headers=headers, json={
        "subject": "x",
    }).status_code == 403
    assert client.patch("/api/v1/team/manager/tickets/1/assign", headers=headers,
                        json={"assigned_to": "x@zenova.app"}).status_code == 403
    assert client.get("/api/v1/team/overview", headers=headers).status_code == 403


# ── Manager: oversight + audited assignments ───────────────────────────────
def test_manager_assigns_a_ticket_and_it_is_audited(client, db_session):
    from app.models.audit_log import AuditLog

    owner, _ = _auth(db_session, "owner-mgr@zenova.app", None)
    created = client.post("/api/v1/team/support/tickets", headers=owner,
                          json={"subject": "Printer jam", "priority": "high"})
    assert created.status_code == 201, created.text
    ticket_id = created.json()["id"]

    headers, _ = _auth(db_session, "manager-ticket@zenova.app", "manager")
    res = client.patch(f"/api/v1/team/manager/tickets/{ticket_id}/assign", headers=headers,
                       json={"assigned_to": "print.team@zenova.app"})
    assert res.status_code == 200, res.text
    assert res.json()["assigned_to"] == "print.team@zenova.app"

    actions = [a.action for a in db_session.query(AuditLog).all()]
    assert "manager.ticket.assign" in actions

    summary = client.get("/api/v1/team/manager/summary", headers=headers).json()
    assert any(row["id"] == ticket_id for row in summary["tickets"])


def test_manager_assigns_a_print_job_and_it_is_audited(client, db_session):
    from app.models.audit_log import AuditLog
    from app.models.operations import PrintJob

    owner, _ = _auth(db_session, "owner-mgrjob@zenova.app", None)
    created = client.post("/api/v1/team/printing/jobs", headers=owner,
                          json={"item": "Certificates", "quantity": 12})
    assert created.status_code == 201, created.text
    job_id = created.json()["id"]

    headers, _ = _auth(db_session, "manager-job@zenova.app", "manager")
    res = client.patch(f"/api/v1/team/manager/print-jobs/{job_id}/assign", headers=headers,
                       json={"assigned_to": "print.ops@zenova.app"})
    assert res.status_code == 200, res.text
    assert res.json()["assigned_to"] == "print.ops@zenova.app"
    db_session.expire_all()
    assert db_session.query(PrintJob).filter(PrintJob.id == job_id).first().assigned_to == "print.ops@zenova.app"

    actions = [a.action for a in db_session.query(AuditLog).all()]
    assert "manager.print_job.assign" in actions


def test_manager_assignment_requires_a_target(client, db_session):
    owner, _ = _auth(db_session, "owner-mgrblank@zenova.app", None)
    job_id = client.post("/api/v1/team/printing/jobs", headers=owner,
                         json={"item": "Badge", "quantity": 1}).json()["id"]
    headers, _ = _auth(db_session, "manager-blank@zenova.app", "manager")
    assert client.patch(f"/api/v1/team/manager/print-jobs/{job_id}/assign", headers=headers,
                        json={"assigned_to": "  "}).status_code == 422


def test_manager_summary_lists_approvals_queue_and_workload(client, db_session):
    owner, _ = _auth(db_session, "owner-mgrsum@zenova.app", None)
    lead = client.post("/api/v1/team/sales/leads", headers=owner,
                       json={"school_name": "Approval Academy"}).json()
    assert client.post(f"/api/v1/team/sales/leads/{lead['id']}/licence-requests", headers=owner,
                       json={"plan": "standard", "seats": 50, "months": 12}).status_code == 201

    headers, _ = _auth(db_session, "manager-sum@zenova.app", "manager")
    body = client.get("/api/v1/team/manager/summary", headers=headers).json()
    assert any(row["lead_id"] == lead["id"] for row in body["approvals"])
    assert isinstance(body["workload"], list)
    assert "print_jobs" in body and "incidents" in body


# ── Teams hub overview (owner only) ────────────────────────────────────────
def test_overview_returns_one_card_per_team_with_numbers(client, db_session):
    owner, _ = _auth(db_session, "owner-overview@zenova.app", None)
    res = client.get("/api/v1/team/overview", headers=owner)
    assert res.status_code == 200, res.text
    body = res.json()
    keys = [row["key"] for row in body["teams"]]
    assert keys == list(tp.TEAM_ORDER)
    assert set(keys) == set(tp.TEAMS)
    for row in body["teams"]:
        assert row["title"], f"{row['key']} has no title"
        assert isinstance(row["numbers"], dict)
        assert isinstance(row["badge"], int)


def test_overview_is_closed_to_team_members(client, db_session):
    for team in ("finance", "printing", "director", "manager"):
        headers, _ = _auth(db_session, f"overview-{team}@zenova.app", team)
        assert client.get("/api/v1/team/overview", headers=headers).status_code == 403


# ── Version endpoint (public build identity) ───────────────────────────────
def test_version_endpoint_is_public_and_carries_no_secret(client):
    res = client.get("/api/v1/version")
    assert res.status_code == 200
    body = res.json()
    assert body["version"] == "1.3.0"
    assert set(body) == {"service", "version", "git_sha", "git_sha_short", "built_at"}
    lowered = res.text.lower()
    for word in ("password", "secret", "token", "private"):
        assert word not in lowered


def test_version_endpoint_reports_the_injected_build_sha(client, monkeypatch):
    monkeypatch.setenv("GIT_SHA", "1041320abcdef")
    monkeypatch.setenv("BUILD_TIME", "2027-01-01T00:00:00Z")
    body = client.get("/api/v1/version").json()
    assert body["git_sha"] == "1041320abcdef"
    assert body["git_sha_short"] == "1041320"
    assert body["built_at"] == "2027-01-01T00:00:00Z"
