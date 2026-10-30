import os
import sys

from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    database_url: str = "postgresql://zenova_cc:zenova_cc@localhost:5433/zenova_control"
    secret_key: str = "change-me-control-center-prod"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 60
    environment: str = "development"
    allowed_origins: str = "http://localhost:3001,http://127.0.0.1:3001"
    license_private_key_path: str = "/app/keys/private.pem"
    license_public_key_path: str = "/app/keys/public.pem"
    super_admin_email: str = "admin@zenova.app"
    super_admin_password: str = "change-me"
    # Optional bcrypt hash (passlib format). When set, SUPER_ADMIN_PASSWORD is
    # ignored and the hash is verified instead — avoids storing plaintext creds.
    super_admin_password_hash: str = ""
    update_storage_path: str = "/app/updates"
    metrics_retention_days: int = 90
    license_server_url: str = "http://localhost:8002"
    license_server_admin_email: str = "super@zenova.app"
    license_server_admin_password: str = "ChangeMe123!"

    model_config = SettingsConfigDict(
        env_file=".env",
        extra="ignore",
        case_sensitive=False
    )

    def __init__(self, **kwargs):
        super().__init__(**kwargs)
        # Fail fast in production with a known-default or low-entropy JWT secret —
        # with HS256 + a publicly-known key an attacker can forge an admin token
        # and take over the entire control center.
        env = os.getenv("ENVIRONMENT", self.environment)
        if env in ("production", "prod"):
            weak_keys = {
                "",
                "change-me-control-center-prod",
                "change-me",
                "dev-secret-key",
                "dev-secret-key-change-in-production-32chars",
                "your-super-secret-key-change-this-in-production",
                "super-secret",
            }
            if self.secret_key in weak_keys or len(self.secret_key or "") < 32:
                print(
                    "FATAL: SECRET_KEY environment variable is required in production — "
                    "generate with: python -c \"import secrets; print(secrets.token_urlsafe(48))\"",
                    file=sys.stderr,
                )
                sys.exit(1)
            # ZEN-036: SUPER_ADMIN_PASSWORD_HASH is the documented hash-only
            # mode (the plaintext value is then ignored at login). Enforcing a
            # plaintext minimum unconditionally made that mode unable to start.
            # Require the plaintext only when no hash is configured.
            password_hash = (self.super_admin_password_hash or "").strip()
            if not password_hash and len(self.super_admin_password or "") < 12:
                print(
                    "FATAL: SUPER_ADMIN_PASSWORD must be at least 12 characters in production "
                    "(or set SUPER_ADMIN_PASSWORD_HASH to use hash-only mode)",
                    file=sys.stderr,
                )
                sys.exit(1)
            # The Control Center authenticates to the licence authority with this
            # credential. The shipped default is published in source, so a
            # production deployment that never overrode it logs in upstream with a
            # public value — refuse to start instead of doing that silently.
            weak_license_passwords = {
                "",
                "change-me",
                "changeme",
                "ChangeMe123!",
                "change-me-license-server",
                "password",
                "super123",
                "admin123",
            }
            license_password = self.license_server_admin_password or ""
            if (
                license_password in weak_license_passwords
                # The shipped .env.cc.example uses a CHANGE_ME… placeholder; copying
                # it verbatim must not pass for a configured deployment.
                or license_password.upper().startswith("CHANGE_ME")
                or len(license_password) < 12
            ):
                print(
                    "FATAL: LICENSE_SERVER_ADMIN_PASSWORD is required in production — set it to "
                    "the licence server's admin password (at least 12 characters, not a "
                    "placeholder from .env.cc.example). The Control Center signs in to the "
                    "licence authority with it. Generate one with: python -c \"import secrets; "
                    "print(secrets.token_urlsafe(24))\"",
                    file=sys.stderr,
                )
                sys.exit(1)


settings = Settings()
