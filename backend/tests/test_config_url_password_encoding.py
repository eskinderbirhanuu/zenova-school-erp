"""DATABASE_URL/REDIS_URL password encoding (compose passes a raw password).

A DB_PASSWORD containing '@' (deploy/.env.vps did) broke the deployed stack:
postgresql://zenova:Zenova@2026@db:5432/... parsed host "2026@db" and every
request failed with "could not translate host name".
"""
import pytest

from app.config import Settings, requote_url_password


@pytest.mark.parametrize("raw,expected_password", [
    ("Zenova@2026", "Zenova%402026"),
    ("p@ss:word/with#chars", "p%40ss%3Aword%2Fwith%23chars"),
    ("plain123", "plain123"),
])
def test_password_special_chars_are_encoded(raw, expected_password):
    url = f"postgresql://zenova:{raw}@db:5432/zenova_prod"
    out = requote_url_password(url)
    assert out == f"postgresql://zenova:{expected_password}@db:5432/zenova_prod"


def test_redis_url_with_empty_user_and_at_password():
    out = requote_url_password("redis://:se@cret@redis:6379/0")
    assert out == "redis://:se%40cret@redis:6379/0"


def test_encoding_is_idempotent():
    once = requote_url_password("postgresql://u:a%40b@db:5432/x")
    twice = requote_url_password(once)
    assert once == "postgresql://u:a%40b@db:5432/x"
    assert twice == once


def test_urls_without_credentials_are_untouched():
    assert requote_url_password("postgresql://db:5432/x") == "postgresql://db:5432/x"
    assert requote_url_password("redis://redis:6379/0") == "redis://redis:6379/0"


def test_settings_applies_encoding_from_env(monkeypatch):
    monkeypatch.setenv("SECRET_KEY", "x" * 40)
    s = Settings(
        _env_file=None,
        database_url="postgresql://zenova:Zenova@2026@db:5432/zenova_prod",
        redis_url="redis://:se@cret@redis:6379/0",
    )
    assert s.database_url == (
        "postgresql://zenova:Zenova%402026@db:5432/zenova_prod"
    )
    assert s.redis_url == "redis://:se%40cret@redis:6379/0"
