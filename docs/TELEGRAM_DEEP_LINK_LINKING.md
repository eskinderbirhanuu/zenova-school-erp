# Telegram: one-click parent linking (deep link) — plan

Status: plan, approved direction (2026-12-25). Implementation follows this doc.

## Goal

A parent never types a password into Telegram. The flow:

1. The school creates its own bot in BotFather and pastes **only the bot token** into the admin Telegram page. The system does the rest (`getMe`, `setWebhook` with a secret token).
2. A parent logs into the parent portal and presses **Connect Telegram**.
3. The portal creates a single-use link token bound to that parent's account and opens `https://t.me/<bot_username>?start=<token>`.
4. The parent presses **Start** in Telegram. Telegram sends `/start <token>` to the school webhook. The backend redeems the token and stores the parent's Telegram chat id.
5. From then on the bot only **sends** messages (absence alerts). The parent's access stays limited to their own children's notifications.

## Security decisions

| Concern | Decision |
|---|---|
| Password in chat | Removed. The `/link <id> <password>` path is replaced by the token flow. |
| Who can connect the bot | School admins only: `SETTINGS_MANAGE` on connect/disconnect. |
| Webhook authenticity | Telegram `setWebhook(secret_token=S)`; every update must carry `X-Telegram-Bot-Api-Secret-Token: S`, compared with `hmac.compare_digest`. `S = HMAC-SHA256(SECRET_KEY, "tg-webhook:<school_id>:<bot_token>")`, derived, so no new column is needed. |
| Link token | `secrets.token_urlsafe(24)`, one-time, valid 15 minutes, stored in Redis as `tg_link:<token>` → `{user_id, school_id}`. Deleted on first use. |
| Tenant isolation | A token redeemed through school X's webhook must belong to a parent of school X. Otherwise rejected. |
| Least data | The chat id is stored only on the parent's `notification_preferences`. Telegram sends alerts only for that parent's linked children. |
| Token exposure | The bot token never leaves the server. The status endpoint returns username and name only. |

## Endpoints (additive, plus two behaviour changes)

- `POST /api/v1/telegram/link-token` (parent, logged in): returns `{ url }`. Requires an active school bot and a `Parent` row for the user. Fails with a clear error if the school has no bot.
- `GET /api/v1/telegram/link-status` (parent, logged in): returns `{ linked: bool, telegram_on: bool, bot_available: bool, bot_username }`.
- `POST /telegram/bot/connect` and `DELETE /telegram/bot/disconnect`: add `SETTINGS_MANAGE` gate. The status `GET` stays available to logged-in users (only username and name).
- `POST /telegram/webhook/{school_id}`: verify the secret-token header (replaces the broken `X-Telegram-Bot-Sig` HMAC). Handle `/start <token>`. `/link` with a password is no longer accepted: the reply points the parent to the portal button.

## Frontend

- Parent notifications page: **Connect Telegram** button (calls `link-token`, opens the URL). Shows linked or not linked from `link-status`. Keeps the existing per-event toggles. The manual password steps and warning are replaced.
- Admin Telegram page: copy only. Setup is "paste the BotFather token, we handle the rest". Existing connect and disconnect buttons stay.

## Non-goals

- No Alembic migration (token in Redis, secret derived).
- No change to licensing, login, or tenant-isolation logic outside the Telegram webhook and its endpoints.
- SMS remains a stub.

## Tests (new `backend/tests/test_telegram_deep_link.py`)

- Webhook rejects a request without or with a wrong secret header (401); accepts the correct one.
- `/start <valid token>` links the chat and deletes the token; a second use is rejected.
- Expired or unknown token is rejected; a token from another school is rejected.
- `link-token` requires a parent account and an active bot.
- Connect and disconnect are denied to a non-admin user.
- Existing absence delivery tests still pass.

## Verification plan

- pytest (full suite), `tsc --noEmit`.
- Live API check: webhook returns 401 without the header and 200 with it (bot row seeded in a temp DB; Telegram API calls mocked, since `api.telegram.org` is not reachable from the sandbox).
