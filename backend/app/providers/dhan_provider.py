"""Official DhanHQ v2 Live Market Data Provider.

Connects ONLY to official documented DhanHQ v2 REST endpoints:
  - GET  /v2/profile                  (token verification)
  - GET  /v2/fundlimit                (account limit check)
  - POST /v2/marketfeed/quote         (live LTP, OHLC, Volume, OI)
  - POST /v2/optionchain/expirylist   (active expiry dates)
  - POST /v2/optionchain              (live Option Chain with OI, IV, Greeks, Bid/Ask)
  - POST /v2/charts/historical        (daily historical OHLCV + OI candles)
  - POST /v2/charts/intraday          (historical intraday OHLCV + OI candles)

Never leaks access tokens in responses or logs. Includes short TTL caching
to avoid hitting DhanHQ API rate limits during multi-widget polling.
"""

from __future__ import annotations

import json
import logging
import threading
import time
from collections.abc import Callable
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any

import httpx

from app.core.errors import AppError
from app.providers.base import MarketDataProvider
from app.providers.dhan_auth import (
    generate_dhan_access_token_with_totp,
    renew_dhan_access_token,
)
from app.services.oi_engine import (
    calculate_max_pain,
    calculate_pcr,
    classify_buildup,
    find_atm_strike,
    interpret_trending_oi,
    safe_pct_change,
)
from app.utils.market_session import get_market_session_info

logger = logging.getLogger(__name__)


# Official DhanHQ security IDs (verify against Dhan Instrument Master CSV if exchanges update IDs)
DHAN_INDEX_MAP: list[dict[str, Any]] = [
    {"symbol": "NIFTY", "name": "NIFTY 50", "sector": "Benchmark", "security_id": 13, "seg": "IDX_I", "lot_size": 75, "strike_step": 50.0},
    {"symbol": "BANKNIFTY", "name": "NIFTY BANK", "sector": "Banking", "security_id": 25, "seg": "IDX_I", "lot_size": 30, "strike_step": 100.0},
    {"symbol": "FINNIFTY", "name": "NIFTY FIN SERVICE", "sector": "Financials", "security_id": 27, "seg": "IDX_I", "lot_size": 65, "strike_step": 50.0},
    {"symbol": "MIDCPNIFTY", "name": "NIFTY MIDCAP SELECT", "sector": "Midcap", "security_id": 442, "seg": "IDX_I", "lot_size": 120, "strike_step": 25.0},
]

# Common NSE equity security IDs on DhanHQ (NSE_EQ)
DHAN_EQUITY_MAP: list[dict[str, Any]] = [
    {"symbol": "RELIANCE", "name": "Reliance Industries", "sector": "Energy", "security_id": 2885, "seg": "NSE_EQ", "lot_size": 250, "strike_step": 20.0},
    {"symbol": "HDFCBANK", "name": "HDFC Bank Ltd", "sector": "Banking", "security_id": 1333, "seg": "NSE_EQ", "lot_size": 550, "strike_step": 10.0},
    {"symbol": "ICICIBANK", "name": "ICICI Bank Ltd", "sector": "Banking", "security_id": 4963, "seg": "NSE_EQ", "lot_size": 700, "strike_step": 10.0},
    {"symbol": "TCS", "name": "Tata Consultancy Services", "sector": "IT", "security_id": 11536, "seg": "NSE_EQ", "lot_size": 175, "strike_step": 50.0},
    {"symbol": "INFY", "name": "Infosys Ltd", "sector": "IT", "security_id": 1594, "seg": "NSE_EQ", "lot_size": 400, "strike_step": 20.0},
    {"symbol": "SBIN", "name": "State Bank of India", "sector": "Banking", "security_id": 3045, "seg": "NSE_EQ", "lot_size": 750, "strike_step": 10.0},
    {"symbol": "LT", "name": "Larsen & Toubro", "sector": "Infrastructure", "security_id": 11483, "seg": "NSE_EQ", "lot_size": 150, "strike_step": 50.0},
    {"symbol": "AXISBANK", "name": "Axis Bank Ltd", "sector": "Banking", "security_id": 5900, "seg": "NSE_EQ", "lot_size": 625, "strike_step": 10.0},
    {"symbol": "ITC", "name": "ITC Ltd", "sector": "FMCG", "security_id": 1660, "seg": "NSE_EQ", "lot_size": 1600, "strike_step": 5.0},
    {"symbol": "BHARTIARTL", "name": "Bharti Airtel Ltd", "sector": "Telecom", "security_id": 10604, "seg": "NSE_EQ", "lot_size": 475, "strike_step": 20.0},
    {"symbol": "KOTAKBANK", "name": "Kotak Mahindra Bank", "sector": "Banking", "security_id": 1922, "seg": "NSE_EQ", "lot_size": 400, "strike_step": 10.0},
    {"symbol": "ADANIENT", "name": "Adani Enterprises", "sector": "Metals", "security_id": 25, "seg": "NSE_EQ", "lot_size": 300, "strike_step": 50.0},
]

# India VIX index security ID on DhanHQ
INDIA_VIX_SECURITY_ID = 21

_FNO_UNIVERSE_PATH = Path(__file__).resolve().parent.parent / "data" / "dhan_fno_universe.json"


