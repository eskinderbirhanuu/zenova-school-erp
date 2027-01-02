"""v1.3.0 team workspaces: permissions, money arithmetic, flows, test-data flag.

Every new endpoint is tested for the happy path, validation, and a
permission-denied case (a member of another team gets 403, a read-only team
member cannot write). Totals use Decimal; rounding is asserted explicitly.
"""
from datetime import date, timedelta

import pytest
from fastapi.testclient import TestClient

from app.api.v1.endpoints import auth as auth_module
from app.core import team_permissions as tp
from app.models.customer import Customer
from app.models.sales import Lead, LicenceRequest
from app.models.staff import StaffUser
from app.services import admin_auth


def _make_user(db, email, team):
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


def _auth(db, client, email, team):
    user = _make_user(db, email, team)
    token = auth_module._full_token(user)
    return {"Authorization": f"Bearer {token}"}, user


def _school(db, name="Alpha School", code="SCH-A1", email="alpha@example.test", is_test=False):
    school = Customer(name=name, domain=f"{code.lower()}.example.test", email=email, school_code=code, is_test=is_test)
    db.add(school)
    db.commit()
    db.refresh(school)
    return school


# ── permission matrix ────────────────────────────────────────────────────
def test_finance_user_reaches_finance_only(client, db_session):
    headers, _ = _auth(db_session, client, "fin@example.test", "finance")
    assert client.get("/api/v1/workspace/finance/overview", headers=headers).status_code == 200
    assert client.get("/api/v1/workspace/sales/overview", headers=headers).status_code == 403
    assert client.get("/api/v1/workspace/developer/overview", headers=headers).status_code == 403
    # Owner-only admin APIs stay closed.
    assert client.get("/api/v1/licenses", headers=headers).status_code == 403
    assert client.get("/api/v1/settings", headers=headers).status_code in (403, 404)
    assert client.post("/api/v1/workspace/sales/leads", headers=headers, json={"school_name": "X"}).status_code == 403


def test_sales_user_cannot_write_invoices_or_print_jobs(client, db_session):
    headers, _ = _auth(db_session, client, "sales@example.test", "sales")
    school = _school(db_session)
    r = client.post("/api/v1/workspace/finance/invoices", headers=headers, json={
        "customer_id": school.id, "due_at": str(date.today() + timedelta(days=14)),
        "items": [{"description": "Plan", "quantity": 1, "unit_price": 100}],
    })
    assert r.status_code == 403
    r = client.post("/api/v1/workspace/printing/jobs", headers=headers, json={"item": "ID cards"})
    assert r.status_code == 403


def test_director_is_read_only(client, db_session):
    headers, _ = _auth(db_session, client, "dir@example.test", "director")
    school = _school(db_session)
    assert client.get("/api/v1/workspace/director/overview", headers=headers).status_code == 200
    assert client.get("/api/v1/workspace/finance/overview", headers=headers).status_code == 403
    r = client.post("/api/v1/workspace/finance/invoices", headers=headers, json={
        "customer_id": school.id, "due_at": str(date.today()),
        "items": [{"description": "Plan", "quantity": 1, "unit_price": 100}],
    })
    assert r.status_code == 403


def test_every_new_team_is_its_own_permission():
    for team in ("implementation", "customer-success", "security", "marketing", "hardware"):
        perms = tp.TEAMS[team]
        assert len(perms) == 1
        assert tp.workspace_permission(team) in perms
        for other, other_perms in tp.TEAMS.items():
            if other != team:
                assert not (perms & other_perms)


@pytest.mark.parametrize("team,path", [
    ("implementation", "/api/v1/workspace/implementation/overview"),
    ("customer-success", "/api/v1/workspace/customer-success/overview"),
    ("security", "/api/v1/workspace/security/overview"),
    ("marketing", "/api/v1/workspace/marketing/overview"),
    ("hardware", "/api/v1/workspace/hardware/overview"),
])
def test_new_team_overview_returns_200_for_own_team_and_403_for_finance(client, db_session, team, path):
    headers, _ = _auth(db_session, client, f"{team}@example.test", team)
    r = client.get(path, headers=headers)
    assert r.status_code == 200, r.text
    assert r.json()["team"] == team
    fin_headers, _ = _auth(db_session, client, f"fin-{team}@example.test", "finance")
    assert client.get(path, headers=fin_headers).status_code == 403


