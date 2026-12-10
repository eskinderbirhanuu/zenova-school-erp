"""ZEN-017 (continued) — the public activation flows enforce the privileged password policy.

The installer's guard (task T-11) left the same defect on two *public* routes:
``POST /activate/initialize`` (which hands the password to
``license_service.activate_system``) and ``POST /activate/initialize-main``
(which hashes it directly). Both are gated only by a licence key, and the account
they create owns the school.

Note the pre-existing `Field(min_length=8)` on these schemas: a one-character
password already died at 422, so the gap here was *long but trivial* passwords
(`"alllowercase1"`) — no complexity rule and no privileged floor. The guard runs
before the "already activated" query and before any insert, so a rejected
request writes nothing.
"""
from unittest.mock import MagicMock

import pytest
from fastapi import HTTPException

from app.api.v1.endpoints.activate import activate_initialize, initialize_main
from app.core.security import validate_privileged_password
from app.schemas.license import ActivateInitializeRequest, InitializeMainRequest

STRONG = "Str0ng!Passw0rd"
# 13 characters, so the schema's min_length=8 accepts it — it fails only because
# it has no uppercase, digit or symbol.
WEAK = "alllowercase1"
TEN_CHARS = "Str0ng!Pa1"  # compliant but under the privileged 12-character floor


def _activate_payload(**overrides):
    payload = {
        "key": "ZNV-AAAA-1111-BBBB-2222",
        "school_name": "Test Academy",
        "school_code": "TAC",
        "admin_full_name": "Test Admin",
        "admin_email": "admin@testacademy.edu",
        "admin_password": STRONG,
    }
    payload.update(overrides)
    return ActivateInitializeRequest(**payload)


def _initialize_main_payload(**overrides):
    payload = {
        "key": "ZNV-AAAA-1111-BBBB-2222",
        "school_name": "Test Academy",
        "school_code": "TAC",
        "admin_full_name": "Test Admin",
        "admin_email": "admin@testacademy.edu",
        "admin_password": STRONG,
    }
    payload.update(overrides)
    return InitializeMainRequest(**payload)


class TestSharedPolicy:
    def test_floor_is_twelve_and_reuses_the_everyday_rules(self):
        assert validate_privileged_password(TEN_CHARS) == (
            False, "Password must be at least 12 characters long",
        )
        # 12+ characters but no complexity still fails, via validate_password_strength.
        assert validate_privileged_password(WEAK)[0] is False
        assert "uppercase" in validate_privileged_password(WEAK)[1]
        assert validate_privileged_password(STRONG) == (True, "")

    def test_the_everyday_policy_is_unchanged(self):
        """Guarding privileged paths must not tighten ordinary account creation."""
        from app.core.security import validate_password_strength

        assert validate_password_strength("Str0ng!Pa1")[0] is True


class TestActivateInitialize:
    def test_long_but_trivial_password_rejected_before_any_write(self):
        db = MagicMock()
        with pytest.raises(HTTPException) as excinfo:
            activate_initialize(_activate_payload(admin_password=WEAK), db=db)
        assert excinfo.value.status_code == 400
        assert "uppercase" in excinfo.value.detail
        db.add.assert_not_called()
        db.commit.assert_not_called()
        # The "system already activated" query must not even run.
        db.query.assert_not_called()

    def test_one_character_password_was_already_a_schema_error(self):
        from pydantic import ValidationError

        with pytest.raises(ValidationError):
            _activate_payload(admin_password="1")

    def test_ten_character_compliant_password_rejected(self):
        db = MagicMock()
        with pytest.raises(HTTPException) as excinfo:
            activate_initialize(_activate_payload(admin_password=TEN_CHARS), db=db)
        assert excinfo.value.status_code == 400
        db.query.assert_not_called()

    def test_strong_password_reaches_the_real_preconditions(self):
        db = MagicMock()  # .query(...).first() returns a truthy mock → "already activated"
        with pytest.raises(HTTPException) as excinfo:
            activate_initialize(_activate_payload(), db=db)
        assert "password" not in excinfo.value.detail.lower()


class TestInitializeMain:
    def test_long_but_trivial_password_rejected_before_any_write(self):
        db = MagicMock()
        with pytest.raises(HTTPException) as excinfo:
            initialize_main(_initialize_main_payload(admin_password=WEAK), db=db)
        assert excinfo.value.status_code == 400
        assert "uppercase" in excinfo.value.detail
        db.add.assert_not_called()
        db.query.assert_not_called()

    def test_ten_character_compliant_password_rejected(self):
        db = MagicMock()
        with pytest.raises(HTTPException) as excinfo:
            initialize_main(_initialize_main_payload(admin_password=TEN_CHARS), db=db)
        assert excinfo.value.status_code == 400
        assert "at least 12 characters" in excinfo.value.detail
        db.query.assert_not_called()

    def test_strong_password_reaches_the_real_preconditions(self):
        db = MagicMock()
        with pytest.raises(HTTPException) as excinfo:
            initialize_main(_initialize_main_payload(), db=db)
        assert "password" not in excinfo.value.detail.lower()

    def test_malformed_admin_email_never_reaches_the_handler(self):
        from pydantic import ValidationError

        with pytest.raises(ValidationError):
            _initialize_main_payload(admin_email="not-an-email")
