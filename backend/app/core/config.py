from functools import lru_cache
from pathlib import Path
from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

_ENV_FILE = Path(__file__).resolve().parents[2] / ".env"


class Settings(BaseSettings):
    """Application configuration loaded from environment variables."""

    model_config = SettingsConfigDict(
        env_file=str(_ENV_FILE),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "Smart Profit API"
    app_version: str = "1.0.0"
    environment: str = "development"
    debug: bool = True

    # PostgreSQL in production; SQLite fallback allowed for local dev/testing
    database_url: str = "sqlite:///./smart_profit.db"

    # Security
    jwt_secret_key: str = "dev-only-smart-profit-secret-change-in-production-64chars-min"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 60
    refresh_token_expire_days: int = 7

    # CORS
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"

    # Rate Limiting
    rate_limit_per_minute: int = 180

    # Google OAuth (Google Identity Services)
    google_client_id: str = ""

    # Market Data Provider
    market_data_provider: str = "sample"  # "sample" | "dhan" | "external"
    external_provider_base_url: str = ""
    external_provider_api_key: str = ""
    external_provider_timeout_seconds: int = 10
    stale_data_threshold_seconds: int = 180

    # DhanHQ v2 Live Data Credentials (https://web.dhan.co -> My Profile -> DhanHQ Trading APIs)
    dhan_client_id: str = ""
    dhan_access_token: str = ""
    dhan_pin: str = ""
    dhan_totp_secret: str = ""
    dhan_auto_renew_hours: float = 12.0
    dhan_base_url: str = "https://api.dhan.co/v2"
    dhan_timeout_seconds: int = 10

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @field_validator("market_data_provider")
    @classmethod
    def validate_provider(cls, value: str) -> str:
        normalized = value.strip().lower()
        if normalized not in {"sample", "dhan", "external"}:
            raise ValueError("market_data_provider must be 'sample', 'dhan', or 'external'")
        return normalized


@lru_cache
def get_settings() -> Settings:
    return Settings()

