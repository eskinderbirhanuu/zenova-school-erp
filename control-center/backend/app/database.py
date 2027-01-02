from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from app.config import settings

engine = create_engine(settings.database_url, pool_pre_ping=True)

if engine.dialect.name == "postgresql":
    # The licence columns are `timestamp without time zone` but the code writes
    # aware UTC datetimes (e.g. `2027-12-31T00:00:00Z`). PostgreSQL converts an
    # aware value to the session's local zone on the way into a naive column, so
    # on a UTC+3 host a licence that should expire at 00:00 UTC was stored (and
    # read back as UTC) at 03:00 — expiring three hours early/late. Pin every
    # connection to UTC so naive == UTC.
    @event.listens_for(engine, "connect")
    def _pin_session_utc(dbapi_connection, connection_record):
        with dbapi_connection.cursor() as cur:
            cur.execute("SET TIME ZONE 'UTC'")

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

class Base(DeclarativeBase):
    pass

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

def init_db():
    # Import the models package so every table is registered on Base.metadata
    # before create_all runs (new v1.3.0 tables included).
    import app.models  # noqa: F401

    Base.metadata.create_all(bind=engine)
    _ensure_customer_columns()
    _ensure_license_columns()
    _ensure_staff_columns()
    _ensure_v13_columns()


def _ensure_v13_columns():
    """v1.3.0 additive columns on existing tables (idempotent, portable).

    The Control Center database has no Alembic chain: schema changes follow the
    same pattern as `_ensure_customer_columns` (create_all for new tables, an
    idempotent ALTER ADD COLUMN for new fields). SQLite (tests/dev) and
    PostgreSQL (production) both accept `ADD COLUMN name TYPE DEFAULT value`.
    """
    import logging
    from sqlalchemy import inspect, text

    logger = logging.getLogger("zenova.cc.db")
    inspector = inspect(engine)
    tables = set(inspector.get_table_names())
    additions: dict[str, dict[str, str]] = {
        "customers": {"is_test": "BOOLEAN DEFAULT FALSE"},
        "sales_leads": {
            "source": "VARCHAR(60) DEFAULT ''",
            "owner": "VARCHAR(120) DEFAULT ''",
            "value": "NUMERIC(14, 2) DEFAULT 0",
            "next_follow_up": "DATE NULL",
            "students_count": "INTEGER DEFAULT 0",
            "region": "VARCHAR(80) DEFAULT ''",
            "lost_reason": "VARCHAR(255) DEFAULT ''",
            "last_contact_at": "TIMESTAMP NULL",
        },
        "support_tickets": {
            "category": "VARCHAR(40) DEFAULT 'general'",
            "channel": "VARCHAR(30) DEFAULT 'portal'",
            "sla_due": "TIMESTAMP NULL",
            "first_response_at": "TIMESTAMP NULL",
            "resolved_at": "TIMESTAMP NULL",
        },
        "print_jobs": {
            "item_type": "VARCHAR(40) DEFAULT 'id_card'",
            "design_proof": "VARCHAR(500) DEFAULT ''",
            "assigned_to": "VARCHAR(120) DEFAULT ''",
            "due_at": "DATE NULL",
        },
        "operations_incidents": {
            "owner": "VARCHAR(120) DEFAULT ''",
            "postmortem_url": "VARCHAR(500) DEFAULT ''",
        },
        "updates": {
            "rollout_percent": "INTEGER DEFAULT 100",
            "channel": "VARCHAR(20) DEFAULT 'stable'",
            "released_at": "TIMESTAMP NULL",
        },
    }
    with engine.begin() as conn:
        for table, columns in additions.items():
            if table not in tables:
                continue
            existing = {col["name"] for col in inspector.get_columns(table)}
            for col, ddl in columns.items():
                if col not in existing:
                    conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {col} {ddl}"))
                    logger.info("Added missing column %s.%s", table, col)
    _ensure_print_job_columns()


def _ensure_staff_columns():
    """`staff_users` team + employee profile columns — additive, idempotent.

    Written the portable way (inspect, then ALTER ADD COLUMN without the
    Postgres-only IF NOT EXISTS) so the same code runs on SQLite dev/test
    databases and on PostgreSQL in production.
    """
    import logging
    from sqlalchemy import inspect, text

    logger = logging.getLogger("zenova.cc.db")
    inspector = inspect(engine)
    if "staff_users" not in inspector.get_table_names():
        return
    existing = {col["name"] for col in inspector.get_columns("staff_users")}
    new_columns = {
        "team": "VARCHAR(50)",
        "full_name": "VARCHAR(120) DEFAULT ''",
        "title": "VARCHAR(120) DEFAULT ''",
    }
    with engine.begin() as conn:
        for col, ddl in new_columns.items():
            if col not in existing:
                conn.execute(text(f"ALTER TABLE staff_users ADD COLUMN {col} {ddl}"))
                logger.info("Added missing column staff_users.%s", col)


