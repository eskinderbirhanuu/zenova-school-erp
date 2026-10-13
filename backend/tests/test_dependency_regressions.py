import ast
import subprocess
import sys
from pathlib import Path
from unittest.mock import MagicMock, patch

import pytest
from starlette.requests import Request

from app.api.v1 import deps
from app.core.auth_deps import get_client_ip


@pytest.mark.parametrize(
    ("peer", "forwarded", "trusted", "expected"),
    [
        ("203.0.113.10", "10.0.0.5", "127.0.0.1", "203.0.113.10"),
        ("127.0.0.1", "198.51.100.8", "127.0.0.1", "198.51.100.8"),
        ("127.0.0.1", "10.0.0.5, 198.51.100.8", "127.0.0.1", "198.51.100.8"),
        ("127.0.0.1", "198.51.100.8, 10.0.0.2", "127.0.0.1,10.0.0.2", "198.51.100.8"),
        ("127.0.0.1", "invalid", "127.0.0.1", "127.0.0.1"),
        ("127.0.0.1", "", "127.0.0.1", "127.0.0.1"),
        ("203.0.113.10", "10.0.0.5", "", "203.0.113.10"),
        (None, "10.0.0.5", "127.0.0.1", "unknown"),
        ("::1", "2001:db8::5", "::1", "2001:db8::5"),
    ],
)
def test_forwarded_ip_requires_trusted_peer(peer, forwarded, trusted, expected):
    request = Request({
        "type": "http",
        "client": (peer, 12345) if peer else None,
        "headers": [(b"x-forwarded-for", forwarded.encode())],
    })
    with patch("app.core.auth_deps.settings.trusted_proxies", trusted):
        assert get_client_ip(request) == expected


def test_legacy_dependency_imports_are_available():
    root = Path(__file__).resolve().parents[1] / "app"
    for path in root.rglob("*.py"):
        for node in ast.walk(ast.parse(path.read_text(encoding="utf-8-sig"))):
            if isinstance(node, ast.ImportFrom) and node.module == "app.api.v1.deps":
                for alias in node.names:
                    assert hasattr(deps, alias.name), f"{path.name}: missing {alias.name}"


def test_sqlite_engine_shared_between_threads(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "sqlite:///:memory:")
    monkeypatch.setenv("SECRET_KEY", "isolated-test-key-not-for-deployment-00000000")
    monkeypatch.setenv("ENVIRONMENT", "testing")
    script = """
from concurrent.futures import ThreadPoolExecutor
from sqlalchemy import text
from app.database import engine
with engine.begin() as connection:
    connection.execute(text('CREATE TABLE regression (value INTEGER)'))
    connection.execute(text('INSERT INTO regression VALUES (7)'))
def read_value():
    with engine.connect() as connection:
        return connection.execute(text('SELECT value FROM regression')).scalar_one()
with ThreadPoolExecutor(max_workers=1) as executor:
    assert executor.submit(read_value).result() == 7
engine.dispose()
"""
    result = subprocess.run(
        [sys.executable, "-c", script], capture_output=True, text=True, timeout=30,
        cwd=Path(__file__).resolve().parents[1],
    )
    assert result.returncode == 0, result.stderr


def test_teacher_timetable_queries_timetable_model():
    from app.api.v1.endpoints.academic import get_teacher_timetable
    from app.models.timetable import TimetableEntry

    db = MagicMock()
    db.query.return_value.filter.return_value.first.return_value = MagicMock(id="teacher-1")
    db.query.return_value.filter.return_value.order_by.return_value.all.return_value = []
    assert get_teacher_timetable(db, MagicMock(id="user-1", school_id="school-1")) == []
    db.query.assert_any_call(TimetableEntry)


def test_password_recovery_base_url_uses_allowed_origins(monkeypatch):
    from app.api.v1.endpoints.auth import _get_base_url

    monkeypatch.setenv("FRONTEND_URL", "https://school.example.test/")
    with patch("app.api.v1.endpoints.auth._settings.allowed_origins", "https://school.example.test"):
        assert _get_base_url() == "https://school.example.test"


def test_platform_reports_run_with_empty_data():
    from app.api.v1.endpoints.platform_commission import monthly_revenue_report, school_revenue_report

    db = MagicMock()
    db.query.return_value.filter.return_value.all.return_value = []
    assert monthly_revenue_report(db=db, current_user=MagicMock())["total_invoiced"] == 0
    assert school_revenue_report(db=db, current_user=MagicMock()) == []


def test_stale_payment_cleanup_reaches_commit():
    from app.core.scheduler import _cleanup_stale_sessions

    db = MagicMock()
    pending = MagicMock(status="pending")
    db.query.return_value.filter.return_value.all.return_value = [pending]
    with patch("app.database.SessionLocal", return_value=db):
        _cleanup_stale_sessions()
    assert pending.status == "cancelled"
    db.commit.assert_called_once()
    db.rollback.assert_not_called()
    db.close.assert_called_once()


@pytest.mark.parametrize("status_code, expected", [(200, True), (503, False)])
def test_license_ping_uses_http_client(status_code, expected):
    """Reachability is decided by the authority's own health route.

    The probe goes through the shared licence-authority client (which knows the
    contract both authority implementations serve) instead of hand-rolling the
    URL, so this patches that transport seam while keeping the same
    reachable/unreachable expectation.
    """
    from app.services.license_crypto import _can_reach_license_server
    from app.utils.circuit_breaker import CircuitBreaker

    with (
        patch("app.services.license_crypto._license_server_breaker", CircuitBreaker("test")),
        patch("app.services.license_authority_client.httpx.Client") as client_cls,
    ):
        http = client_cls.return_value.__enter__.return_value
        http.get.return_value = MagicMock(status_code=status_code)
        assert _can_reach_license_server() is expected
    http.get.assert_called_once()
    assert http.get.call_args[0][0].endswith("/api/v1/license/ping")
