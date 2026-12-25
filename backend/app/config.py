import os
from pydantic import ValidationError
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
    auth_rate_limit: int = 10
    auth_rate_window_seconds: int = 60
    api_rate_limit: int = 200
    api_rate_window_seconds: int = 60
    brute_force_max_per_ip: int = 20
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

    backup_encrypt_enabled: bool = False
    backup_encryption_key: str = ""
    backup_cloud_url: str = ""
    backup_cloud_access_key: str = ""
    backup_cloud_secret_key: str = ""
    backup_cloud_allow_http: bool = False  # credentials over plain HTTP are refused unless this is set

    jwt_private_key: str = ""
    jwt_public_key: str = ""

    base_url: str = "http://localhost:8000"
    license_server_url: str = "https://superadmin.free.nf"
    chapa_api_url: str = "https://api.chapa.co/v1"
    feature_chapa: bool = False

    feature_push: bool = False
    fcm_project_id: str = ""
    fcm_credentials_json: str = ""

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
                import warnings
                warnings.warn(
                    "BACKUP_ENCRYPT_ENABLED with BACKUP_ENCRYPTION_KEY is not set: production "
                    "backups will be plaintext and backup_status reports them unhealthy.",
                    RuntimeWarning,
                )
            # SECURITY (F-07): production must not run on the built-in default DB password.
            if "zenova_pass" in self.database_url:
                raise ValueError(
                    "DATABASE_URL uses the built-in default password; set DATABASE_URL with a unique "
                    "database password in production"
                )
        else:
            if self.secret_key in KNOWN_WEAK_KEYS or len(self.secret_key) < 32:
                import warnings
                warnings.warn(
                    "SECRET_KEY is weak or too short. "
                    "Generate a strong key for production with: "
                    "python -c \"import secrets; print(secrets.token_urlsafe(48))\"",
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
