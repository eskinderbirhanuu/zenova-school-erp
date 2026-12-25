"""Backups are on and encrypted by default.

Two behaviours are pinned here:

* encryption that cannot be done must raise, never silently return the plain
  file (that is how a school ends up believing it has encrypted backups);
* the screen must be able to say "no successful backup for N hours" instead of
  showing an old file list as if all were well.
"""
import json
import os
from unittest.mock import patch

import pytest

from app.services import backup_service


@pytest.fixture
def backup_dirs(tmp_path, monkeypatch):
    backups = tmp_path / "backups"
    keys = tmp_path / "backup-keys"
    backups.mkdir()
    monkeypatch.setattr(backup_service, "BACKUP_DIR", str(backups))
    monkeypatch.setattr(backup_service, "MANIFEST_PATH", str(backups / "manifest.json"))
    monkeypatch.setattr(backup_service, "STATUS_PATH", str(backups / "backup-status.json"))
    monkeypatch.setattr(backup_service, "KEY_DIR", str(keys))
    monkeypatch.setattr(backup_service, "IDENTITY_PATH", str(keys / "backup-identity.key"))
    monkeypatch.setattr(backup_service, "RECIPIENT_PATH", str(keys / "backup-recipient.pub"))
    return backups, keys


class TestEncryptionNeverSilentlySkips:
    def test_no_recipient_key_raises(self, backup_dirs, tmp_path):
        plain = tmp_path / "zenova_x.sql"
        plain.write_text("-- data\n")
        with pytest.raises(RuntimeError, match="no recipient key"):
            backup_service._encrypt_file(str(plain), None)
        assert plain.exists(), "the plain file must not be deleted when nothing was encrypted"

    def test_no_encryption_tool_raises_and_keeps_the_plain_file(self, backup_dirs, tmp_path):
        plain = tmp_path / "zenova_y.sql"
        plain.write_text("-- data\n")
        with patch("app.services.backup_service.shutil.which", return_value=None):
            with pytest.raises(RuntimeError, match="neither `age` nor `gpg`"):
                backup_service._encrypt_file(str(plain), "age1example")
        assert plain.exists()


class TestKeyHandling:
    def test_no_key_and_no_creation_requested_returns_empty(self, backup_dirs):
        with patch.object(backup_service.settings, "backup_encryption_key", ""), \
                patch.object(backup_service.settings, "backup_decrypt_identity_file", ""):
            recipient, identity = backup_service._encryption_material(create=False)
        assert recipient == ""
        assert identity is None

    def test_missing_age_keygen_is_a_clear_error(self, backup_dirs):
        with patch.object(backup_service.settings, "backup_encryption_key", ""), \
                patch.object(backup_service.settings, "backup_decrypt_identity_file", ""), \
                patch("app.services.backup_service.shutil.which", return_value=None):
            with pytest.raises(RuntimeError, match="age-keygen"):
                backup_service._encryption_material(create=True)

    def test_existing_keypair_on_disk_is_reused(self, backup_dirs):
        _, keys = backup_dirs
        keys.mkdir()
        (keys / "backup-identity.key").write_text("AGE-SECRET-KEY-1EXAMPLE\n")
        (keys / "backup-recipient.pub").write_text("age1examplepublickey\n")
        with patch.object(backup_service.settings, "backup_encryption_key", ""), \
                patch.object(backup_service.settings, "backup_decrypt_identity_file", ""):
            recipient, identity = backup_service._encryption_material(create=False)
        assert recipient == "age1examplepublickey"
        assert identity == str(keys / "backup-identity.key")


class TestStatusReporting:
    def test_no_backups_is_unhealthy_and_says_so(self, backup_dirs):
        with patch.object(backup_service.settings, "backup_cloud_url", ""):
            status = backup_service.backup_status()
        assert status["healthy"] is False
        assert status["backup_count"] == 0
        assert any("No backup file" in w for w in status["warnings"])

    def test_a_failed_attempt_is_reported(self, backup_dirs):
        with patch.object(backup_service.settings, "backup_cloud_url", ""):
            backup_service._record_status(False, error="pg_dump failed: boom")
            status = backup_service.backup_status()
        assert status["last_error"] == "pg_dump failed: boom"
        assert any("boom" in w for w in status["warnings"])

    def test_a_fresh_backup_is_healthy(self, backup_dirs):
        backups, _ = backup_dirs
        (backups / "zenova_20260101_030000_ab12cd.sql").write_bytes(b"-- dump\n")
        with patch.object(backup_service.settings, "backup_cloud_url", "https://example.test/b"), \
                patch.object(backup_service.settings, "backup_stale_hours", 36):
            backup_service._record_status(True, filename="zenova_20260101_030000_ab12cd.sql")
            status = backup_service.backup_status()
        assert status["healthy"] is True
        assert status["off_site_configured"] is True
        assert status["age_hours"] is not None and status["age_hours"] < 1

    def test_status_file_is_plain_json_on_disk(self, backup_dirs):
        backups, _ = backup_dirs
        backup_service._record_status(True, filename="zenova_a.sql")
        stored = json.loads((backups / "backup-status.json").read_text())
        assert stored["last_filename"] == "zenova_a.sql"
        assert os.path.exists(backups / "backup-status.json")
