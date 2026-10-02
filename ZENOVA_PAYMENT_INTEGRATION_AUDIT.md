# ZENOVA — Payment Integration Audit (Chapa)

**Date:** 2026-10-01 · **Session:** §10.28 of `ZENOVA_LIVE_APPLICATION_TEST_REPORT.md`
**Method:** code inspection of the live integration + mocked-provider pytest
coverage proving each correctness rule. **No live Chapa API call, no real
credentials, and no real money were used or needed** — external provider
behavior is marked UNVERIFIED by design.

## Architecture as found

| Layer | File | Notes |
|-------|------|-------|
| Provider client | `backend/app/services/chapa_service.py` | initialize / verify / HMAC webhook check; per-school keys via `PaymentGatewayConfig` with env fallback (`CHAPA_SECRET_KEY`, `CHAPA_PUBLIC_KEY`); circuit breaker; 30 s timeout |
| Gateway abstraction | `backend/app/core/payment_gateway.py` | `ChapaGateway` adapter + factory; `TransactionStatus.success` = provider `status == "success"` |
| Orchestration | `backend/app/services/parent_payment_service.py` | `create_payment_session` (parent↔student link + invoice balance validation) → `process_chapa_payment` (row locks, idempotency, payment + invoice + receipt + JE + commission, atomic commit, audit) |
| Routes | `backend/app/api/v1/endpoints/parent_payments.py` | parent-scoped session create/initialize, webhook, receipts (PDF), refund request/approve |
| Feature gate | `backend/app/config.py` | `feature_chapa: bool = False` (`.env.example`: `FEATURE_CHAPA=false`) — offline by default |

## Findings and disposition

| # | Severity | Finding | Disposition |
|---|----------|---------|-------------|
| 1 | **HIGH** | `process_chapa_payment` accepted `status: "failed"` — `_validate_chapa_response` allowed `("success", "completed", "failed")` and nothing downstream re-checked, so a signed `failed` callback reaching the service would complete the session and record a *successful* payment against the invoice | **FIXED AND VERIFIED** — service now refuses any status outside `("success", "completed")`; test `test_failed_callback_never_settles` |
| 2 | **HIGH** | No amount binding — the callback amount (and the provider-verified amount) was never compared to the session amount | **FIXED AND VERIFIED** — service compares a callback-echoed amount to the session amount (non-numeric → refused); webhook route compares the *provider-verified* amount to the session before settling; tests `test_amount_mismatch_refused`, `test_nonnumeric_amount_refused` |
| 3 | **MEDIUM** | No tx_ref binding — a callback's `tx_ref` was never checked against the session being settled | **FIXED AND VERIFIED** — service refuses a payload whose `tx_ref` names a different session; test `test_tx_ref_mismatch_refused` |
| 4 | **MEDIUM** | Webhook verified the provider only for `status == "success"` and never cross-checked the verified reference against recorded payments at route level | **FIXED AND VERIFIED** — route now rejects when the verified reference already exists as a `Payment` (route-level idempotency in front of the service's own check) |
| 5 | LOW | Duplicate-reference idempotency existed only inside the service (still correct); session row lock (`with_for_update`) already prevents concurrent double-settlement | **PASS — preserved** (tests `test_duplicate_payment_raises`, service unchanged in this respect) |
| 6 | LOW | Receipts/JEs created only after successful settlement; refund flow uses audited `Refund` records rather than deleting payments | **PASS — preserved** (`test_processes_refund`, `test_approves_refund`) |
| 7 | INFO | Secrets: per-school keys live in DB (`PaymentGatewayConfig`), global fallback via env; keys never returned by any route; webhook signature compare uses `hmac.compare_digest` | **PASS** |
| 8 | INFO | Webhook returns `{"status": "ignored"}` (HTTP 200) for non-success callbacks — deliberate: the provider treats non-2xx as delivery failure and retries | **PASS — preserved** |

## Correctness rules now enforced (each proven by a test)

1. **Only verified success settles an invoice** — webhook route requires
   `status == "success"` *and* `gateway.verify_transaction(tx_ref).success`
   (server-side verification); service additionally refuses non-success
   statuses.
2. **Amount binding** — callback-echoed amount (if present) == session
   amount; provider-verified amount == session amount at route level;
   non-numeric amounts refused.
3. **Session binding** — callback `tx_ref` must match the session being
   settled.
4. **Idempotency** — duplicate Chapa reference refused at route level and
   service level; `PaymentSession.status != "pending"` refused; row locks
   against concurrent callbacks.
5. **Atomicity** — payment, invoice update, receipt, journal entry and
   commission commit in one transaction; audit log written after commit.
6. **Secrets stay server-side** — keys only read in the client layer; no
   route returns them; frontend receives only `checkout_url` + reference.

## Verification status

- **Mocked-provider tests:** `tests/test_parent_payment_service.py` — 40
  passed (incl. 5 new `TestCallbackCorrectnessRules` cases);
  `tests/test_chapa_service.py` — key resolution, initialize/verify HTTP
  behavior, HMAC signature accept/reject all covered. Full suite: 577
  passed, 2 allowlisted license failures.
- **Live provider round-trip (initialize → sandbox checkout → webhook):**
  **UNVERIFIED** — requires real Chapa test keys
  (`CHAPA_SECRET_KEY`/`CHAPA_PUBLIC_KEY`, `FEATURE_CHAPA=true`) and a
  publicly reachable callback URL. No real payment was attempted; none
  should be until this row is closed.
- **Redirect-to-success-page proves nothing**: the frontend success page is
  cosmetic by design; only the webhook/verify path mutates financial state.
