"""External authorized market data provider adapter.

Does NOT scrape or access unauthorized endpoints. Requires a valid configured
broker/data-vendor API base URL and API key. Handles timeouts, reconnection
state, rate-limit tracking, and stale-data detection gracefully.
"""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Any

import httpx

from app.core.errors import AppError
from app.providers.base import MarketDataProvider

logger = logging.getLogger(__name__)


class ExternalAuthorizedProvider(MarketDataProvider):
    provider_name = "AUTHORIZED_EXTERNAL"
    is_mock = False

    def __init__(self, base_url: str, api_key: str, timeout_seconds: int = 10, stale_threshold_seconds: int = 180):
        self.base_url = base_url.rstrip("/")
        self.api_key = api_key
        self.timeout_seconds = timeout_seconds
        self.stale_threshold_seconds = stale_threshold_seconds
        self.last_success_at: datetime | None = None
        self.last_error: str | None = None
        self.consecutive_failures: int = 0

    def _headers(self) -> dict[str, str]:
        return {
            "Authorization": f"Bearer {self.api_key}",
            "Accept": "application/json",
            "User-Agent": "SmartProfit/1.0",
        }

    def _is_configured(self) -> bool:
        return bool(self.base_url and self.api_key)

    def _request_json(self, path: str, params: dict[str, Any] | None = None) -> dict[str, Any]:
        if not self._is_configured():
            raise AppError(
                "External market data provider credentials are not configured. "
                "Set EXTERNAL_PROVIDER_BASE_URL and EXTERNAL_PROVIDER_API_KEY or switch to MARKET_DATA_PROVIDER=sample.",
                status_code=503,
                code="PROVIDER_NOT_CONFIGURED",
            )
        url = f"{self.base_url}{path}"
        try:
            with httpx.Client(timeout=self.timeout_seconds) as client:
                resp = client.get(url, headers=self._headers(), params=params)
                if resp.status_code == 429:
                    self.last_error = "Upstream provider rate limit reached"
                    raise AppError(self.last_error, status_code=429, code="PROVIDER_RATE_LIMITED")
                resp.raise_for_status()
                self.last_success_at = datetime.now(timezone.utc)
                self.consecutive_failures = 0
                self.last_error = None
                return resp.json()
        except AppError:
            self.consecutive_failures += 1
            raise
        except httpx.HTTPError as exc:
            self.consecutive_failures += 1
            self.last_error = str(exc)
            logger.warning("External provider request failed (%s): %s", url, exc)
            raise AppError(
                "Authorized market data provider is temporarily unreachable.",
                status_code=502,
                code="PROVIDER_UNAVAILABLE",
            ) from exc

    def health_check(self) -> dict[str, Any]:
        configured = self._is_configured()
        now = datetime.now(timezone.utc)
        is_stale = True
        if self.last_success_at:
            is_stale = (now - self.last_success_at).total_seconds() > self.stale_threshold_seconds
        return {
            "provider": self.provider_name,
            "is_mock": False,
            "configured": configured,
            "status": "NOT_CONFIGURED" if not configured else ("HEALTHY" if not is_stale else "STALE"),
            "is_stale": is_stale,
            "last_success_at": self.last_success_at.isoformat() if self.last_success_at else None,
            "last_error": self.last_error,
            "consecutive_failures": self.consecutive_failures,
            "stale_threshold_seconds": self.stale_threshold_seconds,
        }

    def list_instruments(self) -> list[dict[str, Any]]:
        return self._request_json("/instruments").get("data", [])

    def get_dashboard_data(self) -> dict[str, Any]:
        return self._request_json("/dashboard")

    def get_futures_oi(self, segment: str = "all", expiry_type: str = "current") -> list[dict[str, Any]]:
        return self._request_json("/futures-oi", {"segment": segment, "expiry_type": expiry_type}).get("data", [])

    def get_option_chain(self, symbol: str, expiry: str | None = None) -> dict[str, Any]:
        return self._request_json(f"/option-chain/{symbol}", {"expiry": expiry} if expiry else None)

    def get_trending_oi_series(self, symbol: str, expiry: str | None = None, interval: str = "5m") -> dict[str, Any]:
        return self._request_json(f"/trending-oi/{symbol}", {"expiry": expiry, "interval": interval})

    def get_historical_series(
        self,
        symbol: str,
        dataset_type: str = "oi",
        selected_date: str | None = None,
        interval: str = "15m",
    ) -> list[dict[str, Any]]:
        return self._request_json(
            f"/historical/{symbol}",
            {"dataset_type": dataset_type, "date": selected_date, "interval": interval},
        ).get("data", [])

    def get_additional_analytics(self, symbol: str, expiry: str | None = None) -> dict[str, Any]:
        return self._request_json(f"/analytics/{symbol}", {"expiry": expiry} if expiry else None)

