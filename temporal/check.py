"""Isolated Temporal retry check for the payment confirmation workflow.

This script starts a local Temporal dev server in-process, runs the REAL
workflow against STAND-IN activities that reuse the real activity names, and
asserts that a single retried failure completes with exactly two attempts.
No ZENOVA database, network call, email, SMS or starter is executed.

Run from the repository root:

    python temporal/check.py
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

from temporalio import activity  # noqa: E402
from temporalio.testing import WorkflowEnvironment  # noqa: E402
from temporalio.worker import Worker  # noqa: E402

from workflows import PaymentCallback, PaymentConfirmationWorkflow  # noqa: E402

TASK_QUEUE = "zenova-payment-confirmation-check"
SESSION_ID = "standin-session-1"
attempts = {
    "verify_payment": 0,
    "record_payment": 0,
    "notify_payment": 0,
    "email_receipt": 0,
}


@activity.defn(name="verify_payment")
async def verify_payment_stand_in(payload: dict) -> dict:
    """Fail on the first call, then succeed. Stand-in for the gateway call."""
    attempts["verify_payment"] += 1
    if attempts["verify_payment"] == 1:
        raise RuntimeError("stand-in gateway timeout on first attempt")
    return {"success": True, "gateway_reference": "standin-ref-1", "amount": "150.00"}


@activity.defn(name="record_payment")
async def record_payment_stand_in(payload: dict) -> dict:
    attempts["record_payment"] += 1
    return {
        "payment_id": "pay-standin-1",
        "student_id": "student-standin-1",
        "amount": "150.00",
        "receipt_id": "receipt-standin-1",
    }


@activity.defn(name="notify_payment")
async def notify_payment_stand_in(payload: dict) -> dict:
    attempts["notify_payment"] += 1
    return {"notified": True, "payment_id": payload["payment_id"]}


@activity.defn(name="email_receipt")
async def email_receipt_stand_in(payload: dict) -> dict:
    attempts["email_receipt"] += 1
    return {"emailed": True, "receipt_id": payload.get("receipt_id")}


async def main() -> None:
    async with await WorkflowEnvironment.start_local(
        dev_server_download_version="v1.10.1",
        dev_server_startup_timeout=timedelta(minutes=1),
    ) as env:
        async with Worker(
            env.client,
            task_queue=TASK_QUEUE,
            workflows=[PaymentConfirmationWorkflow],
            activities=[
                verify_payment_stand_in,
                record_payment_stand_in,
                notify_payment_stand_in,
                email_receipt_stand_in,
            ],
        ):
            result = await env.client.execute_workflow(
                PaymentConfirmationWorkflow.run,
                PaymentCallback(
                    session_id=SESSION_ID,
                    school_id="standin-school-1",
                    chapa_response={
                        "tx_ref": SESSION_ID,
                        "status": "success",
                        "reference": "standin-ref-1",
                        "amount": "150.00",
                    },
                ),
                id="payment-confirmation-check",
                task_queue=TASK_QUEUE,
            )

    assert result["status"] == "confirmed", f"unexpected status: {result}"
    assert result["receipt_emailed"] is True, f"receipt not emailed: {result}"
    assert attempts["verify_payment"] == 2, f"expected 2 attempts: {attempts}"
    assert attempts["record_payment"] == 1, f"unexpected attempts: {attempts}"
    assert attempts["notify_payment"] == 1, f"unexpected attempts: {attempts}"
    assert attempts["email_receipt"] == 1, f"unexpected attempts: {attempts}"

    print("Completion status:", result["status"], flush=True)
    print("verify_payment attempts:", attempts["verify_payment"], flush=True)
    print("All activity attempts:", attempts, flush=True)
    print("PASS: workflow completed after one retried failure.", flush=True)


if __name__ == "__main__":
    asyncio.run(main())