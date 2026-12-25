"""Heartbeat request signing shared by the school server (client) and license authority.

SECURITY (A-12): the signature covers the identity fields, a timestamp, a nonce and a
SHA-256 of the exact request body. The old signatures covered only school_code (or only
the identity fields, with no time or nonce), so a captured heartbeat could be replayed,
and the body could be altered without invalidating it.
"""
import hashlib
import hmac

HEARTBEAT_SIGNATURE_VERSION = "v3"
HEARTBEAT_MAX_SKEW_SECONDS = 300
HEARTBEAT_NONCE_TTL_SECONDS = 600


def heartbeat_signature(
    secret: str,
    school_code: str,
    server_id: str,
    license_key: str,
    timestamp: str,
    nonce: str,
    body: bytes,
) -> str:
    body_hash = hashlib.sha256(body).hexdigest()
    message = f"{school_code}.{server_id}.{license_key}.{timestamp}.{nonce}.{body_hash}"
    return hmac.new(secret.encode(), message.encode(), hashlib.sha256).hexdigest()
