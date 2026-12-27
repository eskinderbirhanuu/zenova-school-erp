"""Security audit 2026-12-25 — regression tests for confirmed findings.

Each test pins a finding from docs/SECURITY_AUDIT_2026-12-25.md. They use a real
SQLite database (not mocks) so the authorisation decision is exercised end to end.
"""
import os
from datetime import date

os.environ.setdefault("SECRET_KEY", "x" * 48)

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import Base
from app.core.security import get_password_hash, verify_password
from app.models.school import School
from app.models.user import User
from app.models.password_recovery import PasswordResetRequest
from app.services import password_recovery_service as prs

OLD_PASSWORD = "OldPass!2026"
NEW_PASSWORD = "NewPass!2026"


@pytest.fixture
def db():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(engine)
    session = sessionmaker(bind=engine)()
    session.add(School(id="sch-a", name="School A", code="SA1"))
    session.flush()
    session.add(User(
        id="u-victim", school_id="sch-a", full_name="Victim Admin",
        email="victim@school-a.demo", employee_id="ADMIN-A1",
        hashed_password=get_password_hash(OLD_PASSWORD), is_active=True,
    ))
    session.add(User(
        id="u-approver", school_id="sch-a", full_name="Approver",
        email="approver@school-a.demo", employee_id="APP-A1",
        hashed_password=get_password_hash(OLD_PASSWORD), is_active=True,
    ))
    session.commit()
    yield session
    session.close()
    engine.dispose()


def _victim_password_is(db, password: str) -> bool:
    user = db.query(User).filter(User.id == "u-victim").first()
    return verify_password(password, user.hashed_password)


class TestPendingRecoveryCannotSetPassword:
    """F-01 (critical): public initiate returns request_id; apply accepted 'pending'."""

    def test_pending_request_cannot_reset_password(self, db):
        result = prs.initiate_recovery_request(db, identifier="victim@school-a.demo")
        request_id = result["request_id"]
        assert request_id, "initiate must create a request for a known account"

        with pytest.raises(ValueError):
            prs.apply_recovery_password(db, request_id, NEW_PASSWORD, NEW_PASSWORD)

        assert _victim_password_is(db, OLD_PASSWORD)
        assert not _victim_password_is(db, NEW_PASSWORD)

    def test_approved_request_can_reset_password_once(self, db):
        request_id = prs.initiate_recovery_request(db, identifier="victim@school-a.demo")["request_id"]
        req = db.query(PasswordResetRequest).filter(PasswordResetRequest.id == request_id).first()
        req.status = "approved"
        req.approved_by = "u-approver"
        db.commit()

        out = prs.apply_recovery_password(db, request_id, NEW_PASSWORD, NEW_PASSWORD)
        assert out["success"] is True
        assert _victim_password_is(db, NEW_PASSWORD)

        # Single use: the same request id must not work a second time.
        with pytest.raises(ValueError):
            prs.apply_recovery_password(db, request_id, "Another!2026x", "Another!2026x")
        assert _victim_password_is(db, NEW_PASSWORD)


# ─── F-02 / F-03: money-movement integrity ─────────────────────────────

from unittest.mock import MagicMock
from decimal import Decimal


class TestParentPaymentAmountBounds:
    """F-02 (high): parent create-session accepted zero/negative amounts and
    no-invoice amounts were unbounded. A negative session would later be
    recorded as a Payment, reducing the balance instead of collecting cash."""

    @pytest.mark.parametrize("bad", [Decimal("0"), Decimal("-1"), Decimal("-500.00")])
    def test_non_positive_amount_rejected_before_any_db_access(self, bad):
        from app.services.parent_payment_service import create_payment_session, PaymentError
        db = MagicMock()
        with pytest.raises(PaymentError):
            create_payment_session(
                db=db, parent_id="p1", student_id="s1", invoice_id=None,
                amount=bad, payment_method="chapa", school_id="sch-a",
            )
        db.query.assert_not_called()
        db.add.assert_not_called()


