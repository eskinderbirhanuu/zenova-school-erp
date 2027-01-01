"""Centralized constants for the ZENOVA backend.

All hardcoded values that are shared across modules live here.
Values that belong in env config go in ``config.py`` instead.
"""

# ─── Rate Limits ──────────────────────────────────────────────────────
AUTH_RATE_LIMIT_COUNT = 10
AUTH_RATE_WINDOW = 60
# A whole school signs in from one shared NAT address at the bell, so the
# per-IP ceiling must be school-sized; brute-force protection is enforced per
# account (see _check_brute_force) and is what keeps a single account safe.
LOGIN_RATE_LIMIT_COUNT = 150
LOGIN_RATE_WINDOW = 300
MFA_LOGIN_RATE_LIMIT_COUNT = 10
MFA_LOGIN_RATE_WINDOW = 300
API_RATE_LIMIT_COUNT = 200
API_RATE_WINDOW = 60

# ─── Crypto & Tokens ──────────────────────────────────────────────────
BCRYPT_ROUNDS = 12
PASSWORD_RESET_TOKEN_TTL_MINUTES = 15
MFA_STEPUP_TOKEN_TTL_MINUTES = 5
RECOVERY_CODE_TTL_SECONDS = 600
BACKUP_CODE_COUNT = 10

# ─── WebAuthn ─────────────────────────────────────────────────────────
CHALLENGE_LENGTH = 32
RP_NAME = "Zenova School"

# ─── MFA ──────────────────────────────────────────────────────────────
MFA_ISSUER = "ZENOVA"
MFA_REQUIRED_ROLES = frozenset({"SUPER_ADMIN", "FINANCE"})
MFA_VALID_WINDOW = 1

# ─── Heartbeat ────────────────────────────────────────────────────────
# 1h interval: org receives fleet telemetry + remote-control directives
# (suspend/force_verify) within ≤1h of an org-side license action.
HEARTBEAT_INTERVAL_HOURS = 1

# ─── Webhook Retry ────────────────────────────────────────────────────
WEBHOOK_MAX_RETRIES = 3
WEBHOOK_RETRY_DELAYS = [60, 300, 900]

# ─── License & Hardware Fingerprinting ────────────────────────────────
OFFLINE_GRACE_DAYS = 45
FINGERPRINT_MATCH_THRESHOLD = 0.75

# ─── Backup Retention ─────────────────────────────────────────────────
BACKUP_RETENTION_HOURLY = 24
BACKUP_RETENTION_DAILY = 30
BACKUP_RETENTION_WEEKLY = 12

# ─── Upload Limits ────────────────────────────────────────────────────
MAX_UPLOAD_SIZE = 10 * 1024 * 1024

# ─── Card Dimensions ──────────────────────────────────────────────────
CARD_WIDTH_MM = 85
CARD_HEIGHT_MM = 54

# ─── CSRF Exempt Paths ───────────────────────────────────────────────
# Single source of truth — consumed by main.py CSRFMiddleware.
# NEVER redefine in main.py; import from here.
CSRF_EXEMPT_PATHS = frozenset({
    "/api/v1/auth/login",
    "/api/v1/auth/register",
    "/api/v1/auth/refresh",
    "/api/v1/auth/csrf-token",
    "/api/v1/auth/reset-password",
    "/api/v1/auth/forgot-password",
    "/api/v1/auth/change-password",
    "/api/v1/auth/verify-reset-token",
    "/api/v1/auth/recovery/initiate",
    "/api/v1/auth/recovery/codes/verify",
    "/api/v1/auth/recovery/apply",
    "/api/v1/auth/recovery/emergency/apply",
    # SECURITY (A-02): the real Chapa callback route. Chapa sends no cookie or CSRF token;
    # parent_payments.chapa_webhook_handler verifies the X-Chapa-Signature HMAC itself.
    "/api/v1/parent-payments/chapa/webhook",
    # SECURITY (A-21): school-to-platform invoice callback. Same class as A-02. Handler
    # platform_commission.platform_invoice_webhook verifies X-Chapa-Signature itself.
    "/api/v1/platform/invoice/webhook",
    "/api/v1/telebirr/notify",
    "/api/v1/setup/init",
    "/api/v1/setup/status",
    "/api/v1/setup/validate",
    "/api/v1/setup/manage",
    "/api/v1/installer/init",
    "/api/v1/installer/status",
    "/api/v1/installer/connect-vps",
    "/api/v1/sync/pull",
    "/api/v1/activate/validate",
    "/api/v1/activate/validate-type",
    "/api/v1/activate/status",
    "/api/v1/activate/recovery/issue",
    "/api/v1/activate/recovery/reset",
    "/api/v1/license/ping",
    "/api/v1/license/school-verify",
    "/api/v1/heartbeat",
})

# Telegram calls the webhook without a browser session; it authenticates with the
# X-Telegram-Bot-Api-Secret-Token header instead (see telegram.py).
CSRF_EXEMPT_PREFIXES = ("/api/v1/auth/verify-super-admin", "/api/v1/telegram/webhook/")
