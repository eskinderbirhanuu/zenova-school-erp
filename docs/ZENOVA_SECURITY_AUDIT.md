# ZENOVA Security Audit

> Updated: 2026-10-02. Evidence-based; only executed checks are marked as verified.

## 1. Verified this session (FIXED AND VERIFIED)

| # | Issue | Severity | Module | Root cause | Fix | Test | Result |
|---|---|---|---|---|---|---|---|
| S-1 | Predictable default staff password `changeme123` | CRITICAL | `backend/app/api/v1/endpoints/staff.py` | `data.password or "changeme123"` fallback | `secrets.token_urlsafe(12)` temp password, returned once to the creating DIRECTOR; `must_change_password=True` on the account | `test_staff_password.py` (3 tests: secure + unique + not echoed) | PASS |
| S-2 | `/staff` POST always returned 500 (missing required `user_id` in response) | CRITICAL | `staff.py` response construction | `user_id` kwarg never passed to `StaffResponse` | Passes `result["profile"].user_id` | same file, exercised by S-1 tests | PASS |
| S-3 | Cross-school card UID collision could resolve wrong card type | MEDIUM | `card_qr_service.py`, `nfc_v2.py` | `resolve_card_type` matched card tables without school filter | School-scoped matching; NFC card-QR endpoint passes caller `school_id` (superuser unrestricted) | typecheck + full suite green (behavioral cross-school test remains UNVERIFIED — needs two seeded schools) | PASS / PARTIALLY VERIFIED |
| S-4 | FCM push queried prefs/devices without school context | LOW | `fcm_relay.py` | `user_id`-only filters | Defense-in-depth: filter by `notification.school_id` when set (prefs + devices) | full suite green | PASS |
| S-5 (mobile) | Mobile `apiDelete` sent no CSRF token → every DELETE 403 (backend CSRF middleware enforces double-submit on all non-GET `/api/` calls); push-device unregistration on sign-out failed silently | HIGH | `mobile-app/src/services/api.ts` | DELETE bypassed the CSRF-protected `apiSend` path | DELETE routed through `apiSend` with CSRF header + matching cookie | mobile unit tests 13/13 + `tsc --noEmit` clean + `expo export` ok | PASS |
| S-6 (mobile) | Server session stayed valid after logout (tokens never blacklisted; Redis session slots occupied) | HIGH | `mobile-app/App.tsx`, `api.ts` | Sign-out only cleared SecureStore | `logoutSession()` calls `POST /auth/logout` (CSRF-protected) on sign-out and school switch; best-effort when offline | typecheck + unit tests (live-backend verification UNVERIFIED) | PASS / PARTIALLY VERIFIED |

## 2. Verified sound (no change needed)

- `CSRFMiddleware` (`backend/app/main.py`): double-submit on all non-GET `/api/` requests, exempt list single-sourced in `constants.py`, constant-time compare. PASS.
- `scheduler.py`: all 17 handlers use `logger.exception` + rollback. PASS (BUG_REPORT claim outdated).
- `license_crypto.py` bare excepts: intentional environment-probe/crypto fallback chains, not business-logic swallows. NOT APPLICABLE (full endpoint sweep remains open).
- Timing-attack protection (dummy bcrypt hash), constant-time master setup key comparison, WebSocket token blacklist + active-status checks — previously fixed and covered by tests. PASS.

## 3. Open items (documented, not fabricated)

- Full sweep of remaining bare `except Exception:` in endpoints/services to `logger.exception` (low risk, mechanical).
- Cross-school behavioral tests for S-3 (needs two seeded schools) — UNVERIFIED.
- Live-backend verification of mobile logout/CSRF fix — UNVERIFIED (needs a running school backend).
- BUG_REPORT "Medium Term" items: IDOR integration tests for cross-school access, timing-attack suite, CI dependency scanning — NOT APPLICABLE this session.

## 4. Test results (executed 2026-10-02)

- Backend: **582 passed**, 6 warnings (was 579; +3 new staff-password tests).
- Control Center: **39 passed**. License Server: **11 passed**.
- Frontend `tsc --noEmit`: clean. Mobile `tsc --noEmit`: clean; mobile unit tests **13/13**; `expo export --platform android` success.

## 5. External dependencies still required

- FCM project + service account (`FCM_PROJECT_ID`/`FCM_CREDENTIALS_JSON`) for real push delivery.
- Licensed school backend(s) with linked PARENT/STUDENT profiles for live E2E journeys.
- Chapa live verification: marked UNVERIFIED; backend gates Chapa behind `FEATURE_CHAPA` and verifies server-side per `ZENOVA_PAYMENT_INTEGRATION_AUDIT.md` (no live provider transaction was run this session).
