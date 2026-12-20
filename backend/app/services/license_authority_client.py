"""License-authority client — one place that knows how to ask "is this valid?".

Three components can act as the license authority and each answers on a
different path:

* a standalone license-server and an org-mode ZENOVA server (``APP_MODE=org``)
  both serve ``/api/v1/license/school-verify`` — the canonical contract;
* a standalone license-server also serves ``/api/v1/license/verify``
  (admin-token protected) and ``/api/v1/license/ping``;
* the Control Center serves ``/api/v1/licenses/validate-public`` under its own
  ``licenses`` prefix.

Before this module existed the school called two different paths from two
different code paths, so a deployment whose ``LICENSE_SERVER_URL`` pointed at
the Control Center got a 404 from the canonical path and quietly ran on the
offline grace period. Resolution is therefore centralised here, tries the
canonical contract first, and reports which contract answered so the failure
mode is visible in logs instead of silent.

Transport failures return ``None``; an authoritative ``{"valid": False}`` is
returned as a dict. Callers rely on that distinction to decide between
fail-closed (suspended/revoked) and grace (network down).
"""
import hashlib
import hmac
import json
import logging
from datetime import UTC, datetime

import httpx

from app.config import settings

logger = logging.getLogger(__name__)

CANONICAL_CONTRACT = "license/school-verify"
ADMIN_CONTRACT = "license/verify"
CONTROL_CENTER_CONTRACT = "licenses/validate-public"

CANONICAL_PATH = "/api/v1/license/school-verify"
ADMIN_PATH = "/api/v1/license/verify"
CONTROL_CENTER_PATH = "/api/v1/licenses/validate-public"
PING_PATH = "/api/v1/license/ping"
CONTROL_CENTER_PING_PATH = "/api/v1/license/ping"
CONTROL_CENTER_LIVE_PATH = "/api/v1/health/live"


def _base_url() -> str:
    """First configured authority URL (kept for callers/tests that need one)."""
    urls = _base_urls()
    return urls[0] if urls else ""


def _base_urls() -> list[str]:
    """Authority base URLs in try order: `ZENOVA_AUTHORITY_URLS`, else LICENSE_SERVER_URL."""
    return settings.authority_url_list()


def _canonical_payload(license_key, machine_fingerprint, school_code,
                       tpm_sealed, environment) -> dict:
    """Exactly the authority's `SchoolVerifyRequest` field set.

    Every key is always present (as None when unset) because the server signs
    the parsed model — dropping a None key here would change the canonical JSON
    and invalidate the HMAC.
    """
    return {
        "key": license_key,
        "machine_fingerprint": machine_fingerprint,
        "tpm_sealed": tpm_sealed,
        "environment": environment,
        "school_code": school_code,
    }


def _machine_headers(payload: dict) -> dict:
    """HMAC headers identifying this server as a paired machine.

    Uses the same shared secret as sync and heartbeat (`SYNC_SECRET`, falling
    back to the value in server_id.json), so one secret pairs a school server
    with its authority for every machine-to-machine call.
    """
    from app.services.sync_service import resolve_sync_secret

    secret = resolve_sync_secret()
    if not secret:
        return {}
    server_id = ""
    try:
        from app.core import server_identity

        server_id = (server_identity.get_server_identity() or {}).get("server_id", "")
    except Exception:  # pragma: no cover - identity file is optional
        logger.debug("Server identity unavailable while signing license request")

    timestamp = datetime.now(UTC).isoformat()
    body_json = json.dumps(payload, sort_keys=True, separators=(",", ":"))
    message = f"{timestamp}|{server_id}|{body_json}".encode()
    signature = hmac.new(secret.encode(), message, hashlib.sha256).hexdigest()
    return {
        "X-Server-ID": server_id,
        "X-Timestamp": timestamp,
        "X-HMAC-Signature": signature,
    }


def _admin_payload(license_key, machine_fingerprint, **_ignored) -> dict:
    return {"key": license_key, "machine_fingerprint": machine_fingerprint}


def _control_center_payload(license_key, machine_fingerprint, school_code,
                            tpm_sealed, environment, school_id=None, **extra) -> dict:
    return {
        "license_key": license_key,
        "school_id": school_id or school_code or "",
        "domain": school_id or school_code or "",
        "machine_fingerprint": machine_fingerprint,
    }