class TestExcelPaymentImportPlanning:
    """F-03 (critical): /payments/import-excel wrote Payment rows directly:
    no amount check, no idempotency (re-upload doubles money), no invoice
    balance, no period lock, no journal entry. The plan step must reject
    any bad row before a single row is written."""

    def _rows(self, **over):
        base = {
            "invoice_id": "inv-1", "student_id": "stu-1", "amount": "100.00",
            "payment_method": "bank", "reference": "BANK-0001", "payment_date": "2026-12-20",
        }
        base.update(over)
        return [base]

    def test_valid_rows_become_payment_creates_with_idempotency_keys(self):
        from app.services.finance_service import plan_excel_payment_rows
        planned = plan_excel_payment_rows(self._rows(), school_id="sch-a")
        assert len(planned) == 1
        p = planned[0]
        assert p.amount == Decimal("100.00")
        assert p.idempotency_key and p.idempotency_key.startswith("xlsx:sch-a:")
        assert p.reference == "BANK-0001"

    @pytest.mark.parametrize("amount", ["0", "-25", "abc", ""])
    def test_bad_amount_rejects_whole_file(self, amount):
        from app.services.finance_service import plan_excel_payment_rows
        from app.core.exceptions import BadRequestException
        with pytest.raises(BadRequestException):
            plan_excel_payment_rows(self._rows(amount=amount), school_id="sch-a")

    def test_missing_reference_rejected_because_it_is_the_idempotency_anchor(self):
        from app.services.finance_service import plan_excel_payment_rows
        from app.core.exceptions import BadRequestException
        with pytest.raises(BadRequestException):
            plan_excel_payment_rows(self._rows(reference=""), school_id="sch-a")

    def test_bad_date_rejected(self):
        from app.services.finance_service import plan_excel_payment_rows
        from app.core.exceptions import BadRequestException
        with pytest.raises(BadRequestException):
            plan_excel_payment_rows(self._rows(payment_date="not-a-date"), school_id="sch-a")

    def test_one_bad_row_in_many_rejects_all(self):
        from app.services.finance_service import plan_excel_payment_rows
        from app.core.exceptions import BadRequestException
        rows = self._rows() + self._rows(reference="BANK-0002", amount="-1")
        with pytest.raises(BadRequestException):
            plan_excel_payment_rows(rows, school_id="sch-a")


# ─── F-04 / F-05: backup reliability (fail loudly, never silently downgrade) ───

import json as _json
from app.services import backup_service as bs


@pytest.fixture
def backup_env(tmp_path, monkeypatch):
    """Isolated backup dir + a real SQLite DB to dump. No pg_dump, no network."""
    bdir = tmp_path / "backups"
    bdir.mkdir()
    monkeypatch.setattr(bs, "BACKUP_DIR", str(bdir))
    monkeypatch.setattr(bs, "MANIFEST_PATH", str(bdir / "manifest.json"))
    dbfile = tmp_path / "src.db"
    from sqlalchemy import create_engine
    eng = create_engine(f"sqlite:///{dbfile}")
    Base.metadata.create_all(eng)
    eng.dispose()
    from app.config import settings as cfg
    monkeypatch.setattr(cfg, "database_url", f"sqlite:///{dbfile}")
    monkeypatch.setattr(bs.shutil, "which", lambda name: None)  # no pg_dump/age/gpg/rclone
    monkeypatch.setattr(cfg, "backup_cloud_url", "")
    monkeypatch.setattr(cfg, "backup_encrypt_enabled", False)
    monkeypatch.setattr(cfg, "backup_encryption_key", "")
    return bdir


