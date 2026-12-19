"""Regression test: the parent ID card endpoint must honour `restrict_id_card`.

Found in the two-machine run: licence status carried `restrict_id_card`, but no
endpoint checked it; the parent ID card printed normally for an expired or
suspended licence. It now uses the same `require_licensed_feature("id_card")`
gate as NFC, QR and import.
"""
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.v1.endpoints import parents as parents_endpoints
from app.api.v1.deps import get_current_user
from app.database import get_db


def _make_client():
    app = FastAPI()
    app.include_router(parents_endpoints.router, prefix="/api/v1")
    db = MagicMock()
    app.dependency_overrides[get_db] = lambda: db
    user = SimpleNamespace(id="user-1", school_id="school-1", is_superuser=False, is_active=True)
    app.dependency_overrides[get_current_user] = lambda: user
    return TestClient(app)


def test_id_card_is_blocked_when_licence_restricts_id_card():
    client = _make_client()
    blocked = {"valid": False, "restrict_id_card": True, "message": "License has expired"}
    with patch("app.services.license_crypto.get_cached_license_status", return_value=blocked):
        resp = client.get("/api/v1/parents/parent-1/id-card")
    assert resp.status_code == 403
    assert "id_card" in resp.text or "ID card" in resp.text or "View only mode" in resp.text


def test_id_card_still_renders_when_licence_is_valid():
    client = _make_client()
    valid = {"valid": True, "restrict_id_card": False, "message": "License is valid"}
    with patch("app.services.license_crypto.get_cached_license_status", return_value=valid), \
            patch.object(parents_endpoints.parent_service, "get_parent", return_value=None):
        resp = client.get("/api/v1/parents/parent-1/id-card")
    # The gate passes and the handler reaches its normal "not found" answer.
    assert resp.status_code == 404
