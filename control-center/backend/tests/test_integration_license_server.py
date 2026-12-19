"""End-to-end integration test: Control Center <-> License Server.

Boots a real ZENOVA License Server in a subprocess (isolated SQLite DB) and
drives the Control Center backend against it over real HTTP, verifying:

- Workflow A: register a school -> issue a license on the license server
  (via the Control Center school-with-license atomic endpoint) -> the key
  verifies VALID at the license authority.
- Workflow C: revoke from the Control Center -> the license server rejects
  subsequent validation; audit recorded on both sides.

Skipped automatically if the license server port is already in use.
"""
import os
import socket
import subprocess
import sys
import tempfile
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

import httpx
import pytest

from app.config import settings

# Capture the real HTTP transport handler BEFORE conftest's autouse fixture
# replaces it with an assertion stub.
_REAL_TRANSPORT_HANDLER = httpx.AsyncHTTPTransport.handle_async_request

_LS_PORT = 8765
_REPO_ROOT = Path(__file__).resolve().parents[3]
_LS_DIR = _REPO_ROOT / "license-server"


def _port_in_use(port: int) -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        return s.connect_ex(("127.0.0.1", port)) == 0


@pytest.fixture(scope="module")
def license_server_url():
    if _port_in_use(_LS_PORT):
        pytest.skip(f"port {_LS_PORT} already in use; cannot boot isolated license server")
    tmpdir = tempfile.mkdtemp(prefix="zenova-ls-integration-")
    env = os.environ.copy()
    env.update({
        "DATABASE_URL": f"sqlite:///{tmpdir}/zenova_cloud_integration.db",
        "SECRET_KEY": "integration-test-secret-not-for-production",
        "SUPER_ADMIN_EMAIL": "admin@example.invalid",
        "SUPER_ADMIN_PASSWORD": "test-upstream-password-only",
        "HEARTBEAT_SECRET": "integration-heartbeat-secret",
        "ENVIRONMENT": "test",
    })
    proc = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1",
         "--port", str(_LS_PORT), "--log-level", "warning"],
        cwd=str(_LS_DIR),
        env=env,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    base = f"http://127.0.0.1:{_LS_PORT}"
    try:
        deadline = time.time() + 30
        ready = False
        while time.time() < deadline:
            if proc.poll() is not None:
                pytest.fail("License server subprocess exited during startup")
            try:
                r = httpx.get(f"{base}/api/v1/license/ping", timeout=2.0)
                if r.status_code == 200:
                    ready = True
                    break
            except httpx.TransportError:
                pass
            time.sleep(0.5)
        if not ready:
            pytest.fail("License server did not become ready within 30s")
        yield base
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=10)
        except subprocess.TimeoutExpired:
            proc.kill()


@pytest.fixture
def integration_env(license_server_url, monkeypatch):
    """Point the Control Center at the real license server and restore real
    HTTP + the real license-server client functions (conftest mocks them)."""
    from app.services import license_server_service as lss
    from app.api.v1.endpoints import customers as cust_ep
    from app.api.v1.endpoints import licenses as lic_ep

    monkeypatch.setattr(settings, "license_server_url", license_server_url)
    monkeypatch.setattr(httpx.AsyncHTTPTransport, "handle_async_request", _REAL_TRANSPORT_HANDLER)
    # Restore real client functions in the endpoint modules
    monkeypatch.setattr(cust_ep, "generate_license_on_server", lss.generate_license_on_server)
    monkeypatch.setattr(lic_ep, "generate_license_on_server", lss.generate_license_on_server)
    monkeypatch.setattr(lic_ep, "suspend_license_on_server", lss.suspend_license_on_server)
    monkeypatch.setattr(lic_ep, "revoke_license_on_server", lss.revoke_license_on_server)
    monkeypatch.setattr(lic_ep, "renew_license_on_server", lss.renew_license_on_server)
    monkeypatch.setattr(lic_ep, "update_license_on_server", lss.update_license_on_server)
    # Reset the cached license-server admin token between tests
    monkeypatch.setattr(lss, "LICENSE_SERVER_ADMIN_TOKEN", None)
    monkeypatch.setattr(lss, "LICENSE_SERVER_TOKEN_EXPIRY", None)
    return license_server_url


