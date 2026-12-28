"""License-authority client — single HMAC-authenticated verification contract.

All school-side verification (installer preview, installer provisioning,
runtime startup check, and `.lic` verification) speaks ONE contract:

* ``POST /api/v1/license/school-verify`` signed with ``SYNC_SECRET`` HMAC
  (``X-Server-ID``, ``X-Timestamp``, ``X-HMAC-Signature``).
* ``GET /api/v1/license/ping`` for reachability checks.

The unauthenticated Control Center ``/api/v1/licenses/validate-public`` and
admin-token ``/api/v1/license/verify`` fallbacks are intentionally NOT used.

Two entry points are exposed:

* ``verify_license_remote_detailed(...)`` always returns a structured dict with
  ``valid`` and (on failure) ``error_code``, ``transport_error`` and a clear
  human-readable ``message``. Callers like the installer use this so config,
  TLS, DNS, timeout, HMAC-401, and policy errors are never hidden or guessed.
* ``verify_license_remote(...)`` preserves the historical contract for runtime
  callers: returns ``None`` for transport/config/availability failures (so
  offline grace can apply only after a prior successful online validation), and
  returns the dict for authoritative policy decisions (including rejections).
"""
import hashlib
import hmac
import json
import logging
import ssl
from datetime import UTC, datetime
from urllib.parse import urlparse

import httpx

from app.config import settings

logger = logging.getLogger(__name__)

CANONICAL_CONTRACT = "license/school-verify"
CANONICAL_PATH = "/api/v1/license/school-verify"
PING_PATH = "/api/v1/license/ping"

_LOOPBACK_HOSTS = frozenset({"localhost", "127.0.0.1", "::1"})


def _base_url() -> str:
    """First configured authority URL (kept for callers/tests that need one)."""
    urls = _base_urls()
    return urls[0] if urls else ""


def _base_urls() -> list[str]:
    """Authority base URLs in try order: `ZENOVA_AUTHORITY_URLS`, else LICENSE_SERVER_URL."""
    return settings.authority_url_list()


def _is_loopback_url(url: str) -> bool:
    try:
        host = (urlparse(url).hostname or "").strip().lower()
    except ValueError:
        return False
    return host in _LOOPBACK_HOSTS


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


def _classify_policy_rejection(message: str) -> tuple[str, str]:
    """Map an authoritative valid=False message into (error_code, clear_message)."""
    raw = (message or "").strip()
    low = raw.lower()
    if "fingerprint" in low or "already bound" in low:
        return (
            "already_bound",
            "License is already bound to another server (hardware fingerprint mismatch).",
        )
    if "not found" in low:
        return "unknown_key", raw or "License key not found."
    if "does not belong" in low or "wrong school" in low:
        return "wrong_school", raw or "License does not belong to this school."
    if "expired" in low:
        return "expired", raw or "License has expired."
    if "suspended" in low:
        return "suspended", raw or "License has been suspended."
    if "revoked" in low:
        return "revoked", raw or "License has been revoked."
    return "policy_rejected", raw or "License validation failed."


def _classify_transport_error(base: str, exc: Exception) -> dict:
    """Turn a network/TLS/DNS/timeout exception into a clear structured error."""
    exc_text = str(exc)
    exc_low = exc_text.lower()
    is_tls = isinstance(exc, ssl.SSLError) or (
        "ssl" in exc_low or "certificate" in exc_low or "cert_verify" in exc_low
    )
    if is_tls:
        return {
            "valid": False,
            "error_code": "tls_error",
            "transport_error": True,
            "contract": CANONICAL_CONTRACT,
            "authority_url": base,
            "message": (
                f"TLS certificate verification failed when connecting to {base}. "
                "Install or mount the authority root CA certificate "
                "(SSL_CERT_FILE / REQUESTS_CA_BUNDLE)."
            ),
        }

    is_dns = (
        "name or service not known" in exc_low
        or "nodename nor servname" in exc_low
        or "getaddrinfo" in exc_low
        or "temporary failure in name resolution" in exc_low
    )
    if isinstance(exc, httpx.TimeoutException):
        detail = f"License authority at {base} timed out ({type(exc).__name__})."
    elif is_dns:
        detail = (
            f"Could not resolve license authority host in {base}. "
            "Check DNS or add a hosts/extra_hosts entry."
        )
    else:
        detail = (
            f"Could not reach license authority at {base} ({type(exc).__name__}). "
            "Check LICENSE_SERVER_URL and network connectivity."
        )

    if _is_loopback_url(base):
        detail += (
            " Note: inside a container, localhost/127.0.0.1 refers to the container "
            "itself, not the host machine."
        )

    return {
        "valid": False,
        "error_code": "unreachable",
        "transport_error": True,
        "contract": CANONICAL_CONTRACT,
        "authority_url": base,
        "message": detail,
    }


def _normalise_authority_response(base: str, body: object) -> dict:
    """Validate and normalise a 200 JSON response from `school-verify`."""
    if not isinstance(body, dict) or not isinstance(body.get("valid"), bool):
        return {
            "valid": False,
            "error_code": "invalid_response",
            "transport_error": True,
            "contract": CANONICAL_CONTRACT,
            "authority_url": base,
            "message": f"License authority at {base} returned an invalid response.",
        }

    result = dict(body)
    result["contract"] = CANONICAL_CONTRACT
    result["authority_url"] = base
    result["transport_error"] = False

    if not result["valid"]:
        code, message = _classify_policy_rejection(str(result.get("message") or ""))
        result["error_code"] = code
        result["message"] = message
    else:
        result.setdefault("message", "License is valid")
    return result


