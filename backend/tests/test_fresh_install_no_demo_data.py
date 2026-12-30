"""Round 3 B0: a fresh install must contain NO demo data.

The customer image may create only required system rows on first start. Today
that is the currency list (`seed_currencies` in app/main.py startup). No
school, user, student, parent or licence row may exist before the installer /
setup wizard runs.

The demo rows seen on the Round 2 school server did not come from the product:
they were written by the Round 2 test scripts in `tmp/` (now untracked) through
the API, and the old database volume was reused. These tests keep it that way.
"""
from pathlib import Path

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import Base
from app.models.currency import Currency
from app.models.parent import Parent
from app.models.school import School
from app.models.student import Student
from app.models.user import User
from app.services.currency_service import DEFAULT_CURRENCIES, seed_currencies

ROOT = Path(__file__).resolve().parents[2]  # repo root


def _fresh_session():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(engine)
    return engine, sessionmaker(bind=engine)()


def test_first_start_creates_only_system_rows():
    engine, db = _fresh_session()
    try:
        seed_currencies(db)
        seed_currencies(db)  # idempotent: a second start adds nothing

        assert db.query(Currency).count() == len(DEFAULT_CURRENCIES)
        for model in (School, User, Student, Parent):
            assert db.query(model).count() == 0, f"{model.__name__} rows on a fresh DB"
        assert db.query(Currency).filter(Currency.code == "ETB").one().is_base is True
    finally:
        db.close()
        engine.dispose()


def test_startup_seeds_currencies_only():
    main_py = (ROOT / "backend" / "app" / "main.py").read_text(encoding="utf-8")
    startup = main_py.split('@app.on_event("startup")', 1)[1]
    # Only the currency seeder is called from startup; no demo/seed helper.
    startup_before_licence = startup.split("validate_lic_file", 1)[0]
    assert "seed_currencies" in startup_before_licence
    lowered = startup_before_licence.lower()
    for forbidden in ("seed_local_demo", "seed_demo", "seed_e2e", "seed_initial", "demo"):
        assert forbidden not in lowered, f"startup references {forbidden}"


def test_customer_image_context_excludes_seed_scripts_and_keys():
    dockerignore = (ROOT / "backend" / ".dockerignore").read_text(encoding="utf-8")
    lines = {line.strip() for line in dockerignore.splitlines() if line.strip() and not line.strip().startswith("#")}
    for needed in ("tests/", "keys/", "*.pem", ".env"):
        assert needed in lines, f"backend/.dockerignore must exclude {needed}"
    # scripts/ is excluded either as a whole directory or as scripts/* with the
    # break-glass CLI re-included; the seeders must never reach the image.
    assert "scripts/" in lines or "scripts/*" in lines, "backend/.dockerignore must exclude scripts"
    if "scripts/*" in lines:
        assert "!scripts/reset_admin_password.py" in lines
    else:
        assert "!scripts/reset_admin_password.py" not in lines
    # The demo seeder lives under backend/scripts and is therefore not copied.
    assert (ROOT / "backend" / "scripts" / "seed_local_demo.py").is_file()
    # The entrypoint runs migrations only; it never seeds.
    entry = (ROOT / "backend" / "docker-entrypoint.sh").read_text(encoding="utf-8").lower()
    assert "seed" not in entry
    assert "alembic upgrade head" in entry


def test_customer_package_scripts_never_seed_demo_data():
    files = [
        ROOT / "school-erp" / "install.sh",
        ROOT / "school-erp" / "docker-compose.yml",
        ROOT / "deploy" / "install.sh",
        ROOT / "release" / "package-release.sh",
        ROOT / "release" / "install.sh",
    ]
    for path in files:
        text = path.read_text(encoding="utf-8", errors="replace").lower()
        for forbidden in ("seed_local_demo", "seed_initial", "seed-e2e", "seed_ci_e2e", "seed_demo"):
            assert forbidden not in text, f"{path.name} references {forbidden}"


def test_no_migration_inserts_demo_users_students_or_schools():
    versions = ROOT / "backend" / "alembic" / "versions"
    for path in versions.glob("*.py"):
        text = path.read_text(encoding="utf-8", errors="replace").lower()
        for table in ("users", "students", "schools", "parents"):
            assert f"insert into {table}" not in text, f"{path.name} inserts into {table}"
        assert "bulk_insert" not in text, f"{path.name} uses bulk_insert"
