#!/usr/bin/env python
"""Audit frontend -> backend API wiring.

Extracts every API path the frontend calls (static + template-literal) and
diffs it against the backend's actual route table, so dead/mistyped endpoints
surface before a user clicks them.

Usage:
    .venv312/Scripts/python.exe scripts/audit-fe-api-wiring.py
    ... --json     machine-readable output
    ... --fe-dir frontend/src --api-prefix /api/v1
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

# --- frontend extraction ---------------------------------------------------

CALL_RE = re.compile(
    r"\bapi\.(get|post|put|patch|delete)\s*(?:<[^>]*>)?\s*\(\s*([`\"'])(.*?)\2",
    re.S,
)
# also raw fetch/axios helpers: http.get("/x"), apiClient.post("/x")
OTHER_CALL_RE = re.compile(
    r"\b(?:apiClient|axios|client|httpFetch|apiFetch)\s*\.\s*(get|post|put|patch|delete)\s*"
    r"(?:<[^>]*>)?\s*\(\s*([`\"'])(.*?)\2",
    re.S,
)
# template-literal variables we cannot resolve — reported separately
DYNAMIC_RE = re.compile(r"\$\{[^}]*\}")


def normalize(path: str, prefix: str) -> str:
    """Normalize a frontend path for comparison with FastAPI route paths."""
    p = path.strip()
    # drop query strings and fragments
    p = p.split("?")[0].split("#")[0]
    # frontend template vars -> route params
    p = DYNAMIC_RE.sub("{p}", p)
    if p.startswith("http://") or p.startswith("https://"):
        p = re.sub(r"^https?://[^/]+", "", p)
    if not p.startswith("/"):
        p = "/" + p
    # strip the API prefix if the caller already included it
    for cand in (prefix, "/api/v1"):
        if p.startswith(cand + "/"):
            p = p[len(cand):]
    # trailing slash is optional in both directions
    if len(p) > 1:
        p = p.rstrip("/")
    return p or "/"


def fe_paths(fe_dir: Path) -> dict[str, set[str]]:
    found: dict[str, set[str]] = {}
    for f in fe_dir.rglob("*"):
        if f.suffix not in {".ts", ".tsx", ".js", ".jsx"}:
            continue
        if "test" in f.parts or "node_modules" in f.parts:
            continue
        text = f.read_text(encoding="utf-8", errors="ignore")
        for m in list(CALL_RE.finditer(text)) + list(OTHER_CALL_RE.finditer(text)):
            path = m.group(3)
            if not path or "{" in path and "${" not in path:
                pass
            rel = str(f.relative_to(fe_dir.parent.parent))
            found.setdefault(path, set()).add(rel)
    return found


# --- backend extraction ----------------------------------------------------

def be_paths(api_prefix: str) -> list[str]:
    sys.path.insert(0, str(ROOT / "backend"))
    os.environ.setdefault("APP_ENV", "test")
    from app.main import app  # noqa: WPS433

    schema = app.openapi()
    out = []
    for raw, methods in schema.get("paths", {}).items():
        methods = [m.upper() for m in methods if m.lower() in {"get", "post", "put", "patch", "delete"}]
        for m in methods:
            out.append(f"{m} {raw}")
    return out


def audit(fe_dir: Path | None = None, api_prefix: str = "/api/v1") -> dict:
    """Run the audit and return its result. Used by main() and by the test suite."""
    fe_dir = fe_dir or (ROOT / "frontend" / "src")
    called = fe_paths(fe_dir)
    routes = be_paths(api_prefix)

    # Split backend routes into (method, path) with and without the API prefix,
    # because frontend call sites are written relative to the axios baseURL
    # (which already contains /api/v1). Stored as segment lists so a concrete
    # call can be matched against a parameterised route like /reports/{module}.
    be_segments: list[tuple[str, list[str]]] = []
    for r in routes:
        method, path = r.split(" ", 1)
        forms = {path}
        if path.startswith(api_prefix + "/"):
            forms.add(path[len(api_prefix):])
        for form in forms:
            be_segments.append((method, _segments(form)))

    unresolved: list[tuple[str, set[str]]] = []
    mismatch: list[dict] = []
    ok = 0
    for raw, files in sorted(called.items()):
        norm = normalize(raw, api_prefix)
        if DYNAMIC_RE.search(raw) and "http" not in raw and not raw.startswith("/"):
            unresolved.append((raw, files))
            continue
        if _matches_any(_segments(norm), be_segments):
            ok += 1
        else:
            mismatch.append({"called": raw, "normalized": norm, "files": sorted(files)})

    prefix_calls = {k: v for k, v in called.items() if k.startswith("http")}

    return {
        "frontend_call_sites": len(called),
        "backend_routes": len(routes),
        "matched": ok,
        "mismatched": mismatch,
        "unresolved_dynamic": [{"call": c, "files": sorted(f)} for c, f in unresolved],
        "absolute_url_calls": [{"call": c, "files": sorted(f)} for c, f in sorted(prefix_calls.items())],
    }


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--fe-dir", default="frontend/src")
    ap.add_argument("--api-prefix", default="/api/v1")
    ap.add_argument("--json", action="store_true")
    args = ap.parse_args()

    result = audit(ROOT / args.fe_dir, args.api_prefix)
    mismatch = result["mismatched"]
    unresolved = result["unresolved_dynamic"]

    if args.json:
        print(json.dumps(result, indent=2))
        return 0 if not mismatch else 1

    print(f"frontend call sites : {result['frontend_call_sites']}")
    print(f"backend routes      : {result['backend_routes']}")
    print(f"matched paths       : {result['matched']}")
    print(f"MISMATCHED          : {len(mismatch)}")
    if mismatch:
        print("\n--- calls with no matching backend route ---")
        for m in mismatch:
            print(f"  {m['called']}   (normalized: {m['normalized']})")
            for f in m["files"]:
                print(f"      {f}")
    if unresolved:
        print(f"\n--- unresolved dynamic ({len(unresolved)}) — needs manual check ---")
        for u in unresolved:
            print(f"  {u['call']}  -> {u['files'][0]}")
    if result["absolute_url_calls"]:
        print(f"\n--- absolute-URL calls ({len(result['absolute_url_calls'])}) ---")
        for entry in result["absolute_url_calls"]:
            print(f"  {entry['call']}  -> {entry['files'][0]}")
    return 0 if not mismatch else 1


def _segments(path: str) -> list[str]:
    return [s for s in path.split("/") if s]


def _is_param(segment: str) -> bool:
    return (segment.startswith("{") and segment.endswith("}")) or segment.startswith(":")


def _matches_any(concrete: list[str], routes: list[tuple[str, list[str]]]) -> bool:
    """True when any backend route pattern accepts this concrete path."""
    for _method, pattern in routes:
        if len(pattern) != len(concrete):
            continue
        if all(_is_param(p) or p == c for p, c in zip(pattern, concrete)):
            return True
    return False


if __name__ == "__main__":
    raise SystemExit(main())
