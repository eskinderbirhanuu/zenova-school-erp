"""NFC + QR end-to-end flow tests on a real in-memory SQLite DB.

Covers the registrar/corporate NFC & QR flows that were broken by a
frontend↔backend contract mismatch (clients sent ``student_id`` /
``entity_type``; the backend required ``reference_id`` / ``card_type`` —
every assign/generate button 422'd) and by human-ID vs UUID confusion
(UI accepts "STU-2026-00001", backend expected the student UUID).

Verifies:
  1. Assign cards by UUID *and* by human-readable IDs, for all 4 card types.
  2. Cross-table UID uniqueness (same card cannot be a student AND a staff).
  3. Bulk assign with legacy alias shape (entity_type/entity_id).
  4. Unified scan: NFC card UID and QR-code UUID both resolve to a person
     and are logged in nfc_scan_logs.
  5. Batch QR generation: human-ID resolution (school-scoped), reuse of
     existing active QRs, per-item errors without failing the batch.
  6. Recent-cards listing is real (school-scoped) data.
"""
import os
import uuid as uuid_mod
from datetime import date

os.environ.setdefault("SECRET_KEY", "x" * 48)

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import Base
from app.models.school import School
from app.models.student import Student
from app.models.staff_profile import StaffProfile
from app.models.parent import Parent
from app.models.corporate_employee import CorporateEmployee
from app.models.user import User
from app.models.student_card import StudentCard
from app.models.staff_card import StaffCard
from app.models.parent_card import ParentCard
from app.models.nfc_scan_log import NfcScanLog
from app.models.qr_code import QRCode
from app.services import nfc_v2_service, qr_service
from app.core.exceptions import ConflictException
from app.schemas.nfc_v2 import NfcAssignRequest, BulkAssignItem
from app.schemas.qr import QRGenerateRequest


@pytest.fixture
def db():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine)
    s = Session()
    s.add(School(id="sch-1", name="NFC School", code="NFC1"))
    s.add(User(id="usr-1", email="staff@nfc.test", full_name="Staff Person", hashed_password="x", is_active=True))
    s.commit()
    yield s
    s.close()
    engine.dispose()


def _student(db, num=1, **extra):
    st = Student(
        id=str(uuid_mod.uuid4()),
        student_id=f"STU-2026-{num:05d}",
        first_name=f"First{num}",
        middle_name="Mid",
        last_name=f"Last{num}",
        gender="male" if num % 2 else "female",
        date_of_birth=date(2012, 5, 15),
        admission_date=date(2026, 9, 1),
        school_id="sch-1",
        status="active",
        **extra,
    )
    db.add(st)
    db.commit()
    return st


def _staff(db):
    sp = StaffProfile(id=str(uuid_mod.uuid4()), school_id="sch-1", user_id="usr-1", staff_id="STF-2026-0001")
    db.add(sp)
    db.commit()
    return sp


def _parent(db):
    p = Parent(id=str(uuid_mod.uuid4()), parent_id="PAR-2026-0001", full_name="Parent One", phone_1="+251911000001", school_id="sch-1")
    db.add(p)
    db.commit()
    return p


class TestSchemaAliases:
    def test_assign_request_accepts_student_id_alias(self):
        req = NfcAssignRequest(card_uid="04:A7:12:9C:B1", student_id="STU-2026-00001")
        assert req.reference_id == "STU-2026-00001"

    def test_assign_request_accepts_reference_id_directly(self):
        req = NfcAssignRequest(card_uid="04:A7:12:9C:B1", reference_id="uuid-here")
        assert req.reference_id == "uuid-here"

    def test_bulk_item_accepts_entity_aliases(self):
        item = BulkAssignItem(entity_type="student", entity_id="STU-2026-00001", card_uid="04:A7:12:9C:B2")
        assert item.card_type == "student"
        assert item.reference_id == "STU-2026-00001"

    def test_qr_generate_request_accepts_entity_aliases(self):
        req = QRGenerateRequest(entity_type="student", entity_id="stu-uuid")
        assert req.reference_type == "student"
        assert req.reference_id == "stu-uuid"