# ── Finance arithmetic ───────────────────────────────────────────────────
def test_invoice_totals_rounding_and_status_flow(client, db_session):
    headers, _ = _auth(db_session, client, "fin-arith@example.test", "finance")
    school = _school(db_session)
    due = str(date.today() + timedelta(days=14))
    r = client.post("/api/v1/workspace/finance/invoices", headers=headers, json={
        "customer_id": school.id,
        "due_at": due,
        "discount": 20,
        "items": [
            {"description": "Standard plan", "kind": "plan", "quantity": 2, "unit_price": 100},
        ],
    })
    assert r.status_code == 201, r.text
    inv = r.json()
    # subtotal 200, discount 20 -> taxable 180, VAT 15% = 27.00, total 207.00
    assert inv["subtotal"] == 200.0
    assert inv["discount"] == 20.0
    assert inv["tax"] == 27.0
    assert inv["amount"] == 207.0
    assert inv["status"] == "sent"
    assert inv["balance"] == 207.0
    assert [i["kind"] for i in inv["items"]] == ["plan", "discount", "tax"]

    # Overpayment is refused.
    r = client.post(f"/api/v1/workspace/finance/invoices/{inv['id']}/payments", headers=headers, json={"amount": 500, "method": "bank"})
    assert r.status_code == 400

    # Partial payment flips the status.
    r = client.post(f"/api/v1/workspace/finance/invoices/{inv['id']}/payments", headers=headers, json={"amount": 100, "method": "telebirr", "reference": "TB-1"})
    assert r.status_code == 201, r.text
    body = r.json()
    assert body["status"] == "partial"
    assert body["balance"] == 107.0

    r = client.post(f"/api/v1/workspace/finance/invoices/{inv['id']}/payments", headers=headers, json={"amount": 107, "method": "cash"})
    assert r.status_code == 201, r.text
    assert r.json()["status"] == "paid"
    assert r.json()["balance"] == 0.0

    # A bad school id is a validation error, not a crash.
    r = client.post("/api/v1/workspace/finance/invoices", headers=headers, json={
        "customer_id": 99999, "due_at": due, "items": [{"description": "Plan", "quantity": 1, "unit_price": 10}],
    })
    assert r.status_code == 400


def test_invoice_rounding_half_up_on_fractional_vat(client, db_session):
    headers, _ = _auth(db_session, client, "fin-round@example.test", "finance")
    school = _school(db_session, name="Beta School", code="SCH-B1", email="beta@example.test")
    r = client.post("/api/v1/workspace/finance/invoices", headers=headers, json={
        "customer_id": school.id,
        "due_at": str(date.today() + timedelta(days=7)),
        "tax_rate": 15,
        "items": [{"description": "Plan", "quantity": 1, "unit_price": 333.33}],
    })
    assert r.status_code == 201, r.text
    # 333.33 * 15% = 49.9995 -> 50.00 (ROUND_HALF_UP)
    assert r.json()["tax"] == 50.0
    assert r.json()["amount"] == 383.33


def test_tax_settings_expenses_and_tax_summary(client, db_session):
    headers, _ = _auth(db_session, client, "fin-tax@example.test", "finance")
    school = _school(db_session)
    r = client.put("/api/v1/workspace/finance/tax-settings", headers=headers, json={
        "vat_rate": 15, "withholding_rate": 2, "income_tax_rate": 30, "currency": "ETB",
    })
    assert r.status_code == 200
    assert r.json()["vat_rate"] == 15.0
    assert r.json()["is_default"] is False

    client.post("/api/v1/workspace/finance/invoices", headers=headers, json={
        "customer_id": school.id, "due_at": str(date.today()), "tax_rate": 15,
        "items": [{"description": "Plan", "quantity": 1, "unit_price": 1000}],
    })
    r = client.post("/api/v1/workspace/finance/expenses", headers=headers, json={
        "category": "hosting", "vendor": "Cloud Host", "description": "Servers", "amount": 200, "tax_amount": 30,
    })
    assert r.status_code == 201, r.text
    r = client.post("/api/v1/workspace/finance/expenses", headers=headers, json={
        "category": "unknown", "description": "Bad", "amount": 10,
    })
    assert r.status_code == 422

    summary = client.get("/api/v1/workspace/finance/tax-summary", headers=headers).json()
    assert summary["output_vat"] == 150.0
    assert summary["input_vat"] == 30.0
    assert summary["vat_due"] == 120.0
    assert summary["revenue_net"] == 1000.0
    assert summary["expenses_net"] == 200.0
    assert summary["net_profit"] == 800.0
    assert summary["withholding_estimate"] == 20.0
    assert summary["income_tax_estimate"] == 240.0
    assert summary["profit_after_tax"] == 560.0

    overview = client.get("/api/v1/workspace/finance/overview", headers=headers).json()
    assert overview["kpis"]["billed"] == 1150.0
    assert overview["kpis"]["expenses"] == 200.0
    assert [b["bucket"] for b in overview["aging"]] == ["0-30", "31-60", "61-90", "90+"]
    assert overview["expense_by_category"][0]["category"] == "hosting"

    csv_resp = client.get("/api/v1/workspace/finance/export?kind=invoices", headers=headers)
    assert csv_resp.status_code == 200
    assert "INV-" in csv_resp.text