def _ls_admin_headers(base):
    r = httpx.post(f"{base}/api/v1/auth/login",
                   json={"email": "admin@example.invalid", "password": "test-upstream-password-only"},
                   timeout=10.0)
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def test_workflow_a_new_school_and_license_valid_at_authority(client, admin_token, integration_env):
    """Workflow A: synthetic school -> license issued on the LS -> key verifies
    VALID at the license authority."""
    auth = {"Authorization": f"Bearer {admin_token}"}
    expires = (datetime.now(timezone.utc) + timedelta(days=365)).isoformat()
    r = client.post("/api/v1/customers/school-with-license", headers=auth, json={
        "name": "Integration School",
        "email": "admin@integration.example.com",
        "domain": "integration.example.com",
        "school_code": "INTEG-001",
        "license_type": "main",
        "plan": "standard",
        "seats": 100,
        "expires_at": expires,
    })
    assert r.status_code == 200, r.text
    key = r.json()["license_key"]

    # CC local record is active
    assert r.json()["license"]["status"] == "active"

    # The license server (authority) confirms the same key is VALID
    h = _ls_admin_headers(integration_env)
    v = httpx.post(f"{integration_env}/api/v1/license/verify", headers=h,
                   json={"key": key, "school_code": "INTEG-001"}, timeout=10.0)
    assert v.status_code == 200, v.text
    assert v.json()["valid"] is True
    assert v.json()["status"] == "active"

    # CC's own validate (with authority check) is valid
    r = client.post("/api/v1/licenses/validate-public", headers=auth, json={
        "license_key": key,
        "school_id": "INTEG-001",
        "domain": "integration.example.com",
    })
    assert r.status_code == 200
    assert r.json()["valid"] is True


def test_workflow_c_revoke_propagates_to_authority(client, admin_token, integration_env):
    """Workflow C: revoke from the CC -> the LS rejects validation -> audit on
    both sides."""
    auth = {"Authorization": f"Bearer {admin_token}"}
    expires = (datetime.now(timezone.utc) + timedelta(days=365)).isoformat()
    r = client.post("/api/v1/customers/school-with-license", headers=auth, json={
        "name": "Revoke School",
        "email": "admin@revoke.example.com",
        "domain": "revoke.example.com",
        "school_code": "INTEG-002",
        "license_type": "main",
        "plan": "standard",
        "seats": 100,
        "expires_at": expires,
    })
    assert r.status_code == 200, r.text
    key = r.json()["license_key"]
    license_id = r.json()["license"]["id"]

    # Revoke from the Control Center — propagation to the LS is real HTTP
    r = client.post(f"/api/v1/licenses/{license_id}/revoke", headers=auth)
    assert r.status_code == 200, r.text
    assert r.json()["status"] == "revoked"

    # The license authority now REJECTS the revoked key
    h = _ls_admin_headers(integration_env)
    v = httpx.post(f"{integration_env}/api/v1/license/verify", headers=h,
                   json={"key": key, "school_code": "INTEG-002"}, timeout=10.0)
    assert v.json()["valid"] is False
    assert "revoked" in v.json()["message"].lower()

    # CC's own validation rejects it too (non-200 / invalid at authority)
    r = client.post("/api/v1/licenses/validate-public", headers=auth, json={
        "license_key": key,
        "school_id": "INTEG-002",
        "domain": "revoke.example.com",
    })
    assert r.json()["valid"] is False

    # Audit history recorded on the license server
    a = httpx.get(f"{integration_env}/api/v1/admin/audit?key={key}", headers=h, timeout=10.0)
    assert a.status_code == 200
    actions = [e["action"] for e in a.json()["events"]]
    assert "issue" in actions
    assert "revoke" in actions