class TestAssignCards:
    def test_assign_student_by_human_id(self, db):
        st = _student(db, 1)
        card = nfc_v2_service.assign_student_card(db, st.student_id, "04:11:22:33:44:55:66")
        assert card.student_id == st.id  # FK stores the UUID
        assert card.school_id == "sch-1"

    def test_assign_student_by_uuid(self, db):
        st = _student(db, 2)
        card = nfc_v2_service.assign_student_card(db, st.id, "04:11:22:33:44:55:67")
        assert card.student_id == st.id

    def test_assign_unknown_student_raises(self, db):
        with pytest.raises(ConflictException):
            nfc_v2_service.assign_student_card(db, "STU-9999-99999", "04:11:22:33:44:55:68")

    def test_assign_staff_parent_employee_by_human_ids(self, db):
        sp = _staff(db)
        p = _parent(db)
        ce = CorporateEmployee(
            id=str(uuid_mod.uuid4()), employee_id="ZNV-EMP-000001",
            user_id="usr-1", full_name="Emp One", email="emp1@zenova.test",
        )
        db.add(ce)
        db.commit()

        assert nfc_v2_service.assign_staff_card(db, "STF-2026-0001", "AA:11").staff_profile_id == sp.id
        assert nfc_v2_service.assign_parent_card(db, "PAR-2026-0001", "AA:22").parent_id == p.id
        assert nfc_v2_service.assign_employee_card(db, "ZNV-EMP-000001", "AA:33").employee_id == ce.id

    def test_same_uid_cannot_be_student_and_staff(self, db):
        _student(db, 3)
        _staff(db)
        nfc_v2_service.assign_student_card(db, "STU-2026-00003", "AA:44")
        with pytest.raises(ConflictException):
            nfc_v2_service.assign_staff_card(db, "STF-2026-0001", "AA:44")

    def test_audit_logged_on_assign(self, db):
        from app.models.audit_log import AuditLog
        st = _student(db, 4)
        nfc_v2_service.assign_student_card(db, st.student_id, "AA:55")
        audit = db.query(AuditLog).filter(AuditLog.action == "NFC_STUDENT_CARD_ASSIGNED").first()
        assert audit is not None
        assert audit.record_id is not None


class TestBulkAssign:
    def test_bulk_assign_alias_shape(self, db):
        st = _student(db, 5)
        result = nfc_v2_service.bulk_assign_cards(db, [
            {"entity_type": "student", "entity_id": st.student_id, "card_uid": "BB:01"},
        ], assigned_by="usr-1")
        assert result["success_count"] == 1
        assert result["failure_count"] == 0

    def test_bulk_assign_reports_unknown_rows_without_failing(self, db):
        st = _student(db, 6)
        result = nfc_v2_service.bulk_assign_cards(db, [
            {"card_type": "student", "reference_id": st.student_id, "card_uid": "BB:02"},
            {"card_type": "student", "reference_id": "STU-9999-99999", "card_uid": "BB:03"},
        ], assigned_by="usr-1")
        assert result["success_count"] == 1
        assert result["failure_count"] == 1
        assert result["errors"][0]["reference_id"] == "STU-9999-99999"


class TestUnifiedScan:
    def test_scan_by_card_uid(self, db):
        st = _student(db, 7)
        nfc_v2_service.assign_student_card(db, st.student_id, "CC:01")
        result = nfc_v2_service.scan_nfc(db, "CC:01", "verification")
        assert result["success"] is True
        assert result["reference_type"] == "student"
        assert result["person_name"] == "First7 Mid Last7"
        assert db.query(NfcScanLog).count() == 1

    def test_scan_by_qr_uuid_fallback(self, db):
        st = _student(db, 8)
        qr = qr_service.generate_qr(db, "student", st.id, "sch-1")
        result = nfc_v2_service.scan_nfc(db, qr.uuid, "attendance")
        assert result["success"] is True
        assert result["reference_type"] == "student"
        assert result["reference_id"] == st.id
        assert result["person_name"] == "First8 Mid Last8"
        assert result["message"].endswith("(QR)")
        assert db.query(NfcScanLog).count() == 1

    def test_scan_unknown_code_fails_gracefully(self, db):
        result = nfc_v2_service.scan_nfc(db, "FF:EE:DD:CC:BB:AA", "verification")
        assert result["success"] is False
        assert "not found" in result["message"].lower()

    def test_scan_inactive_card_fails(self, db):
        st = _student(db, 9)
        card = nfc_v2_service.assign_student_card(db, st.student_id, "CC:02")
        card.status = "revoked"
        db.commit()
        db.expire_all()
        result = nfc_v2_service.scan_nfc(db, "CC:02", "verification")
        assert result["success"] is False


