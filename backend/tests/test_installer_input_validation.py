"""ZEN-017 / ZEN-010 (task T-11) — installer and registration inputs are validated.

Two defects:

* **ZEN-017** — `installer_init_*` hashed whatever password arrived, so the
  super-admin account on a brand-new install could be created with `"1"`. Every
  other account-creating path (register, activate, password reset) enforces
  ``validate_password_strength``; the installer — the most privileged account on
  the machine — was the one exception.
* **ZEN-010** — request addresses were plain ``str``, so ``"not-an-email"``
  reached the database and only failed later, if at all.

The endpoints are exercised directly (they are thin functions over a session) so
the assertion can be about *what was written*, not just the status code.
"""
from unittest.mock import MagicMock

import pytest
from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.api.v1.endpoints.installer import (
    installer_init_branch,
    installer_init_main,
    installer_init_super_admin,
)
from app.schemas.auth import RegisterRequest
from app.schemas.installer import (
    InitializeBranchRequest,
    InitializeMainRequest,
    InitializeSuperAdminRequest,
)
from app.schemas.license import (
    ActivateInitializeRequest,
    BranchCreateRequest,
    SchoolCreateRequest,
    SetupAdminRequest,
    SetupInitializeRequest,
)

STRONG = "Str0ng!Passw0rd"
WEAK = "1"


def _super_admin_payload(**overrides):
    payload = {
        "fingerprint": "fp-1",
        "master_setup_key": "master",
        "super_admin_license": "SAL-1111-2222-3333",
        "email": "root@zenova.app",
        "password": STRONG,
    }
    payload.update(overrides)
    return payload


class TestSchemaRejectsMalformedEmails:
    def test_installer_super_admin_email(self):
        with pytest.raises(ValidationError) as excinfo:
            InitializeSuperAdminRequest(**_super_admin_payload(email="not-an-email"))
        assert "email" in str(excinfo.value)

    def test_installer_main_admin_email(self):
        with pytest.raises(ValidationError):
            InitializeMainRequest(
                fingerprint="fp", school_id="school-1", main_license="ZNV-1",
                admin_email="admin-at-school", admin_password=STRONG,
            )

    def test_installer_branch_admin_email_is_optional_but_typed(self):
        # Omitted is fine — a branch server may have no local admin.
        InitializeBranchRequest(
            fingerprint="fp", school_id="s1", branch_id="b1", branch_license="ZNV-2",
        )
        with pytest.raises(ValidationError):
            InitializeBranchRequest(
                fingerprint="fp", school_id="s1", branch_id="b1", branch_license="ZNV-2",
                admin_email="nope", admin_password=STRONG,
            )

    def test_register_email(self):
        with pytest.raises(ValidationError):
            RegisterRequest(email="not-an-email", password=STRONG, full_name="A Person")

    def test_school_create_email_is_optional_but_typed(self):
        SchoolCreateRequest(name="Academy", code="ACA")
        with pytest.raises(ValidationError):
            SchoolCreateRequest(name="Academy", code="ACA", email="no-at-sign")

    @pytest.mark.parametrize("model, field, extra", [
        (SetupAdminRequest, "email", {"full_name": "A Person", "password": STRONG}),
        (BranchCreateRequest, "email", {"name": "Main", "code": "MAIN"}),
        (ActivateInitializeRequest, "admin_email", {
            "key": "k", "school_name": "Academy", "school_code": "ACA",
            "admin_full_name": "A Person", "admin_password": STRONG,
        }),
        (SetupInitializeRequest, "admin_email", {
            "main_key": "m", "branch_key": "b", "school_name": "Academy",
            "school_code": "ACA", "admin_full_name": "A Person",
            "admin_password": STRONG,
        }),
    ])
    def test_other_account_creating_requests_reject_bad_addresses(self, model, field, extra):
        with pytest.raises(ValidationError):
            model(**{field: "not-an-email", **extra})
        model(**{field: "head@school.edu", **extra})  # a real address still parses

    def test_valid_addresses_still_parse(self):
        assert InitializeSuperAdminRequest(**_super_admin_payload()).email == "root@zenova.app"
        assert RegisterRequest(
            email="a.person@school.edu", password=STRONG, full_name="A Person",
        ).email == "a.person@school.edu"


