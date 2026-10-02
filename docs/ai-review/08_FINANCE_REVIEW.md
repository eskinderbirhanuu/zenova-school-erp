# Finance Review

## Reviewed Flow
The finance service handles accounts, journal entries, fee types/structures/assignments, invoices, payments, wallets, scholarships, accounting periods, payroll runs, budgets, procurement, and trial balance. Chapa payment sessions/webhooks create payments, receipts, journal entries, and optional platform commission records.

## Strengths
- Decimal conversion is used for monetary calculations.
- Locked accounting periods are checked.
- Invoice and wallet updates use `with_for_update()`.
- Payment idempotency key lookup exists and Chapa callbacks lock payment sessions.
- Journal entries balance debit/credit and mutation actions are audited.
- Tenant filters are present in most reviewed finance list/detail queries.

## Findings
- **P2 FIN-001:** application-level payment idempotency was observed, but a unique database constraint was not confirmed.
- **P2 FIN-002:** fee assignment checks the fee structure tenant but does not visibly validate all referenced student/academic-year records before insert.
- Frontend payroll/wallet endpoint names are inconsistent with reviewed backend paths (**P1 FE-001**).
- Refund, approval segregation, cashier scope, and reconciliation controls require endpoint-by-endpoint runtime verification.
- Webhook duplicate handling raises on an existing reference; the operational contract for retries/replays should be explicit.

## Recommendations
Use database uniqueness for idempotency, validate all foreign references within tenant scope, enforce maker/checker rules for refunds/payroll/period unlocks, record immutable receipts and reversals, and add reconciliation reports. Test concurrent payment, overpayment, duplicate webhook, refund authorization, locked period, and cross-tenant cases.
