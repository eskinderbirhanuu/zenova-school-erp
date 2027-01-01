"""Local Temporal development server with the Web UI for ZENOVA.

Development only: workflow history is kept in memory and is lost when the
process stops. Do not run in production.

    python temporal/server.py

Then open http://localhost:8233. Press Ctrl+C to stop the server.
"""
from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parent.parent
VENV_DIR = PROJECT_ROOT / ".venv"
VENV_PYTHON = VENV_DIR / ("Scripts/python.exe" if os.name == "nt" else "bin/python")

try:
    import temporalio  # noqa: F401
except ImportError:
    if (
        os.path.normcase(os.path.abspath(sys.prefix)) != os.path.normcase(str(VENV_DIR))
        and VENV_PYTHON.exists()
    ):
        sys.exit(subprocess.call([str(VENV_PYTHON), *sys.argv]))
    raise

import asyncio  # noqa: E402
from datetime import timedelta  # noqa: E402

from temporalio.testing import WorkflowEnvironment  # noqa: E402


async def main() -> None:
    env = await WorkflowEnvironment.start_local(
        dev_server_download_version="v1.10.1",
        dev_server_startup_timeout=timedelta(minutes=1),
        port=7233,
        ui=True,
        ui_port=8233,
    )
    try:
        print("Temporal dev server started (in-memory history, development only).", flush=True)
        print("Web UI: http://localhost:8233", flush=True)
        print("Press Ctrl+C to stop.", flush=True)
        await asyncio.Event().wait()
    finally:
        await env.shutdown()


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        pass