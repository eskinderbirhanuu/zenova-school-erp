"""Static multi-school tenancy audit.

Finds ORM queries against school-scoped models (models that declare a
school_id column) where the query chain never filters on school_id.

Heuristic, not a proof: a flagged hit needs human review because scoping can
also happen via joins, ctx.school_id variables named differently, or service
wrappers that receive school_id.
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent / "backend" / "app"

# 1. Discover school-scoped models
models_dir = ROOT / "models"
scoped = {}
for mf in models_dir.glob("*.py"):
    text = mf.read_text(encoding="utf-8", errors="ignore")
    for m in re.finditer(r"class (\w+)\(Base\):", text):
        cls = m.group(1)
        # crude class-body slice
        body = text[m.start(): text.find("\nclass ", m.start() + 1)]
        if "school_id" in body:
            scoped[cls] = mf.name
scoped.pop("School", None)  # the tenant root itself

QUERY_RE = re.compile(r"\b(?:db|session)\.query\(\s*(\w+)\b")

def audit_file(path: Path):
    hits = []
    src = path.read_text(encoding="utf-8", errors="ignore")
    lines = src.splitlines()
    for m in QUERY_RE.finditer(src):
        model = m.group(1)
        if model not in scoped:
            continue
        # collect the chain: from this line to the next line that ends the
        # expression (blank line, comment, or a line at lower indent than start)
        start_line = src[: m.start()].count("\n")
        chain = []
        depth = 0
        i = start_line
        while i < len(lines) and i < start_line + 15:
            line = lines[i]
            chain.append(line)
            stripped = line.strip()
            if stripped and not stripped.startswith("#") and not stripped.endswith("\\"):
                if not stripped.endswith(("(", ",")) and "(" not in stripped.split("#")[0]:
                    pass
            # stop when we hit a line that is clearly a new statement
            if i > start_line and re.match(r"^\s*(return|if |for |raise |@|def |q\s*=|rows\s*=|items\s*=)", line):
                break
            i += 1
        chunk = "\n".join(chain)
        if "school_id" not in chunk:
            line_no = start_line + 1
            hits.append((line_no, model, lines[start_line].strip()[:110]))
    return hits

def main():
    targets = []
    for sub in ("api/v1/endpoints", "services", "api/v1/endpoints"):
        d = ROOT / sub
        targets.extend(sorted(d.glob("*.py")))
    total = 0
    for path in targets:
        hits = audit_file(path)
        if hits:
            rel = path.relative_to(ROOT.parent.parent)
            for line_no, model, snippet in hits:
                total += 1
                print(f"{rel}:{line_no}: {model} — {snippet}")
    print(f"\nTOTAL flagged: {total} across {len(targets)} files")
    print(f"School-scoped models checked: {len(scoped)}")

if __name__ == "__main__":
    sys.exit(main())