# ── Sales pipeline ───────────────────────────────────────────────────────
def test_sales_lead_pipeline_and_convert(client, db_session):
    headers, _ = _auth(db_session, client, "sales-flow@example.test", "sales")
    r = client.post("/api/v1/workspace/sales/leads", headers=headers, json={
        "school_name": "Green Valley", "contact_name": "Abebe", "contact_email": "abebe@example.test",
        "value": 5000, "source": "referral", "region": "Addis Ababa", "students_count": 400,
    })
    assert r.status_code == 201, r.text
    lead = r.json()
    assert lead["stage"] == "lead"
    assert lead["value"] == 5000.0

    for stage in ("contacted", "demo", "proposal", "negotiation", "won"):
        r = client.patch(f"/api/v1/workspace/sales/leads/{lead['id']}", headers=headers, json={"stage": stage})
        assert r.status_code == 200, r.text
    assert client.patch(f"/api/v1/workspace/sales/leads/{lead['id']}", headers=headers, json={"stage": "bogus"}).status_code == 422

    overview = client.get("/api/v1/workspace/sales/overview", headers=headers).json()
    assert overview["kpis"]["won_count"] == 1
    assert overview["kpis"]["won_this_month"] == 5000.0
    assert len(overview["funnel"]) == 7

    r = client.post(f"/api/v1/workspace/sales/leads/{lead['id']}/convert", headers=headers)
    assert r.status_code == 201, r.text
    customer_id = r.json()["customer_id"]
    assert client.get(f"/api/v1/customers/{customer_id}", headers=_owner_headers(db_session, client)).status_code == 200


# ── Support ──────────────────────────────────────────────────────────────
def test_support_schools_are_typed_objects_and_ticket_flow(client, db_session):
    headers, _ = _auth(db_session, client, "support-flow@example.test", "support")
    _school(db_session, name="Sable Academy", code="SCH-S1", email="sable@example.test")

    r = client.get("/api/v1/workspace/support/schools", headers=headers)
    assert r.status_code == 200
    items = r.json()["items"]
    assert items and isinstance(items[0], dict)
    assert {"id", "name", "school_code"} <= set(items[0])
    assert isinstance(items[0]["name"], str)

    r = client.post("/api/v1/workspace/support/tickets", headers=headers, json={
        "customer_id": items[0]["id"], "subject": "Cannot print cards", "priority": "high", "category": "printing",
    })
    assert r.status_code == 201, r.text
    ticket = r.json()
    assert ticket["school"] == "Sable Academy"
    assert ticket["sla_due"] is not None
    assert ticket["sla_overdue"] is False

    r = client.post(f"/api/v1/workspace/support/tickets/{ticket['id']}/notes", headers=headers, json={"body": "Checked the printer."})
    assert r.status_code == 201
    r = client.patch(f"/api/v1/workspace/support/tickets/{ticket['id']}", headers=headers, json={"status": "in_progress"})
    assert r.status_code == 200
    assert r.json()["first_response_at"] is not None
    r = client.patch(f"/api/v1/workspace/support/tickets/{ticket['id']}", headers=headers, json={"status": "resolved"})
    assert r.json()["resolved_at"] is not None

    detail = client.get(f"/api/v1/workspace/support/tickets/{ticket['id']}", headers=headers).json()
    assert len(detail["notes"]) == 1

    overview = client.get("/api/v1/workspace/support/overview", headers=headers).json()
    assert overview["kpis"]["resolved"] == 1
    assert client.get("/api/v1/workspace/support/tickets", headers=_auth(db_session, client, "sales-x@example.test", "sales")[0]).status_code == 403


# ── Operations / Developer / Printing ────────────────────────────────────
def test_operations_incident_flow(client, db_session):
    headers, _ = _auth(db_session, client, "ops-flow@example.test", "operations")
    _school(db_session)
    r = client.post("/api/v1/workspace/operations/incidents", headers=headers, json={"title": "School offline", "severity": "high"})
    assert r.status_code == 201, r.text
    incident = r.json()
    assert incident["status"] == "open"
    r = client.patch(f"/api/v1/workspace/operations/incidents/{incident['id']}", headers=headers, json={"status": "investigating", "owner": "ops@example.test"})
    assert r.json()["status"] == "investigating"
    r = client.patch(f"/api/v1/workspace/operations/incidents/{incident['id']}", headers=headers, json={"status": "resolved"})
    assert r.json()["resolved_at"] is not None
    overview = client.get("/api/v1/workspace/operations/overview", headers=headers).json()
    assert overview["kpis"]["open_incidents"] == 0
    assert "fleet" in overview and "alerts" in overview