class TestBatchQrGeneration:
    def test_generate_batch_resolves_human_ids(self, db):
        _student(db, 10)
        _student(db, 11)
        from app.api.v1.endpoints.qr import generate_qr_batch
        from app.models.user import User as _U
        user = _U(id="usr-2", email="reg@nfc.test", full_name="Registrar", school_id="sch-1", hashed_password="x", is_active=True)
        db.add(user)
        db.commit()

        res = generate_qr_batch(
            type("Req", (), {"student_ids": ["STU-2026-00010", "STU-2026-00011"]})(),
            db=db,
            current_user=user,
        )
        assert res["generated"] == 2
        assert res["failed"] == 0
        assert all(r["uuid"] for r in res["results"])

    def test_generate_batch_reuses_existing_active_qr(self, db):
        st = _student(db, 12)
        existing = qr_service.generate_qr(db, "student", st.id, "sch-1")
        from app.api.v1.endpoints.qr import generate_qr_batch
        user = _student_user(db)
        res = generate_qr_batch(type("Req", (), {"student_ids": [st.student_id]})(), db=db, current_user=user)
        assert res["reused"] == 1
        assert res["generated"] == 0
        assert res["results"][0]["uuid"] == existing.uuid
        assert db.query(QRCode).count() == 1  # no duplicate QR created

    def test_generate_batch_reports_unknown_id(self, db):
        _student(db, 13)
        user = _student_user(db)
        from app.api.v1.endpoints.qr import generate_qr_batch
        res = generate_qr_batch(type("Req", (), {"student_ids": ["STU-2026-00013", "STU-9999-00001"]})(), db=db, current_user=user)
        assert res["generated"] == 1
        assert res["failed"] == 1
        assert res["results"][1]["error"] == "Student not found in this school"

    def test_generate_batch_school_scoped(self, db):
        # Same student_id in another school must NOT resolve for this user
        db.add(School(id="sch-2", name="Other", code="OTH2"))
        other = Student(
            id=str(uuid_mod.uuid4()), student_id="STU-2026-00014",
            first_name="Foreign", last_name="Kid", gender="male",
            date_of_birth=date(2012, 5, 15), admission_date=date(2026, 9, 1),
            school_id="sch-2", status="active",
        )
        db.add(other)
        db.commit()
        user = _student_user(db)
        from app.api.v1.endpoints.qr import generate_qr_batch
        res = generate_qr_batch(type("Req", (), {"student_ids": [other.student_id]})(), db=db, current_user=user)
        assert res["failed"] == 1


class TestRecentCards:
    def test_recent_cards_school_scoped_and_real(self, db):
        st = _student(db, 15)
        nfc_v2_service.assign_student_card(db, st.student_id, "DD:01")
        recent = nfc_v2_service.list_recent_cards(db, school_id="sch-1")
        assert len(recent) == 1
        assert recent[0]["card_type"] == "student"
        assert recent[0]["reference_id"] == st.id

    def test_recent_cards_excludes_other_schools(self, db):
        db.add(School(id="sch-3", name="Third", code="THD3"))
        st = Student(
            id=str(uuid_mod.uuid4()), student_id="STU-2026-00016",
            first_name="Other", last_name="School", gender="female",
            date_of_birth=date(2012, 5, 15), admission_date=date(2026, 9, 1),
            school_id="sch-3", status="active",
        )
        db.add(st)
        db.commit()
        nfc_v2_service.assign_student_card(db, st.student_id, "DD:02")
        assert nfc_v2_service.list_recent_cards(db, school_id="sch-1") == []
        assert len(nfc_v2_service.list_recent_cards(db, school_id="sch-3")) == 1


def _student_user(db):
    u = User(id=f"usr-{uuid_mod.uuid4().hex[:8]}", email=f"reg{uuid_mod.uuid4().hex[:6]}@nfc.test",
             full_name="Registrar", school_id="sch-1", hashed_password="x", is_active=True)
    db.add(u)
    db.commit()
    return u
