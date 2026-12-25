# Telegram Notifications — current state, setup, and known issues

Status date: 2026-12-25. Telegram is the chosen parent-notification channel for now.
SMS is planned for a later release (about 1–2 years out) and is not implemented.

## 1. What a school gets

| Piece | Where | Purpose |
|---|---|---|
| Bot connection | `POST/GET/DELETE /api/v1/telegram/bot/*` | Each school connects its **own** BotFather bot (token stored per school). |
| Admin page | `frontend/src/app/(admin)/admin/telegram/page.tsx` | Connect/disconnect the bot, see status, plain-language setup and "what parents receive". |
| Parent link | Bot command `/link <student_id> <password>` | Parent links their Telegram chat to their parent account. |
| Parent preferences | `frontend/src/app/(parent)/parent/notifications/page.tsx` | Parent turns Telegram alerts on/off per event type. |
| Absence alert | `backend/app/services/notification_service.py` → `notify_parents_of_absence` | Sends the message when attendance marks a student absent. |

## 2. How it works end to end

1. The school creates a bot in Telegram with **@BotFather** (`/newbot`) and pastes the token on the admin Telegram page.
2. The backend calls Telegram `getMe` (checks the token) and `setWebhook` (points Telegram at `<server>/api/v1/telegram/webhook/<school_id>`).
3. A parent opens the bot, presses Start, and sends `/link <student_id> <parent password>`.
4. The backend checks the parent login (`authenticate_student_parent`) and stores the parent's Telegram chat id in `notification_preferences`.
5. When attendance marks a student absent, every linked parent gets:
   - an in-app notification (always),
   - a Telegram message if they linked and turned Telegram on,
   - an email if they turned email on.

Telegram failures are logged and never block attendance.

## 3. Requirements for a school

- A BotFather bot token.
- The school server must be reachable from the internet over **HTTPS**. Telegram delivers updates to the webhook URL, so a LAN-only server cannot receive `/link` or send through the bot.
- Configure the public base URL with `TELEGRAM_WEBHOOK_BASE_URL` (see `backend/app/config.py`). If it is empty, the code falls back to `http://localhost:8000`, which Telegram cannot reach.

## 4. Fixed in this change

**Absence alerts were never sent from the attendance path.** Attendance endpoints are sync `def` handlers. FastAPI runs them in a worker thread with no asyncio loop, so the notifier's `create_task` branch was skipped and the Telegram message was dropped silently (debug log only).

Fix: `_deliver_telegram()` in `notification_service.py`. It schedules the send if a loop is running, otherwise runs it with `asyncio.run`. Failures are logged as warnings and never raised.

Regression tests: `backend/tests/test_telegram_absence_delivery.py` (4 tests): alert sent from a worker thread; not sent when the parent did not link; not sent when the school has no bot; a Telegram failure does not break attendance.

Copy changes (presentation only, no features or buttons removed):
- Admin Telegram page: clearer summary, "Before you start" requirements (token, public HTTPS), a "what happens when a student is absent" section, note that SMS is not yet available.
- Parent notifications page: the link steps, a "Keep your password private" warning, and a "SMS is coming soon" note. The SMS toggle is kept but does nothing yet.

## 5. Known issues (NOT fixed here — need a decision)

These touch authentication or the parent login flow, so they were **not** changed without approval.

1. **The webhook never accepts real Telegram updates (blocks `/link`).**
   `backend/app/api/v1/endpoints/telegram.py` expects an `X-Telegram-Bot-Sig` header computed as an HMAC of the payload with the bot token. Telegram does not send that header. Telegram's supported mechanism is `setWebhook(secret_token=...)`, which Telegram echoes back in the `X-Telegram-Bot-Api-Secret-Token` header. Result: every real update gets `401` and `/link` never completes. This was found by code review; live Telegram was not testable here because `api.telegram.org` is not in the sandbox network allowlist.
   Proposed fix: send a per-school `secret_token` in `setWebhook`, store it with the bot, and verify `X-Telegram-Bot-Api-Secret-Token` with `hmac.compare_digest`.

2. **Any logged-in user can connect or disconnect the school's bot.**
   The module defines `ADMIN = [require_permission(Permission.SETTINGS_MANAGE, Permission.AUDIT_VIEW)]`, but the connect/status/disconnect endpoints never use it (they only call `get_current_user`). Proposed fix: add `dependencies=ADMIN` to those routes.

3. **Parents type their portal password into a Telegram chat.** The chat history and Telegram's servers see it. The copy now warns about this. A safer design is a one-time link code generated in the parent portal, which the parent then sends to the bot.

4. **Bot token is stored in plain text** in `school_telegram_bots.bot_token`, and the connect response schema does not return it. Encryption at rest would be a further hardening step.

5. **Telegram cannot be tested end to end in this sandbox** (no access to `api.telegram.org`). The delivery path is covered by unit tests with a mocked Telegram call.

## 6. Verification

- `pytest backend/tests/test_telegram_absence_delivery.py` → 4 passed (the first run before the fix showed 0 messages sent from a worker thread).
- `./node_modules/.bin/tsc --noEmit` → exit 0.
- Full backend suite: see the commit message and session log.

## 7. Next steps (suggested)

1. Approve the webhook secret-token fix (issue 1) and the admin gate (issue 2). Both are small and high priority.
2. Decide on the link flow (issue 3): keep password-in-chat with the warning, or add the one-time code.
3. Add a stats card on the admin page (linked parents / Telegram-enabled parents). This needs an admin-gated read endpoint, so it waits on item 2.
4. SMS later: `backend/app/core/notifications.py::_send_sms` is still a log-only stub.
