"""Temporal worker for the ZENOVA Chapa payment confirmation workflow.

Run from the repository root with backend dependencies installed:

    python temporal/worker.py

The worker imports the app packages lazily from backend/app/ inside activities.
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
from concurrent.futures import ThreadPoolExecutor  # noqa: E402

from temporalio.client import Client  # noqa: E402
from temporalio.envconfig import ClientConfig  # noqa: E402
from temporalio.worker import Worker  # noqa: E402

sys.path.insert(0, str(PROJECT_ROOT / "backend"))

import activities  # noqa: E402
from workflows import PaymentConfirmationWorkflow  # noqa: E402

TASK_QUEUE = "zenova-payment-confirmation"


async def main() -> None:
    config = ClientConfig.load_client_connect_config()
    config.setdefault("target_host", "localhost:7233")
    client = await Client.connect(**config)
    with ThreadPoolExecutor() as executor:
        worker = Worker(
            client,
            task_queue=TASK_QUEUE,
            workflows=[PaymentConfirmationWorkflow],
            activities=[
                activities.verify_payment,
                activities.record_payment,
                activities.notify_payment,
                activities.email_receipt,
            ],
            activity_executor=executor,
        )
        print(f"Worker listening on task queue {TASK_QUEUE}", flush=True)
        await worker.run()


if __name__ == "__main__":
    asyncio.run(main())