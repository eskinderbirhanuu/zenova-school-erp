"""Public (internet) licence authority — status reporting + allow-list guard.

A school outside the LAN reaches the authority through the allow-listed public
front door (deploy/caddy/Caddyfile.public) that the Cloudflare Tunnel exposes.
Two invariants keep that working and safe:

* the school's licence status names which authority answered and when, so an
  operator can see whether the public name or the LAN fallback is in use;
* the public front door only answers the licence routes a school needs and
  404s everything else (the Control Center UI/API, team portals, admin licence
  routes must never be reachable from the internet).
"""
import re
from datetime import UTC, datetime, timedelta
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

from app.models.license import LicenseStatus, LicenseType

REPO_ROOT = Path(__file__).resolve().parents[2]
PUBLIC_CADDYFILE = REPO_ROOT / "deploy" / "caddy" / "Caddyfile.public"

ALLOWED_PUBLIC_ROUTES = {
    ("GET", "/api/v1/license/ping"),
    ("POST", "/api/v1/license/school-verify"),
    ("POST", "/api/v1/heartbeat"),
    ("POST", "/api/v1/licenses/validate-public"),
}


def _record():
    return SimpleNamespace(
        key="ZNV-M-TEST-SECRET-KEY-ABCD",
        license_type=LicenseType.MAIN,
        status=LicenseStatus.ACTIVE,
        valid_from=datetime.now(UTC) - timedelta(days=1),
        valid_until=datetime.now(UTC) + timedelta(days=30),
        max_users=50,
    )


def _status(cached):
    from app.api.v1.endpoints import licenses as endpoints

    with patch.object(endpoints.license_service, "get_license_status", return_value=_record()), \
         patch("app.services.license_crypto.get_cached_license_status", return_value=cached):
        return endpoints.get_license_status(
            db=MagicMock(),
            current_user=SimpleNamespace(school_id="school-1"),
        )


def test_status_reports_which_authority_answered_and_when():
    checked = datetime.now(UTC).isoformat()
    resp = _status({
        "valid": True,
        "message": "License is valid (cloud verified)",
        "authority_url": "https://control.example.com",
        "checked_at": checked,
    })
    body = resp.model_dump()
    assert body["authority_url"] == "https://control.example.com"
    assert body["checked_at"] == checked


def test_status_without_cloud_check_reports_no_authority():
    resp = _status({"valid": True, "message": "License in offline grace (3 days remaining)"})
    body = resp.model_dump()
    assert body["authority_url"] == ""
    assert body["checked_at"] == ""


def test_cloud_verified_status_carries_the_authority_url():
    """`validate_license_at_startup` must pass the authority URL through to the
    cached status the endpoint reads (an empty URL means the status page cannot
    tell the operator whether the public name or the LAN fallback answered)."""
    from app.services import license_crypto

    source = (REPO_ROOT / "backend" / "app" / "services" / "license_crypto.py").read_text(
        encoding="utf-8"
    )
    assert '"authority_url": str(cloud_result.get("authority_url") or "")' in source
    assert license_crypto.LICENSED_FEATURES  # module still imports after the edit


def _public_caddy_routes() -> set[tuple[str, str]]:
    text = PUBLIC_CADDYFILE.read_text(encoding="utf-8")
    routes: set[tuple[str, str]] = set()
    for block in re.finditer(r"@(\w+)\s*\{(.*?)\}", text, re.S):
        body = block.group(2)
        method = re.search(r"method\s+(\w+)", body)
        path = re.search(r"path\s+(\S+)", body)
        if method and path:
            routes.add((method.group(1), path.group(1)))
    return routes


def test_public_front_door_only_exposes_the_licence_routes():
    assert _public_caddy_routes() == ALLOWED_PUBLIC_ROUTES


def test_public_front_door_denies_everything_else():
    text = PUBLIC_CADDYFILE.read_text(encoding="utf-8")
    # A catch-all handle that answers 404 — never a proxy of the whole API.
    assert re.search(r"handle\s*\{\s*respond\s+\"Not found\"\s+404\s*\}", text)
    # The Control Center UI, the team portals and the licence admin routes must
    # not appear anywhere in this listener.
    for forbidden in ("cc-frontend", "/team", "/licenses/generate", "auth/login", ":3001"):
        assert forbidden not in text


def test_public_front_door_caps_request_bodies():
    text = PUBLIC_CADDYFILE.read_text(encoding="utf-8")
    assert "max_size" in text
