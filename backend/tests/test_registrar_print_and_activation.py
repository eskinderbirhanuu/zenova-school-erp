"""Registrar identity capture, image uploads, print-desk gating and activation branding."""
import os
import uuid
from datetime import UTC, datetime
from pathlib import Path
from unittest.mock import MagicMock, patch

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.v1.deps import get_current_user, get_db
from app.api.v1.endpoints.nfc_v2 import router as nfc_router
from app.api.v1.endpoints.uploads import router as uploads_router
from app.core.permissions import ROLE_PERMISSIONS, Permission
from app.models.card_print_request import CardPrintRequest
from app.schemas.license import (
    InitializeBranchRequest,
    InitializeMainRequest,
    SchoolBrandingResponse,
)

BACKEND_ROOT = Path(__file__).resolve().parents[1]


def _user(role="REGISTRAR", superuser=False):
    user = MagicMock()
    user.id = "user-1"
    user.school_id = "school-1"
    user.branch_id = "branch-1"
    user.is_superuser = superuser
    user.is_view_only = False
    user.role = MagicMock()
    user.role.name = role
    user.get_role_names.return_value = [role]
    return user


@pytest.fixture(autouse=True)
def license_patch():
    with patch("app.services.license_crypto.get_cached_license_status") as m:
        m.return_value = {"valid": True}
        yield m


@pytest.fixture
def nfc_client():
    app = FastAPI()
    app.include_router(nfc_router, prefix="/api/v1")
    app.dependency_overrides[get_db] = lambda: MagicMock()
    with patch("app.core.feature_flags.settings.feature_nfc", True):
        yield TestClient(app)


@pytest.fixture
def uploads_client():
    app = FastAPI()
    app.include_router(uploads_router, prefix="/api/v1")
    return TestClient(app)


PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64


# ── Role permissions ───────────────────────────────────────────────────────

def test_registrar_can_request_print_but_not_print():
    registrar = ROLE_PERMISSIONS["REGISTRAR"]
    assert Permission.CARD_PRINT_REQUEST in registrar
    assert Permission.CARD_PRINT not in registrar
    assert Permission.CARD_PRINT_ASSIGN not in registrar


def test_director_and_admin_can_request_print():
    assert Permission.CARD_PRINT_REQUEST in ROLE_PERMISSIONS["DIRECTOR"]
    assert Permission.CARD_PRINT_REQUEST in ROLE_PERMISSIONS["ADMIN"]


# ── Print request flow ─────────────────────────────────────────────────────

def _print_request():
    return CardPrintRequest(
        id="req-1", card_type="student", reference_id="stud-1",
        school_id="school-1", status="pending", requested_by="user-1",
        created_at=datetime.now(UTC),
    )


def test_registrar_can_create_print_request(nfc_client):
    nfc_client.app.dependency_overrides[get_current_user] = lambda: _user("REGISTRAR")
    req = _print_request()
    with patch(
        "app.api.v1.endpoints.nfc_v2.nfc_v2_service.request_card_print",
        return_value=req,
    ) as mocked:
        resp = nfc_client.post(
            "/api/v1/nfc/print-request",
            json={"card_type": "student", "reference_id": "stud-1"},
        )
    assert resp.status_code == 201, resp.text
    assert resp.json()["status"] == "pending"
    mocked.assert_called_once()


def test_teacher_cannot_create_print_request(nfc_client):
    nfc_client.app.dependency_overrides[get_current_user] = lambda: _user("TEACHER")
    resp = nfc_client.post(
        "/api/v1/nfc/print-request",
        json={"card_type": "student", "reference_id": "stud-1"},
    )
    assert resp.status_code == 403


def test_registrar_cannot_assign_nfc_card(nfc_client):
    nfc_client.app.dependency_overrides[get_current_user] = lambda: _user("REGISTRAR")
    resp = nfc_client.post(
        "/api/v1/nfc/print-desk/assign-card",
        json={"card_type": "student", "reference_id": "stud-1", "card_uid": "04A2B3C4"},
    )
    assert resp.status_code == 403


