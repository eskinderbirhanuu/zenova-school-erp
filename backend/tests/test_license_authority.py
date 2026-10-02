"""
Regression tests — license authority endpoints served by org (super-admin)
deployments so school servers can verify licenses against the org.

Found in production (2026-08-18): school server import was blocked
("View only mode. Cannot use import without a valid license") because the
cloud license check (`{ZENOVA_LICENSE_SERVER}/api/v1/license/school-verify`)
404'd against the org — the org backend never served the license-authority
contract that the standalone license-server project provides.
"""
from unittest.mock import MagicMock, patch


class TestLicenseAuthority:
    def test_ping_returns_ok(self):
        from app.api.v1.endpoints.license_authority import license_ping
        assert license_ping() == {"status": "ok"}

    def test_school_verify_valid_key(self):
        from app.api.v1.endpoints.license_authority import SchoolVerifyRequest, license_school_verify

        db = MagicMock()
        lic = MagicMock()
        lic.valid_until = None
        lic.max_users = 100
        lic.status = MagicMock()
        lic.status.value = "active"
        db.query.return_value.filter.return_value.first.return_value = lic

        with patch(
            "app.api.v1.endpoints.license_authority.license_service.verify_license",
            return_value={"valid": True, "license_type": "main", "message": "ok"},
        ):
            result = license_school_verify(
                SchoolVerifyRequest(key="ZNV-AAAA-1111-BBBB-2222", machine_fingerprint="fp-001"),
                db=db,
            )
        assert result.valid is True
        assert result.status == "active"
        assert result.max_users == 100

    def test_school_verify_invalid_key(self):
        from app.api.v1.endpoints.license_authority import SchoolVerifyRequest, license_school_verify

        db = MagicMock()
        db.query.return_value.filter.return_value.first.return_value = None

        result = license_school_verify(
            SchoolVerifyRequest(key="NOPE-1234", machine_fingerprint="fp-001"),
            db=db,
        )
        assert result.valid is False

    def test_school_verify_uses_license_service(self):
        """The endpoint must delegate to license_service.verify_license."""
        from app.api.v1.endpoints.license_authority import SchoolVerifyRequest, license_school_verify

        db = MagicMock()
        lic = MagicMock()
        lic.valid_until = None
        lic.max_users = None
        lic.status = MagicMock()
        lic.status.value = "active"
        db.query.return_value.filter.return_value.first.return_value = lic

        with patch(
            "app.api.v1.endpoints.license_authority.license_service.verify_license",
            return_value={"valid": True, "license_type": "main", "message": "ok"},
        ) as m:
            result = license_school_verify(
                SchoolVerifyRequest(key="ZNV-AAAA-1111-BBBB-2222"),
                db=db,
            )
            m.assert_called_once_with(db, "ZNV-AAAA-1111-BBBB-2222")
        assert result.license_type == "main"

    def test_heartbeat_accepts_school_ping(self):
        from app.api.v1.endpoints.license_authority import HeartbeatPayload, license_heartbeat

        db = MagicMock()
        result = license_heartbeat(
            HeartbeatPayload(
                server_id="SRV-TEST-0001",
                school_code="ETA82444",
                server_role="MAIN_SCHOOL",
                version="1.0.0",
                license_key="ZNV-AAAA-1111-BBBB-2222",
            ),
            request=MagicMock(),
            db=db,
        )
        assert result.status == "ok"

    def test_heartbeat_rejects_bad_hmac(self):
        from app.api.v1.endpoints.license_authority import HeartbeatPayload, license_heartbeat

        with patch("app.api.v1.endpoints.license_authority.settings") as m:
            m.sync_secret = "test-secret"
            db = MagicMock()
            result = license_heartbeat(
                HeartbeatPayload(server_id="SRV-X", school_code="ETA82444"),
                request=MagicMock(),
                db=db,
                x_server_id="SRV-X",
                x_hmac_signature="deadbeef",
            )
        assert result.status == "rejected"

    # ── Timestamped HMAC scheme (SEC-02) ─────────────────────

    @staticmethod
    def _signed_headers(secret, payload_dict, timestamp, server_id):
        import hashlib
        import hmac as hmac_mod
        import json
        body_json = json.dumps(payload_dict, sort_keys=True, separators=(",", ":"))
        msg = f"{timestamp}|{server_id}|{body_json}".encode()
        sig = hmac_mod.new(secret.encode(), msg, hashlib.sha256).hexdigest()
        return sig

    def test_heartbeat_accepts_timestamped_hmac(self):
        import json
        from datetime import UTC, datetime

        from app.api.v1.endpoints.license_authority import HeartbeatPayload, license_heartbeat

        secret = "test-secret"
        ts = datetime.now(UTC).isoformat()
        payload = HeartbeatPayload(
            server_id="SRV-X", school_code="ETA82444", timestamp=ts,
            version="1.0.0", license_key="ZNV-M-abc-DEADBEEF",
        )
        sig = self._signed_headers(secret, payload.model_dump(), ts, "SRV-X")

        with patch("app.api.v1.endpoints.license_authority.settings") as m:
            m.sync_secret = secret
            db = MagicMock()
            result = license_heartbeat(
                payload, request=MagicMock(), db=db,
                x_server_id="SRV-X", x_hmac_signature=sig,
            )
        assert result.status == "ok"

    def test_heartbeat_timestamped_hmac_rejects_tampered_body(self):
        import json
        from datetime import UTC, datetime

        from app.api.v1.endpoints.license_authority import HeartbeatPayload, license_heartbeat

        secret = "test-secret"
        ts = datetime.now(UTC).isoformat()
        payload = HeartbeatPayload(server_id="SRV-X", school_code="ETA82444", timestamp=ts)
        sig = self._signed_headers(secret, payload.model_dump(), ts, "SRV-X")

        # Tamper the body AFTER signing
        payload.license_key = "ZNV-M-forged-DEADBEEF"

        with patch("app.api.v1.endpoints.license_authority.settings") as m:
            m.sync_secret = secret
            db = MagicMock()
            result = license_heartbeat(
                payload, request=MagicMock(), db=db,
                x_server_id="SRV-X", x_hmac_signature=sig,
            )
        assert result.status == "rejected"

    def test_heartbeat_timestamped_hmac_rejects_stale_timestamp(self):
        import json
        from datetime import UTC, datetime, timedelta

        from app.api.v1.endpoints.license_authority import HeartbeatPayload, license_heartbeat

        secret = "test-secret"
        ts = (datetime.now(UTC) - timedelta(hours=2)).isoformat()
        payload = HeartbeatPayload(server_id="SRV-X", school_code="ETA82444", timestamp=ts)
        sig = self._signed_headers(secret, payload.model_dump(), ts, "SRV-X")

        with patch("app.api.v1.endpoints.license_authority.settings") as m:
            m.sync_secret = secret
            db = MagicMock()
            result = license_heartbeat(
                payload, request=MagicMock(), db=db,
                x_server_id="SRV-X", x_hmac_signature=sig,
            )
        assert result.status == "rejected"

    def test_heartbeat_timestamped_hmac_rejects_wrong_server_id(self):
        import json
        from datetime import UTC, datetime

        from app.api.v1.endpoints.license_authority import HeartbeatPayload, license_heartbeat

        secret = "test-secret"
        ts = datetime.now(UTC).isoformat()
        payload = HeartbeatPayload(server_id="SRV-X", school_code="ETA82444", timestamp=ts)
        # Signed with server_id "SRV-Y" but presented as "SRV-X"
        sig = self._signed_headers(secret, payload.model_dump(), ts, "SRV-Y")

        with patch("app.api.v1.endpoints.license_authority.settings") as m:
            m.sync_secret = secret
            db = MagicMock()
            result = license_heartbeat(
                payload, request=MagicMock(), db=db,
                x_server_id="SRV-X", x_hmac_signature=sig,
            )
        assert result.status == "rejected"
