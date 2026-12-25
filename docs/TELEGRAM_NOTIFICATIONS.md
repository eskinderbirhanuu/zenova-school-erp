# Telegram Notifications — how it works, setup, and status

Status date: 2026-12-25. Telegram is the parent-notification channel for now. SMS is deferred by about 1–2 months and is not implemented (`_send_sms` only logs).

Design details and the threat model are in `docs/TELEGRAM_DEEP_LINK_LINKING.md`.

## 1. Pieces

| Piece | Where | Purpose |
|---|---|---|
| Bot connection | `POST /api/v1/telegram/bot/connect`, `DELETE /api/v1/telegram/bot/disconnect` (school admins only) | School pastes its BotFather token. The system validates it and registers the webhook. |
| Bot status | `GET /api/v1/telegram/bot/status` | Username and name only. The token is never returned. |
| Parent link | `POST /api/v1/telegram/link-token`, `GET /api/v1/telegram/link-status` | Parent presses **Connect Telegram**. |
| Webhook | `POST /api/v1/telegram/webhook/{school_id}` | Receives `/start <token>` from Telegram, redeems the token, stores the chat. |
| Parent page | `frontend/src/app/(parent)/parent/notifications/page.tsx` | Connect button, link status, per-event toggles. |
| Admin page | `frontend/src/app/(admin)/admin/telegram/page.tsx` | Connect or disconnect the bot, setup guide. |
| Absence alert | `backend/app/services/notification_service.py` → `notify_parents_of_absence` | Sends the alert when attendance marks a student absent. |

## 2. Setup for a school (admin)

1. In Telegram, open **@BotFather**, send `/newbot`, and copy the token.
2. Open **Admin → Telegram**, paste the token, press **Connect**. The system checks the token and registers the webhook. Nothing else is needed.

Requirements: the school server must be reachable from the internet over **HTTPS** (set `TELEGRAM_WEBHOOK_BASE_URL`). Telegram cannot deliver updates to a LAN-only server.

## 3. Linking a parent (one click, no password)

1. The parent logs into the parent portal and presses **Connect Telegram**.
2. The portal calls `link-token`. The server creates a random single-use token, valid for 15 minutes, bound to that parent's account and school. It returns `https://t.me/<school_bot>?start=<token>`.
3. Telegram opens the school bot. The parent presses **Start**.
4. Telegram sends `/start <token>` to the webhook. The server checks the secret header, takes the token (deleting it so it cannot be reused), confirms it belongs to this school, and stores the chat id with `telegram_on = true`. The bot replies "Connected".
5. From then on the bot only **sends** alerts for that parent's linked children.

Sending `/link <id> <password>` in chat is no longer accepted; the bot replies with instructions to use the portal button.

## 4. Absence alerts

When a student is marked absent, each linked parent gets:
- an in-app notification (always),
- a Telegram message (if linked and Telegram is on),
- an email (if email is on).

A Telegram outage or a failed reply is logged and never stops attendance or fails the webhook.

## 5. Security controls

The CSRF exemption, the secret-token header, the `SETTINGS_MANAGE` gate, and the removed `/link` path are **pending the owner's approval**; they can be reverted in a new commit.

| Control | Implementation |
|---|---|
| Webhook authenticity | `setWebhook(secret_token=S)`. Telegram echoes `S` in `X-Telegram-Bot-Api-Secret-Token`. Verified with `hmac.compare_digest`. `S = HMAC-SHA256(SECRET_KEY, "tg-webhook:<school_id>:<bot_token>")`, so nothing extra is stored. |
| CSRF on webhook | The webhook path is in `CSRF_EXEMPT_PREFIXES`, like the Chapa and Telebirr callbacks. Telegram does not send a CSRF token; the secret header is the auth. Every other Telegram route still requires CSRF. |
| Who connects the bot | `SETTINGS_MANAGE` gate on connect and disconnect. Verified: the control-center card officer gets 403. |
| Link token | `secrets.token_urlsafe(24)`, one-time (read and delete in one Redis MULTI), TTL 15 minutes, stored under `tg_link:<token>`. |
| Tenant isolation | A token redeemed through another school's webhook is rejected and still consumed. |
| Parent only | Link tokens are issued only to a logged-in user with a `Parent` row in the school. |
| No passwords in chat | The `/link <id> <password>` path is removed. |

## 6. Fixed in this work

1. **Absence alerts were silently dropped.** The attendance endpoints run in a worker thread with no asyncio loop, so the notifier's `create_task` branch was skipped. Fixed with `_deliver_telegram()` (`asyncio.run` when no loop is running). Tests: `test_telegram_absence_delivery.py`.
2. **Webhook rejected every real Telegram update.** It checked an `X-Telegram-Bot-Sig` HMAC that Telegram never sends. Replaced with the secret-token check.
3. **Webhook was blocked by CSRF.** Telegram POSTs without a CSRF token, so the middleware returned 403 before the handler ran. Added the narrow webhook prefix to the existing exemption list.
4. **Could not reconnect after disconnect.** `connect_bot` looked at any existing row, including inactive ones, and `school_id` is unique. An inactive row is now reused.
5. **A failed Telegram reply turned into a webhook error.** Telegram would retry the same update. The reply is now best-effort.
6. **Bot connect and disconnect had no permission gate.** Now `SETTINGS_MANAGE`.
7. **Frontend `telegramService.disconnect` used POST**, while the backend route is DELETE. Corrected (the admin page already used DELETE directly).

## 7. Verification

- Unit tests: `backend/tests/test_telegram_deep_link.py` (16) and `test_telegram_absence_delivery.py` (4). Telegram HTTP calls are mocked, and Redis is fakeredis.
- Full backend suite at `de1a255`: 699 passed, 2 failed. Both failures are pre-existing fingerprint tests in `test_license.py`, unrelated to this work. After the card-PDF grade fix (`72b3f7e`): 701 passed, same 2 failures.
- Failed Telegram sends are written to the server log (`logger.warning`). They are not shown to the school administrator in the UI.
- Frontend: `./node_modules/.bin/tsc --noEmit` exits 0.
- Live HTTP check on a copy of the demo DB (main `demo.db` untouched), with a bot row added:
  - webhook without header → 401; wrong header → 401; correct header → 200
  - parent login → link-token → URL with token
  - webhook `/start <token>` → parent's chat stored (`telegram_on=1`, chat id set); link-status → linked
  - same token again → chat unchanged; `/link <password>` → chat unchanged
  - card officer (no school) → connect and disconnect 403
- Not verified live: real Telegram delivery. `api.telegram.org` is not reachable from the sandbox.

## 8. Still open

- **Passwords and tokens at rest:** `school_telegram_bots.bot_token` is stored in plain text. Encrypting it is the next hardening step.
- **Parent UI in Amharic:** the Telegram pages are in English, like the rest of the app.
- **Admin stats card** (linked parents / Telegram-enabled): needs an admin-gated read endpoint. Not built yet.
- **SMS:** `backend/app/core/notifications.py::_send_sms` is still a log-only stub, and the SMS toggles do nothing. SMS is deferred 1–2 months; the UI says it does not send yet.
