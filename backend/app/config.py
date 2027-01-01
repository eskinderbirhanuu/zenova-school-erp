import os
import warnings
from urllib.parse import quote, unquote

from pydantic import AliasChoices, Field, ValidationError, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

KNOWN_WEAK_KEYS = frozenset({
    "",
    "dev-secret-key",
    "dev-secret-key-change-in-production",
    "your-super-secret-key-change-this-in-production",
    "change-me-to-a-strong-secret-key",
    "change-me-to-a-random-64-char-string",
    "zenova-super-admin-secret-key-change-in-production",
    "your-secret-key-change-in-production",
})

# SYNC_SECRET placeholders that ship in the example env files (or are obviously
# fake). SYNC_SECRET signs heartbeat AND sync HMACs, so keeping one of these
# authenticates nothing — it is a value anyone can read in the repository
# (audit ZEN-033 / task TB-01).
KNOWN_PLACEHOLDER_SYNC_SECRETS = frozenset({
    "changeme",
    "change_me_shared_sync_secret",
    "dev-heartbeat-secret",
})

# `deploy/install.sh` writes `openssl rand -base64 32` (43 chars) — 32 is the floor.
SYNC_SECRET_MIN_LENGTH = 32


def is_placeholder_sync_secret(value: str | None) -> bool:
    """Whether a *non-empty* SYNC_SECRET is a known or obviously-fake value.

    Empty is not a placeholder: an unset secret leaves the control channel
    disabled rather than faking authentication, and is handled separately by
    `Settings.validate()`.
    """
    secret = (value or "").strip()
    if not secret:
        return False
    if secret.lower() in KNOWN_PLACEHOLDER_SYNC_SECRETS:
        return True
    upper = secret.upper()
    return upper.startswith("CHANGE_ME") or upper.startswith("CHANGEME")


def requote_url_password(url: str) -> str:
    """Return `url` with its password percent-encoded.

    The password ends at the LAST '@' of the authority (passwords may contain
    '@'); everything after it is host[:port][/path]. Unquoting first makes the
    function idempotent: '%40' and a literal '@' both end up as '%40'.
    """
    scheme, sep, rest = url.partition("://")
    if not sep or "@" not in rest:
        return url
    credentials, at, host_part = rest.rpartition("@")
    user, colon, password = credentials.partition(":")
    if not colon:
        return url
    return f"{scheme}{sep}{user}:{quote(unquote(password), safe='')}{at}{host_part}"


