from abc import ABC, abstractmethod
from datetime import datetime, timezone
from typing import Any

from app.utils.market_session import get_market_session_info


class MarketDataProvider(ABC):
    """Abstract interface for authorized market data providers.

    Implementations must clearly report `is_mock`, `data_source`, health state,
    and snapshot timestamps so the UI never misrepresents sample data as live.
    """

    provider_name: str = "BASE"
    is_mock: bool = True

    @abstractmethod
    def health_check(self) -> dict[str, Any]:
        """Return connectivity, latency, rate-limit, and stale-data diagnostics."""

    @abstractmethod
    def list_instruments(self) -> list[dict[str, Any]]:
        """Return F&O-enabled indices and equities with available expiries."""

    @abstractmethod
    def get_dashboard_data(self) -> dict[str, Any]:
        """Return index quotes, global indicators, VIX, movers, and intraday series."""

    @abstractmethod
    def get_futures_oi(self, segment: str = "all", expiry_type: str = "current") -> list[dict[str, Any]]:
        """Return futures price & OI snapshots for index and stock contracts."""

    @abstractmethod
    def get_option_chain(self, symbol: str, expiry: str | None = None) -> dict[str, Any]:
        """Return raw strike-wise option chain data for the given instrument & expiry."""

    @abstractmethod
    def get_trending_oi_series(self, symbol: str, expiry: str | None = None, interval: str = "5m") -> dict[str, Any]:
        """Return intraday time-series of Call/Put OI changes."""

    @abstractmethod
    def get_historical_series(
        self,
        symbol: str,
        dataset_type: str = "oi",
        selected_date: str | None = None,
        interval: str = "15m",
    ) -> list[dict[str, Any]]:
        """Return historical OHLC, OI, option chain, or futures records."""

    @abstractmethod
    def get_additional_analytics(self, symbol: str, expiry: str | None = None) -> dict[str, Any]:
        """Return participant OI, FII/DII, EOD OI, breadth, and straddle/strangle series."""

    def build_meta(self, timestamp: datetime | None = None, is_stale: bool = False) -> dict[str, Any]:
        ts = timestamp or datetime.now(timezone.utc)
        if self.is_mock:
            label = "Sample Dataset (Development Only — Not Live Market Data)"
        else:
            label = f"Authorized Live Feed ({self.provider_name})"
        return {
            "is_mock": self.is_mock,
            "data_source": self.provider_name,
            "data_label": label,
            "provider_status": "HEALTHY" if not is_stale else "STALE",
            "is_stale": is_stale,
            "timestamp": ts,
            "market_session": get_market_session_info(ts),
        }

