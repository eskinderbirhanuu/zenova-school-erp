"""Canonical sync payload signing — one implementation for both sides.

The sender signs ``<server_id>.<timestamp>.<sha256(canonical_body)>`` and the
receiver recomputes the exact same string from the body it accepted.
Binding the body into the signature is what stops an attacker who captured one
valid signature from re-using it with a modified payload.

Keeping the canonicalisation in a single module is deliberate: the sender and
receiver once drifted apart (one signed only ``{server_id}.{timestamp}`` while
the other required the body hash), which made every queue drain fail
verification and silently stopped replication. Both sides must call these
helpers rather than re-implementing the format.
"""
import hashlib
import hmac
import json


def canonical_body(payload: object) -> str:
    """Deterministic JSON encoding of a payload (sorted keys, no whitespace).

    ``default=str`` keeps non-JSON scalars (datetimes, Decimals) from raising;
    both sides must render them identically, so it is applied here and nowhere
    else.
    """
    return json.dumps(payload, sort_keys=True, default=str)


def body_hash(payload: object) -> str:
    """SHA-256 of the canonical body — the part that binds signature to bytes."""
    return hashlib.sha256(canonical_body(payload).encode()).hexdigest()


def build_sync_message(server_id: str, sync_ts: str, payload: object) -> str:
    """The exact string both sides sign/verify."""
    return f"{server_id}.{sync_ts}.{body_hash(payload)}"


def sign_sync_payload(secret: str, server_id: str, sync_ts: str, payload: object) -> str:
    """HMAC-SHA256 signature for an outbound sync payload."""
    message = build_sync_message(server_id, sync_ts, payload).encode()
    return hmac.new(secret.encode(), message, hashlib.sha256).hexdigest()


def verify_sync_signature(
    secret: str,
    server_id: str,
    sync_ts: str,
    payload: object,
    signature: str | None,
) -> bool:
    """Constant-time verification of an inbound sync signature."""
    if not signature:
        return False
    expected = sign_sync_payload(secret, server_id, sync_ts, payload)
    return hmac.compare_digest(expected, signature)