def _normalise(contract: str, body: dict) -> dict:
    """Unify the three response shapes into one dict.

    Callers only care about ``valid`` plus the licence facts; the Control Center
    spells expiry and seats differently, so map those here rather than at every
    call site.
    """
    if not isinstance(body, dict):
        return {"valid": False, "message": "Invalid license authority response",
                "contract": contract}
    result = dict(body)
    result["contract"] = contract
    if "valid_until" not in result and result.get("expires_at"):
        result["valid_until"] = result["expires_at"]
    if "max_users" not in result and result.get("seats") is not None:
        result["max_users"] = result["seats"]
    return result


def verify_license_remote(
    license_key: str,
    machine_fingerprint: str | None = None,
    school_code: str | None = None,
    tpm_sealed: str | None = None,
    environment: str | None = None,
    school_id: str | None = None,
    timeout: float = 10.0,
) -> dict | None:
    """Ask the configured authority to verify a licence key.

    Returns a normalised dict (with a ``contract`` key recording who answered),
    or ``None`` when no contract could be reached — which callers must treat as
    a transport failure, never as a validation decision.
    """
    bases = _base_urls()
    if not bases:
        logger.warning("License authority URL is not configured")
        return None

    attempts = (
        (CANONICAL_CONTRACT, CANONICAL_PATH,
         _canonical_payload(license_key, machine_fingerprint, school_code, tpm_sealed, environment)),
        (ADMIN_CONTRACT, ADMIN_PATH,
         _admin_payload(license_key, machine_fingerprint)),
        (CONTROL_CENTER_CONTRACT, CONTROL_CENTER_PATH,
         _control_center_payload(license_key, machine_fingerprint, school_code, tpm_sealed,
                                 environment, school_id=school_id)),
    )

    last_status: str = ""
    for base in bases:
        for contract, path, payload in attempts:
            try:
                with httpx.Client(timeout=timeout) as client:
                    resp = client.post(
                        f"{base}{path}", json=payload, headers=_machine_headers(payload)
                    )
            except Exception as exc:  # transport failure — try the next authority URL
                logger.warning(
                    "License authority unreachable at %s%s (%s) — trying the next authority URL",
                    base, path, type(exc).__name__,
                )
                last_status = f"{base}: {type(exc).__name__}"
                break

            if resp.status_code == 200:
                try:
                    body = resp.json()
                except ValueError:
                    last_status = f"{contract}: invalid JSON"
                    continue
                result = _normalise(contract, body)
                if result.get("contract") != contract:  # pragma: no cover - defensive
                    result["contract"] = contract
                result["authority_url"] = base
                logger.info(
                    "License verified via %s at %s (%s)", contract, base,
                    "valid" if result.get("valid") else "rejected",
                )
                return result

            last_status = f"{contract}: HTTP {resp.status_code}"
            # 404 means this deployment simply does not serve that contract — worth
            # trying the next one. A 401 from the admin contract on a server that
            # only exposes the canonical path is the same situation in practice.
            logger.debug("License authority contract %s unavailable at %s: HTTP %s",
                         contract, base, resp.status_code)

    logger.warning(
        "No license authority contract answered at %s (%s). Check LICENSE_SERVER_URL / "
        "ZENOVA_AUTHORITY_URLS: point it at a license server or an org-mode ZENOVA "
        "server, not the Control Center (%s).", ", ".join(bases),
        last_status or "no response", CONTROL_CENTER_PATH,
    )
    return None


def ping_license_authority(timeout: float = 5.0) -> bool:
    """True when the authority answers its health probe.

    The standalone license server and org-mode ZENOVA servers expose
    ``/api/v1/license/ping``. A Control Center does not: it answers its own
    ``/api/v1/health/live`` instead. Without this fallback a school pointed at
    the Control Center got a 404 from the ping, treated the authority as down
    and silently ran on the offline grace period without ever calling
    ``validate-public`` (so the machine was never bound either).
    """
    bases = _base_urls()
    if not bases:
        return False
    for base in bases:
        try:
            with httpx.Client(timeout=timeout) as client:
                resp = client.get(f"{base}{PING_PATH}")
                if resp.status_code == 200:
                    return True
                if resp.status_code == 404:
                    live = client.get(f"{base}{CONTROL_CENTER_LIVE_PATH}")
                    if live.status_code == 200:
                        return True
        except Exception as exc:
            logger.debug("License authority ping failed at %s: %s", base, type(exc).__name__)
    return False