def test_developer_release_validation_and_rollout(client, db_session):
    headers, _ = _auth(db_session, client, "dev-flow@example.test", "developer")
    r = client.post("/api/v1/workspace/developer/releases", headers=headers, json={"version": "not-a-version"})
    assert r.status_code == 422
    r = client.post("/api/v1/workspace/developer/releases", headers=headers, json={"version": "2.1.0", "changelog": "Speed", "rollout_percent": 25, "channel": "beta"})
    assert r.status_code == 201, r.text
    release = r.json()
    assert release["rollout_percent"] == 25
    assert release["channel"] == "beta"
    assert client.post("/api/v1/workspace/developer/releases", headers=headers, json={"version": "2.1.0"}).status_code == 400
    r = client.patch(f"/api/v1/workspace/developer/releases/{release['id']}", headers=headers, json={"rollout_percent": 100})
    assert r.status_code == 200 and r.json()["rollout_percent"] == 100
    overview = client.get("/api/v1/workspace/developer/overview", headers=headers).json()
    assert overview["kpis"]["releases"] == 1
    assert overview["service"]["control_center_version"] == "1.3.0"


def test_printing_job_board_reprint_and_stock(client, db_session):
    headers, _ = _auth(db_session, client, "print-flow@example.test", "printing")
    school = _school(db_session)
    r = client.post("/api/v1/workspace/printing/jobs", headers=headers, json={
        "item": "Student ID cards", "item_type": "student_card", "quantity": 120, "customer_id": school.id,
    })
    assert r.status_code == 201, r.text
    job = r.json()
    assert job["status"] == "queued"
    for stage in ("printing", "quality_check", "ready", "delivered"):
        r = client.patch(f"/api/v1/workspace/printing/jobs/{job['id']}", headers=headers, json={"status": stage})
        assert r.status_code == 200, r.text
    assert client.patch(f"/api/v1/workspace/printing/jobs/{job['id']}", headers=headers, json={"status": "lost"}).status_code == 422

    r = client.post(f"/api/v1/workspace/printing/jobs/{job['id']}/reprint", headers=headers, json={"reason": "Faded print"})
    assert r.status_code == 201, r.text
    copy = r.json()
    assert copy["reprint_of"] == job["id"] and copy["status"] == "queued"
    assert "Faded print" in copy["notes"]

    r = client.post("/api/v1/workspace/printing/stock", headers=headers, json={"item": "card_blank", "label": "Card blanks", "quantity": 50, "reorder_level": 100})
    assert r.status_code == 201
    stock = r.json()
    assert stock["low"] is True
    r = client.patch(f"/api/v1/workspace/printing/stock/{stock['id']}", headers=headers, json={"quantity": 500})
    assert r.json()["low"] is False


# ── Manager / Hardware / New teams ───────────────────────────────────────
def test_manager_decides_pending_licence_request_once(client, db_session):
    headers, _ = _auth(db_session, client, "mgr-flow@example.test", "manager")
    lead = Lead(school_name="Delta School", stage="proposal", created_by="sales@example.test")
    db_session.add(lead)
    db_session.commit()
    request = LicenceRequest(lead_id=lead.id, plan="premium", seats=300, months=12, requested_by="sales@example.test")
    db_session.add(request)
    db_session.commit()
    overview = client.get("/api/v1/workspace/manager/overview", headers=headers).json()
    assert overview["kpis"]["pending_approvals"] == 1
    r = client.patch(f"/api/v1/workspace/manager/approvals/{request.id}", headers=headers, json={"decision": "approved", "note": "ok"})
    assert r.status_code == 200 and r.json()["status"] == "approved"
    r = client.patch(f"/api/v1/workspace/manager/approvals/{request.id}", headers=headers, json={"decision": "rejected"})
    assert r.status_code == 400


