# Phase 8 — Notifications and realtime (I)

| Probe | Result |
|---|---|
| `GET /api/v1/notifications` (ADMIN) | 200 |
| `GET /api/v1/notifications/preferences` (ADMIN) | 200 |
| WebSocket upgrade `GET /api/v1/ws/notifications` with the session cookie | **101 Switching Protocols** |

The 101 is the important one: it means nginx's `/api/v1/ws` location still proxies the
upgrade correctly (the B-round fix that gave it its own `location` block, because the
`/api/v1/` prefix used to swallow the handshake), and the backend's cookie-based WS auth
accepts the session without a query token. A plain GET without upgrade headers returns 404,
which is the correct signature of a WS-only route rather than a missing one.

Not exercised in this phase:

- Live fan-out (raising an announcement and observing a push arrive in a second browser).
  That needs a second authenticated client and a write; the announcement endpoints are
  covered by the page sweeps and backend tests.
- FCM device push (`FEATURE_PUSH`): needs `FCM_PROJECT_ID` + `FCM_CREDENTIALS_JSON` and a
  real device token; the flag is off in this deployment, so the menu entry is dormant by
  design and no push was attempted.
