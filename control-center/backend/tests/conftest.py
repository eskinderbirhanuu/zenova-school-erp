import os

os.environ["DATABASE_URL"] = "sqlite:///:memory:"
os.environ["ENVIRONMENT"] = "test"
os.environ["SECRET_KEY"] = "test-secret-key-not-for-production-1234567890"
os.environ["SUPER_ADMIN_EMAIL"] = "admin@zenova.app"
os.environ["SUPER_ADMIN_PASSWORD"] = "test-admin-password-only"
os.environ["LICENSE_SERVER_URL"] = "http://license-server.invalid"
os.environ["LICENSE_SERVER_ADMIN_EMAIL"] = "admin@example.invalid"
os.environ["LICENSE_SERVER_ADMIN_PASSWORD"] = "test-upstream-password-only"

import httpx
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from unittest.mock import patch, AsyncMock, MagicMock
import secrets
import binascii

from app.database import Base, get_db
from app.main import app
from app.config import settings

# Import ALL models so SQLAlchemy registers tables in Base.metadata
from app.models.customer import Customer
from app.models.license import License
from app.models.heartbeat import Heartbeat
from app.models.update import Update
from app.models.staff import StaffUser

BASE58_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"

def base58_encode(data: bytes) -> str:
    """Encode bytes to Base58 string."""
    n = int.from_bytes(data, "big")
    chars = []
    while n > 0:
        n, r = divmod(n, 58)
        chars.append(BASE58_ALPHABET[r])
    for b in data:
        if b == 0:
            chars.append("1")
        else:
            break
    return "".join(reversed(chars))

def crc32_checksum(data: str) -> str:
    """Return 8-char CRC-32 hex checksum."""
    return f"{binascii.crc32(data.encode()) & 0xFFFFFFFF:08X}"

def generate_mock_license_key():
    """Generate a valid v2 license key for testing."""
    random_bytes = secrets.token_bytes(32)
    b58 = base58_encode(random_bytes)
    cksum = crc32_checksum(b58)
    return f"ZNV-M-{b58}-{cksum}"

async def mock_generate_license_on_server(school_id, license_type="main", **kwargs):
    """Mock license generation that returns a valid key format."""
    return {
        "key": generate_mock_license_key(),
        "school_id": school_id,
        "license_type": license_type,
        "status": "active",
    }

SQLALCHEMY_DATABASE_URL = "sqlite:///:memory:"
engine = create_engine(
    SQLALCHEMY_DATABASE_URL,
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def _override_get_db():
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


app.dependency_overrides[get_db] = _override_get_db


@pytest.fixture(autouse=True)
def auto_patch_license_server(monkeypatch):
    """Automatically patch the license server calls for all tests."""
    # Patch where the function is imported and used (in the customers endpoint module)
    monkeypatch.setattr(
        "app.api.v1.endpoints.customers.generate_license_on_server",
        mock_generate_license_on_server,
        raising=False
    )
    monkeypatch.setattr(
        "app.api.v1.endpoints.licenses.generate_license_on_server",
        mock_generate_license_on_server,
    )
    monkeypatch.setattr(
        "app.api.v1.endpoints.licenses.verify_license_on_server_public",
        AsyncMock(return_value=None),
    )
    monkeypatch.setattr(
        "app.api.v1.endpoints.licenses.update_license_on_server",
        AsyncMock(return_value={"ok": True}),
    )
    monkeypatch.setattr(
        httpx.AsyncHTTPTransport,
        "handle_async_request",
        AsyncMock(side_effect=AssertionError("External HTTP disabled in tests")),
    )


@pytest.fixture(autouse=True)
def setup_db():
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)


@pytest.fixture
def db_session():
    """A session on the same in-memory database the app is overridden to use.

    Tests that assert on persisted state must not open app.database.SessionLocal:
    that points at the real engine, while the test app runs against the override
    below.
    """
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


@pytest.fixture
def client():
    return TestClient(app)


@pytest.fixture
def admin_token(client):
    res = client.post(
        "/api/v1/auth/login",
        json={
            "email": settings.super_admin_email,
            "password": settings.super_admin_password,
        },
    )
    assert res.status_code == 200
    return res.json()["access_token"]
