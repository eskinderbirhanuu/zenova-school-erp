"""init_db DDL must run on SQLite too (dev/test) and be idempotent.

The staff.team migration used PostgreSQL-only `ADD COLUMN IF NOT EXISTS`, which
crashed SQLite with "near EXISTS: syntax error" and would have stopped a local
Control Center from starting at all.
"""
from sqlalchemy import create_engine, inspect, text


def test_ensure_staff_columns_is_portable_and_idempotent():
    from app import database as db_module

    engine = create_engine("sqlite:///:memory:")
    with engine.begin() as conn:
        conn.execute(text("CREATE TABLE staff_users (id INTEGER PRIMARY KEY, email TEXT)"))

    original = db_module.engine
    db_module.engine = engine
    try:
        db_module._ensure_staff_columns()
        db_module._ensure_staff_columns()  # idempotent: no second ALTER
    finally:
        db_module.engine = original

    columns = {c["name"] for c in inspect(engine).get_columns("staff_users")}
    assert "team" in columns


def test_ensure_staff_columns_skips_a_missing_table():
    from app import database as db_module

    engine = create_engine("sqlite:///:memory:")
    original = db_module.engine
    db_module.engine = engine
    try:
        db_module._ensure_staff_columns()  # no table yet -> must be a no-op
    finally:
        db_module.engine = original
