"""B-4: production backups that would be plaintext are reported unhealthy.

Development behaviour is unchanged. Startup is not refused (see config.validate).
"""
import pytest
from sqlalchemy import create_engine

from app.database import Base
from app.config import settings as cfg
from app.services import backup_service as bs


@pytest.fixture
def env(tmp_path, monkeypatch):
    bdir = tmp_path / "backups"
    bdir.mkdir()
    monkeypatch.setattr(bs, "BACKUP_DIR", str(bdir))
    monkeypatch.setattr(bs, "MANIFEST_PATH", str(bdir / "manifest.json"))
    dbfile = tmp_path / "src.db"
    eng = create_engine(f"sqlite:///{dbfile}")
    Base.metadata.create_all(eng)
    eng.dispose()
    monkeypatch.setattr(cfg, "database_url", f"sqlite:///{dbfile}")
    monkeypatch.setattr(bs.shutil, "which", lambda name: None)
    monkeypatch.setattr(cfg, "backup_cloud_url", "")
    monkeypatch.setattr(cfg, "backup_encrypt_enabled", False)
    monkeypatch.setattr(cfg, "backup_encryption_key", "")
    bs.create_backup()  # one healthy plaintext backup in dev
    return bdir


def test_development_plaintext_stays_healthy(env, monkeypatch):
    monkeypatch.setattr(cfg, "environment", "development")
    st = bs.backup_status()
    assert st["healthy"] is True
    assert st["reason"] is None


def test_production_plaintext_is_unhealthy(env, monkeypatch):
    monkeypatch.setattr(cfg, "environment", "production")
    st = bs.backup_status()
    assert st["healthy"] is False
    assert st["reason"] == "plaintext_backup_in_production"


def test_production_with_encryption_configured_is_healthy(env, monkeypatch):
    monkeypatch.setattr(cfg, "environment", "production")
    monkeypatch.setattr(cfg, "backup_encrypt_enabled", True)
    monkeypatch.setattr(cfg, "backup_encryption_key", "age1recipientxyz")
    assert bs._plaintext_in_production() is False
    assert bs.backup_status()["healthy"] is True


def test_production_key_flag_without_key_is_still_plaintext(env, monkeypatch):
    monkeypatch.setattr(cfg, "environment", "production")
    monkeypatch.setattr(cfg, "backup_encrypt_enabled", True)
    monkeypatch.setattr(cfg, "backup_encryption_key", "")
    assert bs._plaintext_in_production() is True
