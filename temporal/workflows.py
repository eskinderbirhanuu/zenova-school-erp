"""Durable workflow for ZENOVA's Chapa fee-payment confirmation flow.

The workflow stays deterministic: it only calls activities, never the network or
the database. Each step runs with RetryPolicy(maximum_attempts=5).
"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import timedelta

from temporalio import workflow
from temporalio.common import RetryPolicy

with workflow.unsafe.imports_passed_through():
    import activities


@dataclass
class PaymentCallback:
    """Input for one webhook callback. Contains no secrets, hashes or tokens."""

    session_id: str
    school_id: str | None
    chapa_response: dict


@workflow.defn
class PaymentConfirmationWorkflow:
    """Confirm one online school-fee payment and deliver its receipt."""

    @workflow.run
    async def run(self, callback: PaymentCallback) -> dict:
        verification = await workflow.execute_activity(
            activities.verify_payment,
            {"session_id": callback.session_id, "school_id": callback.school_id},
            start_to_close_timeout=timedelta(minutes=2),
            retry_policy=RetryPolicy(maximum_attempts=5),
        )
        if not verification.get("success"):
            return {
                "status": "ignored",
                "session_id": callback.session_id,
                "verified": False,
            }

        recorded = await workflow.execute_activity(
            activities.record_payment,
            {"session_id": callback.session_id, "chapa_response": callback.chapa_response},
            start_to_close_timeout=timedelta(minutes=2),
            retry_policy=RetryPolicy(maximum_attempts=5),
        )

        await workflow.execute_activity(
            activities.notify_payment,
            {
                "payment_id": recorded["payment_id"],
                "student_id": recorded["student_id"],
                "amount": recorded["amount"],
            },
            start_to_close_timeout=timedelta(minutes=2),
            retry_policy=RetryPolicy(maximum_attempts=5),
        )

        receipt = await workflow.execute_activity(
            activities.email_receipt,
            {"receipt_id": recorded.get("receipt_id")},
            start_to_close_timeout=timedelta(minutes=3),
            retry_policy=RetryPolicy(maximum_attempts=5),
        )

        return {
            "status": "confirmed",
            "session_id": callback.session_id,
            "verified": True,
            "payment_id": recorded["payment_id"],
            "receipt_id": recorded.get("receipt_id"),
            "receipt_emailed": bool(receipt.get("emailed")),
        }