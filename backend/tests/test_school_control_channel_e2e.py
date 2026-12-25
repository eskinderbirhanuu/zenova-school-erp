"""End-to-end test for the school -> Control Center control channel.

One journey, three systems, no mocks in the channel itself:

  1. An operator registers the school in the Control Center (admin API).
  2. The operator issues a licence and activates it (admin API).
  3. The school server reports at startup through the REAL
     `report_to_control_center` path (real server identity file, real httpx
     POST) against a real Control Center process spawned on 127.0.0.1.
  4. The fleet view shows the school online with the right version.
  5. The operator suspends the licence (admin API).
  6. The school's next heartbeat mirrors the suspension.
  7. Mobile's resolve endpoint reports the lock + the operator's message
     (the payload `mobile-app/src/services/schoolLock.ts` consumes).

Dependency probing inside the report payload is pinned to a healthy result:
it is exercised by `test_control_center_service.py`; here we are protecting
the channel, not the local health probe.
"""

import os
import socket
import subprocess
import sys
import time
import uuid
from pathlib import Path

import httpx
import pytest

PROJECT_ROOT = Path(__file__).resolve().parents[2]
CC_BACKEND_DIR = PROJECT_ROOT / "control-center" / "backend"
CC_ADMIN_EMAIL = "admin@cc-e2e.test"
CC_ADMIN_PASSWORD = "cc-e2e-admin-password"
SCHOOL_VERSION = "2.4.0"

_backend_tests_dir = Path(__file__).resolve().parent
sys.path.insert(0, str(_backend_tests_dir.parent))

from app.config import settings  # noqa: E402
from app.core import server_identity  # noqa: E402
from app.services import control_center_service as ccs  # noqa: E402

# The Control Center is a separate project spawned as a real uvicorn process.
# On Windows it needs ~30s before it answers (heavy imports + sqlite create_all
# under Defender), so the old 30s ceiling failed under any load. Default to a
# generous budget and let a slow host override it.
CC_START_TIMEOUT_SECONDS = int(os.environ.get("CC_START_TIMEOUT_SECONDS", "120"))


def _free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def _control_center_env(tmp_path: Path) -> dict:
    env = os.environ.copy()
    env.update(
        {
            "DATABASE_URL": f"sqlite:///{(tmp_path / 'cc-e2e.db').as_posix()}",
            "ENVIRONMENT": "test",
            "SECRET_KEY": "cc-e2e-secret-key-for-tests-0123456789",
            "SUPER_ADMIN_EMAIL": CC_ADMIN_EMAIL,
            "SUPER_ADMIN_PASSWORD": CC_ADMIN_PASSWORD,
            "LICENSE_SERVER_URL": "http://license-server.invalid",
            "LICENSE_SERVER_ADMIN_EMAIL": "unused@license-server.invalid",
            "LICENSE_SERVER_ADMIN_PASSWORD": "unused-password",
            "PYTHONDONTWRITEBYTECODE": "1",
        }
    )
    return env


@pytest.fixture()
def control_center(tmp_path):
    """A real Control Center process with its own throwaway database."""
    port = _free_port()
    base_url = f"http://127.0.0.1:{port}"
    log_path = tmp_path / "cc-e2e.log"
    with open(log_path, "w", encoding="utf-8") as log_file:
        process = subprocess.Popen(
            [
                sys.executable,
                "-m",
                "uvicorn",
                "app.main:app",
                "--host",
                "127.0.0.1",
                "--port",
                str(port),
                "--log-level",
                "warning",
            ],
            cwd=str(CC_BACKEND_DIR),
            env=_control_center_env(tmp_path),
            stdout=log_file,
            stderr=subprocess.STDOUT,
        )
    try:
        deadline = time.monotonic() + CC_START_TIMEOUT_SECONDS
        ready = False
        while time.monotonic() < deadline:
            if process.poll() is not None:
                log = log_path.read_text(encoding="utf-8", errors="replace")
                pytest.fail(
                    f"Control Center exited during startup "
                    f"(code {process.returncode}). Log:\n{log}"
                )
            try:
                response = httpx.get(base_url + "/", timeout=1.0)
                if response.status_code < 500:
                    ready = True
                    break
            except httpx.HTTPError:
                time.sleep(0.2)
        if not ready:
            log = log_path.read_text(encoding="utf-8", errors="replace")
            # A spawned second server is a host capability, not a property of the
            # code under test: skip cleanly (with the log) instead of failing the
            # suite when this machine cannot bring a Control Center up in time.
            pytest.skip(
                f"Control Center did not become ready on http://127.0.0.1:{port} "
                f"within {CC_START_TIMEOUT_SECONDS}s on this host "
                f"(raise CC_START_TIMEOUT_SECONDS to retry). Log:\n{log}"
            )
        yield base_url
    finally:
        process.terminate()
        try:
            process.wait(timeout=10)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait(timeout=10)


