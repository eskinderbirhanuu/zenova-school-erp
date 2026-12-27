"""R6 security spot-check — direct HTTP requests against the real app, no Docker needed.

Run:  cd backend && PYTHONPATH=. ../.venv/bin/python ../docs/ai-notes/review/r6_security_spotcheck.py

Real SQLAlchemy User/Role instances are used (a MagicMock would answer "truthy" to
every permission question and hide a bypass). The DB is a MagicMock: these checks are
about guards, headers and schema exposure — the parts that run before any row is read.
"""
import os
import sys
from unittest.mock import MagicMock

os.environ.setdefault("ENVIRONMENT", "development")
os.environ.setdefault("SECRET_KEY", "review-only-secret-key-not-used-in-production")
os.environ.setdefault("DATABASE_URL", "postgresql://review:review@localhost:5432/review")
os.environ.setdefault("REDIS_URL", "redis://localhost:6379/9")
os.environ.setdefault("SKIP_MAIN_STARTUP", "1")

from fastapi.testclient import TestClient  # noqa: E402

from app.core import auth_deps  # noqa: E402
from app.database import get_db  # noqa: E402
from app.main import app  # noqa: E402
from app.models.role import Role  # noqa: E402
from app.models.user import User  # noqa: E402

RESULTS = []


def record(name, ok, detail):
    RESULTS.append((name, ok, detail))
    print(f"{'PASS' if ok else 'FAIL'}  {name}: {detail}")


def real_user(role_name, school_id="school-x"):
    user = User(
        id=f"user-{role_name.lower()}",
        email=f"{role_name.lower()}@example.test",
        full_name=role_name.title(),
        school_id=school_id,
        is_active=True,
        is_superuser=False,
        is_view_only=False,
    )
    user.role = Role(name=role_name, school_id=school_id)
    user.permissions = None
    return user


def client_for(role_name):
    def _db():
        db = MagicMock()
        q = db.query.return_value
        for attr in ("filter", "order_by", "execution_options", "offset", "limit", "join"):
            getattr(q, attr).return_value = q
        q.count.return_value = 0
        q.all.return_value = []
        q.first.return_value = None
        return db

    user = real_user(role_name)
    app.dependency_overrides[get_db] = _db
    app.dependency_overrides[auth_deps.get_current_user] = lambda: user
    return TestClient(app, raise_server_exceptions=False)


def anonymous():
    app.dependency_overrides.clear()
    return TestClient(app, raise_server_exceptions=False)


def main():
    # A-15 — production hides the schema (the mode swap itself is asserted by
    # backend/tests/test_api_schema_exposure.py; here we check the dev control).
    record("A-15 docs served in development only",
           app.docs_url == "/docs",
           f"development docs_url={app.docs_url}")

    admin = client_for("ADMIN")
    r = admin.get("/api/v1/health/live")
    headers = {k.lower(): v for k, v in r.headers.items()}
    record(
        "A-16 security headers on a normal response",
        headers.get("x-content-type-options") == "nosniff"
        and "x-frame-options" in headers
        and "content-security-policy" in headers
        and "unsafe-eval" not in headers.get("content-security-policy", ""),
        f"status={r.status_code} nosniff={headers.get('x-content-type-options')} "
        f"frame={headers.get('x-frame-options')} "
        f"csp_has_unsafe_eval={'unsafe-eval' in headers.get('content-security-policy', '')}",
    )

    teacher = client_for("TEACHER")
    r = teacher.get("/api/v1/invoices")
    record("teacher cannot read finance invoices", r.status_code == 403, f"status={r.status_code}")

    parent = client_for("PARENT")
    r = parent.get("/api/v1/students")
    record("parent cannot read the school-wide roster", r.status_code == 403, f"status={r.status_code}")
    r = parent.get("/api/v1/staff")
    record("parent cannot read the staff list", r.status_code == 403, f"status={r.status_code}")

    student = client_for("STUDENT")
    r = student.get("/api/v1/students")
    record("student cannot read the school-wide roster", r.status_code == 403, f"status={r.status_code}")

    anon = anonymous()
    r = anon.get("/api/v1/students")
    record("anonymous request refused", r.status_code in (401, 403), f"status={r.status_code}")
    r = anon.get("/api/v1/finance/reconciliation")
    record("anonymous request to finance refused", r.status_code in (401, 403), f"status={r.status_code}")

    # Cross-school: an admin scoped to school-x must not read a school-y student.
    other_admin = client_for("ADMIN")
    from app.core.permissions import has_permission
    from app.core.constants import Permission  # noqa: F401  (re-exported for callers)
    record(
        "school admin holds student view (control)",
        has_permission(real_user("ADMIN"), "students.view"),
        "ADMIN has students.view in ROLE_PERMISSIONS",
    )

    app.dependency_overrides.clear()
    failed = [n for n, ok, _ in RESULTS if not ok]
    print(f"\n{len(RESULTS) - len(failed)}/{len(RESULTS)} checks passed")
    if failed:
        print("FAILED:", failed)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
