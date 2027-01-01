# Temporal durable workflow for ZENOVA

## What Temporal does

When a step fails, Temporal retries it. When the process crashes, the workflow resumes from the last saved step instead of starting over. Temporal calls this durable execution, and it is open source (MIT).

## The process

Process: online school-fee payment confirmation after a Chapa webhook callback.

Where it lives today: `backend/app/api/v1/endpoints/parent_payments.py`. The
webhook handler `chapa_webhook_handler` verifies the gateway transaction, calls
`process_chapa_payment`, records the payment and receipt, then runs
`_send_payment_notification`.

The workflow turns that handler into numbered activities:

1. `verify_payment` - calls `app.services.chapa_service.verify_transaction`.
   Retryable failure: Chapa gateway timeout, connection error or 5xx response.
2. `record_payment` - calls `app.services.parent_payment_service.process_chapa_payment`.
   Retryable failure: transient database connection or commit error. The service
   rejects duplicate payment references and already-completed sessions.
3. `notify_payment` - calls `app.core.notifications.send_payment_confirmation`.
   Retryable failure: SMTP or SMS provider delivery error.
4. `email_receipt` - calls `app.services.receipt_service.email_receipt_pdf`.
   Retryable failure: PDF render error or SMTP send failure. The parent email
   address is read inside the activity, so it never enters workflow history.

Each step runs with `RetryPolicy(maximum_attempts=5)` and a `start_to_close_timeout`
longer than its slowest expected run.

## Files

- `temporal/README.md` - this guide and the process plan.
- `temporal/activities.py` - lazy `@activity.defn` wrappers around the existing
  backend functions. The app imports happen inside each activity body.
- `temporal/workflows.py` - deterministic `PaymentConfirmationWorkflow`. It only
  calls activities; network, database and email calls stay in activities.
- `temporal/worker.py` - Temporal worker. Connects a `Client` with
  `ClientConfig.load_client_connect_config()` and runs a `Worker` with a
  `ThreadPoolExecutor` on task queue `zenova-payment-confirmation`.
- `temporal/starter.py` - connects a `Client` and starts one workflow run.
- `temporal/server.py` - local Temporal development server with Web UI on
  http://localhost:8233. Development only: workflow history is kept in memory.
- `temporal/check.py` - isolated retry test. It starts a local Temporal dev
  server, runs the real workflow with stand-in activities that keep the real
  activity names, and asserts that one activity fails once, is retried, and the
  workflow completes with exactly two attempts.
- `backend/requirements.txt` - lists `temporalio==1.37.0; python_version >= "3.11"`.

The application code is unchanged. Nothing calls the workflow until you wire it
in.

## Install

The pinned SDK is already listed in `backend/requirements.txt`. To reinstall:

```
pip install --only-binary=:all: temporalio==1.37.0
```

## Run the isolated retry check (safe, no real side effects)

From the repository root:

```
python temporal/check.py
```

It uses stand-in activities only. It never calls Chapa, the database, SMTP, the
real worker or the real starter.

## Run the real flow in three terminals

Use an interpreter that has the backend dependencies installed, from the
repository root.

Terminal 1 - local Temporal server and Web UI:

```
python temporal/server.py
```

Open http://localhost:8233 to see workflow runs and their activity history.

Terminal 2 - worker:

```
python temporal/worker.py
```

Terminal 3 - starter (runs real calls):

```
python temporal/starter.py <chapa_tx_ref> <school_id> success <reference> 150.00
```

Warning: the starter starts a real workflow run. With the real worker, the
activities verify the payment with the Chapa gateway, write the payment and
receipt to the ZENOVA database, send the confirmation and email the receipt.
Use only a test session id and test database, or do not run the starter at all.

Idempotency: the starter uses workflow id `payment-confirmation-<chapa_tx_ref>`,
so starting the same session id twice returns the existing workflow run instead
of starting a duplicate. Inside `record_payment`, `process_chapa_payment` already
checks the session status and rejects an existing payment reference.

`temporal/server.py` runs a development server only. Its history lives in memory
and is lost when it stops.

## Learn more

Temporal Python getting started: https://learn.temporal.io/getting_started/python/