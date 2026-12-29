from __future__ import annotations

from pathlib import Path
from threading import RLock

from app.core.config import get_settings
from app.providers.base import MarketDataProvider
from app.providers.dhan_provider import DhanMarketDataProvider
from app.providers.external_provider import ExternalAuthorizedProvider
from app.providers.sample_provider import SampleDatasetProvider

_lock = RLock()
_active_provider: MarketDataProvider | None = None


def _build_dhan_provider(
    client_id: str | None = None,
    access_token: str | None = None,
    pin: str | None = None,
    totp_secret: str | None = None,
) -> DhanMarketDataProvider:
    settings = get_settings()
    resolved_cid = (client_id if client_id is not None else settings.dhan_client_id).strip()
    resolved_token = (access_token if access_token is not None else settings.dhan_access_token).strip()
    resolved_pin = (pin if pin is not None else settings.dhan_pin).strip()
    resolved_totp = (totp_secret if totp_secret is not None else settings.dhan_totp_secret).strip()

    def _on_refreshed(new_token: str) -> None:
        persist_dhan_env(
            client_id=resolved_cid,
            access_token=new_token,
            provider_mode="dhan",
        )
        get_settings.cache_clear()

    return DhanMarketDataProvider(
        client_id=resolved_cid,
        access_token=resolved_token,
        base_url=settings.dhan_base_url,
        timeout_seconds=settings.dhan_timeout_seconds,
        stale_threshold_seconds=settings.stale_data_threshold_seconds,
        pin=resolved_pin,
        totp_secret=resolved_totp,
        on_token_refreshed=_on_refreshed,
    )


def _build_initial_provider() -> MarketDataProvider:
    settings = get_settings()
    if settings.market_data_provider == "dhan":
        return _build_dhan_provider()
    if settings.market_data_provider == "external":
        return ExternalAuthorizedProvider(
            base_url=settings.external_provider_base_url,
            api_key=settings.external_provider_api_key,
            timeout_seconds=settings.external_provider_timeout_seconds,
            stale_threshold_seconds=settings.stale_data_threshold_seconds,
        )
    return SampleDatasetProvider()


def get_market_data_provider() -> MarketDataProvider:
    global _active_provider
    with _lock:
        if _active_provider is None:
            _active_provider = _build_initial_provider()
        return _active_provider


def set_active_provider(provider: MarketDataProvider) -> MarketDataProvider:
    global _active_provider
    with _lock:
        _active_provider = provider
        return _active_provider


def persist_dhan_env(
    client_id: str,
    access_token: str,
    provider_mode: str = "dhan",
    pin: str | None = None,
    totp_secret: str | None = None,
) -> None:
    """Persist DhanHQ credentials into backend/.env (local machine only, gitignored)."""
    env_path = Path(__file__).resolve().parents[2] / ".env"
    existing_lines: list[str] = []
    if env_path.exists():
        existing_lines = env_path.read_text(encoding="utf-8").splitlines()

    updates: dict[str, str] = {
        "MARKET_DATA_PROVIDER": provider_mode,
        "DHAN_CLIENT_ID": client_id.strip(),
        "DHAN_ACCESS_TOKEN": access_token.strip(),
    }
    if pin is not None:
        updates["DHAN_PIN"] = pin.strip()
    if totp_secret is not None:
        updates["DHAN_TOTP_SECRET"] = totp_secret.strip()
    seen: set[str] = set()
    new_lines: list[str] = []
    for line in existing_lines:
        stripped = line.strip()
        if "=" in stripped and not stripped.startswith("#"):
            key = stripped.split("=", 1)[0].strip()
            if key in updates:
                new_lines.append(f"{key}={updates[key]}")
                seen.add(key)
                continue
        new_lines.append(line)

    for key, val in updates.items():
        if key not in seen:
            new_lines.append(f"{key}={val}")

    env_path.write_text("\n".join(new_lines) + "\n", encoding="utf-8")


def switch_market_data_provider(mode: str) -> MarketDataProvider:
    norm = mode.strip().lower()
    settings = get_settings()
    if norm == "sample":
        return set_active_provider(SampleDatasetProvider())
    if norm == "dhan":
        return set_active_provider(_build_dhan_provider())
    if norm == "external":
        return set_active_provider(
            ExternalAuthorizedProvider(
                base_url=settings.external_provider_base_url,
                api_key=settings.external_provider_api_key,
                timeout_seconds=settings.external_provider_timeout_seconds,
                stale_threshold_seconds=settings.stale_data_threshold_seconds,
            )
        )
    raise ValueError("Provider mode must be 'sample', 'dhan', or 'external'")
