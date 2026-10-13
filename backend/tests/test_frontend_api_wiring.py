"""Guard: every API path the frontend calls must exist on the backend.

Regression context: `/parent-payments/session/{id}` was called by two live
pages and had no backend handler, so /parent/payment/success and /failed
returned 404 for every parent. The frontend and backend are separate trees,
so nothing caught that drift. This test runs the same audit the
`scripts/audit-fe-api-wiring.py` CLI runs and fails on any unresolved call.

Known dynamic call sites (a URL assembled from a runtime base) are reported
separately by the audit and are not failures.
"""
import importlib.util
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
SCRIPT = ROOT / "scripts" / "audit-fe-api-wiring.py"
FE_SRC = ROOT / "frontend" / "src"


def _audit_module():
    spec = importlib.util.spec_from_file_location("audit_fe_api_wiring", SCRIPT)
    if spec is None or spec.loader is None:  # pragma: no cover - defensive
        pytest.skip("audit script not importable")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


@pytest.mark.skipif(not SCRIPT.exists(), reason="audit script missing")
@pytest.mark.skipif(not FE_SRC.exists(), reason="frontend sources missing")
def test_every_frontend_api_call_resolves_to_a_backend_route():
    result = _audit_module().audit(FE_SRC, "/api/v1")

    # Sanity: the extractor must actually be finding call sites, otherwise a
    # refactor that breaks the regex would silently "pass" this test.
    assert result["frontend_call_sites"] > 150, result
    assert result["backend_routes"] > 300, result

    detail = "\n".join(
        f"  {m['called']}  ({m['files'][0]})" for m in result["mismatched"]
    )
    assert result["mismatched"] == [], (
        "frontend calls endpoints the backend does not expose:\n" + detail
    )


def test_guard_detects_drift(tmp_path):
    """Self-test: the guard must report a bogus endpoint. Without this, a
    change that breaks the extractor would make the guard above pass silently."""
    (tmp_path / "svc.ts").write_text(
        'export const go = () => api.get("/definitely-not-a-real-endpoint-zzz")\n'
        'export const ok = () => api.get("/auth/me")\n',
        encoding="utf-8",
    )
    result = _audit_module().audit(tmp_path, "/api/v1")
    assert result["frontend_call_sites"] == 2, result
    assert [m["called"] for m in result["mismatched"]] == [
        "/definitely-not-a-real-endpoint-zzz"
    ]
