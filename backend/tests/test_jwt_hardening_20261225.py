"""Security audit 2026-12-25 — A-09: decode_token key confusion and JOSE errors."""
import os
os.environ.setdefault("SECRET_KEY", "x" * 48)

from unittest.mock import patch
from types import SimpleNamespace

import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from jose import jwt

from app.services import auth_service

SECRET = "demo-only-key-not-for-production-0123456789abcdefghijklmnopqrstuvwxyz"


@pytest.fixture(scope="module")
def keys():
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    priv = key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8,
                             serialization.NoEncryption()).decode()
    pub = key.public_key().public_bytes(serialization.Encoding.PEM,
                                        serialization.PublicFormat.SubjectPublicKeyInfo).decode()
    return priv, pub


@pytest.fixture
def rs_settings(keys):
    _, pub = keys
    with patch.object(auth_service, "settings", SimpleNamespace(
        jwt_public_key=pub, jwt_private_key=None, secret_key=SECRET, algorithm="HS256",
    )):
        yield


class TestDecodeTokenKeyConfusion:
    def test_hs256_signed_with_public_pem_is_rejected(self, keys, rs_settings):
        _, pub = keys
        # python-jose refuses to sign HS256 with a PEM, so build the forgery by hand:
        # HMAC-SHA256(header.payload) keyed with the public PEM bytes.
        import base64, hashlib, hmac as _h, json as _j
        def b64(d: bytes) -> bytes:
            return base64.urlsafe_b64encode(d).rstrip(b"=")
        head = b64(_j.dumps({"alg": "HS256", "typ": "JWT"}).encode())
        body = b64(_j.dumps({"sub": "u1", "type": "access", "exp": 4102444800}).encode())
        sig = b64(_h.new(pub.encode(), head + b"." + body, hashlib.sha256).digest())
        forged = (head + b"." + body + b"." + sig).decode()
        # Must return None (not raise, not accept).
        assert auth_service.decode_token(forged) is None

    def test_garbage_token_returns_none_not_500(self, rs_settings):
        assert auth_service.decode_token("not.a.jwt") is None
        assert auth_service.decode_token("") is None

    def test_rs256_token_from_private_key_is_accepted(self, keys, rs_settings):
        priv, _ = keys
        good = jwt.encode({"sub": "u1", "type": "access"}, priv, algorithm="RS256")
        assert auth_service.decode_token(good)["sub"] == "u1"

    def test_hs256_legacy_token_still_accepted_without_public_key(self):
        with patch.object(auth_service, "settings", SimpleNamespace(
            jwt_public_key="", jwt_private_key=None, secret_key=SECRET, algorithm="HS256",
        )):
            tok = jwt.encode({"sub": "u2", "type": "access"}, SECRET, algorithm="HS256")
            assert auth_service.decode_token(tok)["sub"] == "u2"