class Settings(BaseSettings):
    database_url: str = "postgresql://zenova_user:zenova_pass@localhost:5432/zenova_db"
    redis_url: str = "redis://localhost:6379/0"
    secret_key: str = ""
    algorithm: str = "HS256"
    access_token_expire_minutes: int = 30
    refresh_token_expire_days: int = 7
    environment: str = "development"
    bcrypt_rounds: int = 12
    allowed_origins: str = "http://localhost:3000,http://127.0.0.1:3000"
    login_rate_limit: int = 5
    login_rate_window_seconds: int = 300
    mfa_login_rate_limit: int = 10
    mfa_login_rate_window_seconds: int = 300

    @field_validator("database_url", "redis_url", mode="before")
    @classmethod
    def _encode_url_password(cls, v):
        """Percent-encode the password inside a DB/Redis URL.

        deploy/docker-compose.vps.yml builds DATABASE_URL from a raw
        DB_PASSWORD, so a password containing '@', ':', '/' or '#' shifted
        the host: DB_PASSWORD="Zenova@2026" produced
        postgresql://zenova:Zenova@2026@db:5432/... and SQLAlchemy failed with
        "could not translate host name \"2026@db\"". Encode the password part
        here; the result is idempotent for already-encoded values.
        """
        return requote_url_password(v) if isinstance(v, str) else v

    @field_validator("login_rate_limit", "mfa_login_rate_limit", mode="before")
    @classmethod
    def _empty_int_to_default(cls, v, info):
        """Compose env interpolation yields "" for unset vars — treat as unset."""
        if v is None or (isinstance(v, str) and not v.strip()):
            return cls.model_fields[info.field_name].default
        return v
    auth_rate_limit: int = 10
    auth_rate_window_seconds: int = 60
    api_rate_limit: int = 200
    api_rate_window_seconds: int = 60
    brute_force_max_per_ip: int = 120
    brute_force_max_per_id: int = 5
    brute_force_lockout_seconds: int = 900
    license_offline_grace_days: int = 45
    cookie_secure: bool = False
    build_id: str = "0"
    super_admin_phone: str = ""
    super_admin_email: str = ""
    master_setup_key: str = ""
    trusted_networks: str = ""  # Comma-separated CIDR: "192.168.0.0/16,10.0.0.0/8"
    trusted_proxies: str = ""  # Comma-separated IPs trusted for X-Forwarded-For
    rp_id: str = "localhost"   # WebAuthn Relying Party ID
    sync_secret: str = ""  # Shared secret for HMAC sync auth
    sync_clock_skew: int = 60  # Allowed clock skew in seconds for sync HMAC verification
    # ZEN-037: the legacy heartbeat signature (HMAC over school_code only) does
    # not bind server_id, timestamp or body, so it cannot authenticate a
    # request. It is kept only behind this explicit, default-OFF switch for a
    # fleet that still runs pre-timestamped school servers; enable it, migrate
    # the fleet, then leave it off.
    heartbeat_allow_legacy_hmac: bool = False

    smtp_host: str = ""
    smtp_port: int = 587
    smtp_username: str = ""
    smtp_password: str = ""
    email_from_name: str = "ZENOVA School"
    email_from_address: str = "noreply@zenova.com"

    telegram_webhook_base_url: str = ""
    password_recovery_code_ttl: int = 600
    archive_retention_attendance_days: int = 730
    archive_retention_notifications_days: int = 180
    archive_retention_audit_logs_days: int = 365
    archive_retention_sync_queue_days: int = 90

    db_pool_size: int = 10
    db_max_overflow: int = 20

    # On by default: a backup on a school server holds every student record.
    # The first backup creates an age key at BACKUP_KEY_DIR when no key is set.
    backup_encrypt_enabled: bool = True
    backup_encryption_key: str = ""
    # Where the generated age keypair lives. Empty = next to (not inside) the
    # backup directory. The identity file must also be copied off the server.
    backup_key_dir: str = ""
    # A school with no successful backup for this many hours raises a warning on
    # the Backup screen.
    backup_stale_hours: int = 36
    backup_cloud_url: str = ""
    backup_cloud_access_key: str = ""
    backup_cloud_secret_key: str = ""
    # Cloud uploads carry the whole database and send Basic-auth credentials.
    # Plain HTTP is refused unless this is explicitly enabled for a trusted link.
    backup_cloud_allow_insecure: bool = False
    # Where in-app backups (POST /backups) are written. Empty = the default
    # repo-relative services/data/backups. Deployments must point this at a
    # mounted persistent volume (BACKUP_DIR=/data/backups in compose) so
    # backups survive container replacement.
    backup_dir: str = ""
    # Path to the age/GPG *private* identity file used to DECRYPT encrypted
    # backups during restore. Encryption only needs the public recipient key
    # (backup_encryption_key); restore needs the private half on the server.
    backup_decrypt_identity_file: str = ""
    # Alias kept for the arena-side backup code paths/tests.
    backup_cloud_allow_http: bool = False  # credentials over plain HTTP are refused unless this is set

    jwt_private_key: str = ""
    jwt_public_key: str = ""

    base_url: str = "http://localhost:8000"
    # FORM-4: the org deployment has always passed `ZENOVA_LICENSE_SERVER`
    # (it is the name in docker-compose and the docs), while the Setting is
    # `license_server_url` (env `LICENSE_SERVER_URL`). That dual naming was
    # previously bridged only in compose — deployments that set only the
    # documented `ZENOVA_LICENSE_SERVER` silently fell back to the default
    # authority URL. `ZENOVA_LICENSE_SERVER` is now a first-class alias:
    # either env name populates the same field, `LICENSE_SERVER_URL` wins on
    # conflict, and `settings.license_server_url` keeps working in code.
    license_server_url: str = Field(
        default="https://superadmin.free.nf",
        validation_alias=AliasChoices(
            "LICENSE_SERVER_URL", "ZENOVA_LICENSE_SERVER"
        ),
    )
    # Ordered list of authority URLs, comma-separated (env `ZENOVA_AUTHORITY_URLS`),
    # e.g. "https://www.control.zenova.test,http://control.zenova.test:8001".
    # The school tries them in order (stable name first, LAN fallback second).
    # When empty, only `license_server_url` is used.
    authority_urls: str = Field(
        default="",
        validation_alias=AliasChoices("ZENOVA_AUTHORITY_URLS", "AUTHORITY_URLS"),
    )

    def authority_url_list(self) -> list[str]:
        """Authority base URLs in try order (deduplicated, without trailing slash)."""
        raw = [u.strip().rstrip("/") for u in (self.authority_urls or "").split(",")]
        urls = [u for u in raw if u]
        if not urls:
            fallback = (self.license_server_url or "").strip().rstrip("/")
            if fallback:
                urls = [fallback]
        seen: list[str] = []
        for url in urls:
            if url not in seen:
                seen.append(url)
        return seen
    # Control Center (fleet view + update channel). Empty disables both the
    # liveness report and update checks — a school with no Control Center must
    # behave exactly as before.
    control_center_url: str = ""
    school_id: str = ""
    chapa_api_url: str = "https://api.chapa.co/v1"
    feature_chapa: bool = False
    # ZEN-021: every optional/feature module gets an explicit kill switch per
    # the project architecture contract (AGENTS.md). Defaults are ON because
    # these modules already ship and work — a flag defaults to *current
    # behaviour*, and disabling one turns its API calls away and shows its
    # nav entries as “Coming Soon” (dormant code, not deleted code).
    feature_telebirr: bool = True
    feature_nfc: bool = True
    feature_qr: bool = True
    feature_library: bool = True
    feature_cafeteria: bool = True
    feature_ai: bool = True
    feature_sms: bool = True

    feature_push: bool = False
    fcm_project_id: str = ""
    fcm_credentials_json: str = ""
    # Overridable so a local test harness (backend/scripts/fcm_push_harness.py)
    # can point the relay at fake OAuth/FCM servers; defaults are the real ones.
    fcm_api_base_url: str = "https://fcm.googleapis.com"
    fcm_oauth_token_url: str = "https://oauth2.googleapis.com/token"

    payment_gateway: str = "chapa"
    payment_currency: str = "ETB"
    payment_platform_email: str = "platform@zenova.com"
    payment_invoice_prefix: str = "PINV-"
    attendance_utc_offset: int = 3
    attendance_window_start: str = "08:00"
    attendance_window_end: str = "10:00"
    db_password: str = ""

    @property
    def is_production(self) -> bool:
        return self.environment == "production"

    @property
    def docs_enabled(self) -> bool:
        """API docs are served only when ENVIRONMENT is set explicitly to a development value."""
        return "environment" in self.model_fields_set and self.environment.lower() in {
            "development", "dev", "test", "local",
        }

    def validate(self) -> None:
        if self.is_production:
            if self.secret_key in KNOWN_WEAK_KEYS:
                raise ValueError(
                    "SECRET_KEY is a known default — generate a strong key with:\n"
                    "  python -c \"import secrets; print(secrets.token_urlsafe(48))\""
                )
            if len(self.secret_key) < 32:
                raise ValueError("SECRET_KEY must be at least 32 characters")
            if self.cookie_secure is False:
                self.cookie_secure = True
            # SECURITY (B-4): plaintext backups in production are reported as unhealthy by
            # backup_status(). Warn here so the operator sees it at startup as well.
            if not (self.backup_encrypt_enabled and self.backup_encryption_key):
                warnings.warn(
                    "BACKUP_ENCRYPT_ENABLED with BACKUP_ENCRYPTION_KEY is not set: production "
                    "backups will be plaintext and backup_status reports them unhealthy.",
                    RuntimeWarning,
                )
        else:
            if self.secret_key in KNOWN_WEAK_KEYS or len(self.secret_key) < 32:
                warnings.warn(
                    "SECRET_KEY is weak or too short. "
                    "Generate a strong key for production with: "
                    "python -c \"import secrets; print(secrets.token_urlsafe(48))\"",
                    RuntimeWarning,
                )
        self._validate_sync_secret()
        # SECURITY (F-07): production must not run on the built-in default DB password.
        # Checked after SYNC_SECRET so a misconfigured secret is reported first.
        if (
            self.is_production
            and "zenova_pass" in self.database_url
            and "database_url" in self.model_fields_set
        ):
            raise ValueError(
                "DATABASE_URL uses the built-in default password; set DATABASE_URL with a unique "
                "database password in production"
            )

    def _validate_sync_secret(self) -> None:
        """Refuse a placeholder or unusable SYNC_SECRET (audit ZEN-033 / TB-01).

        SYNC_SECRET signs heartbeat and sync HMACs, so a value published in the
        repository authenticates nothing. Production fails fast on a known
        placeholder (and on anything shorter than SYNC_SECRET_MIN_LENGTH). An
        *empty* secret is fatal only when the control channel is configured
        (`CONTROL_CENTER_URL`) — a school that runs without one must keep
        booting exactly as before — and otherwise logs a loud warning.
        """
        hint = (
            "Generate one with:\n"
            "  python -c \"import secrets; print(secrets.token_urlsafe(48))\"\n"
            "and set the SAME value on every peer (school and org/CC)."
        )
        secret = (self.sync_secret or "").strip()
        if secret and is_placeholder_sync_secret(secret):
            message = (
                "SYNC_SECRET is a known placeholder value that is published in the "
                "repository — heartbeat and sync HMAC authentication would be "
                "worthless.\n" + hint
            )
            if self.is_production:
                raise ValueError(message)
            warnings.warn(message, RuntimeWarning)
            return
        if secret and len(secret) < SYNC_SECRET_MIN_LENGTH:
            message = (
                f"SYNC_SECRET is shorter than {SYNC_SECRET_MIN_LENGTH} characters.\n" + hint
            )
            if self.is_production:
                raise ValueError(message)
            warnings.warn(message, RuntimeWarning)
            return
        if secret:
            return
        if self.is_production:
            if (self.control_center_url or "").strip():
                raise ValueError(
                    "SYNC_SECRET must be set when CONTROL_CENTER_URL is configured: "
                    "heartbeat and sync traffic would otherwise be unauthenticated and "
                    "remote control could never reach this server.\n" + hint
                )
            warnings.warn(
                "SYNC_SECRET is not set — the licence-authority control channel will "
                "refuse heartbeats (503) and sync/heartbeat traffic is unsigned. Set "
                "SYNC_SECRET to the same value on both peers to enable remote control.",
                RuntimeWarning,
            )

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8")


# SECURITY (A-15): the old os.environ.setdefault("ENVIRONMENT", "development") here made
# "unset" look like "development", which turned the API docs on. The default is still
# "development" for the Settings object, but docs_enabled below requires an explicit value.
_settings_instance = None


def get_settings() -> Settings:
    global _settings_instance
    if _settings_instance is None:
        _settings_instance = Settings()
        try:
            _settings_instance.validate()
        except ValidationError as exc:
            raise RuntimeError(f"Invalid settings: {exc}") from exc
        except ValueError as exc:
            raise RuntimeError(str(exc)) from exc
    return _settings_instance


settings = get_settings()