class TestHttpBoundaryReturns422:
    """FastAPI turns a schema ValidationError into 422 — prove it at the boundary
    without dragging the installer's rate limiter or database into the test."""

    @pytest.fixture
    def client(self):
        app = FastAPI()

        @app.post("/initialize-super-admin")
        def _echo(data: InitializeSuperAdminRequest):
            return {"email": data.email}

        @app.post("/register")
        def _register(data: RegisterRequest):
            return {"email": data.email}

        return TestClient(app)

    def test_malformed_email_on_installer(self, client):
        response = client.post("/initialize-super-admin", json=_super_admin_payload(email="bad"))
        assert response.status_code == 422

    def test_malformed_email_on_register(self, client):
        response = client.post("/register", json={
            "email": "bad", "password": STRONG, "full_name": "A Person",
        })
        assert response.status_code == 422

    def test_valid_payload_passes_the_boundary(self, client):
        response = client.post("/initialize-super-admin", json=_super_admin_payload())
        assert response.status_code == 200


class TestInstallerRejectsWeakPasswordsBeforeAnyWrite:
    """The guard runs first, so the rejection cannot leave a partial install."""

    def test_super_admin_with_password_one(self):
        db = MagicMock()
        with pytest.raises(HTTPException) as excinfo:
            installer_init_super_admin(InitializeSuperAdminRequest(**_super_admin_payload(password=WEAK)), db=db)
        assert excinfo.value.status_code == 400
        assert "at least 12 characters" in excinfo.value.detail
        db.add.assert_not_called()
        db.commit.assert_not_called()

    def test_ten_character_compliant_password_is_too_short(self):
        """The everyday policy floor is 8; installer-created privileged accounts
        get 12, so a password that would pass elsewhere still fails here."""
        assert len("Str0ng!Pa1") == 10
        db = MagicMock()
        with pytest.raises(HTTPException) as excinfo:
            installer_init_super_admin(
                InitializeSuperAdminRequest(**_super_admin_payload(password="Str0ng!Pa1")), db=db,
            )
        assert excinfo.value.status_code == 400
        assert "12" in excinfo.value.detail
        db.add.assert_not_called()

    def test_super_admin_without_complexity(self):
        db = MagicMock()
        payload = _super_admin_payload(password="alllowercase1")
        with pytest.raises(HTTPException) as excinfo:
            installer_init_super_admin(InitializeSuperAdminRequest(**payload), db=db)
        assert excinfo.value.status_code == 400
        assert "uppercase" in excinfo.value.detail

    def test_super_admin_with_common_password(self):
        db = MagicMock()
        payload = _super_admin_payload(password="admin123")
        with pytest.raises(HTTPException) as excinfo:
            installer_init_super_admin(InitializeSuperAdminRequest(**payload), db=db)
        # Too short for the policy (8 chars) or rejected as common — either way 400.
        assert excinfo.value.status_code == 400

    def test_main_school_admin_password(self):
        db = MagicMock()
        with pytest.raises(HTTPException) as excinfo:
            installer_init_main(
                InitializeMainRequest(
                    fingerprint="fp", school_id="school-1", main_license="ZNV-1",
                    admin_email="admin@school.edu", admin_password=WEAK,
                ),
                db=db,
            )
        assert excinfo.value.status_code == 400
        db.commit.assert_not_called()

    def test_branch_admin_password(self):
        db = MagicMock()
        with pytest.raises(HTTPException) as excinfo:
            installer_init_branch(
                InitializeBranchRequest(
                    fingerprint="fp", school_id="s1", branch_id="b1", branch_license="ZNV-2",
                    admin_email="admin@school.edu", admin_password=WEAK,
                ),
                db=db,
            )
        assert excinfo.value.status_code == 400
        db.commit.assert_not_called()

    def test_branch_password_without_email_is_rejected(self):
        db = MagicMock()
        with pytest.raises(HTTPException) as excinfo:
            installer_init_branch(
                InitializeBranchRequest(
                    fingerprint="fp", school_id="s1", branch_id="b1", branch_license="ZNV-2",
                    admin_password=STRONG,
                ),
                db=db,
            )
        assert excinfo.value.status_code == 400
        assert "email" in excinfo.value.detail.lower()

    def test_strong_password_is_not_what_stops_a_valid_install(self):
        """A compliant password must reach the real preconditions (server
        identity / master key), not be rejected by our guard."""
        db = MagicMock()
        with pytest.raises(HTTPException) as excinfo:
            installer_init_super_admin(InitializeSuperAdminRequest(**_super_admin_payload()), db=db)
        assert excinfo.value.status_code != 400 or "password" not in excinfo.value.detail.lower()