def _load_dhan_fno_universe() -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """Load the full active Dhan F&O underlying universe (10 indices + 218+ stocks).

    Falls back cleanly to the built-in curated list if the snapshot file is absent.
    """
    try:
        if _FNO_UNIVERSE_PATH.exists():
            raw = json.loads(_FNO_UNIVERSE_PATH.read_text(encoding="utf-8"))
            indices = raw.get("indices") or []
            stocks = raw.get("stocks") or []
            if indices and stocks:
                # Preserve curated metadata (sector labels, verified IDs) where available
                idx_override = {s["symbol"]: s for s in DHAN_INDEX_MAP}
                eq_override = {s["symbol"]: s for s in DHAN_EQUITY_MAP}
                merged_idx = [
                    {**item, **idx_override.get(item["symbol"], {}), "exchange": item.get("exchange", "NSE"), "instrument_type": "INDEX"}
                    for item in indices
                ]
                merged_eq = [
                    {**item, **eq_override.get(item["symbol"], {}), "exchange": item.get("exchange", "NSE"), "instrument_type": "EQUITY"}
                    for item in stocks
                ]
                return merged_idx, merged_eq
    except Exception as exc:
        logger.warning("Failed to load Dhan F&O universe snapshot: %s", exc)
    return (
        [{**s, "exchange": "NSE", "instrument_type": "INDEX"} for s in DHAN_INDEX_MAP],
        [{**s, "exchange": "NSE", "instrument_type": "EQUITY"} for s in DHAN_EQUITY_MAP],
    )


DHAN_FNO_INDICES, DHAN_FNO_STOCKS = _load_dhan_fno_universe()


def _mask_secret(value: str) -> str:
    v = value.strip()
    if not v:
        return ""
    if len(v) <= 4:
        return "•" * len(v)
    return f"{'•' * min(6, len(v) - 4)}{v[-4:]}"


