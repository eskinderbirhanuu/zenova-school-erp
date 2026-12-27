"""Security audit 2026-12-25 — A-03: Chapa webhook uses the payment session's school key.

Drives the real endpoint over HTTP with in-memory SQLite. Only the Chapa network call
(verify_transaction) and the payment booking are stubbed.
"""
import hashlib
import hmac
import json
import os
from datetime import datetime
from decimal import Decimal
from types import SimpleNamespace

os.environ.setdefault("SECRET_KEY", "x" * 48)

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

import app.main  # noqa: F401  (registers every model on Base)
from app.database import Base, get_db
from app.config import settings
from app.main import app as fastapi_app
from app.models.school import School
from app.models.payment_session import PaymentSession
from app.models.payment_gateway_config import PaymentGatewayConfig
from app.api.v1.endpoints import parent_payments as ep
from app.services import chapa_service

SCHOOL_KEY = "school-two-secret-key"
GLOBAL_KEY = "global-secret-key"


@pytest.fixture
def env(monkeypatch, tmp_path):
    # File-backed SQLite: TestClient runs the app in another thread, and in-memory SQLite
    # is bound to the thread that created it.
    engine = create_engine(f"sqlite:///{tmp_path / 'chapa.db'}",
                           connect_args={"check_same_thread": False})
    Base.metadata.create_all(engine)
    db = sessionmaker(bind=engine)()
    db.add_all([School(id="sch-1", name="One", code="S1"), School(id="sch-2", name="Two", code="S2")])
    db.flush()
    db.add(PaymentGatewayConfig(school_id="sch-2", gateway="chapa", secret_key=SCHOOL_KEY, is_active=True))
    db.add(PaymentSession(
        session_id="ZPS-two", student_id="st-1", parent_id="pa-1", school_id="sch-2",
        amount=Decimal("100.00"), currency="ETB", payment_method="chapa", gateway="chapa",
        status="pending", expires_at=datetime(2030, 1, 1),
    ))
    db.commit()

    monkeypatch.setattr(settings, "feature_chapa", True)
    monkeypatch.setenv("CHAPA_SECRET_KEY", GLOBAL_KEY)
    monkeypatch.setenv("CHAPA_PUBLIC_KEY", "")

    verify_calls = []

    def fake_verify(tx_ref, db=None, school_id=None):
        verify_calls.append(school_id)
        return {"status": "success", "data": {"status": "success", "tx_ref": tx_ref,
                                              "amount": 100, "currency": "ETB"}}

    booked = []

    def fake_process(db_, tx_ref, data):
        booked.append(tx_ref)
        return SimpleNamespace(id="pay-1", student_id="st-1", amount=Decimal("100.00"))

    monkeypatch.setattr(chapa_service, "verify_transaction", fake_verify)
    monkeypatch.setattr(ep, "process_chapa_payment", fake_process)
    monkeypatch.setattr(ep, "_send_payment_notification", lambda *a, **k: None)

    fastapi_app.dependency_overrides[get_db] = lambda: db
    client = TestClient(fastapi_app, raise_server_exceptions=False)
    yield SimpleNamespace(client=client, verify_calls=verify_calls, booked=booked)
    fastapi_app.dependency_overrides.pop(get_db, None)
    db.close()
    engine.dispose()


def _post(client, body: dict, key: str | None):
    raw = json.dumps(body, separators=(",", ":")).encode()
    headers = {"Content-Type": "application/json"}
    if key is not None:
        headers["X-Chapa-Signature"] = hmac.new(key.encode(), raw, hashlib.sha256).hexdigest()
    return client.post("/api/v1/parent-payments/chapa/webhook", content=raw, headers=headers)


BODY = {"tx_ref": "ZPS-two", "status": "success", "reference": "CH-REF-1"}


class TestSchoolKeyRouting:
    def test_school_signed_webhook_is_accepted_and_uses_school_key(self, env):
        r = _post(env.client, BODY, SCHOOL_KEY)
        assert r.status_code == 200, r.text
        assert env.booked == ["ZPS-two"]
        # The Chapa verify call also used the school's credentials.
        assert env.verify_calls == ["sch-2"]

    def test_global_key_signature_refused_when_school_has_own_key(self, env):
        r = _post(env.client, BODY, GLOBAL_KEY)
        assert r.status_code == 400, r.text
        assert env.booked == []

    def test_unsigned_webhook_refused(self, env):
        r = _post(env.client, BODY, None)
        assert r.status_code == 400
        assert env.booked == []

    def test_unknown_tx_ref_signed_by_global_key_is_refused(self, env):
        r = _post(env.client, {"tx_ref": "ZPS-missing", "status": "success"}, GLOBAL_KEY)
        assert r.status_code == 400
        assert "Unknown payment reference" in r.text
        assert env.booked == []

    def test_amount_mismatch_still_refused_with_school_key(self, env, monkeypatch):
        def short_pay(tx_ref, db=None, school_id=None):
            return {"status": "success", "data": {"status": "success", "tx_ref": tx_ref,
                                                  "amount": 1, "currency": "ETB"}}
        monkeypatch.setattr(chapa_service, "verify_transaction", short_pay)
        r = _post(env.client, BODY, SCHOOL_KEY)
        assert r.status_code == 400
        assert env.booked == []
