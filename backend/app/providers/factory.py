from functools import lru_cache

from app.core.config import get_settings
from app.providers.base import MarketDataProvider
from app.providers.external_provider import ExternalAuthorizedProvider
from app.providers.sample_provider import SampleDatasetProvider


@lru_cache
def get_market_data_provider() -> MarketDataProvider:
    settings = get_settings()
    if settings.market_data_provider == "external":
        return ExternalAuthorizedProvider(
            base_url=settings.external_provider_base_url,
            api_key=settings.external_provider_api_key,
            timeout_seconds=settings.external_provider_timeout_seconds,
            stale_threshold_seconds=settings.stale_data_threshold_seconds,
        )
    return SampleDatasetProvider()