class TestBackupFailsLoudly:
    def test_success_is_healthy_and_clears_failure(self, backup_env):
        entry = bs.create_backup()
        assert entry["filename"].endswith(".json")
        st = bs.backup_status()
        assert st["healthy"] is True
        assert st.get("last_failure") is None

    def test_encryption_requested_but_unavailable_never_leaves_plaintext(self, backup_env, monkeypatch):
        from app.config import settings as cfg
        monkeypatch.setattr(cfg, "backup_encrypt_enabled", True)
        monkeypatch.setattr(cfg, "backup_encryption_key", "age1recipientxyz")
        with pytest.raises(RuntimeError, match="encryption"):
            bs.create_backup()
        leftovers = [p for p in backup_env.iterdir() if p.name != "manifest.json" and p.name != bs.STATUS_FILE]
        assert leftovers == [], "plaintext backup must not remain on disk"
        st = bs.backup_status()
        assert st["healthy"] is False
        assert st["reason"] == "last_backup_failed"
        assert "encryption" in (st["last_failure"] or {}).get("error", "")

    def test_cloud_upload_failure_is_visible_not_silent(self, backup_env, monkeypatch):
        from app.config import settings as cfg
        monkeypatch.setattr(cfg, "backup_cloud_url", "https://backup.example.invalid/zenova/")
        monkeypatch.setattr(bs, "_upload_to_cloud", lambda path: False)
        entry = bs.create_backup()
        assert entry["cloud_uploaded"] is False
        st = bs.backup_status()
        assert st["healthy"] is False
        assert st["reason"] == "cloud_upload_failed"

    def test_pg_url_without_port_does_not_become_none(self):
        assert bs._pg_dump_url("postgresql://dbuser:s3cret@db.local/zenova") == "postgresql://dbuser@db.local/zenova"
        assert bs._pg_dump_url("postgresql://dbuser:s3cret@db.local:6543/zenova") == "postgresql://dbuser@db.local:6543/zenova"
        assert "None" not in bs._pg_dump_url("postgresql://u:p@h/d")
        assert "s3cret" not in bs._pg_dump_url("postgresql://dbuser:s3cret@db.local/zenova")


class TestRestoreIdentifierAllowlist:
    """F-06 (medium): restore used backup-file column names as SQL identifiers."""

    def test_injected_column_name_is_not_executed(self):
        from sqlalchemy import create_engine
        from app.services.backup_service import _restore_json_into_engine
        eng = create_engine("sqlite:///:memory:")
        Base.metadata.create_all(eng)
        payload = {"tables": {"schools": {
            "columns": ['id", "name" FROM sqlite_master; --'],
            "row_count": 1, "rows": [{'id", "name" FROM sqlite_master; --': "x"}],
        }}}
        out = _restore_json_into_engine(payload, eng)
        assert "schools" in out.get("_skipped", {})
        eng.dispose()


class TestProductionRefusesDefaultDbPassword:
    """F-07 (high): the built-in DATABASE_URL default contains a known password.
    Production must refuse to start with it. Development behaviour is unchanged."""

    def _settings(self, **kw):
        from app.config import Settings
        base = dict(environment="production", secret_key="k" * 48, cookie_secure=True,
                    database_url="postgresql://zenova_user:zenova_pass@db:5432/zenova_db")
        base.update(kw)
        return Settings(_env_file=None, **base)

    def test_production_with_default_password_refuses_to_start(self):
        with pytest.raises(ValueError, match="default password"):
            self._settings().validate()

    def test_production_with_unique_password_is_accepted(self):
        self._settings(database_url="postgresql://zenova_user:Xq9-unique@db:5432/zenova_db").validate()

    def test_development_with_default_password_still_allowed(self):
        self._settings(environment="development", secret_key="x" * 48).validate()