def test_printing_team_can_assign_nfc_card(nfc_client):
    nfc_client.app.dependency_overrides[get_current_user] = lambda: _user("ZENOVA_CARD_OFFICER")
    with patch(
        "app.api.v1.endpoints.nfc_v2.nfc_v2_service.assign_student_card",
        return_value=MagicMock(),
    ) as assign, patch(
        "app.api.v1.endpoints.nfc_v2.nfc_v2_service.process_print_request",
        return_value=MagicMock(),
    ) as mark:
        resp = nfc_client.post(
            "/api/v1/nfc/print-desk/assign-card",
            json={
                "card_type": "student", "reference_id": "stud-1",
                "card_uid": "04A2B3C4", "request_id": "req-1",
            },
        )
    assert resp.status_code == 200, resp.text
    assign.assert_called_once()
    mark.assert_called_once()


def test_direct_assign_endpoint_rejects_registrar(nfc_client):
    nfc_client.app.dependency_overrides[get_current_user] = lambda: _user("REGISTRAR")
    resp = nfc_client.post(
        "/api/v1/nfc/student/assign",
        json={"reference_id": "stud-1", "card_uid": "04A2B3C4", "card_tier": "standard"},
    )
    assert resp.status_code == 403


# ── Uploads ────────────────────────────────────────────────────────────────

def test_image_upload_roundtrip_and_rejects_non_image(uploads_client):
    resp = uploads_client.post(
        "/api/v1/uploads/image",
        files={"file": ("photo.png", PNG, "image/png")},
    )
    assert resp.status_code == 200, resp.text
    url = resp.json()["url"]
    assert url.startswith("/api/v1/uploads/images/")
    name = url.rsplit("/", 1)[-1]
    try:
        fetched = uploads_client.get(url)
        assert fetched.status_code == 200
        assert fetched.content == PNG
    finally:
        (BACKEND_ROOT / "uploads" / "images" / name).unlink(missing_ok=True)

    bad = uploads_client.post(
        "/api/v1/uploads/image",
        files={"file": ("evil.png", b"not-an-image", "image/png")},
    )
    assert bad.status_code == 400


def test_id_document_goes_to_private_storage(uploads_client):
    resp = uploads_client.post(
        "/api/v1/uploads/id-document",
        files={"file": ("id.png", PNG, "image/png")},
    )
    assert resp.status_code == 200, resp.text
    ref = resp.json()["url"]
    assert ref.startswith("private://ids/")
    name = ref.rsplit("/", 1)[-1]
    try:
        # Private references are never served over HTTP.
        assert uploads_client.get(f"/api/v1/uploads/private/{name}").status_code == 404
        assert uploads_client.get(f"/api/v1/uploads/ids/{name}").status_code == 404
    finally:
        (BACKEND_ROOT / "private_uploads" / "ids" / name).unlink(missing_ok=True)


# ── Activation payloads / branding ─────────────────────────────────────────

def test_initialize_main_accepts_branding_and_admin_identity():
    payload = InitializeMainRequest(
        key="ZNV-MAIN-0000-0000-0000",
        school_name="Omega Academy",
        school_code="OMEGA001",
        logo_url="/api/v1/uploads/images/logo.png",
        website="https://omega.edu.et",
        description="Omega Academy",
        telegram_url="https://t.me/omega",
        admin_full_name="Abebe Kebede",
        admin_email="admin@omega.edu.et",
        admin_national_id="1234567890",
        admin_national_id_photo_url="private://ids/id.png",
        admin_password="Str0ng!Passw0rd#2026",
    )
    assert payload.logo_url.endswith("logo.png")
    assert payload.instagram_url is None
    assert payload.telegram_url == "https://t.me/omega"


def test_initialize_branch_accepts_director_identity():
    payload = InitializeBranchRequest(
        license_key="ZNV-BRANCH-0000-0000-0000",
        school_id="school-1",
        branch_name="Omega 4 Kilo",
        branch_logo_url="/api/v1/uploads/images/logo.png",
        director_full_name="Kebede Alemu",
        director_phone="+251911000000",
        director_national_id="0987654321",
        director_national_id_photo_url="private://ids/dir.png",
    )
    assert payload.director_national_id == "0987654321"
    assert payload.branch_logo_url


def test_school_branding_response_exposes_social_links():
    resp = SchoolBrandingResponse(
        name="Omega Academy",
        logo_url="/api/v1/uploads/images/logo.png",
        website="https://omega.edu.et",
        telegram_url="https://t.me/omega",
        is_setup_complete=True,
    )
    dumped = resp.model_dump()
    assert dumped["name"] == "Omega Academy"
    assert dumped["telegram_url"] == "https://t.me/omega"