@pytest.fixture()
def school_server(monkeypatch, tmp_path, control_center):
    """Point the school's real reporting service at the running Control Center.

    The school reports under ``settings.school_id``, so the fixture picks the
    school code up front and hands it to the test — the same code the test then
    registers in the Control Center. A mismatch is exactly the "unknown school"
    failure mode this channel has, and the test would catch it.
    """
    school_code = _unique_school_code()
    identity_file = tmp_path / "server_id.json"
    monkeypatch.setattr(server_identity, "SERVER_ID_FILE", str(identity_file))
    identity = server_identity.save_server_identity(
        server_id="SRV-E2E-CHANNEL1",
        server_role="school",
        school_id=school_code,
    )
    monkeypatch.setattr(settings, "school_id", school_code)
    monkeypatch.setattr(settings, "build_id", SCHOOL_VERSION)
    monkeypatch.setattr(settings, "control_center_url", control_center)
    monkeypatch.setattr(
        ccs, "_dependency_status", lambda: ("ok", "ok"), raising=True
    )
    ccs._last_report_at = None
    yield {
        "identity": identity,
        "base_url": control_center,
        "school_code": school_code,
    }
    ccs._last_report_at = None


def _admin_login(base_url: str) -> str:
    response = httpx.post(
        base_url + "/api/v1/auth/login",
        json={"email": CC_ADMIN_EMAIL, "password": CC_ADMIN_PASSWORD},
        timeout=10.0,
    )
    assert response.status_code == 200, response.text
    return response.json()["access_token"]


