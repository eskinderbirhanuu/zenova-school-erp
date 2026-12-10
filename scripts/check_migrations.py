import argparse
import ast
import sys
from pathlib import Path
from tokenize import open as open_python

from alembic.script.revision import Revision, RevisionError, RevisionMap

DEFAULT_VERSIONS = Path(__file__).resolve().parents[1] / "backend" / "alembic" / "versions"
FIELDS = {"revision", "down_revision", "depends_on", "branch_labels"}


def read_metadata(path: Path) -> dict[str, object]:
    with open_python(path) as source:
        tree = ast.parse(source.read(), filename=str(path))
    metadata: dict[str, object] = {}
    value: ast.expr | None
    for node in tree.body:
        if isinstance(node, ast.Assign):
            targets = node.targets
            value = node.value
        elif isinstance(node, ast.AnnAssign):
            targets = [node.target]
            value = node.value
        else:
            continue
        for target in targets:
            if not isinstance(target, ast.Name) or target.id not in FIELDS:
                continue
            if target.id in metadata:
                raise ValueError(f"{path.name}: repeated {target.id} assignment")
            if value is None:
                raise ValueError(f"{path.name}: {target.id} has no value")
            try:
                metadata[target.id] = ast.literal_eval(value)
            except (ValueError, TypeError) as exc:
                raise ValueError(f"{path.name}: {target.id} must be a literal") from exc
    for required in ("revision", "down_revision"):
        if required not in metadata:
            raise ValueError(f"{path.name}: missing {required}")
    return metadata


def references(value: object, field: str) -> tuple[str, ...]:
    if value is None:
        return ()
    if isinstance(value, str) and value:
        return (value,)
    if isinstance(value, (tuple, list)) and all(isinstance(item, str) and item for item in value):
        if len(set(value)) != len(value):
            raise ValueError(f"{field}: duplicate references")
        return tuple(value)
    raise ValueError(f"{field}: expected None, a nonempty string, or a sequence of nonempty strings")


def check_migrations(versions_dir: Path) -> tuple[tuple[str, ...], tuple[str, ...], int]:
    if not versions_dir.is_dir():
        raise ValueError(f"Migration directory does not exist: {versions_dir}")
    revisions: dict[str, Revision] = {}
    files: dict[str, str] = {}
    for path in sorted(versions_dir.glob("*.py")):
        if path.name.startswith("__"):
            continue
        metadata = read_metadata(path)
        revision = metadata["revision"]
        if not isinstance(revision, str) or not revision:
            raise ValueError(f"{path.name}: revision must be a nonempty string")
        if revision in {"base", "head", "heads"}:
            raise ValueError(f"{path.name}: reserved revision identifier {revision}")
        if revision in revisions:
            raise ValueError(f"Duplicate revision {revision}: {files[revision]}, {path.name}")
        parents = references(metadata["down_revision"], f"{path.name}: down_revision")
        dependencies = references(metadata.get("depends_on"), f"{path.name}: depends_on")
        labels = references(metadata.get("branch_labels"), f"{path.name}: branch_labels")
        revisions[revision] = Revision(revision, parents or None, dependencies or None, labels or None)
        files[revision] = path.name
    if not revisions:
        raise ValueError(f"No migrations found in {versions_dir}")
    labels_to_revisions = {
        label: revision.revision for revision in revisions.values() for label in revision.branch_labels
    }
    for revision in revisions.values():
        for parent in references(revision.down_revision, "down_revision"):
            if parent not in revisions:
                raise ValueError(f"{files[revision.revision]}: missing parent {parent}")
        for dependency in references(revision.dependencies, "depends_on"):
            if dependency not in revisions and dependency not in labels_to_revisions:
                raise ValueError(f"{files[revision.revision]}: missing dependency {dependency}")
    graph = RevisionMap(lambda: iter(revisions.values()))
    tuple(graph.iterate_revisions("heads", "base"))
    return graph.bases, graph.heads, len(revisions)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("versions_dir", nargs="?", type=Path, default=DEFAULT_VERSIONS)
    args = parser.parse_args(argv)
    try:
        bases, heads, count = check_migrations(args.versions_dir)
    except (OSError, SyntaxError, ValueError, KeyError, RevisionError) as exc:
        print(f"BROKEN: {exc}", file=sys.stderr)
        return 1
    print(f"OK: {count} migrations\nBASES: {', '.join(bases)}\nHEADS: {', '.join(heads)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