class TestImageExcludesPerInstallSecrets:
    """F-08 (critical): backend/.dockerignore did not exclude app/data/ (holds
    server_id.json with the install's sync_secret and identity) or data/ (demo DB,
    plaintext backups). Those would be baked into every image built from a dev box."""

    def _ignored(self):
        from pathlib import Path
        p = Path(__file__).resolve().parents[1] / ".dockerignore"
        return {line.strip() for line in p.read_text().splitlines() if line.strip() and not line.startswith("#")}

    @pytest.mark.parametrize("pattern", ["app/data/", "data/", "*.db", "tests/", ".env.*"])
    def test_pattern_excluded(self, pattern):
        assert pattern in self._ignored()

    def test_dockerfile_prepares_writable_runtime_dirs(self):
        from pathlib import Path
        text = (Path(__file__).resolve().parents[1] / "Dockerfile").read_text()
        assert "/app/app/data" in text and "chown" in text


@pytest.mark.parametrize("ctx", ["license-server", "control-center/backend", "control-center/frontend"])
def test_other_build_contexts_exclude_env_and_keys(ctx):
    """F-08 (preventive): every Docker build context must exclude env files and key material."""
    from pathlib import Path
    root = Path(__file__).resolve().parents[2]
    text = (root / ctx / ".dockerignore").read_text()
    for pattern in (".env", "*.pem", "*.key"):
        assert pattern in text, f"{ctx}/.dockerignore missing {pattern}"


class TestChapaWebhookNotBlockedByCsrf:
    """A-02 (critical): the real Chapa callback path was not CSRF-exempt, so every
    server-to-server callback got 403 before its HMAC check. The handler verifies the
    signature itself, so exempting the path is safe."""

    def test_real_callback_path_is_exempt(self):
        from app.core.constants import CSRF_EXEMPT_PATHS
        assert "/api/v1/parent-payments/chapa/webhook" in CSRF_EXEMPT_PATHS

    def test_post_without_cookie_reaches_handler_and_fails_on_signature(self, monkeypatch, tmp_path):
        from fastapi.testclient import TestClient
        from sqlalchemy import create_engine
        from sqlalchemy.orm import sessionmaker
        from app.database import Base, get_db
        from app.main import app
        from app.config import settings as cfg
        monkeypatch.setattr(cfg, "feature_chapa", True)
        # The handler reads the payment session before it checks the signature, so it needs
        # the schema. Use a private, file-backed DB (TestClient runs in another thread).
        engine = create_engine(f"sqlite:///{tmp_path / 'csrf_chapa.db'}",
                               connect_args={"check_same_thread": False})
        Base.metadata.create_all(engine)
        session = sessionmaker(bind=engine)()
        app.dependency_overrides[get_db] = lambda: session
        try:
            client = TestClient(app, raise_server_exceptions=False)
            r = client.post("/api/v1/parent-payments/chapa/webhook",
                            json={"tx_ref": "ZPS-x", "status": "success"},
                            headers={"X-Chapa-Signature": "deadbeef"})
        finally:
            app.dependency_overrides.pop(get_db, None)
            session.close()
            engine.dispose()
        # Must reach the handler (signature check -> 400), not the CSRF layer (403 AUTH_013).
        assert r.status_code != 403, r.text
        assert r.status_code == 400, r.text


class TestPlatformInvoiceWebhookNotBlockedByCsrf:
    """A-21 (high): /api/v1/platform/invoice/webhook was blocked by CSRF (403 AUTH_013)
    before its HMAC check, the same as A-02. The handler verifies the signature itself."""

    def test_platform_callback_path_is_exempt(self):
        from app.core.constants import CSRF_EXEMPT_PATHS
        assert "/api/v1/platform/invoice/webhook" in CSRF_EXEMPT_PATHS

    def test_post_without_cookie_reaches_handler_and_fails_on_signature(self, monkeypatch):
        from fastapi.testclient import TestClient
        from app.main import app
        from app.config import settings as cfg
        monkeypatch.setattr(cfg, "feature_chapa", True)
        client = TestClient(app, raise_server_exceptions=False)
        r = client.post("/api/v1/platform/invoice/webhook",
                        json={"tx_ref": "PINV-x", "status": "success"},
                        headers={"X-Chapa-Signature": "deadbeef"})
        assert r.status_code != 403, r.text
        assert r.status_code == 400
