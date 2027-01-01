"""Starts one payment confirmation workflow run on a Temporal server.

Run from the repository root with backend dependencies installed:

    python temporal/starter.py <chapa_tx_ref> [school_id] [status] [reference] [amount]

WARNING: the real worker runs real ZENOVA code: it verifies the payment with
the Chapa gateway, writes the payment to the database and sends real email/SMS.
The workflow ID is derived from the session id, so starting the same session
twice returns the same workflow instead of starting a duplicate run.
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
import json  # noqa: E402

from temporalio.client import Client  # noqa: E402
from temporalio.envconfig import ClientConfig  # noqa: E402

from workflows import PaymentCallback, PaymentConfirmationWorkflow  # noqa: E402

TASK_QUEUE = "zenova-payment-confirmation"


def _usage() -> None:
    print(
        "Usage: python temporal/starter.py <chapa_tx_ref> [school_id] [status] "
        "[reference] [amount]"
    )


async def main() -> None:
    if len(sys.argv) < 2:
        _usage()
        raise SystemExit(2)

    session_id = sys.argv[1]
    school_id = sys.argv[2] if len(sys.argv) > 2 else None
    status = sys.argv[3] if len(sys.argv) > 3 else "success"
    reference = sys.argv[4] if len(sys.argv) > 4 else session_id
    amount = sys.argv[5] if len(sys.argv) > 5 else None

    chapa_response = {
        "tx_ref": session_id,
        "status": status,
        "reference": reference,
    }
    if amount is not None:
        chapa_response["amount"] = amount

    config = ClientConfig.load_client_connect_config()
    config.setdefault("target_host", "localhost:7233")
    client = await Client.connect(**config)
    handle = await client.start_workflow(
        PaymentConfirmationWorkflow.run,
        PaymentCallback(
            session_id=session_id,
            school_id=school_id,
            chapa_response=chapa_response,
        ),
        id=f"payment-confirmation-{session_id}",
        task_queue=TASK_QUEUE,
    )
    print(f"Started workflow {handle.id}", flush=True)
    result = await handle.result()
    print(json.dumps(result, indent=2), flush=True)


if __name__ == "__main__":
    asyncio.run(main())