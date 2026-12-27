"""A-03/A-04: a Chapa payment is recorded only when Chapa's verify response confirms the
status, tx_ref, currency and amount of OUR session or invoice. Fails closed."""
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import MagicMock

import pytest

from app.services.parent_payment_service import PaymentError, verify_chapa_against_session
from app.services.platform_commission_service import (
    PlatformCommissionError, verify_platform_invoice_payment,
)


def _session(amount="100.00", currency="ETB", sid="ZPS-abc"):
    return SimpleNamespace(session_id=sid, amount=Decimal(amount), currency=currency)


def _verified(amount=100, currency="ETB", status="success", tx_ref="ZPS-abc", top="success"):
    return {"status": top, "data": {"status": status, "tx_ref": tx_ref, "amount": amount,
                                    "currency": currency}}


class TestSessionVerification:
    def test_matching_response_passes(self):
        verify_chapa_against_session(_session(), _verified())

    def test_string_amount_with_same_value_passes(self):
        verify_chapa_against_session(_session(), _verified(amount="100.00"))

    def test_underpayment_refused(self):
        with pytest.raises(PaymentError, match="charged"):
            verify_chapa_against_session(_session(), _verified(amount=1))

    def test_overpayment_refused(self):
        with pytest.raises(PaymentError):
            verify_chapa_against_session(_session(), _verified(amount=500))

    def test_wrong_currency_refused(self):
        with pytest.raises(PaymentError, match="expected ETB"):
            verify_chapa_against_session(_session(), _verified(currency="USD"))

    def test_missing_currency_refused(self):
        with pytest.raises(PaymentError):
            verify_chapa_against_session(_session(), _verified(currency=None))

    def test_tx_ref_mismatch_refused(self):
        with pytest.raises(PaymentError, match="tx_ref"):
            verify_chapa_against_session(_session(), _verified(tx_ref="ZPS-other"))

    def test_not_success_refused(self):
        with pytest.raises(PaymentError, match="did not confirm"):
            verify_chapa_against_session(_session(), _verified(status="failed"))

    def test_top_level_not_success_refused(self):
        with pytest.raises(PaymentError, match="did not confirm"):
            verify_chapa_against_session(_session(), _verified(top="error"))

    def test_missing_amount_refused(self):
        bad = _verified()
        del bad["data"]["amount"]
        with pytest.raises(PaymentError):
            verify_chapa_against_session(_session(), bad)

    def test_empty_response_refused(self):
        with pytest.raises(PaymentError):
            verify_chapa_against_session(_session(), {})


def _invoice(total="100.00"):
    return SimpleNamespace(total_amount=Decimal(total), invoice_number="PINV-2026-00001")


class TestPlatformInvoiceVerification:
    def test_matching_response_passes(self):
        verify_platform_invoice_payment(_invoice(), "PINV-2026-00001", _verified(tx_ref="PINV-2026-00001"))

    def test_underpayment_refused(self):
        with pytest.raises(PlatformCommissionError):
            verify_platform_invoice_payment(_invoice(), "PINV-2026-00001",
                                            _verified(amount=10, tx_ref="PINV-2026-00001"))

    def test_wrong_currency_refused(self):
        with pytest.raises(PlatformCommissionError):
            verify_platform_invoice_payment(_invoice(), "PINV-2026-00001",
                                            _verified(currency="USD", tx_ref="PINV-2026-00001"))

    def test_tx_ref_mismatch_refused(self):
        with pytest.raises(PlatformCommissionError):
            verify_platform_invoice_payment(_invoice(), "PINV-2026-00001", _verified(tx_ref="PINV-OTHER"))


class TestWebhookEndpointRefusesMismatch:
    """Through the real handler: a mismatched Chapa verify must not record a payment."""

    def test_mismatch_returns_400_and_records_nothing(self, monkeypatch):
        from fastapi.testclient import TestClient
        from app.main import app
        from app.database import get_db
        from app.config import settings as cfg
        from app.core import payment_gateway as pg
        from app.api.v1.endpoints import parent_payments as ep

        monkeypatch.setattr(cfg, "feature_chapa", True)
        session = SimpleNamespace(session_id="ZPS-abc", amount=Decimal("100.00"), currency="ETB",
                                  school_id="sch-1", status="pending")
        db = MagicMock()
        db.query.return_value.filter.return_value.first.return_value = session

        class FakeGateway:
            def verify_webhook_signature(self, payload, signature):
                return True

            def verify_transaction(self, tx_ref):
                return SimpleNamespace(success=True, raw=_verified(amount=1, tx_ref="ZPS-abc"))

        monkeypatch.setattr(pg.PaymentGatewayFactory, "get_gateway", lambda *a, **k: FakeGateway())
        recorded = []
        monkeypatch.setattr(ep, "process_chapa_payment", lambda *a, **k: recorded.append(a))

        app.dependency_overrides[get_db] = lambda: db
        try:
            client = TestClient(app, raise_server_exceptions=False)
            r = client.post("/api/v1/parent-payments/chapa/webhook",
                            json={"tx_ref": "ZPS-abc", "status": "success", "reference": "CH-1"},
                            headers={"X-Chapa-Signature": "ok"})
        finally:
            app.dependency_overrides.pop(get_db, None)
        assert r.status_code == 400, r.text
        assert recorded == []  # no payment recorded