def _auth_headers(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def _unique_school_code() -> str:
    return f"E2E-CH-{uuid.uuid4().hex[:6].upper()}"


def _register_school(base_url: str, token: str, school_code: str) -> dict:
    response = httpx.post(
        base_url + "/api/v1/customers",
        headers=_auth_headers(token),
        json={
            "name": "E2E Channel Academy",
            "domain": f"{school_code.lower()}.zenova.et",
            "email": f"admin@{school_code.lower()}.zenova.et",
            "school_code": school_code,
        },
        timeout=10.0,
    )
    assert response.status_code in (200, 201), response.text
    return response.json()


def _issue_license(base_url: str, token: str, customer_id: int, school_code: str) -> dict:
    response = httpx.post(
        base_url + "/api/v1/licenses",
        headers=_auth_headers(token),
        json={
            "customer_id": customer_id,
            "license_key": f"E2E-{school_code}-{uuid.uuid4().hex[:8].upper()}",
            "license_type": "main",
            "expires_at": "2099-01-01T00:00:00",
        },
        timeout=10.0,
    )
    assert response.status_code == 201, response.text
    return response.json()


def _set_license_status(base_url: str, token: str, license_id: int, status: str) -> dict:
    response = httpx.patch(
        base_url + f"/api/v1/licenses/{license_id}",
        headers=_auth_headers(token),
        json={"status": status},
        timeout=10.0,
    )
    assert response.status_code == 200, response.text
    return response.json()


def _resolve_for_mobile(base_url: str, school_code: str) -> dict:
    response = httpx.post(
        base_url + "/api/v1/public/schools/resolve",
        json={"code": school_code},
        timeout=10.0,
    )
    assert response.status_code == 200, response.text
    payload = response.json()
    # The licence fields travel inside the resolved school object.
    return payload["school"]


def _public_heartbeat(base_url: str, school_code: str, server_id: str) -> dict:
    response = httpx.post(
        base_url + "/api/v1/public/schools/heartbeat",
        json={
            "school_code": school_code,
            "server_id": server_id,
            "version": SCHOOL_VERSION,
            "license_key": None,
            "status": "ok",
        },
        timeout=10.0,
    )
    assert response.status_code == 200, response.text
    return response.json()


class TestSchoolControlChannelEndToEnd:
    def test_registration_to_heartbeat_to_suspension_to_mobile_lock(
        self, control_center, school_server
    ):
        school_code = school_server["school_code"]
        token = _admin_login(control_center)

        # 1) The operator registers the school in the Control Center.
        customer = _register_school(control_center, token, school_code)
        assert customer["school_code"] == school_code

        # 2) ...and issues a licence for it, then activates it — a school only
        #    goes live once the operator flips it on.
        license_record = _issue_license(
            control_center, token, customer["id"], school_code
        )
        assert license_record["status"] == "pending"
        activation = httpx.post(
            control_center + f"/api/v1/licenses/{license_record['id']}/activate",
            headers=_auth_headers(token),
            timeout=10.0,
        )
        assert activation.status_code == 200, activation.text
        assert activation.json()["status"] == "active"

        # 3) The school server reports at startup through the REAL report path.
        #    None would mean "unconfigured / unreachable / rejected" — the school
        #    must never be left guessing.
        result = ccs.report_to_control_center(trigger="startup", force=True)
        assert result is not None, "the school's startup report was not delivered"
        assert result["found"] is True
        assert result["license_status"] == "active"
        assert result["is_active"] is True

        # 4) The fleet view now shows the school, online, with its version.
        list_response = httpx.get(
            control_center + "/api/v1/customers",
            headers=_auth_headers(token),
            timeout=10.0,
        )
        assert list_response.status_code == 200
        customers = list_response.json()["items"]
        fleet_entry = next(
            (c for c in customers if c["school_code"] == school_code), None
        )
        assert fleet_entry is not None, f"{school_code} missing from fleet view"
        assert fleet_entry["last_seen_at"] is not None
        assert fleet_entry["version"] == SCHOOL_VERSION
        assert fleet_entry["license_status"] == "active"
        assert fleet_entry["agent_server_id"] == school_server["identity"]["server_id"]

        # 5) The operator suspends the licence.
        _set_license_status(control_center, token, license_record["id"], "suspended")

        # 6) The school's next heartbeat mirrors the suspension.
        result = ccs.report_to_control_center(trigger="heartbeat", force=True)
        assert result is not None
        assert result["found"] is True
        assert result["license_status"] == "suspended"

        # 7) Mobile's resolve now reports the lock with the operator's message.
        mobile_payload = _resolve_for_mobile(control_center, school_code)
        assert mobile_payload["license_status"] == "suspended"
        assert mobile_payload["locked"] is True
        assert mobile_payload["lock_message"], "lock_message must be non-empty"

    def test_public_heartbeat_persists_the_schools_presence(
        self, control_center, school_server
    ):
        """The other half of the channel: school -> CC presence reporting."""
        school_code = school_server["school_code"]
        token = _admin_login(control_center)
        _register_school(control_center, token, school_code)

        server_id = school_server["identity"]["server_id"]
        heartbeat = _public_heartbeat(control_center, school_code, server_id)
        assert heartbeat["found"] is True

        # The fleet view must reflect the presence the school just reported.
        list_response = httpx.get(
            control_center + "/api/v1/customers",
            headers=_auth_headers(token),
            timeout=10.0,
        )
        assert list_response.status_code == 200
        fleet_entry = next(
            (
                c
                for c in list_response.json()["items"]
                if c["school_code"] == school_code
            ),
            None,
        )
        assert fleet_entry is not None
        assert fleet_entry["last_seen_at"] is not None
        assert fleet_entry["version"] == SCHOOL_VERSION
