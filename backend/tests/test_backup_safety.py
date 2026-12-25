"""Backups are the school's last line of defence — the fake ones must go.

Three defects this suite pins:

* a cloud upload sent the database and its Basic-auth credentials over plain
  HTTP, which is readable by anyone on the school LAN;
* when `pg_dump` was missing the service wrote a small JSON file and listed it as
  a backup, so the screen showed a backup while holding none of the data;
* `restore_backup()` existed in the service but no endpoint called it, so no
  school could restore from the product.
"""
from unittest.mock import MagicMock, patch

import pytest
from fastapi import HTTPException

from app.api.v1.endpoints import backup as backup_endpoint
from app.api.v1.endpoints.backup import RestoreRequest
from app.services import backup_service


def _temp_file(tmp_path):
    path = tmp_path / "zenova_backup_20260101_030000.sql"
    path.write_bytes(b"-- dump\n")
    return str(path)


class TestCloudUploadScheme:
    def test_plain_http_is_refused_without_the_override(self, tmp_path):
        path = _temp_file(tmp_path)
        with patch.object(backup_service.settings, "backup_cloud_url", "http://nas.school.local/backups"), \
                patch.object(backup_service.settings, "backup_cloud_access_key", "key"), \
                patch.object(backup_service.settings, "backup_cloud_secret_key", "secret"), \
                patch.object(backup_service.settings, "backup_cloud_allow_http", False), \
                patch("urllib.request.urlopen") as urlopen:
            assert backup_service._upload_to_cloud(path) is False
        urlopen.assert_not_called()

    def test_https_upload_is_allowed(self, tmp_path):
        path = _temp_file(tmp_path)
        with patch.object(backup_service.settings, "backup_cloud_url", "https://backups.zenova.et/school"), \
                patch.object(backup_service.settings, "backup_cloud_access_key", "key"), \
                patch.object(backup_service.settings, "backup_cloud_secret_key", "secret"), \
                patch.object(backup_service.settings, "backup_cloud_allow_http", False), \
                patch("urllib.request.urlopen") as urlopen:
            assert backup_service._upload_to_cloud(path) is True
        assert urlopen.call_count == 1

    def test_http_is_allowed_when_an_operator_accepts_the_risk(self, tmp_path):
        path = _temp_file(tmp_path)
        with patch.object(backup_service.settings, "backup_cloud_url", "http://192.168.1.50/backups"), \
                patch.object(backup_service.settings, "backup_cloud_access_key", "key"), \
                patch.object(backup_service.settings, "backup_cloud_secret_key", "secret"), \
                patch.object(backup_service.settings, "backup_cloud_allow_http", True), \
                patch("urllib.request.urlopen") as urlopen:
            assert backup_service._upload_to_cloud(path) is True
        assert urlopen.call_count == 1


class TestNoPlaceholderBackup:
    def test_missing_pg_dump_writes_a_real_json_dump_not_a_placeholder(self, tmp_path):
        """Without pg_dump the backup must still hold real data (JSON dump)."""
        with patch.object(backup_service, "BACKUP_DIR", str(tmp_path)),                 patch.object(backup_service, "MANIFEST_PATH", str(tmp_path / "manifest.json")),                 patch.object(backup_service.shutil, "which", return_value=None):
            entry = backup_service.create_backup(encrypt=False)
        assert entry["format"] == "json"
        assert entry["checksum_sha256"]
        assert (tmp_path / entry["filename"]).exists()


class TestRestoreEndpoint:
    def _call(self, filename, body, db=None, user=None):
        request = MagicMock()
        request.headers = {}
        request.client = MagicMock(host="127.0.0.1")
        return backup_endpoint.restore_backup(
            filename, body, request,
            db=db or MagicMock(),
            current_user=user or MagicMock(id="user-1", school_id="school-1"),
        )

    def test_restore_without_confirm_does_nothing(self):
        with patch.object(backup_endpoint.backup_service, "create_backup") as create:
            with pytest.raises(HTTPException) as excinfo:
                self._call("zenova_backup_20260101_030000.sql", RestoreRequest(confirm=False))
        assert excinfo.value.status_code == 400
        assert "confirm" in excinfo.value.detail.lower()
        create.assert_not_called()

    def test_restore_is_cancelled_when_the_safety_backup_fails(self):
        with patch.object(backup_endpoint.backup_service, "create_backup",
                          side_effect=RuntimeError("pg_dump not found")), \
                patch.object(backup_endpoint.backup_service, "restore_backup") as restore:
            with pytest.raises(HTTPException) as excinfo:
                self._call("zenova_backup_20260101_030000.sql", RestoreRequest(confirm=True))
        assert excinfo.value.status_code == 500
        assert "safety backup" in excinfo.value.detail
        restore.assert_not_called()

    def test_a_traversal_filename_is_rejected(self):
        with patch.object(backup_endpoint.backup_service, "create_backup") as create:
            with pytest.raises(HTTPException) as excinfo:
                self._call("../../etc/passwd", RestoreRequest(confirm=True))
        assert excinfo.value.status_code in (400, 404)
        create.assert_not_called()
