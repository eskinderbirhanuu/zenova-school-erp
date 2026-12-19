"""Minimal RFC 6238 TOTP (SHA-1, 30 s, 6 digits) for the Control Center admin.

Only the standard library is used: the Control Center has one environment-based
admin account and no user table, so a small dependency-free verifier is easier
to review than a new framework. Codes are accepted within ±1 time step to allow
clock drift, and a step already used is rejected once (no replay inside its
30-second window).
"""
import base64
import hashlib
import hmac
import struct
import time

_BASE32_ALPHABET = set("ABCDEFGHIJKLMNOPQRSTUVWXYZ234567=")

# secret -> last accepted counter value (in-memory, single-process app)
_used_steps: dict[str, int] = {}


def normalize_secret(secret: str) -> str:
    """Uppercase, strip spaces and padding; return "" when not valid base32."""
    if not isinstance(secret, str):
        return ""
    cleaned = secret.replace(" ", "").replace("-", "").upper()
    if not cleaned or any(ch not in _BASE32_ALPHABET for ch in cleaned):
        return ""
    body = cleaned.rstrip("=")
    if len(body) < 16:
        return ""
    return body


def _decode_secret(secret: str) -> bytes:
    body = normalize_secret(secret)
    if not body:
        raise ValueError("invalid TOTP secret")
    padding = "=" * ((8 - len(body) % 8) % 8)
    return base64.b32decode(body + padding, casefold=True)


def _code_for_counter(key: bytes, counter: int, digits: int = 6) -> str:
    digest = hmac.new(key, struct.pack(">Q", counter), hashlib.sha1).digest()
    offset = digest[-1] & 0x0F
    value = struct.unpack(">I", digest[offset:offset + 4])[0] & 0x7FFFFFFF
    return str(value % (10 ** digits)).zfill(digits)


def totp_code(secret: str, timestamp: float | None = None,
              period: int = 30, digits: int = 6) -> str:
    """Current code for a base32 secret. Uses wall-clock time when none is given."""
    key = _decode_secret(secret)
    now = time.time() if timestamp is None else timestamp
    return _code_for_counter(key, int(now // period), digits)


def verify_totp(secret: str, code: str, timestamp: float | None = None,
                period: int = 30, digits: int = 6, window: int = 1) -> bool:
    """Constant-time check of a 6-digit code against the current ±window steps."""
    if not isinstance(code, str):
        return False
    candidate = code.strip().replace(" ", "")
    if len(candidate) != digits or not candidate.isdigit():
        return False
    try:
        key = _decode_secret(secret)
    except (ValueError, TypeError):
        return False
    now = time.time() if timestamp is None else timestamp
    current = int(now // period)
    for drift in range(-window, window + 1):
        counter = current + drift
        if counter < 0:
            continue
        if hmac.compare_digest(candidate, _code_for_counter(key, counter, digits)):
            norm = normalize_secret(secret)
            if _used_steps.get(norm, -1) >= counter:
                return False  # code already used in this step
            _used_steps[norm] = counter
            return True
    return False


def reset_replay_cache() -> None:
    """Test helper: forget accepted steps."""
    _used_steps.clear()