def verify_license_remote_detailed(
    license_key: str,
    machine_fingerprint: str | None = None,
    school_code: str | None = None,
    tpm_sealed: str | None = None,
    environment: str | None = None,
    school_id: str | None = None,  # kept for caller symmetry; authority checks school_code
    timeout: float = 10.0,
) -> dict:
    """Verify a licence key against `POST /api/v1/license/school-verify` with HMAC.

    Never sends unsigned requests, never falls back to unauthenticated endpoints,
    and never returns ``None``.
    """
    del school_id  # canonical contract binds on school_code
    bases = _base_urls()
    if not bases:
        logger.warning("License authority URL is not configured")
        return {
            "valid": False,
            "error_code": "missing_authority_url",
            "transport_error": True,
            "contract": CANONICAL_CONTRACT,
            "message": (
                "License authority URL is not configured. Set LICENSE_SERVER_URL "
                "(or ZENOVA_LICENSE_SERVER / ZENOVA_AUTHORITY_URLS)."
            ),
        }

    payload = _canonical_payload(
        license_key, machine_fingerprint, school_code, tpm_sealed, environment
    )
    headers = _machine_headers(payload)
    if not headers.get("X-HMAC-Signature"):
        logger.warning("SYNC_SECRET is not configured; refusing unsigned school-verify request")
        return {
            "valid": False,
            "error_code": "missing_sync_secret",
            "transport_error": True,
            "contract": CANONICAL_CONTRACT,
            "message": (
                "SYNC_SECRET is not configured on this school server. Set SYNC_SECRET "
                "to match the license authority's HEARTBEAT_SECRET."
            ),
        }

    last_error: dict | None = None
    for base in bases:
        url = f"{base}{CANONICAL_PATH}"
        try:
            with httpx.Client(timeout=timeout) as client:
                resp = client.post(url, json=payload, headers=headers)
        except Exception as exc:
            last_error = _classify_transport_error(base, exc)
            logger.warning(
                "License authority unreachable at %s (%s)",
                url, last_error["error_code"],
            )
            continue

        if resp.status_code == 200:
            try:
                body = resp.json()
            except ValueError:
                last_error = {
                    "valid": False,
                    "error_code": "invalid_response",
                    "transport_error": True,
                    "contract": CANONICAL_CONTRACT,
                    "authority_url": base,
                    "message": f"License authority at {base} returned unreadable JSON.",
                }
                logger.warning("License authority returned invalid JSON at %s", url)
                continue

            result = _normalise_authority_response(base, body)
            if result.get("transport_error"):
                last_error = result
                logger.warning("License authority returned malformed payload at %s", url)
                continue

            logger.info(
                "License verified via %s at %s (%s)",
                CANONICAL_CONTRACT, base,
                "valid" if result.get("valid") else result.get("error_code"),
            )
            return result

        if resp.status_code in (401, 403):
            logger.warning(
                "License authority rejected HMAC authentication at %s: HTTP %s",
                url, resp.status_code,
            )
            return {
                "valid": False,
                "error_code": "auth_failed",
                "transport_error": False,
                "contract": CANONICAL_CONTRACT,
                "authority_url": base,
                "http_status": resp.status_code,
                "message": (
                    f"License authority rejected authentication (HTTP {resp.status_code}). "
                    "Check that SYNC_SECRET matches the authority's HEARTBEAT_SECRET "
                    "and that server clocks are synchronized."
                ),
            }

        if resp.status_code == 404:
            last_error = {
                "valid": False,
                "error_code": "endpoint_not_found",
                "transport_error": True,
                "contract": CANONICAL_CONTRACT,
                "authority_url": base,
                "http_status": 404,
                "message": (
                    f"License verification endpoint not found at {url} (HTTP 404). "
                    "Check that LICENSE_SERVER_URL points to the license authority."
                ),
            }
            logger.warning("License authority endpoint missing at %s (HTTP 404)", url)
            continue

        last_error = {
            "valid": False,
            "error_code": "server_error",
            "transport_error": True,
            "contract": CANONICAL_CONTRACT,
            "authority_url": base,
            "http_status": resp.status_code,
            "message": f"License authority at {base} returned HTTP {resp.status_code}.",
        }
        logger.warning("License authority error at %s: HTTP %s", url, resp.status_code)

    return last_error or {
        "valid": False,
        "error_code": "unreachable",
        "transport_error": True,
        "contract": CANONICAL_CONTRACT,
        "message": "Could not reach license authority.",
    }


def verify_license_remote(
    license_key: str,
    machine_fingerprint: str | None = None,
    school_code: str | None = None,
    tpm_sealed: str | None = None,
    environment: str | None = None,
    school_id: str | None = None,
    timeout: float = 10.0,
) -> dict | None:
    """Backward-compatible wrapper returning ``None`` on transport/config errors.

    Runtime callers rely on ``None`` meaning "could not ask the authority"
    (eligible for offline grace after a prior online check), while a dict with
    ``valid=False`` means an authoritative rejection (never eligible for grace).
    """
    result = verify_license_remote_detailed(
        license_key=license_key,
        machine_fingerprint=machine_fingerprint,
        school_code=school_code,
        tpm_sealed=tpm_sealed,
        environment=environment,
        school_id=school_id,
        timeout=timeout,
    )
    if result.get("transport_error"):
        return None
    return result


def ping_license_authority(timeout: float = 5.0) -> bool:
    """True when the configured license authority answers ``/api/v1/license/ping``."""
    bases = _base_urls()
    if not bases:
        return False
    for base in bases:
        try:
            with httpx.Client(timeout=timeout) as client:
                resp = client.get(f"{base}{PING_PATH}")
                if resp.status_code == 200:
                    return True
        except Exception as exc:
            logger.debug("License authority ping failed at %s: %s", base, type(exc).__name__)
    return False