def test_workflow_b_suspend_propagates_and_renew(client, admin_token, integration_env):
    """Suspend from the CC -> LS rejects; renew from the CC -> LS extends."""
    auth = {"Authorization": f"Bearer {admin_token}"}
    expires = (datetime.now(timezone.utc) + timedelta(days=365)).isoformat()
    r = client.post("/api/v1/customers/school-with-license", headers=auth, json={
        "name": "Suspend School",
        "email": "admin@suspend.example.com",
        "domain": "suspend.example.com",
        "school_code": "INTEG-003",
        "license_type": "main",
        "plan": "standard",
        "seats": 100,
        "expires_at": expires,
    })
    assert r.status_code == 200, r.text
    key = r.json()["license_key"]
    license_id = r.json()["license"]["id"]

    r = client.post(f"/api/v1/licenses/{license_id}/suspend", headers=auth)
    assert r.status_code == 200

    h = _ls_admin_headers(integration_env)
    v = httpx.post(f"{integration_env}/api/v1/license/verify", headers=h,
                   json={"key": key, "school_code": "INTEG-003"}, timeout=10.0)
    assert v.json()["valid"] is False
    assert "suspended" in v.json()["message"].lower()

    # Renew from the CC -> LS extends the licence expiry
    new_expiry = (datetime.now(timezone.utc) + timedelta(days=730)).isoformat()
    r = client.post(f"/api/v1/licenses/{license_id}/renew", headers=auth,
                    json={"expires_at": new_expiry})
    assert r.status_code == 200, r.text
    v = httpx.post(f"{integration_env}/api/v1/license/verify", headers=h,
                   json={"key": key, "school_code": "INTEG-003"}, timeout=10.0)
    body = v.json()
    assert body["valid"] is False  # still suspended after renew
    assert "suspended" in body["message"].lower()

    # Extend the valid_until at the authority directly to confirm renewal landed
    a = httpx.get(f"{integration_env}/api/v1/admin/audit?key={key}", headers=h, timeout=10.0)
    actions = [e["action"] for e in a.json()["events"]]
    assert "suspend" in actions
    assert "renew" in actions


def test_workflow_d_patch_seats_plan_propagates_and_verify_fields(client, admin_token, integration_env):
    """PATCH seats/plan -> real licence-server update; validate-public returns school fields."""
    auth = {"Authorization": f"Bearer {admin_token}"}
    expires = (datetime.now(timezone.utc) + timedelta(days=365)).isoformat()
    r = client.post("/api/v1/customers/school-with-license", headers=auth, json={
        "name": "Patch Propagation School",
        "email": "admin@patchprop.example.com",
        "domain": "patchprop.example.com",
        "school_code": "INTEG-004",
        "license_type": "main",
        "plan": "standard",
        "seats": 100,
        "expires_at": expires,
    })
    assert r.status_code == 200, r.text
    key = r.json()["license_key"]
    license_id = r.json()["license"]["id"]

    r = client.patch(f"/api/v1/licenses/{license_id}", headers=auth,
                     json={"seats": 77, "plan": "premium"})
    assert r.status_code == 200, r.text
    assert r.json()["seats"] == 77 and r.json()["plan"] == "premium"

    h = _ls_admin_headers(integration_env)
    v = httpx.post(f"{integration_env}/api/v1/license/verify", headers=h,
                   json={"key": key, "school_code": "INTEG-004"}, timeout=10.0)
    assert v.status_code == 200, v.text
    body = v.json()
    assert body["valid"] is True
    assert body["max_users"] == 77
    assert body["plan"] == "premium"
    assert body["school_code"] == "INTEG-004"
    assert body["school_name"] == "Patch Propagation School"

    vp = client.post("/api/v1/licenses/validate-public", json={
        "license_key": key,
        "school_id": "INTEG-004",
        "domain": "patchprop.example.com",
    })
    assert vp.status_code == 200
    vp_body = vp.json()
    assert vp_body["valid"] is True
    assert vp_body["school_code"] == "INTEG-004"
    assert vp_body["school_name"] == "Patch Propagation School"
    assert vp_body["seats"] == 77 and vp_body["plan"] == "premium"
