"""Licence feature entitlements in the Control Center.

The plan decides the feature set (standard = base + QR, no NFC, no ID card),
PATCH /licenses/{id} propagates it to the licence server, validate-public
returns the authority's set to the school, and the public school heartbeat
carries it so a feature change reaches the school without a reinstall.
"""
from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock

from fastapi.testclient import TestClient

from app.api.v1.endpoints import licenses as licenses_ep
from app.services import license_features

BASE_QR = {"qr": True, "nfc": False, "id_card": False, "import": True}


def _auth(token):
    return {"Authorization": f"Bearer {token}"}


def _create_school(client, token, suffix):
    r = client.post(
        "/api/v1/customers",
        headers=_auth(token),
        json={
            "name": "Features Test School",
            "domain": f"feat-{suffix.lower()}.zenova.et",
            "email": f"feat-{suffix.lower()}@zenova.et",
            "school_code": suffix,
        },
    )
    assert r.status_code == 200, r.text
    return r.json()


def _future():
    return (datetime.now(timezone.utc) + timedelta(days=365)).isoformat()


def test_standard_plan_is_base_plus_qr_without_nfc_or_id_card():
    assert license_features.plan_features("standard") == BASE_QR
    assert license_features.plan_features("premium")["nfc"] is True
    assert license_features.plan_features("premium")["id_card"] is True
    # Unknown plans fall back to the base plan, never to "everything on".
    assert license_features.plan_features("unknown") == BASE_QR


def test_create_license_uses_the_plan_feature_set(client, admin_token):
    school = _create_school(client, admin_token, "FEATA")
    r = client.post(
        "/api/v1/licenses",
        headers=_auth(admin_token),
        json={
            "customer_id": school["id"],
            "license_type": "main",
            "plan": "standard",
            "seats": 50,
            "expires_at": _future(),
        },
    )
    assert r.status_code == 201, r.text
    assert r.json()["features"] == BASE_QR


def test_generate_key_sends_plan_feature_set_to_authority(client, admin_token, monkeypatch):
    # A syntactically valid licence-server key; the authority call itself is mocked.
    fake = AsyncMock(return_value={"key": "ZNV-M-" + "1" * 43 + "-ABCDEF12"})
    monkeypatch.setattr(licenses_ep, "generate_license_on_server", fake)
    school = _create_school(client, admin_token, "FEATB")
    r = client.post(
        "/api/v1/licenses/generate-key",
        headers=_auth(admin_token),
        json={
            "customer_id": school["id"],
            "license_type": "main",
            "plan": "standard",
            "seats": 50,
            "expires_at": _future(),
            "features": {"qr": True, "nfc": True, "id_card": False, "import": True},
        },
    )
    assert r.status_code == 201, r.text
    kwargs = fake.await_args.kwargs
    assert kwargs["plan"] == "standard"
    assert kwargs["features"] == {"qr": True, "nfc": True, "id_card": False, "import": True}
    assert r.json()["features"] == {"qr": True, "nfc": True, "id_card": False, "import": True}


def test_patch_features_propagates_to_license_server(client, admin_token):
    school = _create_school(client, admin_token, "FEATC")
    lic = client.post(
        "/api/v1/licenses",
        headers=_auth(admin_token),
        json={
            "customer_id": school["id"],
            "license_type": "main",
            "plan": "standard",
            "seats": 50,
            "expires_at": _future(),
        },
    ).json()
    assert lic["features"] == BASE_QR

    enabled = {**BASE_QR, "nfc": True}
    r = client.patch(
        f"/api/v1/licenses/{lic['id']}",
        headers=_auth(admin_token),
        json={"features": enabled},
    )
    assert r.status_code == 200, r.text
    assert r.json()["features"] == enabled

    mocked = licenses_ep.update_license_on_server
    mocked.assert_awaited_once()
    args, kwargs = mocked.await_args
    assert args[0] == lic["license_key"]
    assert kwargs["features"] == enabled
    assert "plan" in kwargs

    # Read back: the stored entitlement survives a fresh GET.
    got = client.get(f"/api/v1/licenses/{lic['id']}", headers=_auth(admin_token)).json()
    assert got["features"]["nfc"] is True


def test_validate_public_returns_features_from_the_authority(client, admin_token, monkeypatch):
    school = _create_school(client, admin_token, "FEATD")
    future = _future()
    r = client.post(
        "/api/v1/licenses/generate-key",
        headers=_auth(admin_token),
        json={
            "customer_id": school["id"],
            "license_type": "main",
            "plan": "standard",
            "seats": 50,
            "expires_at": future,
        },
    )
    assert r.status_code == 201, r.text
    key = r.json()["license_key"]
    authority_features = {"qr": True, "nfc": True, "id_card": False, "import": True}

    monkeypatch.setattr(
        licenses_ep,
        "verify_license_on_server_public",
        AsyncMock(return_value={"valid": True, "features": authority_features}),
    )
    r = client.post(
        "/api/v1/licenses/validate-public",
        json={"license_key": key, "school_id": "FEATD", "domain": school["domain"]},
    )
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["valid"] is True
    assert body["features"] == authority_features


def test_validate_public_falls_back_to_local_features_when_authority_is_down(client, admin_token, monkeypatch):
    school = _create_school(client, admin_token, "FEATE")
    r = client.post(
        "/api/v1/licenses/generate-key",
        headers=_auth(admin_token),
        json={
            "customer_id": school["id"],
            "license_type": "main",
            "plan": "standard",
            "seats": 50,
            "expires_at": _future(),
        },
    )
    key = r.json()["license_key"]
    monkeypatch.setattr(licenses_ep, "verify_license_on_server_public", AsyncMock(return_value=None))
    r = client.post(
        "/api/v1/licenses/validate-public",
        json={"license_key": key, "school_id": "FEATE", "domain": school["domain"]},
    )
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["valid"] is True
    assert body["features"] == BASE_QR


def test_public_heartbeat_carries_the_licence_feature_set(client, admin_token):
    school = _create_school(client, admin_token, "FEATF")
    client.post(
        "/api/v1/licenses",
        headers=_auth(admin_token),
        json={
            "customer_id": school["id"],
            "license_type": "main",
            "plan": "standard",
            "seats": 50,
            "expires_at": _future(),
        },
    )
    r = client.post(
        "/api/v1/public/schools/heartbeat",
        json={"school_code": "FEATF", "version": "2.0.0-r2", "server_id": "SRV-FEAT"},
    )
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["found"] is True
    assert body["features"] == BASE_QR
    assert body["control"]["suspend"] is False