def _ensure_print_job_columns():
    """`print_jobs.assigned_to` — additive, idempotent (create_all does not migrate).

    Written the portable way (inspect, then ALTER ADD COLUMN without the
    server-default clause), the same as `_ensure_staff_columns`.
    """
    from sqlalchemy import inspect, text

    insp = inspect(engine)
    if not insp.has_table("print_jobs"):
        return
    columns = {c["name"] for c in insp.get_columns("print_jobs")}
    if "assigned_to" not in columns:
        with engine.begin() as conn:
            conn.execute(text("ALTER TABLE print_jobs ADD COLUMN assigned_to VARCHAR(255) DEFAULT ''"))


def _ensure_license_columns():
    """Idempotently add newer columns to an existing licenses table."""
    import logging
    from sqlalchemy import inspect, text

    logger = logging.getLogger("zenova.cc.db")
    inspector = inspect(engine)
    if "licenses" not in inspector.get_table_names():
        return
    existing = {col["name"] for col in inspector.get_columns("licenses")}
    new_columns = {
        "features": "TEXT NULL",
        "license_key_encrypted": "TEXT NULL",
    }
    with engine.begin() as conn:
        for col, ddl in new_columns.items():
            if col not in existing:
                conn.execute(text(f"ALTER TABLE licenses ADD COLUMN {col} {ddl}"))
                logger.info("Added missing column licenses.%s", col)
    _backfill_encrypted_license_keys()


def _backfill_encrypted_license_keys():
    """Encrypt keys issued before the encrypted copy existed.

    Rows whose plaintext cannot be encrypted (empty key) are skipped; a key
    that is already encrypted is left alone so a restart is idempotent.
    """
    import logging

    from app.models.license import License
    from app.services.secret_box import encrypt_secret

    logger = logging.getLogger("zenova.cc.db")
    session = SessionLocal()
    try:
        rows = (
            session.query(License)
            .filter((License.license_key_encrypted.is_(None)) | (License.license_key_encrypted == ""))
            .all()
        )
        for row in rows:
            if row.license_key:
                row.license_key_encrypted = encrypt_secret(row.license_key)
        if rows:
            session.commit()
            logger.info("Encrypted %d stored licence key(s)", len(rows))
    except Exception:  # pragma: no cover - never block startup on the backfill
        session.rollback()
        logger.warning("Licence-key encryption backfill skipped", exc_info=True)
    finally:
        session.close()


def _ensure_customer_columns():
    """Idempotently add newer columns to an existing customers table.

    create_all() does not ALTER existing tables; this covers upgrades of
    databases created before the branding and presence fields existed.
    """
    import logging
    from sqlalchemy import inspect, text

    logger = logging.getLogger("zenova.cc.db")
    inspector = inspect(engine)
    if "customers" not in inspector.get_table_names():
        return
    existing = {col["name"] for col in inspector.get_columns("customers")}
    new_columns = {
        "logo_url": "VARCHAR(500) DEFAULT ''",
        "primary_color": "VARCHAR(20) DEFAULT '#6366F1'",
        "secondary_color": "VARCHAR(20) DEFAULT '#8B5CF6'",
        "accent_color": "VARCHAR(20) DEFAULT '#EC4899'",
        "tagline": "VARCHAR(255) DEFAULT ''",
        "features": "TEXT DEFAULT '{}'",
        "local_url": "VARCHAR(500) DEFAULT ''",
        "local_url_label": "VARCHAR(255) DEFAULT ''",
        "school_code": "VARCHAR(50) DEFAULT ''",
        "school_type": "VARCHAR(20) DEFAULT 'main'",
        "country": "VARCHAR(100) DEFAULT ''",
        "city": "VARCHAR(100) DEFAULT ''",
        "last_seen_at": "TIMESTAMP NULL",
        "agent_server_id": "VARCHAR(64) DEFAULT ''",
    }
    with engine.begin() as conn:
        for col, ddl in new_columns.items():
            if col not in existing:
                conn.execute(text(f"ALTER TABLE customers ADD COLUMN {col} {ddl}"))
                logger.info("Added missing column customers.%s", col)
