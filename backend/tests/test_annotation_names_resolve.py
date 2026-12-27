"""Guard: every name used in a runtime-evaluated annotation must resolve.

The school server runs Python 3.12, which evaluates function annotations when the
module is imported (`def f(x: Dict) -> None:` raises NameError at import time).
A local Python 3.13+ defers them (PEP 649), so the whole test suite can pass
locally while the deployed container crashes on startup.

This scan reads every module under app/ and fails when an annotation mentions a
name that is neither imported nor defined in the module and is not a builtin.
"""
import ast
import builtins
import pathlib

APP_DIR = pathlib.Path(__file__).resolve().parents[1] / "app"
BUILTIN_NAMES = set(dir(builtins))


def _collect_ion_names(node: ast.AST) -> set[str]:
    return {n.id for n in ast.walk(node) if isinstance(n, ast.Name)}


def _annotation_names(tree: ast.Module) -> set[str]:
    names: set[str] = set()
    for node in ast.walk(tree):
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            args = list(node.args.args) + list(node.args.kwonlyargs)
            args += [a for a in (node.args.vararg, node.args.kwarg) if a]
            for arg in args:
                if arg.annotation is not None:
                    names |= _collect_ion_names(arg.annotation)
            if node.returns is not None:
                names |= _collect_ion_names(node.returns)
        elif isinstance(node, ast.AnnAssign) and node.annotation is not None:
            names |= _collect_ion_names(node.annotation)
    return names


def _defined_names(tree: ast.Module) -> set[str]:
    defined: set[str] = set()
    for node in ast.walk(tree):
        if isinstance(node, (ast.Import, ast.ImportFrom)):
            for alias in node.names:
                defined.add((alias.asname or alias.name).split(".")[0])
        elif isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
            defined.add(node.name)
        elif isinstance(node, ast.Name) and isinstance(node.ctx, ast.Store):
            defined.add(node.id)
    return defined


def _unresolved(path: pathlib.Path) -> list[str]:
    tree = ast.parse(path.read_text(encoding="utf-8-sig"))
    if any(
        isinstance(n, ast.ImportFrom) and n.module == "__future__"
        and any(a.name == "annotations" for a in n.names)
        for n in tree.body
    ):
        return []
    defined = _defined_names(tree) | BUILTIN_NAMES
    return sorted(_annotation_names(tree) - defined)


def test_every_annotation_name_resolves_at_import_time():
    offenders = {}
    for path in sorted(APP_DIR.rglob("*.py")):
        missing = _unresolved(path)
        if missing:
            offenders[str(path.relative_to(APP_DIR.parent))] = missing
    assert offenders == {}, (
        "These annotations name something the module never imports or defines. "
        "Python 3.12 (the server image) raises NameError on import: " + repr(offenders)
    )
