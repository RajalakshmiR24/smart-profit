"""Deterministic development sample market data provider.

IMPORTANT: This provider NEVER represents its data as live market data.
Every response includes `is_mock=True` and `data_source="SAMPLE_DATASET"`
with an explicit disclosure label.
"""

from __future__ import annotations

import hashlib
import math
import random
from datetime import date, datetime, timedelta, timezone
from typing import Any

from app.providers.base import MarketDataProvider
from app.services.oi_engine import (
    classify_buildup,
    find_atm_strike,
    safe_pct_change,
)


def _seeded_rng(seed_key: str) -> random.Random:
    digest = hashlib.sha256(seed_key.encode("utf-8")).hexdigest()
    return random.Random(int(digest[:12], 16))


def _upcoming_thursdays(count: int = 4) -> list[str]:
    today = date.today()
    days_ahead = (3 - today.weekday()) % 7  # Thursday = 3
    if days_ahead == 0:
        days_ahead = 7
    first = today + timedelta(days=days_ahead)
    return [(first + timedelta(weeks=i)).isoformat() for i in range(count)]


def _norm_cdf(x: float) -> float:
    return 0.5 * (1.0 + math.erf(x / math.sqrt(2.0)))


def _bs_price_and_delta(spot: float, strike: float, t_years: float, iv: float, rate: float = 0.065, is_call: bool = True) -> tuple[float, float]:
    """Black-Scholes-Merton approximation for consistent option premiums & deltas."""
    if t_years <= 0 or iv <= 0 or spot <= 0 or strike <= 0:
        intrinsic = max(0.0, spot - strike) if is_call else max(0.0, strike - spot)
        delta = (1.0 if spot > strike else 0.0) if is_call else (-1.0 if spot < strike else 0.0)
        return round(intrinsic, 2), round(delta, 3)

    sigma = iv / 100.0
    sqrt_t = math.sqrt(t_years)
    d1 = (math.log(spot / strike) + (rate + 0.5 * sigma * sigma) * t_years) / (sigma * sqrt_t)
    d2 = d1 - sigma * sqrt_t

    if is_call:
        price = spot * _norm_cdf(d1) - strike * math.exp(-rate * t_years) * _norm_cdf(d2)
        delta = _norm_cdf(d1)
    else:
        price = strike * math.exp(-rate * t_years) * _norm_cdf(-d2) - spot * _norm_cdf(-d1)
        delta = _norm_cdf(d1) - 1.0

    return max(0.05, round(price, 2)), round(delta, 3)


INDEX_SPECS: list[dict[str, Any]] = [
    {"symbol": "NIFTY", "name": "NIFTY 50", "sector": "Benchmark", "lot_size": 75, "strike_step": 50.0, "base_spot": 24685.40, "prev_close": 24542.80, "base_iv": 13.4},
    {"symbol": "BANKNIFTY", "name": "NIFTY BANK", "sector": "Banking", "lot_size": 30, "strike_step": 100.0, "base_spot": 52410.75, "prev_close": 52128.20, "base_iv": 15.1},
    {"symbol": "FINNIFTY", "name": "NIFTY FIN SERVICE", "sector": "Financials", "lot_size": 65, "strike_step": 50.0, "base_spot": 23892.30, "prev_close": 23945.10, "base_iv": 14.2},
    {"symbol": "MIDCPNIFTY", "name": "NIFTY MIDCAP SELECT", "sector": "Midcap", "lot_size": 120, "strike_step": 25.0, "base_spot": 12642.15, "prev_close": 12551.60, "base_iv": 16.0},
]

