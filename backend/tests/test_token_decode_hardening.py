"""ZEN-014 (task T-13) — a token the verifier refuses is a 401, never a 500.

`decode_token` used to offer ``algorithms=["RS256", "HS256"]`` against the
asymmetric public key. A token declaring ``alg: HS256`` then drove jose into the
"HMAC key is an RSA public key" path, where it raises ``JWKError``. Only
``JWTError`` was caught, so that refusal escaped the auth dependency as a 500.

The fix pins one algorithm per attempt (RS256 with the public key, HS256 with
the shared secret) and catches ``JOSEError`` — the common base of ``JWTError``
and ``JWKError``.
"""
import base64
import hashlib
import hmac
import json
from datetime import UTC, datetime, timedelta

import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi import Request
from jose import jwt

from app.config import settings
from app.core.auth_deps import get_current_user
from app.core.exceptions import UnauthorizedException
from app.services.auth_service import create_access_token, decode_token

CLAIMS = {"sub": "user-1", "type": "access"}


@pytest.fixture(scope="module")
def rsa_keys():
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    private_pem = key.private_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PrivateFormat.PKCS8,
        encryption_algorithm=serialization.NoEncryption(),
    ).decode()
    public_pem = key.public_key().public_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PublicFormat.SubjectPublicKeyInfo,
    ).decode()
    return private_pem, public_pem


@pytest.fixture
def rsa_configured(monkeypatch, rsa_keys):
    private_pem, public_pem = rsa_keys
    monkeypatch.setattr(settings, "jwt_private_key", private_pem)
    monkeypatch.setattr(settings, "jwt_public_key", public_pem)
    return private_pem, public_pem


def _claims(**overrides):
    claims = {**CLAIMS, "exp": datetime.now(UTC) + timedelta(minutes=10)}
    claims.update(overrides)
    return claims


def _b64url(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()


def _forge(claims: dict, algorithm: str, signing_key: bytes = b"") -> str:
    """Build a token by hand — jose refuses to *sign* this shape, an attacker
    simply does it outside the library."""
    header = _b64url(json.dumps({"alg": algorithm, "typ": "JWT"}, separators=(",", ":")).encode())
    payload = _b64url(json.dumps(claims, separators=(",", ":"), default=str).encode())
    signing_input = f"{header}.{payload}".encode()
    signature = hmac.new(signing_key, signing_input, hashlib.sha256).digest() if signing_key else b""
    return f"{header}.{payload}.{_b64url(signature) if signature else ''}"


def _request_with(token: str) -> Request:
    return Request({
        "type": "http",
        "method": "GET",
        "path": "/api/v1/auth/me",
        "headers": [(b"authorization", f"Bearer {token}".encode())],
    })


class TestAlgorithmConfusionIsRejected:
    def test_hs256_token_using_the_public_key_is_rejected(self, rsa_configured):
        """The classic confusion shape: HMAC-sign with the published RSA key."""
        _, public_pem = rsa_configured
        forged = _forge(_claims(), "HS256", public_pem.encode())
        assert decode_token(forged) is None

    def test_authenticated_request_gets_401_not_500(self, rsa_configured):
        """Through the auth dependency the refusal must be a 401."""
        from unittest.mock import MagicMock

        _, public_pem = rsa_configured
        forged = _forge(_claims(), "HS256", public_pem.encode())
        with pytest.raises(UnauthorizedException) as excinfo:
            get_current_user(_request_with(forged), db=MagicMock())
        assert excinfo.value.status_code == 401

    def test_alg_none_token_is_rejected(self, rsa_configured):
        assert decode_token(_forge(_claims(), "none")) is None

    def test_malformed_token_is_rejected(self, rsa_configured):
        assert decode_token("not-a-jwt") is None
        assert decode_token("a.b.c") is None


class TestResidualJoseAdvisoryDoesNotApply:
    """CVE-2024-33663 / CVE-2026-85394 (python-jose through 3.5.0, no fixed
    release): the library accepts DER-encoded public keys as an HMAC secret, so
    a token declaring ``alg: HS256`` can be forged by anyone holding the public
    key — *when the verifier leaves the algorithm list open*. Our attempts pin a
    single algorithm each, so that route is closed. These tests lock that in.
    """

    @pytest.mark.parametrize("public_format", [
        serialization.PublicFormat.SubjectPublicKeyInfo,
        serialization.PublicFormat.PKCS1,
    ])
    def test_hs256_signed_with_a_der_public_key_is_rejected(self, rsa_configured, public_format):
        private_pem, _ = rsa_configured
        der = (
            serialization.load_pem_private_key(private_pem.encode(), password=None)
            .public_key()
            .public_bytes(serialization.Encoding.DER, public_format)
        )
        assert decode_token(_forge(_claims(), "HS256", der)) is None

    def test_der_forgery_reaches_the_dependency_as_401(self, rsa_configured):
        from unittest.mock import MagicMock

        private_pem, _ = rsa_configured
        der = (
            serialization.load_pem_private_key(private_pem.encode(), password=None)
            .public_key()
            .public_bytes(serialization.Encoding.DER, serialization.PublicFormat.SubjectPublicKeyInfo)
        )
        forged = _forge(_claims(), "HS256", der)
        with pytest.raises(UnauthorizedException) as excinfo:
            get_current_user(_request_with(forged), db=MagicMock())
        assert excinfo.value.status_code == 401


class TestSupportedTokensStillVerify:
    def test_rs256_token_decodes_when_keys_are_configured(self, rsa_configured):
        private_pem, _ = rsa_configured
        token = jwt.encode(_claims(), private_pem, algorithm="RS256")
        payload = decode_token(token)
        assert payload is not None
        assert payload["sub"] == "user-1"

    def test_tokens_minted_by_the_service_decode(self, rsa_configured):
        assert decode_token(create_access_token(CLAIMS))["sub"] == "user-1"

    def test_hs256_tokens_still_decode_without_rsa_keys(self, monkeypatch):
        monkeypatch.setattr(settings, "jwt_private_key", "")
        monkeypatch.setattr(settings, "jwt_public_key", "")
        assert decode_token(create_access_token(CLAIMS))["sub"] == "user-1"

    def test_legacy_hs256_token_decodes_after_a_key_rollout(self, monkeypatch, rsa_configured):
        """A token signed with the shared secret before RS256 was enabled must
        still verify — the HS256 fallback is what preserves it."""
        legacy = jwt.encode(_claims(), settings.secret_key, algorithm="HS256")
        payload = decode_token(legacy)
        assert payload is not None
        assert payload["sub"] == "user-1"