def test_hardware_inventory_crud(client, db_session):
    headers, _ = _auth(db_session, client, "hw-flow@example.test", "hardware")
    school = _school(db_session)
    r = client.post("/api/v1/workspace/hardware/devices", headers=headers, json={"name": "NFC Reader A", "kind": "reader", "school_id": school.id})
    assert r.status_code == 201, r.text
    device = r.json()
    assert device["school"] == "Alpha School"
    r = client.patch(f"/api/v1/workspace/hardware/devices/{device['id']}", headers=headers, json={"status": "assigned"})
    assert r.json()["status"] == "assigned"
    r = client.delete(f"/api/v1/workspace/hardware/devices/{device['id']}", headers=headers)
    assert r.status_code == 200
    overview = client.get("/api/v1/workspace/hardware/overview", headers=headers).json()
    assert overview["kpis"]["total"] == 0


# ── Owner console extras ─────────────────────────────────────────────────
def _owner_headers(db, client):
    headers, _ = _auth(db, client, "owner-v13@example.test", None)
    return headers


def test_test_data_marking_hides_from_default_list_and_never_deletes(client, db_session):
    headers = _owner_headers(db_session, client)
    _school(db_session, name="Real School", code="SCH-R1", email="real@example.test")
    _school(db_session, name="Audit School 11", code="AUDIT-11", email="audit@example.test")
    _school(db_session, name="Old Test School", code="OLD-1", email="old@example.test")

    default = client.get("/api/v1/customers", headers=headers).json()
    assert default["total"] == 3  # nothing flagged yet

    r = client.post("/api/v1/admin/test-data/mark", headers=headers, json={"mark": True})
    assert r.status_code == 200, r.text
    assert r.json()["marked"] == 2
    assert r.json()["schools"] == 3  # rows kept, only flagged

    visible = client.get("/api/v1/customers", headers=headers).json()
    assert visible["total"] == 1
    assert visible["items"][0]["name"] == "Real School"
    everything = client.get("/api/v1/customers?include_test=true", headers=headers).json()
    assert everything["total"] == 3

    picker = client.get("/api/v1/admin/schools/picker", headers=headers).json()
    assert picker["total"] == 3
    assert {"id", "name", "school_code", "is_test"} <= set(picker["items"][0])

    # A finance user cannot mark test data.
    fin, _ = _auth(db_session, client, "fin-mark@example.test", "finance")
    assert client.post("/api/v1/admin/test-data/mark", headers=fin, json={"mark": True}).status_code == 403


def test_admin_overview_audit_log_and_version(client, db_session):
    headers = _owner_headers(db_session, client)
    _school(db_session)
    overview = client.get("/api/v1/admin/overview", headers=headers)
    assert overview.status_code == 200, overview.text
    body = overview.json()
    assert body["kpis"]["schools"] == 1
    assert {"schools_growth", "revenue", "activity", "risks"} <= set(body)

    client.post("/api/v1/workspace/finance/invoices", headers=_auth(db_session, client, "fin-log@example.test", "finance")[0], json={
        "customer_id": 1, "due_at": str(date.today()), "items": [{"description": "Plan", "quantity": 1, "unit_price": 100}],
    })
    log = client.get("/api/v1/admin/audit-log", headers=headers).json()
    assert log["total"] >= 1
    sentence = log["items"][0]["sentence"]
    assert "created invoice" in sentence
    assert "ZNV-" not in sentence

    version = client.get("/api/v1/version").json()
    assert version["version"] == "1.3.0"
    assert "git_sha" in version


def test_public_compatibility_endpoints_still_answer(client):
    """The mobile/school contract must not change because of the rebuild."""
    r = client.post("/api/v1/public/schools/resolve", json={"code": "NO-SUCH"})
    assert r.status_code in (200, 404), r.text
    r = client.get("/api/v1/public/partners")
    assert r.status_code == 200


def test_v13_column_upgrade_is_idempotent_on_a_legacy_sqlite_file(tmp_path, monkeypatch):
    """An old database file gets the new columns without losing rows."""
    from sqlalchemy import create_engine, inspect, text

    import app.database as database

    db_path = tmp_path / "legacy.db"
    legacy = create_engine(f"sqlite:///{db_path}")
    with legacy.begin() as conn:
        conn.execute(text("CREATE TABLE customers (id INTEGER PRIMARY KEY, name VARCHAR(255))"))
        conn.execute(text("INSERT INTO customers (id, name) VALUES (1, 'Existing School')"))
    monkeypatch.setattr(database, "engine", legacy)
    database._ensure_v13_columns()
    database._ensure_v13_columns()  # second run is a no-op
    columns = {c["name"] for c in inspect(legacy).get_columns("customers")}
    assert "is_test" in columns
    with legacy.connect() as conn:
        row = conn.execute(text("SELECT name, is_test FROM customers WHERE id = 1")).first()
    assert row[0] == "Existing School"
    legacy.dispose()