EQUITY_SPECS: list[dict[str, Any]] = [
    {"symbol": "RELIANCE", "name": "Reliance Industries", "sector": "Energy", "lot_size": 250, "strike_step": 20.0, "base_spot": 1324.80, "prev_close": 1306.50, "base_iv": 22.4},
    {"symbol": "HDFCBANK", "name": "HDFC Bank Ltd", "sector": "Banking", "lot_size": 550, "strike_step": 10.0, "base_spot": 1768.40, "prev_close": 1752.20, "base_iv": 19.5},
    {"symbol": "ICICIBANK", "name": "ICICI Bank Ltd", "sector": "Banking", "lot_size": 700, "strike_step": 10.0, "base_spot": 1296.25, "prev_close": 1284.10, "base_iv": 20.8},
    {"symbol": "TCS", "name": "Tata Consultancy Services", "sector": "IT", "lot_size": 175, "strike_step": 50.0, "base_spot": 4148.60, "prev_close": 4189.30, "base_iv": 21.1},
    {"symbol": "INFY", "name": "Infosys Ltd", "sector": "IT", "lot_size": 400, "strike_step": 20.0, "base_spot": 1882.75, "prev_close": 1898.40, "base_iv": 23.2},
    {"symbol": "SBIN", "name": "State Bank of India", "sector": "Banking", "lot_size": 750, "strike_step": 10.0, "base_spot": 846.90, "prev_close": 831.40, "base_iv": 26.5},
    {"symbol": "LT", "name": "Larsen & Toubro", "sector": "Infrastructure", "lot_size": 150, "strike_step": 50.0, "base_spot": 3692.10, "prev_close": 3658.00, "base_iv": 21.8},
    {"symbol": "TATAMOTORS", "name": "Tata Motors Ltd", "sector": "Auto", "lot_size": 550, "strike_step": 10.0, "base_spot": 782.45, "prev_close": 798.90, "base_iv": 29.4},
    {"symbol": "BHARTIARTL", "name": "Bharti Airtel Ltd", "sector": "Telecom", "lot_size": 475, "strike_step": 20.0, "base_spot": 1644.20, "prev_close": 1621.75, "base_iv": 22.0},
    {"symbol": "AXISBANK", "name": "Axis Bank Ltd", "sector": "Banking", "lot_size": 625, "strike_step": 10.0, "base_spot": 1164.55, "prev_close": 1173.20, "base_iv": 24.3},
    {"symbol": "ITC", "name": "ITC Ltd", "sector": "FMCG", "lot_size": 1600, "strike_step": 5.0, "base_spot": 476.30, "prev_close": 473.85, "base_iv": 17.6},
    {"symbol": "ADANIENT", "name": "Adani Enterprises", "sector": "Metals", "lot_size": 300, "strike_step": 50.0, "base_spot": 2548.90, "prev_close": 2601.40, "base_iv": 36.2},
]


