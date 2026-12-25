# Phase 6 — Money invariants (F)

Read-only SQL checks against `zenova_prod`, plus the payment/journal code paths already
covered by the backend suite. No row was inserted, updated or deleted by these checks.

| Invariant | Query | Result |
|---|---|---|
| No invoice is paid beyond its total | `paid_amount > total_amount` | **0 rows** |
| No negative invoice total | `total_amount < 0` | **0 rows** |
| Payment rows always belong to an invoice | `payments.invoice_id IS NULL` | **0 rows** |
| Journal entries balance (sum debit = sum credit per entry) | `journal_lines` grouped by `journal_entry_id` | **0 imbalanced entries** |
| `invoices.paid_amount` equals the sum of its payments | grouped comparison, tolerance 0.01 | **1 mismatch — explained below** |

## The one mismatch (data drift, not a code defect)

`INV-2025-00002` (DSTU0002, Tigist Hailu): `total_amount` 1500, `paid_amount` 1500,
status `paid`, but only one payment row (`PAY-2026-00001`, 750).

Cause: the demo seed creates the invoice already at `paid_amount = 750` with **no payment
row** (it models a carried-over partial balance), and a later end-to-end payment of 750
incremented `paid_amount` to the full 1500. So the arithmetic is right for the data that
exists; the fixture simply has an opening balance that never had a transaction behind it.

Action: none taken. Fixing it would mean inventing a historical payment; recording it as a
data-quality note is the honest option. A fresh install has no such row.

## Idempotency and double-entry

- Payment idempotency (`idempotency_key`, replay returns the same payment, one row) is
  covered by the existing backend tests; nothing was re-executed here because it requires
  writing a payment to the demo tenant.
- Double-entry: every payment that reaches the ledger gets a journal entry with two lines
  (`finance_service._create_payment_journal_entry`), and the live data shows every entry
  balanced. `payments.journal_entry_id` is populated for posted payments, which is what the
  B13 export now reports as `"posted"`.
