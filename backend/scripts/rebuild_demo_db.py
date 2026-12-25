"""Rebuild a demo SQLite database from the CURRENT models, reproducibly.

Why: the demo DB accumulated schema via create_all across sessions, while
production (docker-entrypoint.sh) is Alembic-only. Full Alembic-from-scratch
does not run on SQLite (ALTER COLUMN / constraint ops are unsupported there),
so this script takes the schema from the models instead and stamps the result
at the current Alembic head. New migrations still apply normally on top.

Steps:
  1. Back up the existing file (timestamped copy next to it).
  2. Delete the target + SQLite sidecars.
  3. create_all from app models (canonical schema).
  4. `alembic stamp head`.
  5. Seed: demo school (ZV-DEMO-01) + demo data + SUPER001 + CC staff.

Production / PostgreSQL deployments are NOT touched by this script.

Known gap: accounts ADMIN001, CAF001, DIR001 and STU001 existed only as
hand-made rows in the old demo.db (no repo seed creates them), so a rebuild
does not recreate them. Re-add them via the UI or a seed if needed.

Usage (from repo root):
  cd backend && SECRET_KEY=... /path/to/python scripts/rebuild_demo_db.py
  cd backend && SECRET_KEY=... python scripts/rebuild_demo_db.py --target /tmp/x.db --no-backup
"""
import argparse
import os
import shutil
import subprocess
import sys
from datetime import datetime
from pathlib import Path

BACKEND = Path(__file__).resolve().parent.parent
DEFAULT_DB = BACKEND / "data" / "demo.db"
DEMO_SCHOOL_NAME = "ZENOVA Demo Academy"
DEMO_SCHOOL_CODE = "ZV-DEMO-01"


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--target", default=str(DEFAULT_DB), help="SQLite file to rebuild")
    parser.add_argument("--no-seed", action="store_true", help="Schema + stamp only")
    parser.add_argument("--no-backup", action="store_true", help="Do not keep a timestamped backup")
    args = parser.parse_args()

    target = Path(args.target).resolve()
    target.parent.mkdir(parents=True, exist_ok=True)

    if target.exists() and not args.no_backup:
        stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
        backup = target.with_name(f"{target.stem}-backup-{stamp}{target.suffix}")
        shutil.copy2(target, backup)
        print(f"backup: {backup}")

    for p in (target, target.with_name(target.name + "-wal"), target.with_name(target.name + "-shm")):
        if p.exists():
            p.unlink()

    # Point every app module at the target BEFORE importing app.* — the seed
    # helpers use app.database.SessionLocal, which reads DATABASE_URL.
    os.environ["DATABASE_URL"] = f"sqlite:///{target}"
    os.environ.setdefault("LICENSE_SERVER_URL", "http://127.0.0.1:8100")
    sys.path.insert(0, str(BACKEND))
    os.chdir(BACKEND)

    from app.database import Base, SessionLocal, engine  # noqa: E402
    import app.models  # noqa: F401,E402 — register every model on Base.metadata
    from app.models.school import School  # noqa: E402

    Base.metadata.create_all(engine)
    print(f"schema created from models: {target.name}")

    env = {**os.environ}
    result = subprocess.run(
        [sys.executable, "-m", "alembic", "stamp", "head"],
        cwd=str(BACKEND), capture_output=True, text=True, env=env,
    )
    if result.returncode != 0:
        print(result.stderr[-800:])
        raise SystemExit("alembic stamp head failed")
    print("stamped at alembic head")

    if args.no_seed:
        print("done (schema only).")
        return

    db = SessionLocal()
    try:
        school = School(name=DEMO_SCHOOL_NAME, code=DEMO_SCHOOL_CODE, is_setup_complete=True)
        db.add(school)
        db.commit()
    finally:
        db.close()
    print(f"demo school created: {DEMO_SCHOOL_NAME} ({DEMO_SCHOOL_CODE})")

    from scripts.seed_demo import seed as seed_demo  # noqa: E402
    from scripts.seed_super_admin import seed as seed_super, seed_staff_accounts  # noqa: E402
    seed_super()
    seed_staff_accounts()
    seed_demo()
    print("seeded: demo data + SUPER001 + CC staff (CCOFF001/CSUP001/CADMIN001)")
    print("done.")


if __name__ == "__main__":
    main()