class SampleDatasetProvider(MarketDataProvider):
    """Provides internally consistent sample F&O datasets for development & testing."""

    provider_name = "SAMPLE_DATASET"
    is_mock = True

    def __init__(self) -> None:
        self.expiries = _upcoming_thursdays(4)
        self._spec_map = {s["symbol"]: {**s, "instrument_type": "INDEX"} for s in INDEX_SPECS}
        for s in EQUITY_SPECS:
            self._spec_map[s["symbol"]] = {**s, "instrument_type": "EQUITY"}

    def _get_spec(self, symbol: str) -> dict[str, Any]:
        sym = symbol.upper()
        return self._spec_map.get(sym, self._spec_map["NIFTY"])

    def _resolve_expiry(self, expiry: str | None) -> str:
        if expiry and expiry in self.expiries:
            return expiry
        return self.expiries[0]

    def _time_to_expiry_years(self, expiry_str: str) -> float:
        try:
            exp_date = date.fromisoformat(expiry_str)
            days = max(1, (exp_date - date.today()).days)
            return days / 365.0
        except ValueError:
            return 5.0 / 365.0

    def health_check(self) -> dict[str, Any]:
        return {
            "provider": self.provider_name,
            "is_mock": True,
            "configured": True,
            "status": "HEALTHY",
            "is_stale": False,
            "note": "Running on deterministic sample dataset. Configure an authorized provider in backend .env for live market feeds.",
            "last_success_at": datetime.now(timezone.utc).isoformat(),
            "last_error": None,
            "consecutive_failures": 0,
            "stale_threshold_seconds": 180,
        }

    def list_instruments(self) -> list[dict[str, Any]]:
        result = []
        for item in INDEX_SPECS + EQUITY_SPECS:
            inst_type = "INDEX" if item in INDEX_SPECS else "EQUITY"
            result.append({
                "symbol": item["symbol"],
                "name": item["name"],
                "exchange": "NSE",
                "instrument_type": inst_type,
                "sector": item["sector"],
                "lot_size": item["lot_size"],
                "strike_step": item["strike_step"],
                "expiries": self.expiries,
                "current_expiry": self.expiries[0],
                "next_expiry": self.expiries[1],
            })
        return result

    def _generate_sparkline(self, seed: str, start: float, end: float, points: int = 24) -> list[float]:
        rng = _seeded_rng(seed)
        values = []
        for i in range(points):
            t = i / max(1, points - 1)
            linear = start + (end - start) * t
            noise = rng.uniform(-0.0022, 0.0022) * start if 0 < i < points - 1 else 0.0
            values.append(round(linear + noise, 2))
        return values

    def get_dashboard_data(self) -> dict[str, Any]:
        indices = []
        for spec in INDEX_SPECS:
            sym = spec["symbol"]
            chain = self.get_option_chain(sym, self.expiries[0])
            tot_ce = sum(s["ce_oi"] for s in chain["strikes"])
            tot_pe = sum(s["pe_oi"] for s in chain["strikes"])
            pcr = round(tot_pe / tot_ce, 2) if tot_ce else 1.0
            spot = spec["base_spot"]
            prev = spec["prev_close"]
            chg = round(spot - prev, 2)
            chg_pct = safe_pct_change(chg, prev)
            sentiment = "Bullish" if pcr > 1.08 else ("Bearish" if pcr < 0.88 else "Neutral")
            rng = _seeded_rng(f"idx-{sym}")
            indices.append({
                "symbol": sym,
                "name": spec["name"],
                "spot_price": spot,
                "prev_close": prev,
                "open_price": round(prev * (1 + rng.uniform(-0.003, 0.004)), 2),
                "high_price": round(max(spot, prev) * (1 + rng.uniform(0.001, 0.005)), 2),
                "low_price": round(min(spot, prev) * (1 - rng.uniform(0.001, 0.005)), 2),
                "change": chg,
                "change_pct": chg_pct,
                "volume": int(rng.uniform(18_000_000, 62_000_000)),
                "pcr": pcr,
                "total_call_oi": tot_ce,
                "total_put_oi": tot_pe,
                "sentiment": sentiment,
                "sparkline": self._generate_sparkline(f"spark-{sym}", prev, spot),
            })

        global_markets = [
            {"symbol": "SPX", "name": "S&P 500", "region": "US", "price": 5982.40, "change": 28.60, "change_pct": 0.48, "status": "CLOSED"},
            {"symbol": "IXIC", "name": "NASDAQ", "region": "US", "price": 19645.10, "change": 112.30, "change_pct": 0.57, "status": "CLOSED"},
            {"symbol": "DJI", "name": "Dow Jones", "region": "US", "price": 43812.50, "change": -42.20, "change_pct": -0.10, "status": "CLOSED"},
            {"symbol": "GIFTNIFTY", "name": "GIFT Nifty", "region": "India", "price": 24728.00, "change": 64.50, "change_pct": 0.26, "status": "OPEN"},
            {"symbol": "N225", "name": "Nikkei 225", "region": "Asia", "price": 39184.20, "change": 215.40, "change_pct": 0.55, "status": "OPEN"},
            {"symbol": "HSI", "name": "Hang Seng", "region": "Asia", "price": 20118.60, "change": -134.80, "change_pct": -0.67, "status": "OPEN"},
            {"symbol": "BRENT", "name": "Brent Crude", "region": "Commodity", "price": 73.42, "change": -0.58, "change_pct": -0.78, "status": "OPEN"},
            {"symbol": "USDINR", "name": "USD / INR", "region": "FX", "price": 84.62, "change": 0.08, "change_pct": 0.09, "status": "OPEN"},
        ]

        futures = self.get_futures_oi(segment="equity", expiry_type="current")
        gainers = sorted(futures, key=lambda x: x["price_change_pct"], reverse=True)[:5]
        losers = sorted(futures, key=lambda x: x["price_change_pct"])[:5]

        trending = self.get_trending_oi_series("NIFTY", self.expiries[0], "15m")
        intraday_chart = [
            {
                "time": p["time"],
                "spot": p["spot_price"],
                "call_oi": p["call_oi"],
                "put_oi": p["put_oi"],
                "diff_oi": p["diff_oi"],
                "pcr": p["pcr"],
            }
            for p in trending["points"]
        ]

        return {
            "indices": indices,
            "global_markets": global_markets,
            "india_vix": {"value": 13.68, "change": -0.44, "change_pct": -3.12, "prev_close": 14.12, "regime": "Low Volatility"},
            "advances": 124,
            "declines": 58,
            "unchanged": 8,
            "top_gainers": [
                {
                    "symbol": r["symbol"],
                    "name": r["name"],
                    "ltp": r["ltp"],
                    "change_pct": r["price_change_pct"],
                    "oi_change_pct": r["oi_change_pct"],
                    "buildup_type": r["buildup_type"],
                    "volume": r["volume"],
                }
                for r in gainers
            ],
            "top_losers": [
                {
                    "symbol": r["symbol"],
                    "name": r["name"],
                    "ltp": r["ltp"],
                    "change_pct": r["price_change_pct"],
                    "oi_change_pct": r["oi_change_pct"],
                    "buildup_type": r["buildup_type"],
                    "volume": r["volume"],
                }
                for r in losers
            ],
            "activity_summary": {
                "total_contracts_traded": 48_920_400,
                "total_turnover_cr": 184_320.5,
                "long_buildup_count": sum(1 for r in futures if r["buildup_type"] == "Long Build-up"),
                "short_buildup_count": sum(1 for r in futures if r["buildup_type"] == "Short Build-up"),
                "short_covering_count": sum(1 for r in futures if r["buildup_type"] == "Short Covering"),
                "long_unwinding_count": sum(1 for r in futures if r["buildup_type"] == "Long Unwinding"),
            },
            "intraday_chart": intraday_chart,
        }

    def get_futures_oi(self, segment: str = "all", expiry_type: str = "current") -> list[dict[str, Any]]:
        expiry = self.expiries[0] if expiry_type == "current" else self.expiries[1]
        expiry_oi_factor = 1.0 if expiry_type == "current" else 0.34
        basis_factor = 1.0 if expiry_type == "current" else 1.75

        pool_specs = []
        if segment in {"all", "index"}:
            pool_specs.extend([{**s, "instrument_type": "INDEX"} for s in INDEX_SPECS])
        if segment in {"all", "equity"}:
            pool_specs.extend([{**s, "instrument_type": "EQUITY"} for s in EQUITY_SPECS])

        rows = []
        for spec in pool_specs:
            sym = spec["symbol"]
            rng = _seeded_rng(f"fut-{sym}-{expiry_type}")
            spot = spec["base_spot"]
            prev_close_spot = spec["prev_close"]
            basis = round(spot * rng.uniform(0.0018, 0.0055) * basis_factor, 2)
            ltp = round(spot + basis, 2)
            prev_close = round(prev_close_spot + basis * 0.9, 2)
            price_change = round(ltp - prev_close, 2)
            price_change_pct = safe_pct_change(price_change, prev_close)

            base_oi = int(rng.uniform(4_500_000, 18_000_000) * expiry_oi_factor)
            if spec["instrument_type"] == "INDEX":
                base_oi = int(base_oi * 1.45)

            # Create a realistic mix of Long Build-up, Short Build-up, Short Covering, Long Unwinding
            sign_bias = 1 if rng.random() > 0.38 else -1
            oi_change = int(base_oi * rng.uniform(0.025, 0.19) * sign_bias)
            prev_oi = max(1, base_oi - oi_change)
            oi_change_pct = safe_pct_change(oi_change, prev_oi)
            buildup_type, buildup_signal = classify_buildup(price_change, oi_change)

            history_5d = [
                int(prev_oi * rng.uniform(0.88, 0.98)),
                int(prev_oi * rng.uniform(0.92, 1.01)),
                int(prev_oi * rng.uniform(0.95, 1.02)),
                prev_oi,
                base_oi,
            ]

            rows.append({
                "symbol": sym,
                "name": spec["name"],
                "instrument_type": spec["instrument_type"],
                "sector": spec["sector"],
                "expiry": expiry,
                "lot_size": spec["lot_size"],
                "spot_price": spot,
                "ltp": ltp,
                "prev_close": prev_close,
                "price_change": price_change,
                "price_change_pct": price_change_pct,
                "basis": basis,
                "oi": base_oi,
                "prev_oi": prev_oi,
                "oi_change": oi_change,
                "oi_change_pct": oi_change_pct,
                "volume": int(base_oi * rng.uniform(0.35, 1.25)),
                "rollover_pct": round(rng.uniform(18.0, 68.0), 2),
                "buildup_type": buildup_type,
                "buildup_signal": buildup_signal,
                "historical_oi_5d": history_5d,
            })

        return rows

    def get_option_chain(self, symbol: str, expiry: str | None = None) -> dict[str, Any]:
        spec = self._get_spec(symbol)
        resolved_expiry = self._resolve_expiry(expiry)
        spot = spec["base_spot"]
        step = spec["strike_step"]
        base_iv = spec["base_iv"]
        t_years = self._time_to_expiry_years(resolved_expiry)

        center_strike = round(spot / step) * step
        strikes_list = [round(center_strike + i * step, 2) for i in range(-12, 13)]
        atm = find_atm_strike(spot, strikes_list)
        rng = _seeded_rng(f"oc-{spec['symbol']}-{resolved_expiry}")

        oi_scale = 2_400_000 if spec["instrument_type"] == "INDEX" else 380_000
        strikes_data = []

        for strike in strikes_list:
            moneyness = (strike - spot) / (step * 10.0)
            distance_steps = abs(strike - atm) / step

            # Classic volatility smile + skew (slightly higher IV on downside puts)
            ce_iv = round(max(8.0, base_iv + 2.8 * (moneyness ** 2) - 0.6 * moneyness + rng.uniform(-0.35, 0.35)), 2)
            pe_iv = round(max(8.0, base_iv + 3.1 * (moneyness ** 2) + 0.9 * max(0.0, -moneyness) + rng.uniform(-0.35, 0.35)), 2)

            ce_ltp, ce_delta = _bs_price_and_delta(spot, strike, t_years, ce_iv, is_call=True)
            pe_ltp, pe_delta = _bs_price_and_delta(spot, strike, t_years, pe_iv, is_call=False)

            ce_change = round(ce_ltp * rng.uniform(-0.18, 0.24), 2)
            pe_change = round(pe_ltp * rng.uniform(-0.22, 0.16), 2)

            # Call OI concentrates at ATM and OTM resistance (round strikes above spot)
            ce_shape = math.exp(-((strike - (atm + 2 * step)) ** 2) / (2 * (4.2 * step) ** 2))
            pe_shape = math.exp(-((strike - (atm - 2 * step)) ** 2) / (2 * (4.2 * step) ** 2))

            round_boost = 1.45 if (int(strike) % int(step * 2) == 0) else 1.0
            ce_oi = int(max(12_000, oi_scale * (0.28 + ce_shape * 2.1) * round_boost * rng.uniform(0.78, 1.24)))
            pe_oi = int(max(12_000, oi_scale * (0.30 + pe_shape * 2.2) * round_boost * rng.uniform(0.78, 1.24)))

            # Inject pronounced OIs on a few strikes for Big OI Movement detection
            ce_chg_pct_raw = rng.uniform(-0.14, 0.38)
            pe_chg_pct_raw = rng.uniform(-0.12, 0.44)
            if distance_steps in (1, 2, 4) and rng.random() > 0.55:
                ce_chg_pct_raw = rng.uniform(0.28, 0.62)
            if distance_steps in (0, 1, 3) and rng.random() > 0.5:
                pe_chg_pct_raw = rng.uniform(0.32, 0.68)

            ce_oi_change = int(ce_oi * ce_chg_pct_raw / (1 + max(-0.5, ce_chg_pct_raw)))
            pe_oi_change = int(pe_oi * pe_chg_pct_raw / (1 + max(-0.5, pe_chg_pct_raw)))

            ce_vol = int(max(500, ce_oi * rng.uniform(0.6, 2.8)))
            pe_vol = int(max(500, pe_oi * rng.uniform(0.6, 3.1)))

            spread_ce = max(0.05, round(ce_ltp * 0.006, 2))
            spread_pe = max(0.05, round(pe_ltp * 0.006, 2))

            strikes_data.append({
                "strike_price": strike,
                "is_atm": strike == atm,
                "ce_ltp": ce_ltp,
                "ce_change": ce_change,
                "ce_change_pct": safe_pct_change(ce_change, max(0.05, ce_ltp - ce_change)),
                "ce_volume": ce_vol,
                "ce_oi": ce_oi,
                "ce_oi_change": ce_oi_change,
                "ce_oi_change_pct": safe_pct_change(ce_oi_change, max(1, ce_oi - ce_oi_change)),
                "ce_iv": ce_iv,
                "ce_bid": max(0.05, round(ce_ltp - spread_ce, 2)),
                "ce_ask": round(ce_ltp + spread_ce, 2),
                "ce_delta": ce_delta,
                "pe_ltp": pe_ltp,
                "pe_change": pe_change,
                "pe_change_pct": safe_pct_change(pe_change, max(0.05, pe_ltp - pe_change)),
                "pe_volume": pe_vol,
                "pe_oi": pe_oi,
                "pe_oi_change": pe_oi_change,
                "pe_oi_change_pct": safe_pct_change(pe_oi_change, max(1, pe_oi - pe_oi_change)),
                "pe_iv": pe_iv,
                "pe_bid": max(0.05, round(pe_ltp - spread_pe, 2)),
                "pe_ask": round(pe_ltp + spread_pe, 2),
                "pe_delta": pe_delta,
            })

        return {
            "symbol": spec["symbol"],
            "expiry": resolved_expiry,
            "spot_price": spot,
            "atm_strike": atm,
            "strikes": strikes_data,
        }

    def get_trending_oi_series(self, symbol: str, expiry: str | None = None, interval: str = "5m") -> dict[str, Any]:
        spec = self._get_spec(symbol)
        resolved_expiry = self._resolve_expiry(expiry)
        rng = _seeded_rng(f"toi-{spec['symbol']}-{resolved_expiry}-{interval}")

        interval_minutes = {"1m": 5, "3m": 5, "5m": 10, "15m": 15, "30m": 30, "1h": 60, "1d": 30}.get(interval, 15)
        start_dt = datetime.now(timezone.utc).replace(hour=3, minute=45, second=0, microsecond=0)  # 09:15 IST
        end_dt = start_dt + timedelta(minutes=375)  # 15:30 IST

        spot = spec["prev_close"]
        target_spot = spec["base_spot"]
        call_oi = 18_500_000 if spec["instrument_type"] == "INDEX" else 2_400_000
        put_oi = 19_200_000 if spec["instrument_type"] == "INDEX" else 2_550_000
        base_call = call_oi
        base_put = put_oi

        points = []
        total_steps = max(12, int(375 / interval_minutes))
        for i in range(total_steps + 1):
            t_frac = i / total_steps
            dt = start_dt + timedelta(minutes=i * interval_minutes)
            if dt > end_dt:
                break
            ist_dt = dt + timedelta(hours=5, minutes=30)
            wave = math.sin(t_frac * math.pi * 2.2) * 0.0028 * spec["prev_close"]
            spot_val = round(spot + (target_spot - spot) * t_frac + wave, 2)

            ce_step = int(rng.uniform(-120_000, 680_000) * (1 if spec["instrument_type"] == "INDEX" else 0.14))
            pe_step = int(rng.uniform(-80_000, 890_000) * (1 if spec["instrument_type"] == "INDEX" else 0.14))
            call_oi = max(1_000_000, call_oi + ce_step)
            put_oi = max(1_000_000, put_oi + pe_step)

            call_chg = call_oi - base_call
            put_chg = put_oi - base_put
            diff_oi = put_chg - call_chg
            diff_pct = safe_pct_change(diff_oi, max(1, abs(call_chg) + abs(put_chg)))
            pcr = round(put_oi / call_oi, 2)

            points.append({
                "time": ist_dt.strftime("%H:%M"),
                "timestamp": dt.isoformat(),
                "spot_price": spot_val,
                "call_oi": call_oi,
                "put_oi": put_oi,
                "call_oi_change": call_chg,
                "put_oi_change": put_chg,
                "diff_oi": diff_oi,
                "diff_oi_pct": diff_pct,
                "pcr": pcr,
            })

        return {
            "symbol": spec["symbol"],
            "expiry": resolved_expiry,
            "interval": interval,
            "points": points,
        }

    def get_historical_series(
        self,
        symbol: str,
        dataset_type: str = "oi",
        selected_date: str | None = None,
        interval: str = "15m",
    ) -> list[dict[str, Any]]:
        spec = self._get_spec(symbol)
        date_str = selected_date or date.today().isoformat()
        rng = _seeded_rng(f"hist-{spec['symbol']}-{dataset_type}-{date_str}-{interval}")

        records = []
        price = spec["prev_close"] * rng.uniform(0.96, 1.03)
        call_oi = 22_000_000 if spec["instrument_type"] == "INDEX" else 2_800_000
        put_oi = 23_400_000 if spec["instrument_type"] == "INDEX" else 2_950_000

        base_date = date.fromisoformat(date_str) if selected_date else date.today()
        count = 26 if interval != "1d" else 30

        for i in range(count):
            if interval == "1d":
                dt = datetime.combine(base_date - timedelta(days=count - i), datetime.min.time(), tzinfo=timezone.utc)
                label = dt.strftime("%Y-%m-%d")
            else:
                step_m = {"1m": 5, "3m": 10, "5m": 15, "15m": 15, "30m": 30, "1h": 60}.get(interval, 15)
                dt = datetime.combine(base_date, datetime.min.time(), tzinfo=timezone.utc).replace(hour=3, minute=45) + timedelta(minutes=i * step_m)
                label = (dt + timedelta(hours=5, minutes=30)).strftime("%H:%M")

            open_p = round(price, 2)
            drift = rng.uniform(-0.005, 0.0058)
            close_p = round(open_p * (1 + drift), 2)
            high_p = round(max(open_p, close_p) * (1 + rng.uniform(0.0005, 0.0038)), 2)
            low_p = round(min(open_p, close_p) * (1 - rng.uniform(0.0005, 0.0038)), 2)
            price = close_p

            volume = int(rng.uniform(350_000, 1_900_000))
            call_oi = max(1_000_000, call_oi + int(rng.uniform(-420_000, 620_000)))
            put_oi = max(1_000_000, put_oi + int(rng.uniform(-350_000, 710_000)))
            pcr = round(put_oi / call_oi, 2)
            futures_oi = int((call_oi + put_oi) * 0.28)

            records.append({
                "time": label,
                "timestamp": dt.isoformat(),
                "unix_time": int(dt.timestamp()),
                "open": open_p,
                "high": high_p,
                "low": low_p,
                "close": close_p,
                "volume": volume,
                "call_oi": call_oi,
                "put_oi": put_oi,
                "futures_oi": futures_oi,
                "oi_diff": put_oi - call_oi,
                "pcr": pcr,
                "atm_iv": round(spec["base_iv"] + rng.uniform(-1.1, 1.4), 2),
                "atm_straddle": round(close_p * 0.011 + rng.uniform(-12, 18), 2),
            })

        return records

    def get_additional_analytics(self, symbol: str, expiry: str | None = None) -> dict[str, Any]:
        spec = self._get_spec(symbol)
        resolved_expiry = self._resolve_expiry(expiry)
        rng = _seeded_rng(f"adv-{spec['symbol']}-{resolved_expiry}")
        chain = self.get_option_chain(spec["symbol"], resolved_expiry)

        participant_oi = [
            {"participant": "FII", "fut_idx_long": 84250, "fut_idx_short": 112400, "fut_idx_net": -28150, "opt_idx_call_net": 145800, "opt_idx_put_net": 98200, "fut_stk_net": 412300, "bias": "Cautious"},
            {"participant": "DII", "fut_idx_long": 72100, "fut_idx_short": 48900, "fut_idx_net": 23200, "opt_idx_call_net": -28400, "opt_idx_put_net": 44500, "fut_stk_net": -184200, "bias": "Mild Bullish"},
            {"participant": "Pro", "fut_idx_long": 56800, "fut_idx_short": 51200, "fut_idx_net": 5600, "opt_idx_call_net": -92100, "opt_idx_put_net": 71400, "fut_stk_net": 68400, "bias": "Bullish"},
            {"participant": "Client", "fut_idx_long": 182400, "fut_idx_short": 183050, "fut_idx_net": -650, "opt_idx_call_net": -25300, "opt_idx_put_net": -214100, "fut_stk_net": -296500, "bias": "Bearish / Hedged"},
        ]

        today = date.today()
        fii_dii_activity = []
        for i in range(10, -1, -1):
            d = today - timedelta(days=i)
            fii_cash = round(rng.uniform(-3400, 4200), 1)
            dii_cash = round(rng.uniform(-1200, 4800), 1)
            fii_fno = round(rng.uniform(-2800, 3100), 1)
            fii_dii_activity.append({
                "date": d.strftime("%d %b"),
                "fii_cash_cr": fii_cash,
                "dii_cash_cr": dii_cash,
                "net_cash_cr": round(fii_cash + dii_cash, 1),
                "fii_fno_cr": fii_fno,
            })

        futures = self.get_futures_oi(segment="all", expiry_type="current")
        eod_oi_analysis = [
            {
                "symbol": r["symbol"],
                "price_change_pct": r["price_change_pct"],
                "oi_change_pct": r["oi_change_pct"],
                "buildup_type": r["buildup_type"],
                "volume": r["volume"],
                "rollover_pct": r["rollover_pct"],
                "buzz_score": round(min(100.0, abs(r["oi_change_pct"]) * 3.8 + abs(r["price_change_pct"]) * 12), 1),
            }
            for r in sorted(futures, key=lambda x: abs(x["oi_change_pct"]), reverse=True)[:10]
        ]

        active_strikes_iv = [
            {
                "strike_price": s["strike_price"],
                "is_atm": s["is_atm"],
                "ce_oi": s["ce_oi"],
                "pe_oi": s["pe_oi"],
                "ce_iv": s["ce_iv"],
                "pe_iv": s["pe_iv"],
                "total_oi": s["ce_oi"] + s["pe_oi"],
                "iv_spread": round(s["pe_iv"] - s["ce_iv"], 2),
            }
            for s in chain["strikes"]
        ]

        market_breadth = {
            "advances": 124,
            "declines": 58,
            "unchanged": 8,
            "ad_ratio": round(124 / 58, 2),
            "above_20dma_pct": 64.2,
            "above_50dma_pct": 58.9,
            "sector_breadth": [
                {"sector": "Banking", "advances": 9, "declines": 3, "change_pct": 0.92},
                {"sector": "IT", "advances": 4, "declines": 6, "change_pct": -0.68},
                {"sector": "Auto", "advances": 8, "declines": 7, "change_pct": 0.24},
                {"sector": "Energy", "advances": 7, "declines": 3, "change_pct": 1.14},
                {"sector": "FMCG", "advances": 10, "declines": 5, "change_pct": 0.45},
                {"sector": "Pharma", "advances": 12, "declines": 8, "change_pct": 0.61},
                {"sector": "Metals", "advances": 6, "declines": 9, "change_pct": -0.88},
            ],
        }

        # Straddle & Strangle intraday curve + payoff diagram data
        atm_row = next((s for s in chain["strikes"] if s["is_atm"]), chain["strikes"][len(chain["strikes"]) // 2])
        spot = chain["spot_price"]
        step = spec["strike_step"]
        atm_straddle_val = round(atm_row["ce_ltp"] + atm_row["pe_ltp"], 2)

        otm_ce = next((s for s in chain["strikes"] if s["strike_price"] == atm_row["strike_price"] + 2 * step), atm_row)
        otm_pe = next((s for s in chain["strikes"] if s["strike_price"] == atm_row["strike_price"] - 2 * step), atm_row)
        strangle_val = round(otm_ce["ce_ltp"] + otm_pe["pe_ltp"], 2)

        trending = self.get_trending_oi_series(spec["symbol"], resolved_expiry, "15m")["points"]
        intraday_curve = []
        for idx, pt in enumerate(trending):
            decay = 1.0 - (idx / max(1, len(trending))) * 0.09
            osc = math.sin(idx * 0.5) * 0.035
            intraday_curve.append({
                "time": pt["time"],
                "spot": pt["spot_price"],
                "straddle": round(atm_straddle_val * (decay + osc), 2),
                "strangle": round(strangle_val * (decay * 0.96 + osc * 1.15), 2),
                "vwap": round(atm_straddle_val * 0.985, 2),
            })

        payoff_curve = []
        atm_k = atm_row["strike_price"]
        for offset in range(-6, 7):
            expiry_price = round(atm_k + offset * step, 2)
            # Short ATM straddle payoff per lot unit
            short_straddle_pnl = round(atm_straddle_val - max(0.0, expiry_price - atm_k) - max(0.0, atm_k - expiry_price), 2)
            # Short OTM strangle payoff
            short_strangle_pnl = round(
                strangle_val - max(0.0, expiry_price - otm_ce["strike_price"]) - max(0.0, otm_pe["strike_price"] - expiry_price),
                2,
            )
            payoff_curve.append({
                "price": expiry_price,
                "short_straddle_pnl": short_straddle_pnl,
                "short_strangle_pnl": short_strangle_pnl,
            })

        return {
            "participant_oi": participant_oi,
            "fii_dii_activity": fii_dii_activity,
            "eod_oi_analysis": eod_oi_analysis,
            "active_strikes_iv": active_strikes_iv,
            "market_breadth": market_breadth,
            "straddle_strangle": {
                "atm_strike": atm_k,
                "spot_price": spot,
                "straddle_premium": atm_straddle_val,
                "strangle_strikes": [otm_pe["strike_price"], otm_ce["strike_price"]],
                "strangle_premium": strangle_val,
                "upper_breakeven": round(atm_k + atm_straddle_val, 2),
                "lower_breakeven": round(atm_k - atm_straddle_val, 2),
                "expected_move_pct": round((atm_straddle_val / spot) * 100, 2) if spot else 0.0,
                "intraday_curve": intraday_curve,
                "payoff_curve": payoff_curve,
            },
        }