class DhanMarketDataProvider(MarketDataProvider):
    provider_name = "DHAN_LIVE"
    is_mock = False

    def __init__(
        self,
        client_id: str,
        access_token: str,
        base_url: str = "https://api.dhan.co/v2",
        timeout_seconds: int = 10,
        stale_threshold_seconds: int = 180,
        pin: str = "",
        totp_secret: str = "",
        on_token_refreshed: Callable[[str], None] | None = None,
    ) -> None:
        self.client_id = client_id.strip()
        self.access_token = access_token.strip()
        self.pin = pin.strip()
        self.totp_secret = totp_secret.strip()
        self._on_token_refreshed = on_token_refreshed
        self.base_url = base_url.rstrip("/")
        self.timeout_seconds = timeout_seconds
        self.stale_threshold_seconds = stale_threshold_seconds

        self.last_success_at: datetime | None = None
        self.last_error: str | None = None
        self.consecutive_failures: int = 0
        self.account_name: str | None = None
        self.data_plan: str | None = None
        self.data_validity: str | None = None
        self.last_token_refresh_at: datetime | None = None
        self.last_token_refresh_mode: str | None = None
        self._token_lock = threading.Lock()

        self._spec_map: dict[str, dict[str, Any]] = {
            **{s["symbol"]: {**s, "instrument_type": "EQUITY"} for s in DHAN_FNO_STOCKS},
            **{s["symbol"]: {**s, "instrument_type": "INDEX"} for s in DHAN_FNO_INDICES},
            **{s["symbol"]: {**s, "instrument_type": "EQUITY"} for s in DHAN_EQUITY_MAP},
            **{s["symbol"]: {**s, "instrument_type": "INDEX"} for s in DHAN_INDEX_MAP},
        }
        self._cache: dict[str, tuple[float, Any]] = {}
        self._stale_cache: dict[str, Any] = {}
        self._http_lock = threading.Lock()
        self._last_call_by_group: dict[str, float] = {}

    def _is_configured(self) -> bool:
        return bool(self.client_id and (self.access_token or (self.pin and self.totp_secret)))

    @property
    def auto_login_configured(self) -> bool:
        return bool(self.client_id and self.pin and self.totp_secret)

    def _apply_new_token(self, new_token: str, mode: str) -> None:
        self.access_token = new_token.strip()
        self.last_token_refresh_at = datetime.now(timezone.utc)
        self.last_token_refresh_mode = mode
        self.last_error = None
        self.consecutive_failures = 0
        if self._on_token_refreshed is not None:
            try:
                self._on_token_refreshed(self.access_token)
            except Exception as exc:
                logger.warning("Failed to persist refreshed Dhan token: %s", exc)

    def generate_access_token_totp(self) -> dict[str, Any]:
        """Generate a fresh 24h DhanHQ JWT via Client ID + PIN + TOTP secret."""
        with self._token_lock:
            res = generate_dhan_access_token_with_totp(
                client_id=self.client_id,
                pin=self.pin,
                totp_secret=self.totp_secret,
                timeout_seconds=self.timeout_seconds,
            )
            self._apply_new_token(res["access_token"], "TOTP_AUTO_LOGIN")
            return {
                "renewed": True,
                "mode": "TOTP_AUTO_LOGIN",
                "expiry_time": res.get("expiry_time"),
                "client_id_masked": _mask_secret(self.client_id),
            }

    def renew_access_token(self, allow_totp_fallback: bool = True) -> dict[str, Any]:
        """Extend the active JWT via /v2/RenewToken, falling back to TOTP if configured."""
        with self._token_lock:
            renew_err: AppError | None = None
            if self.access_token:
                try:
                    res = renew_dhan_access_token(
                        client_id=self.client_id,
                        access_token=self.access_token,
                        base_url=self.base_url,
                        timeout_seconds=self.timeout_seconds,
                    )
                    self._apply_new_token(res["access_token"], "RENEW_TOKEN")
                    return {
                        "renewed": True,
                        "mode": "RENEW_TOKEN",
                        "expiry_time": res.get("expiry_time"),
                        "client_id_masked": _mask_secret(self.client_id),
                    }
                except AppError as exc:
                    renew_err = exc
                    logger.info("Dhan RenewToken failed (%s); checking TOTP fallback", exc.code)

            if allow_totp_fallback and self.auto_login_configured:
                res = generate_dhan_access_token_with_totp(
                    client_id=self.client_id,
                    pin=self.pin,
                    totp_secret=self.totp_secret,
                    timeout_seconds=self.timeout_seconds,
                )
                self._apply_new_token(res["access_token"], "TOTP_AUTO_LOGIN")
                return {
                    "renewed": True,
                    "mode": "TOTP_AUTO_LOGIN",
                    "expiry_time": res.get("expiry_time"),
                    "client_id_masked": _mask_secret(self.client_id),
                }

            if renew_err is not None:
                raise renew_err
            raise AppError(
                "No active Dhan token to renew and TOTP Auto-Login is not configured.",
                status_code=400,
                code="DHAN_RENEW_UNAVAILABLE",
            )

    def _headers(self) -> dict[str, str]:
        return {
            "Content-Type": "application/json",
            "Accept": "application/json",
            "client-id": self.client_id,
            "access-token": self.access_token,
            "User-Agent": "SmartProfit/1.0",
        }

    def _cache_get(self, key: str, ttl_seconds: float) -> Any | None:
        entry = self._cache.get(key)
        if not entry:
            return None
        ts, val = entry
        if (time.monotonic() - ts) < ttl_seconds:
            return val
        return None

    def _cache_set(self, key: str, value: Any) -> None:
        self._cache[key] = (time.monotonic(), value)
        self._stale_cache[key] = value

    def _rate_group_interval(self, path: str) -> tuple[str, float]:
        if path.startswith("/optionchain"):
            return ("optionchain", 3.2)
        if path.startswith("/marketfeed"):
            return ("marketfeed", 1.2)
        if path.startswith("/charts"):
            return ("charts", 0.5)
        return ("default", 0.35)

    def _request(
        self,
        method: str,
        path: str,
        json_body: dict[str, Any] | None = None,
        retry_on_429: bool = True,
        retry_on_401: bool = True,
    ) -> dict[str, Any]:
        if not self._is_configured():
            raise AppError(
                "DhanHQ credentials are not configured. Set DHAN_CLIENT_ID and DHAN_ACCESS_TOKEN in backend/.env "
                "or connect via Settings -> Dhan Live Data Connection.",
                status_code=503,
                code="DHAN_NOT_CONFIGURED",
            )
        # If no JWT is present yet but TOTP auto-login is configured, generate one proactively
        if not self.access_token and self.auto_login_configured:
            self.generate_access_token_totp()

        url = f"{self.base_url}{path}"
        group, min_gap = self._rate_group_interval(path)

        with self._http_lock:
            now = time.monotonic()
            last = self._last_call_by_group.get(group, 0.0)
            wait = min_gap - (now - last)
            if wait > 0:
                time.sleep(min(wait, 4.0))

            try:
                with httpx.Client(timeout=self.timeout_seconds) as client:
                    resp = client.request(method, url, headers=self._headers(), json=json_body)
                    self._last_call_by_group[group] = time.monotonic()
                    if resp.status_code in (401, 403):
                        body_txt = resp.text.lower()
                        if "806" in body_txt or "not subscribed" in body_txt or "data api" in body_txt:
                            self.last_error = (
                                "DhanHQ Data APIs subscription is NOT active on this account (error 806 / DH-902). "
                                "Activate Data APIs at web.dhan.co -> My Profile -> DhanHQ Trading APIs."
                            )
                            self.consecutive_failures += 1
                            raise AppError(self.last_error, status_code=403, code="DHAN_DATA_PLAN_REQUIRED")
                        # Transparently regenerate JWT via TOTP and retry once on expiry
                        if resp.status_code == 401 and retry_on_401 and self.auto_login_configured:
                            logger.info("Dhan JWT expired (401); attempting automatic TOTP token refresh")
                            self.generate_access_token_totp()
                            resp = client.request(method, url, headers=self._headers(), json=json_body)
                            self._last_call_by_group[group] = time.monotonic()
                            if resp.status_code == 200:
                                self.last_success_at = datetime.now(timezone.utc)
                                self.consecutive_failures = 0
                                self.last_error = None
                                return resp.json()
                        self.last_error = "Dhan access token invalid or expired (Dhan JWT tokens expire every 24h)."
                        self.consecutive_failures += 1
                        raise AppError(self.last_error, status_code=401, code="DHAN_AUTH_FAILED")
                    if resp.status_code == 429:
                        body_txt = resp.text.lower()
                        if "806" in body_txt or "not subscribed" in body_txt:
                            self.last_error = (
                                "DhanHQ Data APIs subscription is NOT active on this account. "
                                "Activate Data APIs at web.dhan.co -> My Profile -> DhanHQ Trading APIs."
                            )
                            self.consecutive_failures += 1
                            raise AppError(self.last_error, status_code=403, code="DHAN_DATA_PLAN_REQUIRED")
                        if retry_on_429:
                            time.sleep(min_gap)
                            resp = client.request(method, url, headers=self._headers(), json=json_body)
                            self._last_call_by_group[group] = time.monotonic()
                        if resp.status_code == 429:
                            self.last_error = "Dhan API rate limit reached (1 req/sec quote, 1 req/3s option chain). Using cached live data when available."
                            self.consecutive_failures += 1
                            raise AppError(self.last_error, status_code=429, code="DHAN_RATE_LIMITED")
                    resp.raise_for_status()
                    self.last_success_at = datetime.now(timezone.utc)
                    self.consecutive_failures = 0
                    self.last_error = None
                    return resp.json()
            except AppError:
                raise
            except httpx.HTTPError as exc:
                self._last_call_by_group[group] = time.monotonic()
                self.consecutive_failures += 1
                self.last_error = f"Dhan API unreachable: {exc.__class__.__name__}"
                logger.warning("DhanHQ request failed (%s %s): %s", method, path, exc)
                raise AppError(
                    "DhanHQ API is temporarily unreachable. Check network and credentials.",
                    status_code=502,
                    code="DHAN_UNAVAILABLE",
                ) from exc

    def verify_connection(self) -> dict[str, Any]:
        """Validate DhanHQ credentials against GET /v2/profile and /v2/fundlimit."""
        profile = self._request("GET", "/profile")
        fund_summary: dict[str, Any] = {}
        try:
            fund_summary = self._request("GET", "/fundlimit")
        except AppError:
            fund_summary = {}
        self.account_name = str(profile.get("dhanClientId") or self.client_id)
        self.data_plan = str(profile.get("dataPlan") or "Unknown")
        self.data_validity = str(profile.get("dataValidity") or "")
        return {
            "verified": True,
            "client_id_masked": _mask_secret(self.client_id),
            "token_validity": profile.get("tokenValidity"),
            "active_segment": profile.get("activeSegment"),
            "data_plan": self.data_plan,
            "data_validity": self.data_validity,
            "available_balance": fund_summary.get("availabelBalance"),
        }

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
            "client_id_masked": _mask_secret(self.client_id) if configured else "",
            "auto_login_configured": self.auto_login_configured,
            "last_token_refresh_at": self.last_token_refresh_at.isoformat() if self.last_token_refresh_at else None,
            "last_token_refresh_mode": self.last_token_refresh_mode,
            "data_plan": self.data_plan,
            "data_validity": self.data_validity,
            "status": "NOT_CONFIGURED" if not configured else ("HEALTHY" if not is_stale else "READY_AWAITING_CALL" if not self.last_success_at else "STALE"),
            "is_stale": is_stale if self.last_success_at else False,
            "last_success_at": self.last_success_at.isoformat() if self.last_success_at else None,
            "last_error": self.last_error,
            "consecutive_failures": self.consecutive_failures,
            "stale_threshold_seconds": self.stale_threshold_seconds,
        }

    def _get_spec(self, symbol: str) -> dict[str, Any]:
        sym = symbol.upper().replace(" ", "")
        if sym in {"INDIAVIX", "VIX"}:
            return {
                "symbol": "INDIAVIX",
                "name": "India VIX",
                "instrument_type": "INDEX",
                "sector": "Volatility",
                "security_id": INDIA_VIX_SECURITY_ID,
                "seg": "IDX_I",
                "lot_size": 1,
                "strike_step": 1.0,
            }
        return self._spec_map.get(sym, self._spec_map["NIFTY"])

    def _fetch_expiry_list(self, symbol: str) -> list[str]:
        spec = self._get_spec(symbol)
        cache_key = f"exp:{spec['symbol']}"
        cached = self._cache_get(cache_key, ttl_seconds=600.0)
        if cached is not None:
            return cached
        try:
            res = self._request(
                "POST",
                "/optionchain/expirylist",
                {"UnderlyingScrip": int(spec["security_id"]), "UnderlyingSeg": spec["seg"]},
            )
            expiries = [str(e) for e in (res.get("data") or [])]
            if expiries:
                self._cache_set(cache_key, expiries)
            return expiries
        except AppError as exc:
            if exc.code == "DHAN_RATE_LIMITED" and cache_key in self._stale_cache:
                return self._stale_cache[cache_key]
            raise

    def _fetch_quotes(self, payload: dict[str, list[int]]) -> dict[str, dict[str, Any]]:
        cache_key = f"quotes:{sorted((k, tuple(v)) for k, v in payload.items())}"
        cached = self._cache_get(cache_key, ttl_seconds=12.0)
        if cached is not None:
            return cached
        try:
            res = self._request("POST", "/marketfeed/quote", payload)
            data = res.get("data") or {}
            self._cache_set(cache_key, data)
            return data
        except AppError as exc:
            if exc.code in {"DHAN_RATE_LIMITED", "DHAN_UNAVAILABLE"} and cache_key in self._stale_cache:
                return self._stale_cache[cache_key]
            raise

    def list_instruments(self) -> list[dict[str, Any]]:
        out: list[dict[str, Any]] = []
        nifty_expiries: list[str] = []
        try:
            nifty_expiries = self._fetch_expiry_list("NIFTY")
        except AppError:
            nifty_expiries = []

        fallback_exp = (date.today() + timedelta(days=7)).isoformat()
        exps = nifty_expiries[:4] if nifty_expiries else [fallback_exp]

        for item in DHAN_FNO_INDICES + DHAN_FNO_STOCKS:
            inst_type = item.get("instrument_type", "EQUITY")
            out.append({
                "symbol": item["symbol"],
                "name": item["name"],
                "exchange": item.get("exchange", "NSE"),
                "instrument_type": inst_type,
                "sector": item.get("sector", "Index" if inst_type == "INDEX" else "F&O Stock"),
                "lot_size": item.get("lot_size", 1),
                "strike_step": item.get("strike_step", 10.0),
                "expiries": exps,
                "current_expiry": exps[0],
                "next_expiry": exps[1] if len(exps) > 1 else exps[0],
            })
        return out

    def get_dashboard_data(self) -> dict[str, Any]:
        idx_ids = [s["security_id"] for s in DHAN_INDEX_MAP] + [INDIA_VIX_SECURITY_ID]
        eq_ids = [s["security_id"] for s in DHAN_EQUITY_MAP]
        quotes = self._fetch_quotes({"IDX_I": idx_ids, "NSE_EQ": eq_ids})
        idx_quotes = quotes.get("IDX_I") or {}
        eq_quotes = quotes.get("NSE_EQ") or {}

        indices_out: list[dict[str, Any]] = []
        for spec in DHAN_INDEX_MAP:
            q = idx_quotes.get(str(spec["security_id"])) or {}
            ohlc = q.get("ohlc") or {}
            ltp = float(q.get("last_price") or ohlc.get("close") or 0.0)
            prev_c = float(ohlc.get("close") or ltp)
            chg = round(ltp - prev_c, 2)
            chg_pct = safe_pct_change(chg, prev_c)
            indices_out.append({
                "symbol": spec["symbol"],
                "name": spec["name"],
                "spot_price": round(ltp, 2),
                "prev_close": round(prev_c, 2),
                "open_price": round(float(ohlc.get("open") or ltp), 2),
                "high_price": round(float(ohlc.get("high") or ltp), 2),
                "low_price": round(float(ohlc.get("low") or ltp), 2),
                "change": chg,
                "change_pct": chg_pct,
                "volume": int(q.get("volume") or 0),
                "pcr": 1.0,
                "total_call_oi": 0,
                "total_put_oi": 0,
                "sentiment": "Bullish" if chg >= 0 else "Bearish",
                "sparkline": [round(prev_c, 2), round(ltp, 2)],
            })

        vix_q = idx_quotes.get(str(INDIA_VIX_SECURITY_ID)) or {}
        vix_ohlc = vix_q.get("ohlc") or {}
        vix_val = float(vix_q.get("last_price") or vix_ohlc.get("close") or 0.0)
        vix_prev = float(vix_ohlc.get("close") or vix_val)
        vix_chg = round(vix_val - vix_prev, 2)

        movers: list[dict[str, Any]] = []
        advances = 0
        declines = 0
        unchanged = 0
        for spec in DHAN_EQUITY_MAP:
            q = eq_quotes.get(str(spec["security_id"])) or {}
            ohlc = q.get("ohlc") or {}
            ltp = float(q.get("last_price") or ohlc.get("close") or 0.0)
            prev_c = float(ohlc.get("close") or ltp)
            chg = round(ltp - prev_c, 2)
            chg_pct = safe_pct_change(chg, prev_c)
            if chg > 0:
                advances += 1
            elif chg < 0:
                declines += 1
            else:
                unchanged += 1
            movers.append({
                "symbol": spec["symbol"],
                "name": spec["name"],
                "ltp": round(ltp, 2),
                "change_pct": chg_pct,
                "oi_change_pct": 0.0,
                "buildup_type": "Long Build-up" if chg >= 0 else "Short Build-up",
                "volume": int(q.get("volume") or 0),
            })

        movers_sorted = sorted(movers, key=lambda x: x["change_pct"], reverse=True)
        total_eq = max(1, advances + declines + unchanged)
        score = round((advances / total_eq) * 100.0, 1)

        return {
            "indices": indices_out,
            "global_markets": [],  # DhanHQ covers Indian exchanges; global markets intentionally omitted when live
            "advances": advances,
            "declines": declines,
            "unchanged": unchanged,
            "india_vix": {
                "value": round(vix_val, 2),
                "change": vix_chg,
                "change_pct": safe_pct_change(vix_chg, vix_prev),
                "prev_close": round(vix_prev, 2),
                "regime": "Low Volatility" if vix_val < 14 else ("Moderate" if vix_val < 20 else "Elevated"),
            },
            "market_sentiment": {
                "score": score,
                "label": "Bullish" if score >= 58 else ("Bearish" if score <= 42 else "Neutral"),
                "pcr_contribution": 0.0,
                "breadth_contribution": round(score, 1),
                "vix_regime": "Low Volatility" if vix_val < 14 else "Elevated",
                "advances": advances,
                "declines": declines,
                "unchanged": unchanged,
                "ad_ratio": round(advances / max(1, declines), 2),
            },
            "top_gainers": [m for m in movers_sorted if m["change_pct"] >= 0][:5],
            "top_losers": list(reversed([m for m in movers_sorted if m["change_pct"] < 0][-5:])),
            "activity_summary": {
                "total_contracts_traded": sum(m["volume"] for m in movers),
                "total_turnover_cr": 0.0,
                "long_buildup_count": advances,
                "short_buildup_count": declines,
                "short_covering_count": 0,
                "long_unwinding_count": 0,
            },
            "intraday_chart": [],
            "meta": self.build_meta(),
        }

    def get_futures_oi(self, segment: str = "all", expiry_type: str = "current") -> list[dict[str, Any]]:
        specs: list[dict[str, Any]] = []
        if segment in {"all", "index"}:
            specs.extend({**s, "instrument_type": "INDEX"} for s in DHAN_INDEX_MAP)
        if segment in {"all", "equity"}:
            specs.extend({**s, "instrument_type": "EQUITY"} for s in DHAN_EQUITY_MAP)

        payload: dict[str, list[int]] = {}
        for s in specs:
            payload.setdefault(s["seg"], []).append(int(s["security_id"]))
        quotes = self._fetch_quotes(payload)

        nifty_exps = self._fetch_expiry_list("NIFTY")
        exp = nifty_exps[1] if (expiry_type == "next" and len(nifty_exps) > 1) else (nifty_exps[0] if nifty_exps else date.today().isoformat())

        rows: list[dict[str, Any]] = []
        for s in specs:
            q = (quotes.get(s["seg"]) or {}).get(str(s["security_id"])) or {}
            ohlc = q.get("ohlc") or {}
            ltp = float(q.get("last_price") or ohlc.get("close") or 0.0)
            prev_c = float(ohlc.get("close") or ltp)
            price_chg = round(ltp - prev_c, 2)
            oi = int(q.get("oi") or 0)
            buildup, signal = classify_buildup(price_chg, 0)
            rows.append({
                "symbol": s["symbol"],
                "name": s["name"],
                "instrument_type": s["instrument_type"],
                "sector": s["sector"],
                "expiry": exp,
                "lot_size": s["lot_size"],
                "spot_price": round(ltp, 2),
                "ltp": round(ltp, 2),
                "prev_close": round(prev_c, 2),
                "price_change": price_chg,
                "price_change_pct": safe_pct_change(price_chg, prev_c),
                "basis": 0.0,
                "oi": oi,
                "prev_oi": oi,
                "oi_change": 0,
                "oi_change_pct": 0.0,
                "volume": int(q.get("volume") or 0),
                "rollover_pct": 0.0,
                "buildup_type": buildup,
                "buildup_signal": signal,
                "historical_oi_5d": [oi] if oi else [],
            })
        return rows

    def get_option_chain(self, symbol: str, expiry: str | None = None) -> dict[str, Any]:
        spec = self._get_spec(symbol)
        expiries = self._fetch_expiry_list(spec["symbol"])
        resolved_expiry = expiry if (expiry and expiry in expiries) else (expiries[0] if expiries else date.today().isoformat())

        cache_key = f"oc:{spec['symbol']}:{resolved_expiry}"
        cached = self._cache_get(cache_key, ttl_seconds=10.0)
        if cached is not None:
            return cached

        try:
            res = self._request(
                "POST",
                "/optionchain",
                {
                    "UnderlyingScrip": int(spec["security_id"]),
                    "UnderlyingSeg": spec["seg"],
                    "Expiry": resolved_expiry,
                },
            )
        except AppError as exc:
            if exc.code in {"DHAN_RATE_LIMITED", "DHAN_UNAVAILABLE"} and cache_key in self._stale_cache:
                return self._stale_cache[cache_key]
            raise
        payload = res.get("data") or {}
        spot = float(payload.get("last_price") or 0.0)
        oc_map: dict[str, Any] = payload.get("oc") or {}

        all_strikes = sorted(float(k) for k in oc_map.keys())
        atm = find_atm_strike(spot, all_strikes) if all_strikes else spot

        strikes_data: list[dict[str, Any]] = []
        for strike in all_strikes:
            key = f"{strike:.6f}"
            node = oc_map.get(key) or oc_map.get(str(strike)) or {}
            ce = node.get("ce") or {}
            pe = node.get("pe") or {}
            ce_greeks = ce.get("greeks") or {}
            pe_greeks = pe.get("greeks") or {}

            ce_ltp = float(ce.get("last_price") or 0.0)
            pe_ltp = float(pe.get("last_price") or 0.0)
            ce_prev = float(ce.get("previous_close_price") or ce.get("average_price") or ce_ltp)
            pe_prev = float(pe.get("previous_close_price") or pe.get("average_price") or pe_ltp)
            ce_chg = round(ce_ltp - ce_prev, 2)
            pe_chg = round(pe_ltp - pe_prev, 2)

            ce_oi = int(ce.get("oi") or 0)
            pe_oi = int(pe.get("oi") or 0)
            ce_oi_prev = int(ce.get("previous_oi") or ce_oi)
            pe_oi_prev = int(pe.get("previous_oi") or pe_oi)
            ce_oi_chg = int(ce.get("oi_change") if ce.get("oi_change") is not None else (ce_oi - ce_oi_prev))
            pe_oi_chg = int(pe.get("oi_change") if pe.get("oi_change") is not None else (pe_oi - pe_oi_prev))

            strikes_data.append({
                "strike_price": strike,
                "is_atm": strike == atm,
                "ce_ltp": round(ce_ltp, 2),
                "ce_change": ce_chg,
                "ce_change_pct": safe_pct_change(ce_chg, max(0.05, ce_prev)),
                "ce_volume": int(ce.get("volume") or 0),
                "ce_oi": ce_oi,
                "ce_oi_change": ce_oi_chg,
                "ce_oi_change_pct": safe_pct_change(ce_oi_chg, max(1, ce_oi - ce_oi_chg)),
                "ce_iv": round(float(ce.get("implied_volatility") or 0.0), 2),
                "ce_bid": round(float(ce.get("top_bid_price") or ce_ltp), 2),
                "ce_ask": round(float(ce.get("top_ask_price") or ce_ltp), 2),
                "ce_delta": round(float(ce_greeks.get("delta") or 0.0), 3),
                "pe_ltp": round(pe_ltp, 2),
                "pe_change": pe_chg,
                "pe_change_pct": safe_pct_change(pe_chg, max(0.05, pe_prev)),
                "pe_volume": int(pe.get("volume") or 0),
                "pe_oi": pe_oi,
                "pe_oi_change": pe_oi_chg,
                "pe_oi_change_pct": safe_pct_change(pe_oi_chg, max(1, pe_oi - pe_oi_chg)),
                "pe_iv": round(float(pe.get("implied_volatility") or 0.0), 2),
                "pe_bid": round(float(pe.get("top_bid_price") or pe_ltp), 2),
                "pe_ask": round(float(pe.get("top_ask_price") or pe_ltp), 2),
                "pe_delta": round(float(pe_greeks.get("delta") or 0.0), 3),
            })

        result = {
            "symbol": spec["symbol"],
            "expiry": resolved_expiry,
            "spot_price": round(spot, 2),
            "atm_strike": atm,
            "strikes": strikes_data,
        }
        self._cache_set(cache_key, result)
        return result

    def get_trending_oi_series(self, symbol: str, expiry: str | None = None, interval: str = "5m") -> dict[str, Any]:
        oc = self.get_option_chain(symbol, expiry)
        total_call_oi = sum(s["ce_oi"] for s in oc["strikes"])
        total_put_oi = sum(s["pe_oi"] for s in oc["strikes"])
        total_call_chg = sum(s["ce_oi_change"] for s in oc["strikes"])
        total_put_chg = sum(s["pe_oi_change"] for s in oc["strikes"])
        diff_oi = total_put_chg - total_call_chg
        denom = max(1, abs(total_call_chg) + abs(total_put_chg))
        diff_pct = round((diff_oi / denom) * 100.0, 2)
        pcr = calculate_pcr(total_put_oi, total_call_oi)
        call_writing, put_writing, sentiment, interpretation = interpret_trending_oi(total_put_chg, total_call_chg)
        now_ist = get_market_session_info()["exchange_time"]
        raw_time = now_ist.split(" ")[-2] if " " in now_ist else now_ist
        hh_mm = raw_time[:5] if len(raw_time) >= 5 else raw_time
        point = {
            "time": hh_mm,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "spot_price": oc["spot_price"],
            "call_oi": total_call_oi,
            "put_oi": total_put_oi,
            "call_oi_change": total_call_chg,
            "put_oi_change": total_put_chg,
            "diff_oi": diff_oi,
            "diff_oi_pct": diff_pct,
            "pcr": pcr,
            "call_writing": call_writing,
            "put_writing": put_writing,
            "sentiment": sentiment,
            "interpretation": interpretation,
        }
        return {
            "symbol": oc["symbol"],
            "expiry": oc["expiry"],
            "interval": interval,
            "points": [point],
        }

    @staticmethod
    def _parse_chart_arrays(res: dict[str, Any]) -> list[dict[str, Any]]:
        """Normalize DhanHQ v2 chart arrays into strictly ascending OHLCV(+OI) bars."""
        opens = res.get("open") or []
        highs = res.get("high") or []
        lows = res.get("low") or []
        closes = res.get("close") or []
        volumes = res.get("volume") or []
        ois = res.get("open_interest") or res.get("oi") or []
        timestamps = res.get("timestamp") or []
        by_ts: dict[int, dict[str, Any]] = {}
        for i, raw_ts in enumerate(timestamps):
            try:
                ts = int(raw_ts)
            except (TypeError, ValueError):
                continue
            by_ts[ts] = {
                "time": ts,
                "open": round(float(opens[i]), 2) if i < len(opens) else 0.0,
                "high": round(float(highs[i]), 2) if i < len(highs) else 0.0,
                "low": round(float(lows[i]), 2) if i < len(lows) else 0.0,
                "close": round(float(closes[i]), 2) if i < len(closes) else 0.0,
                "volume": int(volumes[i]) if i < len(volumes) else 0,
                "oi": int(ois[i]) if i < len(ois) else 0,
            }
        return [by_ts[k] for k in sorted(by_ts.keys())]

    @staticmethod
    def _resample_candles(bars: list[dict[str, Any]], bucket_seconds: int) -> list[dict[str, Any]]:
        """Resample 1m OHLCV(+OI) candles into larger buckets (e.g., 3m = 180s)."""
        if not bars or bucket_seconds <= 60:
            return bars
        buckets: dict[int, list[dict[str, Any]]] = {}
        for bar in bars:
            b_ts = (int(bar["time"]) // bucket_seconds) * bucket_seconds
            buckets.setdefault(b_ts, []).append(bar)
        out: list[dict[str, Any]] = []
        for b_ts in sorted(buckets.keys()):
            grp = buckets[b_ts]
            out.append({
                "time": b_ts,
                "open": grp[0]["open"],
                "high": max(x["high"] for x in grp),
                "low": min(x["low"] for x in grp),
                "close": grp[-1]["close"],
                "volume": sum(x["volume"] for x in grp),
                "oi": grp[-1]["oi"],
            })
        return out

    def get_candles(
        self,
        symbol: str,
        interval: str = "5m",
        range_key: str = "5d",
        selected_date: str | None = None,
    ) -> list[dict[str, Any]]:
        """Fetch real OHLCV candles from DhanHQ v2 historical (daily) or intraday endpoints."""
        spec = self._get_spec(symbol)
        instrument = "INDEX" if spec["instrument_type"] == "INDEX" else "EQUITY"
        today = date.today()
        use_daily = interval == "1d" or (not selected_date and range_key in {"1m", "3m", "6m", "1y", "5y"})

        if use_daily:
            days_map = {"1d": 15, "5d": 30, "1m": 35, "3m": 95, "6m": 185, "1y": 370, "5y": 1830}
            lookback = days_map.get(range_key, 370)
            from_str = (today - timedelta(days=lookback)).isoformat()
            # Dhan /charts/historical treats toDate as non-inclusive
            to_str = (today + timedelta(days=1)).isoformat()
            cache_key = f"hist_d:{spec['symbol']}:{from_str}:{to_str}"
            cached = self._cache_get(cache_key, ttl_seconds=300.0)
            if cached is not None:
                return cached
            res = self._request(
                "POST",
                "/charts/historical",
                {
                    "securityId": str(spec["security_id"]),
                    "exchangeSegment": spec["seg"],
                    "instrument": instrument,
                    "expiryCode": 0,
                    "oi": False,
                    "fromDate": from_str,
                    "toDate": to_str,
                },
            )
            bars = self._parse_chart_arrays(res)
            if bars:
                self._cache_set(cache_key, bars)
            return bars

        # Intraday endpoint supports 1, 5, 15, 25, 60 minute intervals
        need_3m = interval == "3m"
        need_30m = interval == "30m"
        dhan_iv = {
            "1m": "1",
            "3m": "1",
            "5m": "5",
            "15m": "15",
            "30m": "15",
            "1h": "60",
        }.get(interval, "5")

        if selected_date:
            from_str = f"{selected_date} 09:15:00"
            to_str = f"{selected_date} 15:30:00"
        else:
            # DhanHQ v2 /charts/intraday supports up to 90 days per request.
            # Return full intraday history (not just 1d/5d) so users can scroll left freely
            # across months of real trading sessions like TradingView.
            lookback_days = 30 if interval == "1m" else (60 if interval == "3m" else 88)
            from_str = f"{(today - timedelta(days=lookback_days)).isoformat()} 09:15:00"
            to_str = f"{today.isoformat()} 15:30:00"

        cache_key = f"hist_i:{spec['symbol']}:{dhan_iv}:{from_str}:{to_str}"
        cached = self._cache_get(cache_key, ttl_seconds=120.0)
        if cached is not None:
            bars = cached
        else:
            res = self._request(
                "POST",
                "/charts/intraday",
                {
                    "securityId": str(spec["security_id"]),
                    "exchangeSegment": spec["seg"],
                    "instrument": instrument,
                    "interval": dhan_iv,
                    "oi": False,
                    "fromDate": from_str,
                    "toDate": to_str,
                },
            )
            bars = self._parse_chart_arrays(res)
            if bars:
                self._cache_set(cache_key, bars)

        if need_3m:
            bars = self._resample_candles(bars, 180)
        elif need_30m:
            bars = self._resample_candles(bars, 1800)

        # Cap to keep browser rendering silky-smooth (~60+ trading days on 3m/5m/15m)
        if not selected_date and len(bars) > 8000:
            bars = bars[-8000:]
        return bars

    def get_historical_series(
        self,
        symbol: str,
        dataset_type: str = "oi",
        selected_date: str | None = None,
        interval: str = "15m",
    ) -> list[dict[str, Any]]:
        range_key = "1y" if interval == "1d" else "1d"
        bars = self.get_candles(
            symbol=symbol,
            interval=interval,
            range_key=range_key,
            selected_date=None if interval == "1d" else selected_date,
        )
        fmt = "%Y-%m-%d" if interval == "1d" else "%H:%M"
        return [
            {
                "time": datetime.fromtimestamp(int(b["time"]), tz=timezone.utc).strftime(fmt),
                "timestamp": int(b["time"]),
                "open": b["open"],
                "high": b["high"],
                "low": b["low"],
                "close": b["close"],
                "volume": b["volume"],
                "oi": b.get("oi", 0),
            }
            for b in bars
        ]

    def get_additional_analytics(self, symbol: str, expiry: str | None = None) -> dict[str, Any]:
        oc = self.get_option_chain(symbol, expiry)
        max_pain = calculate_max_pain(oc["strikes"]) if oc["strikes"] else oc["spot_price"]
        atm_row = next((s for s in oc["strikes"] if s["is_atm"]), None)
        straddle_prem = round((atm_row["ce_ltp"] + atm_row["pe_ltp"]), 2) if atm_row else 0.0
        return {
            "symbol": oc["symbol"],
            "expiry": oc["expiry"],
            "max_pain": max_pain,
            "straddle_strangle": {
                "atm_strike": oc["atm_strike"],
                "straddle_premium": straddle_prem,
                "upper_breakeven": round(oc["atm_strike"] + straddle_prem, 2),
                "lower_breakeven": round(oc["atm_strike"] - straddle_prem, 2),
                "intraday_curve": [],
            },
            "participant_oi": [],
            "fii_dii": [],
            "eod_oi": [],
            "active_strikes": sorted(
                oc["strikes"],
                key=lambda s: s["ce_oi"] + s["pe_oi"],
                reverse=True,
            )[:10],
            "market_breadth": {},
        }

