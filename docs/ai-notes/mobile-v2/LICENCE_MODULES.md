# Licence modules — what the mobile app respects

The app never verifies a signature and never holds a licence key. It reads the
state from the Control Center `resolve` payload and from licence errors returned
by the school server, and it only *hides* what a licence does not cover.

| Module flag | Feature in the app | When the flag is off |
| --- | --- | --- |
| `FEATURE_CHAPA` | Pay fees with Chapa | the Chapa option is shown as "coming soon"; cash/bank/Telebirr paths still work |
| `FEATURE_NFC` | (web only) NFC cards | not shown in the app |
| `FEATURE_QR` | QR ID card, scan attendance, ID card tab | ID card tab shows "not included in your school's plan" |
| `FEATURE_SMS` | SMS notifications | channel hidden in settings |
| `FEATURE_PUSH` | Push notifications | in-app inbox only |
| `FEATURE_LIBRARY` | Library items (future) | hidden |
| `FEATURE_CAFETERIA` | Cafeteria balance (future) | hidden |

Licence *state* (not a flag): `active`, `trial`, `expired`, `suspended`,
`revoked`, `grace` — any state other than active/trial/grace locks the school
before login and surfaces a 403 from the school server mid-session.
