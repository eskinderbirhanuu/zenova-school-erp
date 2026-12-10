from pydantic_settings import BaseSettings, SettingsConfigDict
from typing import Optional
import sys
import os


class Settings(BaseSettings):
    database_url: str = "sqlite:///./zenova_cloud.db"
    secret_key: str = "dev-secret-key-change-in-production-32chars"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 60
    license_private_key_path: str = ""
    license_public_key_path: str = ""
    super_admin_email: str = "super@zenova.app"
    super_admin_password: str = "dev-admin-pass-change-me"
    cors_origins: list[str] = ["http://localhost:3000"]
    heartbeat_secret: str = "dev-heartbeat-secret"

    model_config = SettingsConfigDict(
        env_file=".env",
        extra="ignore",
        case_sensitive=False
    )

    def __init__(self, **kwargs):
        super().__init__(**kwargs)
        if os.getenv("ENVIRONMENT") == "production":
            if self.secret_key.startswith("dev-"):
                print("FATAL: SECRET_KEY environment variable is required in production", file=sys.stderr)
                sys.exit(1)
            if self.super_admin_password.startswith("dev-"):
                print("FATAL: SUPER_ADMIN_PASSWORD environment variable is required in production", file=sys.stderr)
                sys.exit(1)
            if self.heartbeat_secret.startswith("dev-") or len(self.heartbeat_secret) < 16:
                print(
                    "FATAL: HEARTBEAT_SECRET must be a strong secret (>=16 chars) in production - "
                    "generate with: python -c \"import secrets; print(secrets.token_urlsafe(24))\"",
                    file=sys.stderr,
                )
                sys.exit(1)
            # CORS validation: warn if overly permissive
            if "*" in self.cors_origins:
                print(
                    "WARNING: CORS allow_origins contains wildcard '*'. "
                    "This allows any origin to make requests. "
                    "Set CORS_ORIGINS to specific production domains.",
                    file=sys.stderr,
                )
            if len(self.cors_origins) > 10:
                print(
                    f"WARNING: CORS allow_origins has {len(self.cors_origins)} entries. "
                    "Consider consolidating to specific production domains only.",
                    file=sys.stderr,
                )


settings = Settings()
