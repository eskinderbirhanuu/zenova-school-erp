"""Debt-regression guards (audit phase 6).

These tests lock in the architectural decisions from the debt round:

1. **Unified authorization** — endpoints gate with `require_permission(...)`/`require_server_role(...)`
   dependencies, not inline `if not has_permission(...)` blocks, and the dead parallel
   helpers (`require_role`, `has_any_role`, `has_all_roles`) stay removed.
2. **No HTTPException in the services layer** — services raise domain exceptions
   (AppException subclasses, ValueError, RuntimeError); endpoints translate to HTTP.
3. **Alembic-only schema management** — no `create_all` in runtime code (except the
   backup verifier's throwaway in-memory DB) and the Alembic revision chain is intact
   (single base, single head, no dangling references).
"""
import ast
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[1]
ENDPOINTS_DIR = BACKEND_ROOT / "app" / "api" / "v1" / "endpoints"
SERVICES_DIR = BACKEND_ROOT / "app" / "services"
ALEMBIC_VERSIONS = BACKEND_ROOT / "alembic" / "versions"


class TestUnifiedAuth:
    def test_no_inline_permission_gates_in_endpoints(self):
        offenders = []
        for path in sorted(ENDPOINTS_DIR.glob("*.py")):
            src = path.read_text(encoding="utf-8")
            if "if not has_permission(" in src or "if not (current_user.is_superuser or has_permission(" in src:
                offenders.append(path.name)
        assert not offenders, f"inline permission gates found (use require_permission dependency): {offenders}"

    def test_dead_role_helpers_stay_removed(self):
        from app.core import permissions
        for dead in ("require_role", "has_any_role", "has_all_roles"):
            assert not hasattr(permissions, dead), (
                f"app.core.permissions.{dead} was resurrected — use require_permission()/has_permission()"
            )


class TestServicesLayerPurity:
    def test_no_fastapi_http_imports_in_services(self):
        offenders = []
        for path in sorted(SERVICES_DIR.glob("*.py")):
            if "from fastapi" in path.read_text(encoding="utf-8"):
                offenders.append(path.name)
        assert not offenders, f"services import fastapi (keep HTTP concerns in endpoints): {offenders}"


class TestAlembicChain:
    @staticmethod
    def _parse_revisions():
        revisions = {}
        for path in sorted(ALEMBIC_VERSIONS.glob("*.py")):
            tree = ast.parse(path.read_text(encoding="utf-8"))
            rev = down = None
            for node in ast.walk(tree):
                targets = []
                if isinstance(node, ast.Assign):
                    targets = node.targets
                elif isinstance(node, ast.AnnAssign) and node.value is not None:
                    targets = [node.target]
                for t in targets:
                    if isinstance(t, ast.Name):
                        try:
                            value = ast.literal_eval(node.value)
                        except Exception:
                            continue
                        if t.id == "revision":
                            rev = value
                        elif t.id == "down_revision":
                            down = value
            assert rev, f"{path.name}: no revision identifier"
            revisions[rev] = (down, path.name)
        return revisions

    def test_single_base_and_single_head(self):
        revisions = self._parse_revisions()
        referenced = set()
        for down, _name in revisions.values():
            if down is None:
                continue
            referenced.update(down if isinstance(down, (tuple, list)) else [down])
        heads = set(revisions) - referenced
        bases = [rev for rev, (down, _n) in revisions.items() if down is None]
        assert len(bases) == 1, f"Alembic must have exactly one base, found {bases}"
        assert len(heads) == 1, f"Alembic must have exactly one head, found {heads}"
        dangling = referenced - set(revisions)
        assert not dangling, f"down_revisions pointing to missing files: {dangling}"

    def test_runtime_does_not_create_schema(self):
        offenders = []
        for path in sorted((BACKEND_ROOT / "app").rglob("*.py")):
            src = path.read_text(encoding="utf-8")
            if "create_all" in src and path.name != "backup_service.py":
                offenders.append(str(path.relative_to(BACKEND_ROOT)))
        assert not offenders, (
            f"create_all outside the backup verifier (schema belongs to Alembic only): {offenders}"
        )
