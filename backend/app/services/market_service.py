from datetime import datetime, timezone
from typing import Any

from app.providers.base import MarketDataProvider
from app.services.oi_engine import (
    calculate_max_pain,
    calculate_pcr,
    classify_buildup,
    classify_oi_significance,
    classify_overall_sentiment,
    interpret_option_movement,
    interpret_trending_oi,
)


class MarketAnalyticsService:
    """Orchestrates market data providers and quantitative OI calculations."""

    def __init__(self, provider: MarketDataProvider) -> None:
        self.provider = provider

    def _sample_meta(self) -> dict[str, Any]:
        """Return honest meta for simulated/reference datasets (never claim VERIFIED LIVE)."""
        base = self.provider.build_meta()
        return {
            **base,
            "is_mock": True,
            "data_source": "SAMPLE_DATASET",
            "data_label": "Sample Dataset (Simulated Analytics — Not Live Market Data)",
            "provider_status": "HEALTHY",
            "is_stale": False,
        }

    def list_instruments(self) -> dict[str, Any]:
        return {
            "instruments": self.provider.list_instruments(),
            "meta": self.provider.build_meta(),
        }

    def get_dashboard(self) -> dict[str, Any]:
        raw = self.provider.get_dashboard_data()
        nifty = next((i for i in raw["indices"] if i["symbol"] == "NIFTY"), raw["indices"][0])
        ad_ratio = raw["advances"] / max(1, raw["declines"])
        sentiment = classify_overall_sentiment(nifty["pcr"], ad_ratio, raw["india_vix"]["value"])
        sentiment.update({
            "advances": raw["advances"],
            "declines": raw["declines"],
            "unchanged": raw["unchanged"],
            "ad_ratio": round(ad_ratio, 2),
        })

        return {
            "indices": raw["indices"],
            "global_markets": raw["global_markets"],
            "india_vix": raw["india_vix"],
            "market_sentiment": sentiment,
            "top_gainers": raw["top_gainers"],
            "top_losers": raw["top_losers"],
            "activity_summary": raw["activity_summary"],
            "intraday_chart": raw["intraday_chart"],
            "meta": self.provider.build_meta(),
        }

    def get_futures_oi(
        self,
        segment: str = "all",
        expiry_type: str = "current",
        buildup: str | None = None,
        search: str | None = None,
        sort_by: str = "oi_change_pct",
        sort_dir: str = "desc",
    ) -> dict[str, Any]:
        rows = self.provider.get_futures_oi(segment=segment, expiry_type=expiry_type)

        summary = {
            "total": len(rows),
            "long_buildup": sum(1 for r in rows if r["buildup_type"] == "Long Build-up"),
            "short_buildup": sum(1 for r in rows if r["buildup_type"] == "Short Build-up"),
            "short_covering": sum(1 for r in rows if r["buildup_type"] == "Short Covering"),
            "long_unwinding": sum(1 for r in rows if r["buildup_type"] == "Long Unwinding"),
            "avg_oi_change_pct": round(sum(r["oi_change_pct"] for r in rows) / max(1, len(rows)), 2),
        }

        if buildup and buildup.lower() != "all":
            rows = [r for r in rows if r["buildup_type"].lower() == buildup.lower()]

        if search:
            q = search.strip().lower()
            rows = [r for r in rows if q in r["symbol"].lower() or q in r["name"].lower() or q in r["sector"].lower()]

        allowed_sorts = {"symbol", "ltp", "price_change_pct", "oi", "oi_change", "oi_change_pct", "volume", "basis", "rollover_pct"}
        key = sort_by if sort_by in allowed_sorts else "oi_change_pct"
        reverse = sort_dir.lower() != "asc"
        rows = sorted(rows, key=lambda r: r.get(key, 0), reverse=reverse)

        return {"rows": rows, "summary": summary, "meta": self.provider.build_meta()}

    def get_option_chain(
        self,
        symbol: str = "NIFTY",
        expiry: str | None = None,
        strike_range: int = 12,
    ) -> dict[str, Any]:
        raw = self.provider.get_option_chain(symbol.upper(), expiry)
        strikes = raw["strikes"]
        atm = raw["atm_strike"]
        spot = raw["spot_price"]

        max_pain = calculate_max_pain(strikes)
        total_ce_oi = sum(s["ce_oi"] for s in strikes)
        total_pe_oi = sum(s["pe_oi"] for s in strikes)
        total_ce_chg = sum(s["ce_oi_change"] for s in strikes)
        total_pe_chg = sum(s["pe_oi_change"] for s in strikes)
        total_ce_vol = sum(s["ce_volume"] for s in strikes)
        total_pe_vol = sum(s["pe_volume"] for s in strikes)
        pcr = calculate_pcr(total_pe_oi, total_ce_oi)

        # Filter symmetrically around ATM strike
        atm_idx = next((i for i, s in enumerate(strikes) if s["strike_price"] == atm), len(strikes) // 2)
        if strike_range > 0:
            lo = max(0, atm_idx - strike_range)
            hi = min(len(strikes), atm_idx + strike_range + 1)
            filtered = strikes[lo:hi]
        else:
            filtered = strikes

        formatted_strikes = []
        for s in filtered:
            ce_buildup, _ = classify_buildup(s["ce_change"], s["ce_oi_change"])
            pe_buildup, _ = classify_buildup(s["pe_change"], s["pe_oi_change"])
            formatted_strikes.append({
                "strike_price": s["strike_price"],
                "is_atm": s["is_atm"],
                "is_itm_call": s["strike_price"] < spot,
                "is_itm_put": s["strike_price"] > spot,
                "strike_pcr": calculate_pcr(s["pe_oi"], s["ce_oi"]),
                "call": {
                    "ltp": s["ce_ltp"],
                    "change": s["ce_change"],
                    "change_pct": s["ce_change_pct"],
                    "volume": s["ce_volume"],
                    "oi": s["ce_oi"],
                    "oi_change": s["ce_oi_change"],
                    "oi_change_pct": s["ce_oi_change_pct"],
                    "iv": s["ce_iv"],
                    "bid": s["ce_bid"],
                    "ask": s["ce_ask"],
                    "delta": s["ce_delta"],
                    "buildup": ce_buildup,
                },
                "put": {
                    "ltp": s["pe_ltp"],
                    "change": s["pe_change"],
                    "change_pct": s["pe_change_pct"],
                    "volume": s["pe_volume"],
                    "oi": s["pe_oi"],
                    "oi_change": s["pe_oi_change"],
                    "oi_change_pct": s["pe_oi_change_pct"],
                    "iv": s["pe_iv"],
                    "bid": s["pe_bid"],
                    "ask": s["pe_ask"],
                    "delta": s["pe_delta"],
                    "buildup": pe_buildup,
                },
            })

        return {
            "symbol": raw["symbol"],
            "expiry": raw["expiry"],
            "spot_price": spot,
            "atm_strike": atm,
            "max_pain": max_pain,
            "pcr": pcr,
            "total_call_oi": total_ce_oi,
            "total_put_oi": total_pe_oi,
            "total_call_oi_change": total_ce_chg,
            "total_put_oi_change": total_pe_chg,
            "total_call_volume": total_ce_vol,
            "total_put_volume": total_pe_vol,
            "strikes": formatted_strikes,
            "meta": self.provider.build_meta(),
        }

    def get_trending_oi(self, symbol: str = "NIFTY", expiry: str | None = None, interval: str = "5m") -> dict[str, Any]:
        raw = self.provider.get_trending_oi_series(symbol.upper(), expiry, interval)
        series = []
        for p in raw["points"]:
            cw, pw, sentiment, interpretation = interpret_trending_oi(p["put_oi_change"], p["call_oi_change"])
            series.append({
                **p,
                "call_writing": cw,
                "put_writing": pw,
                "sentiment": sentiment,
                "interpretation": interpretation,
            })

        latest = series[-1]
        bullish_count = sum(1 for p in series if "Bullish" in p["sentiment"])
        bearish_count = sum(1 for p in series if "Bearish" in p["sentiment"])
        summary = {
            "net_oi_diff": latest["diff_oi"],
            "current_pcr": latest["pcr"],
            "current_sentiment": latest["sentiment"],
            "bullish_bars": bullish_count,
            "bearish_bars": bearish_count,
            "neutral_bars": len(series) - bullish_count - bearish_count,
            "call_oi_total_change": latest["call_oi_change"],
            "put_oi_total_change": latest["put_oi_change"],
        }

        return {
            "symbol": raw["symbol"],
            "expiry": raw["expiry"],
            "interval": raw["interval"],
            "latest": latest,
            "series": series,
            "summary": summary,
            "meta": self.provider.build_meta(),
        }

    def get_big_oi_movements(
        self,
        symbol: str = "NIFTY",
        expiry: str | None = None,
        threshold_pct: float = 15.0,
        option_type: str = "ALL",
    ) -> dict[str, Any]:
        raw = self.provider.get_option_chain(symbol.upper(), expiry)
        now_label = datetime.now(timezone.utc).strftime("%H:%M UTC")
        movements = []

        for s in raw["strikes"]:
            for opt in ("CE", "PE"):
                if option_type.upper() in {"CE", "PE"} and opt != option_type.upper():
                    continue
                prefix = "ce" if opt == "CE" else "pe"
                oi_chg_pct = s[f"{prefix}_oi_change_pct"]
                if abs(oi_chg_pct) < threshold_pct:
                    continue
                oi = s[f"{prefix}_oi"]
                oi_chg = s[f"{prefix}_oi_change"]
                vol = s[f"{prefix}_volume"]
                ltp = s[f"{prefix}_ltp"]
                price_chg_pct = s[f"{prefix}_change_pct"]
                iv = s[f"{prefix}_iv"]

                significance = classify_oi_significance(oi_chg_pct, threshold_pct)
                interpretation = interpret_option_movement(opt, oi_chg, price_chg_pct)

                # Mini 5-step buildup trajectory
                history = [
                    {"t": "-60m", "oi": int(max(1000, oi - oi_chg * 1.0))},
                    {"t": "-45m", "oi": int(max(1000, oi - oi_chg * 0.72))},
                    {"t": "-30m", "oi": int(max(1000, oi - oi_chg * 0.48))},
                    {"t": "-15m", "oi": int(max(1000, oi - oi_chg * 0.21))},
                    {"t": "Now", "oi": oi},
                ]

                movements.append({
                    "id": f"{raw['symbol']}-{int(s['strike_price'])}-{opt}",
                    "symbol": raw["symbol"],
                    "expiry": raw["expiry"],
                    "strike_price": s["strike_price"],
                    "option_type": opt,
                    "ltp": ltp,
                    "price_change_pct": price_chg_pct,
                    "oi": oi,
                    "oi_change": oi_chg,
                    "oi_change_pct": oi_chg_pct,
                    "volume": vol,
                    "volume_change_pct": round(abs(oi_chg_pct) * 1.18 + 6.4, 2),
                    "iv": iv,
                    "significance": significance,
                    "interpretation": interpretation,
                    "detected_at": now_label,
                    "history": history,
                })

        movements.sort(key=lambda m: abs(m["oi_change_pct"]), reverse=True)
        summary = {
            "total_alerts": len(movements),
            "call_alerts": sum(1 for m in movements if m["option_type"] == "CE"),
            "put_alerts": sum(1 for m in movements if m["option_type"] == "PE"),
            "extreme_alerts": sum(1 for m in movements if m["significance"] == "EXTREME"),
            "high_alerts": sum(1 for m in movements if m["significance"] == "HIGH"),
        }

        return {
            "symbol": raw["symbol"],
            "expiry": raw["expiry"],
            "threshold_pct": threshold_pct,
            "movements": movements,
            "summary": summary,
            "meta": self.provider.build_meta(),
        }

    def get_oi_stats(self, symbol: str = "NIFTY", expiry: str | None = None) -> dict[str, Any]:
        raw = self.provider.get_option_chain(symbol.upper(), expiry)
        strikes = raw["strikes"]
        atm = raw["atm_strike"]
        atm_row = next((s for s in strikes if s["is_atm"]), strikes[len(strikes) // 2])

        tot_ce = sum(s["ce_oi"] for s in strikes)
        tot_pe = sum(s["pe_oi"] for s in strikes)
        tot_ce_chg = sum(s["ce_oi_change"] for s in strikes)
        tot_pe_chg = sum(s["pe_oi_change"] for s in strikes)
        tot_ce_vol = sum(s["ce_volume"] for s in strikes)
        tot_pe_vol = sum(s["pe_volume"] for s in strikes)

        top_calls = sorted(strikes, key=lambda s: s["ce_oi"], reverse=True)[:3]
        top_puts = sorted(strikes, key=lambda s: s["pe_oi"], reverse=True)[:3]

        pcr_oi = calculate_pcr(tot_pe, tot_ce)
        pcr_vol = calculate_pcr(tot_pe_vol, tot_ce_vol)
        pcr_chg = calculate_pcr(max(0, tot_pe_chg), max(1, tot_ce_chg)) if tot_ce_chg > 0 else pcr_oi

        strike_dist = [
            {
                "strike": str(int(s["strike_price"])) if s["strike_price"].is_integer() else str(s["strike_price"]),
                "strike_price": s["strike_price"],
                "call_oi": s["ce_oi"],
                "put_oi": s["pe_oi"],
                "call_oi_change": s["ce_oi_change"],
                "put_oi_change": s["pe_oi_change"],
                "is_atm": s["is_atm"],
            }
            for s in strikes
        ]

        return {
            "symbol": raw["symbol"],
            "expiry": raw["expiry"],
            "spot_price": raw["spot_price"],
            "atm_strike": atm,
            "max_pain": calculate_max_pain(strikes),
            "total_call_oi": tot_ce,
            "total_put_oi": tot_pe,
            "total_call_oi_change": tot_ce_chg,
            "total_put_oi_change": tot_pe_chg,
            "pcr_oi": pcr_oi,
            "pcr_volume": pcr_vol,
            "pcr_oi_change": pcr_chg,
            "atm_call_oi": atm_row["ce_oi"],
            "atm_put_oi": atm_row["pe_oi"],
            "highest_call_oi_strike": top_calls[0]["strike_price"],
            "highest_put_oi_strike": top_puts[0]["strike_price"],
            "support_zones": [s["strike_price"] for s in top_puts],
            "resistance_zones": [s["strike_price"] for s in top_calls],
            "participation": {
                "call_share_pct": round((tot_ce / max(1, tot_ce + tot_pe)) * 100, 1),
                "put_share_pct": round((tot_pe / max(1, tot_ce + tot_pe)) * 100, 1),
                "volume_to_oi_ratio": round((tot_ce_vol + tot_pe_vol) / max(1, tot_ce + tot_pe), 2),
                "bias": "Bullish Support" if pcr_oi > 1.1 else ("Bearish Pressure" if pcr_oi < 0.85 else "Balanced"),
            },
            "strike_distribution": strike_dist,
            "meta": self.provider.build_meta(),
        }

    def get_oi_charts(self, symbol: str = "NIFTY", expiry: str | None = None, interval: str = "5m") -> dict[str, Any]:
        chain = self.provider.get_option_chain(symbol.upper(), expiry)
        hist = self.provider.get_historical_series(symbol.upper(), dataset_type="oi", interval=interval)
        trending = self.provider.get_trending_oi_series(symbol.upper(), expiry, interval)["points"]

        strike_oi = [
            {
                "strike": str(int(s["strike_price"])) if s["strike_price"].is_integer() else str(s["strike_price"]),
                "call_oi": s["ce_oi"],
                "put_oi": s["pe_oi"],
                "call_oi_change": s["ce_oi_change"],
                "put_oi_change": s["pe_oi_change"],
            }
            for s in chain["strikes"]
        ]

        price_vs_oi = [
            {
                "time": p["time"],
                "price": p["close"],
                "total_oi": p["call_oi"] + p["put_oi"],
                "futures_oi": p["futures_oi"],
                "pcr": p["pcr"],
            }
            for p in hist
        ]

        return {
            "symbol": chain["symbol"],
            "expiry": chain["expiry"],
            "interval": interval,
            "candles": [
                {
                    "time": p["unix_time"],
                    "label": p["time"],
                    "open": p["open"],
                    "high": p["high"],
                    "low": p["low"],
                    "close": p["close"],
                    "volume": p["volume"],
                }
                for p in hist
            ],
            "strike_oi": strike_oi,
            "price_vs_oi": price_vs_oi,
            "call_vs_put_trend": trending,
            "meta": self.provider.build_meta(),
        }

    def get_premium_analysis(self, symbol: str = "NIFTY", expiry: str | None = None) -> dict[str, Any]:
        chain = self.provider.get_option_chain(symbol.upper(), expiry)
        hist = self.provider.get_historical_series(symbol.upper(), dataset_type="premium", interval="15m")
        atm_row = next((s for s in chain["strikes"] if s["is_atm"]), chain["strikes"][len(chain["strikes"]) // 2])
        rows = [
            {
                "strike": s["strike_price"],
                "is_atm": s["is_atm"],
                "ce_ltp": s["ce_ltp"],
                "pe_ltp": s["pe_ltp"],
                "ce_change_pct": s["ce_change_pct"],
                "pe_change_pct": s["pe_change_pct"],
                "combined_premium": round(s["ce_ltp"] + s["pe_ltp"], 2),
                "premium_diff": round(s["ce_ltp"] - s["pe_ltp"], 2),
                "ce_iv": s["ce_iv"],
                "pe_iv": s["pe_iv"],
            }
            for s in chain["strikes"]
        ]
        atm_straddle = round(atm_row["ce_ltp"] + atm_row["pe_ltp"], 2)
        return {
            "symbol": chain["symbol"],
            "expiry": chain["expiry"],
            "spot_price": chain["spot_price"],
            "atm_strike": chain["atm_strike"],
            "atm_straddle_premium": atm_straddle,
            "rows": rows,
            "historical_premium": [
                {
                    "time": p["time"],
                    "spot": p["close"],
                    "atm_straddle": p["atm_straddle"],
                    "atm_iv": p["atm_iv"],
                }
                for p in hist
            ],
            "summary": {
                "highest_ce_premium": max(r["ce_ltp"] for r in rows),
                "highest_pe_premium": max(r["pe_ltp"] for r in rows),
                "avg_ce_iv": round(sum(r["ce_iv"] for r in rows) / max(1, len(rows)), 2),
                "avg_pe_iv": round(sum(r["pe_iv"] for r in rows) / max(1, len(rows)), 2),
            },
            "meta": self.provider.build_meta(),
        }

    def get_historical_data(
        self,
        symbol: str = "NIFTY",
        dataset_type: str = "oi",
        selected_date: str | None = None,
        interval: str = "5m",
    ) -> dict[str, Any]:
        records = self.provider.get_historical_series(symbol.upper(), dataset_type, selected_date, interval)
        high_val = max((r["high"] for r in records), default=0.0)
        low_val = min((r["low"] for r in records), default=0.0)
        avg_pcr = round(sum(r["pcr"] for r in records) / max(1, len(records)), 2)
        return {
            "symbol": symbol.upper(),
            "dataset_type": dataset_type,
            "selected_date": selected_date or datetime.now(timezone.utc).date().isoformat(),
            "interval": interval,
            "records": records,
            "summary": {
                "records_count": len(records),
                "period_high": high_val,
                "period_low": low_val,
                "average_pcr": avg_pcr,
                "closing_price": records[-1]["close"] if records else 0.0,
            },
            "meta": self.provider.build_meta(),
        }

    def get_additional_analytics(self, symbol: str = "NIFTY", expiry: str | None = None) -> dict[str, Any]:
        data = self.provider.get_additional_analytics(symbol.upper(), expiry)
        return {
            "symbol": symbol.upper(),
            "expiry": expiry or self.provider.list_instruments()[0]["current_expiry"],
            **data,
            "meta": self.provider.build_meta(),
        }

    def get_connecting_dots(
        self,
        symbol: str = "BANKNIFTY",
        mode: str = "live",
        selected_date: str | None = None,
        interval: str = "5m",
    ) -> dict[str, Any]:
        """Generate interval-wise multi-indicator Connecting Dots signal matrix.

        Computes 11 directional signals per bar (UP/DOWN/NEUTRAL) and derives the
        composite row Trend:
          - Ext. Bullish: net >= +6
          - Bullish:      net >= +2
          - Ext. Bearish: net <= -6
          - Bearish:      net <= -2
          - Neutral:      otherwise
        """
        import hashlib
        import random
        from datetime import date as date_cls, timedelta

        sym = symbol.upper()
        date_str = selected_date or datetime.now(timezone.utc).date().isoformat()
        interval_minutes = {"1m": 1, "3m": 3, "5m": 5, "15m": 15, "30m": 30, "1h": 60}.get(interval, 3)

        # Compute real Connecting Dots matrix from live DhanHQ candles, VIX, and Option Chain
        get_candles_fn = getattr(self.provider, "get_candles", None)
        if not self.provider.is_mock and callable(get_candles_fn):
            try:
                # Always fetch multi-day intraday candles first so both live & recent historical modes
                # have real previous-day close, full SuperTrend/RSI warmup, and the full 09:15-15:30 session.
                live_bars = get_candles_fn(symbol=sym, interval=interval, range_key="1d", selected_date=None)
                use_date_vix: str | None = None
                if mode == "historical" and live_bars:
                    available_dates = {
                        (datetime.fromtimestamp(int(b["time"]), tz=timezone.utc) + timedelta(hours=5, minutes=30)).strftime("%Y-%m-%d")
                        for b in live_bars
                    }
                    earliest_date = min(available_dates) if available_dates else date_str
                    if date_str not in available_dates and date_str < earliest_date:
                        specific_bars = get_candles_fn(symbol=sym, interval=interval, range_key="1d", selected_date=date_str)
                        if specific_bars:
                            live_bars = specific_bars
                            use_date_vix = date_str
                if live_bars:
                    vix_bars: list[dict[str, Any]] = []
                    try:
                        vix_bars = get_candles_fn(symbol="INDIAVIX", interval=interval, range_key="1d", selected_date=use_date_vix)
                    except Exception:
                        vix_bars = []
                    vix_by_ts = {int(b["time"]): float(b["close"]) for b in vix_bars}

                    # Live Option Chain snapshot for OI / IV bias
                    oc_oi_sig = "NEUTRAL"
                    oc_iv_sig = "NEUTRAL"
                    oc_pcr_note = "N/A"
                    try:
                        oc = self.provider.get_option_chain(sym)
                        total_ce_oi = sum(int(r.get("ce_oi") or 0) for r in oc.get("strikes") or [])
                        total_pe_oi = sum(int(r.get("pe_oi") or 0) for r in oc.get("strikes") or [])
                        pcr = total_pe_oi / max(1, total_ce_oi)
                        oc_pcr_note = f"PCR = {pcr:.2f}"
                        if pcr >= 1.05:
                            oc_oi_sig = "UP"
                        elif pcr <= 0.95:
                            oc_oi_sig = "DOWN"
                        atm_row = next((r for r in oc.get("strikes") or [] if r.get("is_atm")), None)
                        if atm_row:
                            ce_iv = float(atm_row.get("ce_iv") or 0.0)
                            pe_iv = float(atm_row.get("pe_iv") or 0.0)
                            if pe_iv > ce_iv + 0.5:
                                oc_iv_sig = "DOWN"
                            elif ce_iv > pe_iv + 0.5:
                                oc_iv_sig = "UP"
                    except Exception:
                        pass

                    # Technical indicator series across real bars (resetting VWAP each IST session)
                    cum_pv = 0.0
                    cum_w = 0.0
                    avg_gain = 0.0
                    avg_loss = 0.0
                    atr = 0.0
                    upper_band = 0.0
                    lower_band = 0.0
                    st_dir = 1
                    cur_session_date: str | None = None
                    prev_day_close: float | None = None
                    last_bar_close: float | None = None
                    session_open = float(live_bars[0]["open"])
                    prev_vix: float | None = None
                    vol_window: list[int] = []
                    live_rows: list[dict[str, Any]] = []
                    row_session_dates: list[str] = []

                    for i, bar in enumerate(live_bars):
                        ts = int(bar["time"])
                        dt_end = datetime.fromtimestamp(ts, tz=timezone.utc)
                        dt_start = dt_end - timedelta(minutes=interval_minutes)
                        ist_s = dt_start + timedelta(hours=5, minutes=30)
                        ist_e = dt_end + timedelta(hours=5, minutes=30)
                        bar_ist_date = ist_e.strftime("%Y-%m-%d")
                        open_p = float(bar["open"])
                        high_p = float(bar["high"])
                        low_p = float(bar["low"])
                        close_p = float(bar["close"])
                        vol = int(bar.get("volume") or 0)

                        # Reset intraday VWAP and track previous trading day's closing price at each IST session boundary
                        if bar_ist_date != cur_session_date:
                            if last_bar_close is not None:
                                prev_day_close = last_bar_close
                            cur_session_date = bar_ist_date
                            session_open = open_p
                            cum_pv = 0.0
                            cum_w = 0.0

                        # Intraday VWAP (equal weight fallback for spot indices where volume is 0)
                        typical = (high_p + low_p + close_p) / 3.0
                        w = float(vol) if vol > 0 else 1.0
                        cum_pv += typical * w
                        cum_w += w
                        vwap_val = cum_pv / max(1.0, cum_w)
                        vwap_sig = "UP" if close_p > vwap_val else ("DOWN" if close_p < vwap_val else "NEUTRAL")

                        # SuperTrend (ATR 10, multiplier 2)
                        if i == 0:
                            tr = high_p - low_p
                            atr = tr
                            upper_band = (high_p + low_p) / 2.0 + 2.0 * atr
                            lower_band = (high_p + low_p) / 2.0 - 2.0 * atr
                        else:
                            prev_c = float(live_bars[i - 1]["close"])
                            tr = max(high_p - low_p, abs(high_p - prev_c), abs(low_p - prev_c))
                            atr = (atr * i + tr) / (i + 1) if i < 10 else (atr * 9.0 + tr) / 10.0
                            hl2 = (high_p + low_p) / 2.0
                            b_up = hl2 + 2.0 * atr
                            b_lo = hl2 - 2.0 * atr
                            upper_band = b_up if (b_up < upper_band or prev_c > upper_band) else upper_band
                            lower_band = b_lo if (b_lo > lower_band or prev_c < lower_band) else lower_band
                            if close_p > upper_band:
                                st_dir = 1
                            elif close_p < lower_band:
                                st_dir = -1
                        st_sig = "UP" if st_dir == 1 else "DOWN"

                        # Wilder's RSI(14)
                        if i == 0:
                            rsi_val = 50.0
                        else:
                            delta = close_p - float(live_bars[i - 1]["close"])
                            g = max(0.0, delta)
                            l = max(0.0, -delta)
                            if i <= 14:
                                avg_gain += g / 14.0
                                avg_loss += l / 14.0
                            else:
                                avg_gain = (avg_gain * 13.0 + g) / 14.0
                                avg_loss = (avg_loss * 13.0 + l) / 14.0
                            rsi_val = 100.0 if avg_loss == 0 else (100.0 - 100.0 / (1.0 + avg_gain / avg_loss))
                        rsi_val = round(rsi_val, 1)
                        rsi_sig = "UP" if rsi_val >= 55 else ("DOWN" if rsi_val <= 45 else "NEUTRAL")

                        # Price (bar close vs bar open) & Daily Trend (close vs previous day close)
                        price_sig = "UP" if close_p > open_p else ("DOWN" if close_p < open_p else "NEUTRAL")
                        daily_ref = prev_day_close if prev_day_close is not None else session_open
                        daily_sig = "UP" if close_p > daily_ref else ("DOWN" if close_p < daily_ref else "NEUTRAL")
                        last_bar_close = close_p

                        # Volume vs rolling average
                        vol_sig = "NEUTRAL"
                        if vol > 0:
                            avg_v = sum(vol_window[-10:]) / max(1, len(vol_window[-10:])) if vol_window else vol
                            if vol > avg_v * 1.15:
                                vol_sig = "UP" if close_p >= open_p else "DOWN"
                            vol_window.append(vol)

                        # India VIX (inverse correlation to equity trend)
                        vix_sig = "NEUTRAL"
                        cur_vix = vix_by_ts.get(ts)
                        if cur_vix is not None:
                            if prev_vix is not None:
                                if cur_vix < prev_vix:
                                    vix_sig = "UP"
                                elif cur_vix > prev_vix:
                                    vix_sig = "DOWN"
                            prev_vix = cur_vix

                        # OI interpretation (per-bar OI if present, else live OC PCR bias)
                        oi_inter_sig = oc_oi_sig
                        if i > 0:
                            cur_oi_b = int(bar.get("oi") or 0)
                            prev_oi_b = int(live_bars[i - 1].get("oi") or 0)
                            if cur_oi_b > 0 and prev_oi_b > 0:
                                bu, _ = classify_buildup(close_p - open_p, cur_oi_b - prev_oi_b)
                                oi_inter_sig = "UP" if bu in {"Long Build-up", "Short Covering"} else ("DOWN" if bu in {"Short Build-up", "Long Unwinding"} else "NEUTRAL")

                        dow_sig = "NEUTRAL"  # Global US index outside DhanHQ India scope
                        signals = [
                            dow_sig, vix_sig, vol_sig, oc_iv_sig, oc_oi_sig,
                            oi_inter_sig, vwap_sig, st_sig, rsi_sig, price_sig, daily_sig,
                        ]
                        bull_c = sum(1 for s in signals if s == "UP")
                        bear_c = sum(1 for s in signals if s == "DOWN")
                        net = bull_c - bear_c
                        if net >= 5:
                            trend = "Ext. Bullish"
                        elif net >= 2:
                            trend = "Bullish"
                        elif net <= -5:
                            trend = "Ext. Bearish"
                        elif net <= -2:
                            trend = "Bearish"
                        else:
                            trend = "Neutral"

                        row_session_dates.append(bar_ist_date)
                        live_rows.append({
                            "date_time": f"{ist_s.strftime('%H:%M')}-{ist_e.strftime('%H:%M')}",
                            "timestamp": dt_end.isoformat(),
                            "trend": trend,
                            "bull_count": bull_c,
                            "bear_count": bear_c,
                            "dow_jones": dow_sig,
                            "vix": vix_sig,
                            "volume": vol_sig,
                            "active_strike_iv": oc_iv_sig,
                            "active_strike_oi": oc_oi_sig,
                            "oi_inter": oi_inter_sig,
                            "vwap": vwap_sig,
                            "supertrend": st_sig,
                            "rsi": rsi_sig,
                            "price": price_sig,
                            "daily_trend": daily_sig,
                            "spot_price": round(close_p, 2),
                            "rsi_value": rsi_val,
                            "notes": {
                                "rsi": f"RSI(14) = {rsi_val}",
                                "price": f"Spot = {close_p:,.2f}",
                                "vwap": f"VWAP = {vwap_val:,.2f}",
                                "oi": oc_pcr_note,
                                "summary": f"{bull_c} bullish / {bear_c} bearish signals (live Dhan)",
                            },
                        })

                    # Keep the full requested (or latest) trading session (09:15-15:30: 75 rows for 5m, 125 for 3m)
                    unique_dates = sorted(set(row_session_dates))
                    min_avail_date = unique_dates[0] if unique_dates else date_str
                    max_avail_date = unique_dates[-1] if unique_dates else date_str
                    resolved_date = date_str
                    if unique_dates:
                        target_date = (
                            date_str
                            if (mode == "historical" and date_str in unique_dates)
                            else max_avail_date
                        )
                        resolved_date = target_date
                        live_rows = [
                            r for r, d in zip(live_rows, row_session_dates)
                            if d == target_date
                        ]
                    live_rows.reverse()
                    for idx, r in enumerate(live_rows, start=1):
                        r["index"] = idx
                    summary = {
                        "ext_bullish": sum(1 for r in live_rows if r["trend"] == "Ext. Bullish"),
                        "bullish": sum(1 for r in live_rows if r["trend"] == "Bullish"),
                        "neutral": sum(1 for r in live_rows if r["trend"] == "Neutral"),
                        "bearish": sum(1 for r in live_rows if r["trend"] == "Bearish"),
                        "ext_bearish": sum(1 for r in live_rows if r["trend"] == "Ext. Bearish"),
                        "latest_trend": live_rows[0]["trend"] if live_rows else "Neutral",
                    }
                    return {
                        "mode": mode if mode in {"live", "historical"} else "live",
                        "symbol": sym,
                        "selected_date": resolved_date,
                        "interval": interval,
                        "total_rows": len(live_rows),
                        "rows": live_rows,
                        "summary": summary,
                        "min_date": min_avail_date,
                        "max_date": max_avail_date,
                        "available_dates": unique_dates,
                        "meta": self.provider.build_meta(),
                    }
            except Exception:
                pass

        # Anchor to 09:15 IST (03:45 UTC) and build full 09:15-15:30 session bars
        # (15:25-15:30 for 5m = 75 rows, 15:27-15:30 for 3m = 125 rows, etc.)
        base_d = date_cls.fromisoformat(date_str)
        start_utc = datetime(base_d.year, base_d.month, base_d.day, 3, 45, tzinfo=timezone.utc)
        bar_count = max(1, 375 // interval_minutes)

        base_spot_map = {"NIFTY": 24685.4, "BANKNIFTY": 52410.75, "FINNIFTY": 23892.3, "MIDCPNIFTY": 12642.15}
        spot = base_spot_map.get(sym, 24685.4)

        digest = hashlib.sha256(f"cd-{sym}-{mode}-{date_str}-{interval}".encode("utf-8")).hexdigest()
        rng = random.Random(int(digest[:12], 16))

        def _pick(weights: tuple[float, float, float]) -> str:
            r = rng.random()
            if r < weights[0]:
                return "UP"
            if r < weights[0] + weights[1]:
                return "DOWN"
            return "NEUTRAL"

        # Slightly persistent daily/global cues across the session
        dj_bias = (0.45, 0.50, 0.05)
        daily_bias = (0.40, 0.55, 0.05)
        rows = []

        for i in range(bar_count):
            bar_start_utc = start_utc + timedelta(minutes=i * interval_minutes)
            bar_end_utc = bar_start_utc + timedelta(minutes=interval_minutes)
            ist_s = bar_start_utc + timedelta(hours=5, minutes=30)
            ist_e = bar_end_utc + timedelta(hours=5, minutes=30)
            date_time_label = f"{ist_s.strftime('%H:%M')}-{ist_e.strftime('%H:%M')}"

            # Occasionally produce a strong confluence bar (Ext. Bullish / Ext. Bearish)
            regime = rng.random()
            if regime < 0.14:
                w = (0.80, 0.06, 0.14)
            elif regime < 0.28:
                w = (0.06, 0.80, 0.14)
            else:
                w = (0.42, 0.42, 0.16)

            dow_jones = _pick(dj_bias)
            vix = _pick((0.55, 0.35, 0.10))
            volume = _pick((0.10, 0.08, 0.82))
            active_strike_iv = _pick((0.36, 0.28, 0.36))
            active_strike_oi = _pick(w)
            oi_inter = _pick(w)
            vwap = _pick(w)
            supertrend = _pick((0.52, 0.38, 0.10) if w[0] > 0.5 else w)
            rsi_val = round(rng.uniform(32.0, 69.0), 1)
            rsi = "UP" if rsi_val >= 58 else ("DOWN" if rsi_val <= 42 else "NEUTRAL")
            price = _pick(w)
            daily_trend = _pick(daily_bias)

            spot = round(spot + rng.uniform(-55, 62), 2)

            signals = [
                dow_jones,
                vix,
                volume,
                active_strike_iv,
                active_strike_oi,
                oi_inter,
                vwap,
                supertrend,
                rsi,
                price,
                daily_trend,
            ]
            bull_count = sum(1 for s in signals if s == "UP")
            bear_count = sum(1 for s in signals if s == "DOWN")
            net = bull_count - bear_count

            if net >= 6:
                trend = "Ext. Bullish"
            elif net >= 2:
                trend = "Bullish"
            elif net <= -6:
                trend = "Ext. Bearish"
            elif net <= -2:
                trend = "Bearish"
            else:
                trend = "Neutral"

            rows.append({
                "date_time": date_time_label,
                "timestamp": bar_end_utc.isoformat(),
                "trend": trend,
                "bull_count": bull_count,
                "bear_count": bear_count,
                "dow_jones": dow_jones,
                "vix": vix,
                "volume": volume,
                "active_strike_iv": active_strike_iv,
                "active_strike_oi": active_strike_oi,
                "oi_inter": oi_inter,
                "vwap": vwap,
                "supertrend": supertrend,
                "rsi": rsi,
                "price": price,
                "daily_trend": daily_trend,
                "spot_price": spot,
                "rsi_value": rsi_val,
                "notes": {
                    "rsi": f"RSI(14) = {rsi_val}",
                    "price": f"Spot ≈ {spot:,.2f}",
                    "summary": f"{bull_count} bullish / {bear_count} bearish signals",
                },
            })

        # Reverse so newest bar is row 1 (matching live terminal table order)
        rows.reverse()
        for idx, r in enumerate(rows, start=1):
            r["index"] = idx

        summary = {
            "ext_bullish": sum(1 for r in rows if r["trend"] == "Ext. Bullish"),
            "bullish": sum(1 for r in rows if r["trend"] == "Bullish"),
            "neutral": sum(1 for r in rows if r["trend"] == "Neutral"),
            "bearish": sum(1 for r in rows if r["trend"] == "Bearish"),
            "ext_bearish": sum(1 for r in rows if r["trend"] == "Ext. Bearish"),
            "latest_trend": rows[0]["trend"] if rows else "Neutral",
        }

        today_ist = (datetime.now(timezone.utc) + timedelta(hours=5, minutes=30)).date()
        max_sample_date = today_ist.isoformat()
        min_sample_date = (today_ist - timedelta(days=88)).isoformat()
        return {
            "mode": mode if mode in {"live", "historical"} else "live",
            "symbol": sym,
            "selected_date": date_str,
            "interval": interval,
            "total_rows": len(rows),
            "rows": rows,
            "summary": summary,
            "min_date": min_sample_date,
            "max_date": max_sample_date,
            "available_dates": [],
            "meta": self._sample_meta(),
        }

    def get_advance_chart(
        self,
        symbol: str = "NIFTY",
        interval: str = "5m",
        range_key: str = "1d",
    ) -> dict[str, Any]:
        """Return realistic multi-session OHLCV + OI candles for Advance Chart."""
        import hashlib
        import math
        import random
        from datetime import date as date_cls

        sym = symbol.upper().replace("-I", "")

        # When a live provider supports real OHLCV candles (e.g., DhanHQ v2), prefer real data.
        get_candles_fn = getattr(self.provider, "get_candles", None)
        if not self.provider.is_mock and callable(get_candles_fn):
            try:
                live_bars = get_candles_fn(symbol=sym, interval=interval, range_key=range_key)
                if live_bars:
                    oi_profile: list[dict[str, Any]] = []
                    try:
                        oc = self.provider.get_option_chain(sym)
                        atm = float(oc.get("atm_strike") or 0)
                        strikes = oc.get("strikes") or []
                        atm_idx = next((idx for idx, r in enumerate(strikes) if float(r.get("strike_price", 0)) == atm), len(strikes) // 2)
                        window = strikes[max(0, atm_idx - 5): atm_idx + 6]
                        oi_profile = [
                            {
                                "strike": r["strike_price"],
                                "call_oi": int(r.get("ce_oi") or 0),
                                "put_oi": int(r.get("pe_oi") or 0),
                            }
                            for r in window
                        ]
                    except Exception:
                        oi_profile = []
                    effective_interval = "1d" if (interval == "1d" or range_key in {"1m", "3m", "6m", "1y", "5y"}) else interval
                    return {
                        "symbol": sym,
                        "contract": f"{sym} SPOT",
                        "exchange": "NSE",
                        "interval": effective_interval,
                        "range_key": range_key,
                        "candles": live_bars,
                        "oi_profile": oi_profile,
                        "meta": self.provider.build_meta(),
                    }
            except Exception as exc:
                import logging
                logging.getLogger(__name__).warning("Advance chart live Dhan fetch failed (%s %s %s): %s", sym, interval, range_key, exc)

        base_map = {
            "NIFTY": 25392.70,
            "BANKNIFTY": 52410.75,
            "FINNIFTY": 23892.30,
            "MIDCPNIFTY": 12642.15,
            "RELIANCE": 1324.80,
            "HDFCBANK": 1768.40,
            "ICICIBANK": 1296.25,
            "SBIN": 846.90,
        }
        anchor_close = base_map.get(sym, 25392.70)
        count_map = {"1d": 75, "5d": 160, "1m": 180, "3m": 200, "6m": 210, "1y": 220, "5y": 240}
        bar_count = count_map.get(range_key, 160)
        step_sec = {
            "1m": 60,
            "3m": 180,
            "5m": 300,
            "15m": 900,
            "30m": 1800,
            "1h": 3600,
            "1d": 86400,
        }.get(interval, 180)

        rng = random.Random(int(hashlib.sha256(f"adv-{sym}-{interval}-{range_key}".encode()).hexdigest()[:12], 16))

        # Generate a smooth realistic walk ending near anchor_close
        closes: list[float] = []
        cur = anchor_close * (1 + rng.uniform(-0.008, 0.008))
        vol_scale = 0.0016 if step_sec <= 300 else (0.0032 if step_sec <= 3600 else 0.009)
        for i in range(bar_count):
            wave = math.sin(i * 0.09) * vol_scale * 0.45
            cur = cur * (1 + rng.uniform(-vol_scale, vol_scale * 1.02) + wave)
            closes.append(cur)

        # Shift series so final close matches realistic anchor price
        ratio = anchor_close / max(1.0, closes[-1])
        closes = [round(c * ratio, 2) for c in closes]

        # Build strictly ascending timestamps skipping non-trading gaps visually
        now_utc = datetime.now(timezone.utc).replace(second=0, microsecond=0)
        start_ts = int(now_utc.timestamp()) - bar_count * step_sec

        candles = []
        prev_close = round(closes[0] * (1 + rng.uniform(-0.001, 0.001)), 2)
        base_oi = 14_200_000 if sym in {"NIFTY", "BANKNIFTY", "FINNIFTY", "MIDCPNIFTY"} else 3_600_000

        for i, close_p in enumerate(closes):
            ts = start_ts + i * step_sec
            open_p = prev_close
            wick = abs(close_p - open_p) * rng.uniform(0.35, 1.35) + close_p * vol_scale * rng.uniform(0.15, 0.55)
            high_p = round(max(open_p, close_p) + wick * rng.uniform(0.25, 0.7), 2)
            low_p = round(min(open_p, close_p) - wick * rng.uniform(0.25, 0.7), 2)
            is_spike = rng.random() > 0.93
            volume = int(rng.uniform(12_000, 48_000) * (3.8 if is_spike else 1.0))
            base_oi = max(500_000, base_oi + int(rng.uniform(-90_000, 125_000)))
            candles.append({
                "time": ts,
                "open": open_p,
                "high": high_p,
                "low": low_p,
                "close": close_p,
                "volume": volume,
                "oi": base_oi,
            })
            prev_close = close_p

        today = date_cls.today()
        contract_label = f"{sym}{today.strftime('%y%b').upper()}FUT"
        # Simple mock strike OI profile for "Show Oi Bar (Beta)"
        step_size = 50 if sym in {"NIFTY", "FINNIFTY"} else (100 if sym == "BANKNIFTY" else 20)
        atm = round(anchor_close / step_size) * step_size
        oi_profile = [
            {
                "strike": atm + k * step_size,
                "call_oi": int(rng.uniform(800_000, 4_500_000)),
                "put_oi": int(rng.uniform(800_000, 4_800_000)),
            }
            for k in range(-5, 6)
        ]

        return {
            "symbol": f"{sym}-I",
            "contract": contract_label,
            "exchange": "NSE",
            "interval": interval,
            "range_key": range_key,
            "candles": candles,
            "oi_profile": oi_profile,
            "meta": self._sample_meta(),
        }

    def get_futures_analysis(
        self,
        symbol: str = "BANKNIFTY",
        mode: str = "live",
        expiry_type: str = "current",
        selected_date: str | None = None,
        interval: str = "5m",
    ) -> dict[str, Any]:
        """Return interval-wise Futures OI Analysis rows with Day High/Low breaks and OHLCV for OI Chart."""
        import hashlib
        import random
        from datetime import date as date_cls, timedelta

        sym = symbol.upper()
        date_str = selected_date or datetime.now(timezone.utc).date().isoformat()
        interval_minutes = {"1m": 1, "3m": 3, "5m": 5, "15m": 15, "30m": 30, "1h": 60}.get(interval, 5)

        # When a live provider supports real OHLCV candles (e.g., DhanHQ v2), compute rows from real candles.
        get_candles_fn = getattr(self.provider, "get_candles", None)
        if not self.provider.is_mock and callable(get_candles_fn):
            try:
                live_bars = get_candles_fn(
                    symbol=sym,
                    interval=interval,
                    range_key="1d",
                    selected_date=date_str if mode == "historical" else None,
                )
                if live_bars:
                    live_rows = []
                    dh = float(live_bars[0]["high"])
                    dl = float(live_bars[0]["low"])
                    prev_oi = int(live_bars[0].get("oi") or 0)
                    init_oi = prev_oi
                    for bar in live_bars:
                        ts = int(bar["time"])
                        dt_end = datetime.fromtimestamp(ts, tz=timezone.utc)
                        dt_start = dt_end - timedelta(minutes=interval_minutes)
                        ist_s = dt_start + timedelta(hours=5, minutes=30)
                        ist_e = dt_end + timedelta(hours=5, minutes=30)
                        open_p = float(bar["open"])
                        high_p = float(bar["high"])
                        low_p = float(bar["low"])
                        close_p = float(bar["close"])
                        ltp_change = round(close_p - open_p, 2)
                        level_break = "-"
                        if high_p > dh:
                            level_break = f"D.H.B. ({dh:.2f})"
                            dh = high_p
                        elif low_p < dl:
                            level_break = f"D.L.B. ({dl:.2f})"
                            dl = low_p
                        cur_oi = int(bar.get("oi") or 0)
                        oi_chg = cur_oi - prev_oi
                        prev_oi = cur_oi
                        buildup, _ = classify_buildup(ltp_change, oi_chg)
                        interp_map = {
                            "Long Build-up": "Long Build Up",
                            "Short Build-up": "Short Build Up",
                            "Short Covering": "Short Covering",
                            "Long Unwinding": "Long Unwinding",
                            "Neutral": "Long Unwinding" if ltp_change < 0 else "Short Covering",
                        }
                        live_rows.append({
                            "date_time": f"{ist_s.strftime('%H:%M')}-{ist_e.strftime('%H:%M')}",
                            "time": ist_e.strftime("%H:%M"),
                            "timestamp": dt_end.isoformat(),
                            "unix_time": ts,
                            "total_oi": cur_oi,
                            "total_chg_oi": cur_oi - init_oi,
                            "day_high": round(dh, 2),
                            "day_low": round(dl, 2),
                            "level_break": level_break,
                            "volume": int(bar.get("volume") or 0),
                            "open": open_p,
                            "high": high_p,
                            "low": low_p,
                            "close": close_p,
                            "ltp": close_p,
                            "ltp_change": ltp_change,
                            "oi_change": oi_chg,
                            "interpretation": interp_map.get(buildup, buildup),
                        })
                    table_rows = list(reversed(live_rows))
                    for idx, r in enumerate(table_rows, start=1):
                        r["index"] = idx
                    return {
                        "mode": mode if mode in {"live", "historical"} else "historical",
                        "symbol": sym,
                        "expiry_type": expiry_type,
                        "selected_date": date_str,
                        "interval": interval,
                        "day_high": round(dh, 2),
                        "day_low": round(dl, 2),
                        "total_rows": len(table_rows),
                        "rows": table_rows,
                        "chart_series": live_rows,
                        "meta": self.provider.build_meta(),
                    }
            except Exception:
                pass

        bar_count = 24 if interval == "5m" else min(48, max(12, 180 // interval_minutes))

        base_map = {
            "NIFTY": 25392.70,
            "BANKNIFTY": 62780.00,
            "FINNIFTY": 23892.30,
            "MIDCPNIFTY": 12642.15,
        }
        anchor = base_map.get(sym, 62780.00)
        expiry_factor = 1.0 if expiry_type == "current" else 0.36
        rng = random.Random(int(hashlib.sha256(f"fa-{sym}-{mode}-{expiry_type}-{date_str}-{interval}".encode()).hexdigest()[:12], 16))

        base_d = date_cls.fromisoformat(date_str)
        start_utc = datetime(base_d.year, base_d.month, base_d.day, 3, 45, tzinfo=timezone.utc)  # 09:15 IST

        total_oi = int(1_096_000 * expiry_factor)
        init_oi = total_oi
        ltp = anchor
        day_high = anchor + rng.uniform(80, 165)
        day_low = anchor - rng.uniform(220, 310)
        raw_bars = []

        for i in range(bar_count):
            t_start = start_utc + timedelta(minutes=i * interval_minutes)
            t_end = t_start + timedelta(minutes=interval_minutes)
            ist_s = t_start + timedelta(hours=5, minutes=30)
            ist_e = t_end + timedelta(hours=5, minutes=30)

            open_p = round(ltp, 2)
            ltp_change = round(rng.uniform(-75, 118), 2)
            close_p = round(open_p + ltp_change, 2)
            high_p = round(max(open_p, close_p) + rng.uniform(5, 42), 2)
            low_p = round(min(open_p, close_p) - rng.uniform(5, 38), 2)

            level_break = "-"
            if high_p > day_high:
                level_break = f"D.H.B. ({day_high:.2f})"
                day_high = high_p
            elif low_p < day_low:
                level_break = f"D.L.B. ({day_low:.2f})"
                day_low = low_p

            oi_chg = int(rng.uniform(-6500, 1200))
            if rng.random() > 0.85:
                oi_chg = int(rng.uniform(30, 480))
            total_oi = max(100_000, total_oi + oi_chg)
            total_chg_oi = total_oi - init_oi
            volume = int(rng.uniform(3_200, 21_500) * (1.8 if i == 1 else 1.0))

            buildup, _ = classify_buildup(ltp_change, oi_chg)
            # Normalize label formatting to match reference ("Long Build Up", etc.)
            interp_map = {
                "Long Build-up": "Long Build Up",
                "Short Build-up": "Short Build Up",
                "Short Covering": "Short Covering",
                "Long Unwinding": "Long Unwinding",
                "Neutral": "Long Unwinding" if ltp_change < 0 else "Short Covering",
            }
            interp = interp_map.get(buildup, buildup)

            raw_bars.append({
                "date_time": f"{ist_s.strftime('%H:%M')}-{ist_e.strftime('%H:%M')}",
                "time": ist_e.strftime("%H:%M"),
                "timestamp": t_end.isoformat(),
                "unix_time": int(t_end.timestamp()),
                "total_oi": total_oi,
                "total_chg_oi": total_chg_oi,
                "day_high": round(day_high, 2),
                "day_low": round(day_low, 2),
                "level_break": level_break,
                "volume": volume,
                "open": open_p,
                "high": high_p,
                "low": low_p,
                "close": close_p,
                "ltp": close_p,
                "ltp_change": ltp_change,
                "oi_change": oi_chg,
                "interpretation": interp,
            })
            ltp = close_p

        table_rows = list(reversed(raw_bars))
        for idx, r in enumerate(table_rows, start=1):
            r["index"] = idx

        return {
            "mode": mode if mode in {"live", "historical"} else "live",
            "symbol": sym,
            "expiry_type": expiry_type,
            "selected_date": date_str,
            "interval": interval,
            "day_high": round(day_high, 2),
            "day_low": round(day_low, 2),
            "total_rows": len(table_rows),
            "rows": table_rows,
            "chart_series": raw_bars,
            "meta": self._sample_meta(),
        }

    def get_futures_buzz(
        self,
        index_name: str = "NIFTY50",
        mode: str = "live",
        selected_date: str | None = None,
        search: str | None = None,
    ) -> dict[str, Any]:
        """Return proportional Treemap heatmap data for Futures OI Buzz."""
        import hashlib
        import random

        date_str = selected_date or datetime.now(timezone.utc).date().isoformat()
        q_filter = (search or "").strip().upper()

        # Use real Dhan quotes when live provider is active
        if not self.provider.is_mock:
            try:
                live_rows = self.provider.get_futures_oi(segment="equity", expiry_type="current")
                if live_rows:
                    bank_syms = {"HDFCBANK", "ICICIBANK", "SBIN", "KOTAKBANK", "AXISBANK", "INDUSINDBK"}
                    filtered = [
                        r for r in live_rows
                        if (index_name.upper() != "BANKNIFTY" or r["symbol"] in bank_syms)
                        and (not q_filter or q_filter in r["symbol"])
                    ]
                    items = [
                        {
                            "symbol": r["symbol"],
                            "change_pct": float(r["price_change_pct"]),
                            "abs_size": round(max(0.08, abs(float(r["price_change_pct"]))), 2),
                            "oi_change_pct": float(r["oi_change_pct"]),
                            "ltp": float(r["ltp"]),
                            "volume": int(r["volume"]),
                            "buildup_type": r["buildup_type"],
                        }
                        for r in filtered
                    ]
                    adv = sum(1 for i in items if i["change_pct"] >= 0)
                    dec = sum(1 for i in items if i["change_pct"] < 0)
                    return {
                        "mode": mode if mode in {"live", "historical"} else "live",
                        "index": index_name.upper(),
                        "selected_date": date_str,
                        "advances": adv,
                        "declines": dec,
                        "items": sorted(items, key=lambda x: x["change_pct"], reverse=True),
                        "meta": self.provider.build_meta(),
                    }
            except Exception:
                pass

        rng = random.Random(int(hashlib.sha256(f"buzz-{index_name}-{mode}-{date_str}".encode()).hexdigest()[:12], 16))

        nifty50_symbols = [
            "DRREDDY", "MAXHEALTH", "ETERNAL", "BAJFINANCE", "ADANIPORTS", "KOTAKBANK",
            "HCLTECH", "ICICIBANK", "SUNPHARMA", "ASIANPAINT", "BHARTIARTL", "RELIANCE",
            "INFY", "EICHERMOT", "SBILIFE", "CIPLA", "SBIN", "BAJAJFINSV", "TECHM", "M&M",
            "JIOFIN", "ULTRACEMCO", "HINDUNILVR", "MARUTI", "NTPC", "JSWSTEEL", "TCS",
            "TMPV", "HDFCBANK", "LT", "APOLLOHOSP", "GRASIM", "ITC", "HDFCLIFE", "WIPRO",
            "TRENT", "NESTLEIND", "AXISBANK", "TITAN", "HINDALCO", "TATACONSUM",
            "SHRIRAMFIN", "ADANIENT", "ONGC", "BSE", "TATASTEEL", "COALINDIA", "POWERGRID",
            "BAJAJ-AUTO", "INDUSINDBK",
        ]
        bank_symbols = [
            "HDFCBANK", "ICICIBANK", "SBIN", "KOTAKBANK", "AXISBANK", "INDUSINDBK",
            "BANKBARODA", "PNB", "FEDERALBNK", "IDFCFIRSTB", "BANDHANBNK", "AUBANK",
        ]

        pool = bank_symbols if index_name.upper() == "BANKNIFTY" else nifty50_symbols
        items = []
        for idx, sym in enumerate(pool):
            # Produce ~70% green advancers and ~30% red decliners matching screenshot distribution
            is_up = idx < int(len(pool) * 0.70)
            chg_pct = round(rng.uniform(0.04, 1.85) if is_up else -rng.uniform(0.08, 1.15), 2)
            oi_chg_pct = round(rng.uniform(-4.5, 14.2), 2)
            ltp = round(rng.uniform(350, 4800), 2)
            volume = int(rng.uniform(150_000, 9_500_000))
            buildup, _ = classify_buildup(chg_pct, int(oi_chg_pct * 1000))
            items.append({
                "symbol": sym,
                "change_pct": chg_pct,
                "abs_size": round(max(0.08, abs(chg_pct)), 2),
                "oi_change_pct": oi_chg_pct,
                "ltp": ltp,
                "volume": volume,
                "buildup_type": buildup,
            })

        if search:
            q = search.strip().upper()
            items = [i for i in items if q in i["symbol"]]

        advances = sum(1 for i in items if i["change_pct"] >= 0)
        declines = sum(1 for i in items if i["change_pct"] < 0)

        return {
            "mode": mode if mode in {"live", "historical"} else "live",
            "index": index_name.upper(),
            "selected_date": date_str,
            "advances": advances,
            "declines": declines,
            "items": sorted(items, key=lambda x: x["change_pct"], reverse=True),
            "meta": self._sample_meta(),
        }

    def get_futures_pre_open(
        self,
        mode: str = "live",
        expiry_type: str = "current",
        selected_date: str | None = None,
        search: str | None = None,
    ) -> dict[str, Any]:
        """Return Pre-open Market Advances/Declines for stocks and indices."""
        import hashlib
        import random

        date_str = selected_date or datetime.now(timezone.utc).date().isoformat()
        rng = random.Random(int(hashlib.sha256(f"preopen-{mode}-{expiry_type}-{date_str}".encode()).hexdigest()[:12], 16))

        stock_pool = [
            ("KAYNES-I", 2713.30), ("360ONE-I", 1241.10), ("BANDHANBNK-I", 152.57), ("TATACONSUM-I", 1140.40),
            ("NTPC-I", 315.25), ("CIPLA-I", 1533.60), ("JUBLFOOD-I", 414.30), ("HINDPETRO-I", 392.05),
            ("KOTAKBANK-I", 510.00), ("NAUKRI-I", 1187.80), ("WIPRO-I", 181.67), ("ADANIPOWER-I", 191.35),
            ("BAJAJ-AUTO-I", 10369.00), ("BANKBARODA-I", 293.50), ("RELIANCE-I", 1320.40), ("HDFCBANK-I", 1765.80),
            ("ICICIBANK-I", 1294.20), ("INFY-I", 1888.60), ("TCS-I", 4160.10), ("SBIN-I", 842.50),
            ("AXISBANK-I", 1168.40), ("LT-I", 3684.00), ("SUNPHARMA-I", 1824.90), ("BHARTIARTL-I", 1638.50),
            ("MARUTI-I", 11980.00), ("TATASTEEL-I", 154.80), ("JSWSTEEL-I", 982.40), ("ONGC-I", 268.20),
            ("ITC-I", 475.10), ("TITAN-I", 3425.00), ("TRENT-I", 6840.00), ("HINDALCO-I", 682.40),
            ("TECHM-I", 1712.00), ("ULTRACEMCO-I", 11420.00), ("BAJFINANCE-I", 7215.00), ("DRREDDY-I", 1284.50),
        ]
        index_pool = [
            ("FINNIFTY-I", 28305.40), ("NIFTYNXT50-I", 71389.00), ("BANKNIFTY-I", 62990.00),
            ("MIDCPNIFTY-I", 14211.45), ("NIFTY-I", 25309.80),
        ]

        q = (search or "").strip().upper()

        def _build_row(name: str, prev_close: float, chg_pct: float) -> dict[str, Any]:
            chg = round(prev_close * (chg_pct / 100.0), 2)
            open_p = round(prev_close + chg, 2)
            brk = "-"
            if abs(chg_pct) > 0.65:
                brk = "PDH Break" if chg_pct > 0 else "PDL Break"
            return {
                "name": name,
                "today_open": open_p,
                "prev_close": round(prev_close, 2),
                "ltp_chng_pct": round(chg_pct, 2),
                "ltp_chng": chg,
                "prev_day_break": brk,
            }

        stock_adv, stock_dec = [], []
        unchanged = 0
        for idx, (sym, pc) in enumerate(stock_pool):
            if q and q not in sym:
                continue
            if idx < 14:
                pct = round(rng.uniform(0.05, 0.78), 2)
                stock_adv.append(_build_row(sym, pc, pct))
            elif idx < 34:
                pct = -round(rng.uniform(0.01, 0.42), 2)
                stock_dec.append(_build_row(sym, pc, pct))
            else:
                unchanged += 1

        idx_adv, idx_dec = [], []
        for sym, pc in index_pool:
            if q and q not in sym:
                continue
            pct = -round(rng.uniform(0.02, 0.14), 2)
            if pct > 0:
                idx_adv.append(_build_row(sym, pc, pct))
            else:
                idx_dec.append(_build_row(sym, pc, pct))

        stock_adv.sort(key=lambda r: r["ltp_chng_pct"], reverse=True)
        stock_dec.sort(key=lambda r: r["ltp_chng_pct"], reverse=True)
        idx_dec.sort(key=lambda r: r["ltp_chng_pct"], reverse=True)

        return {
            "mode": mode if mode in {"live", "historical"} else "live",
            "expiry_type": expiry_type,
            "selected_date": date_str,
            "advances": len(stock_adv) + len(idx_adv),
            "declines": len(stock_dec) + len(idx_dec),
            "unchanged": unchanged,
            "stock_advances": stock_adv,
            "stock_declines": stock_dec,
            "index_advances": idx_adv,
            "index_declines": idx_dec,
            "meta": self._sample_meta(),
        }

    def get_market_movers(
        self,
        mode: str = "live",
        asset: str = "ALL",
        expiry_type: str = "current",
        selected_date: str | None = None,
        search: str | None = None,
    ) -> dict[str, Any]:
        """Return Top Gainers, Top Losers, and New High/Low Maker feed."""
        import hashlib
        import random

        date_str = selected_date or datetime.now(timezone.utc).date().isoformat()
        q = (search or "").strip().upper()

        # Use real Dhan quotes when live provider is active
        if not self.provider.is_mock:
            try:
                seg = "index" if asset.upper() == "INDEX" else ("equity" if asset.upper() == "EQUITY" else "all")
                live_rows = self.provider.get_futures_oi(segment=seg, expiry_type=expiry_type)
                if live_rows:
                    matched = [r for r in live_rows if not q or q in r["symbol"]]
                    up_rows = sorted([r for r in matched if r["price_change_pct"] >= 0], key=lambda x: x["price_change_pct"], reverse=True)
                    dn_rows = sorted([r for r in matched if r["price_change_pct"] < 0], key=lambda x: x["price_change_pct"])

                    def _mv_row(idx: int, r: dict[str, Any], is_up: bool) -> dict[str, Any]:
                        oi_pct = float(r["oi_change_pct"])
                        oi_int = ("L.B." if oi_pct >= 0 else "S.C.") if is_up else ("S.B." if oi_pct >= 0 else "L.U.")
                        return {
                            "index": idx,
                            "name": r["symbol"],
                            "ltp": float(r["ltp"]),
                            "ltp_chng_pct": float(r["price_change_pct"]),
                            "oi_chng_pct": oi_pct,
                            "min_bo_days": "Today" if is_up else "Today",
                            "ohl": "-",
                            "oi_int": oi_int,
                        }

                    gainers_live = [_mv_row(i + 1, r, True) for i, r in enumerate(up_rows)]
                    losers_live = [_mv_row(i + 1, r, False) for i, r in enumerate(dn_rows)]
                    now_str = self.provider.build_meta()["market_session"]["exchange_time"].split(" ")[1] if " " in self.provider.build_meta()["market_session"]["exchange_time"] else "LIVE"
                    hl_live = [
                        {
                            "time": now_str,
                            "name": r["symbol"],
                            "min_bo": "-",
                            "ltp": float(r["ltp"]),
                            "ltp_chng_pct": float(r["price_change_pct"]),
                            "oi_tag": f"Vol {r['volume']:,}",
                            "direction": "UP" if r["price_change_pct"] >= 0 else "DOWN",
                        }
                        for r in sorted(matched, key=lambda x: abs(float(x["price_change_pct"])), reverse=True)[:8]
                    ]
                    return {
                        "mode": mode if mode in {"live", "historical"} else "live",
                        "asset": asset,
                        "expiry_type": expiry_type,
                        "selected_date": date_str,
                        "gainers": gainers_live,
                        "losers": losers_live,
                        "new_high_low": hl_live,
                        "meta": self.provider.build_meta(),
                    }
            except Exception:
                pass

        rng = random.Random(int(hashlib.sha256(f"movers-{mode}-{asset}-{expiry_type}-{date_str}".encode()).hexdigest()[:12], 16))

        gainer_names = [
            ("YESBANK", 20.86), ("SUZLON", 32.16), ("INOXWIND", 54.80), ("UNOMINDA", 1369.70),
            ("PNBHOUSING", 1113.10), ("BLUESTARCO", 1651.00), ("SONACOMS", 991.00), ("ANGELONE", 382.85),
            ("DRREDDY", 1292.40), ("BAJFINANCE", 7320.50), ("ADANIPORTS", 1344.20), ("KOTAKBANK", 1812.60),
            ("ICICIBANK", 1308.40), ("BHARTIARTL", 1656.80), ("RELIANCE", 1334.20), ("SBIN", 854.10),
        ]
        loser_names = [
            ("SYRMA", 1553.20), ("SAIL", 148.35), ("NAUKRI", 1149.80), ("BOSCHLTD", 2780.00),
            ("MANAPPURAM", 258.00), ("OFSS", 9126.00), ("LAURUSLABS", 2846.10), ("MCX", 3853.20),
            ("ONGC", 264.10), ("ADANIENT", 2532.00), ("HINDALCO", 674.80), ("AXISBANK", 1158.30),
            ("TRENT", 6785.00), ("TITAN", 3392.40), ("TATASTEEL", 151.60), ("NESTLEIND", 2218.50),
        ]
        q = (search or "").strip().upper()

        gainers = []
        for i, (sym, ltp) in enumerate(gainer_names):
            if q and q not in sym:
                continue
            chg_pct = round(max(0.4, 6.0 - i * 0.36 + rng.uniform(-0.12, 0.12)), 2)
            oi_pct = round(rng.uniform(-9.8, 16.2), 2)
            bo_days = rng.choice([0, 3, 4, 7, 15])
            ohl = "O=L" if i in {2, 5, 11} else "-"
            oi_int = "L.B." if oi_pct > 0 else "S.C."
            gainers.append({
                "index": len(gainers) + 1,
                "name": sym,
                "ltp": ltp,
                "ltp_chng_pct": chg_pct,
                "oi_chng_pct": oi_pct,
                "min_bo_days": f"{bo_days} D. High",
                "ohl": ohl,
                "oi_int": oi_int,
            })

        losers = []
        for i, (sym, ltp) in enumerate(loser_names):
            if q and q not in sym:
                continue
            chg_pct = -round(max(0.4, 7.83 - i * 0.45 + rng.uniform(-0.15, 0.15)), 2)
            oi_pct = round(rng.uniform(-28.0, 14.5), 2)
            bo_days = rng.choice([0, 1, 5, 15])
            ohl = "O=H" if i in {1, 3, 4, 6, 10} else "-"
            oi_int = "S.B." if oi_pct > 0 else "L.U."
            losers.append({
                "index": len(losers) + 1,
                "name": sym,
                "ltp": ltp,
                "ltp_chng_pct": chg_pct,
                "oi_chng_pct": oi_pct,
                "min_bo_days": f"{bo_days} D. Low",
                "ohl": ohl,
                "oi_int": oi_int,
            })

        new_high_low = [
            {"time": "12:29:20", "name": "VEDL-I", "min_bo": "-", "ltp": 222.45, "ltp_chng_pct": 0.16, "oi_tag": "L.B. (16.03 %)", "direction": "UP"},
            {"time": "12:29:19", "name": "DELHIVERY-II", "min_bo": "-", "ltp": 458.00, "ltp_chng_pct": -1.13, "oi_tag": "-", "direction": "DOWN"},
            {"time": "12:27:42", "name": "UNOMINDA-I", "min_bo": "3 D. High", "ltp": 1369.70, "ltp_chng_pct": 2.59, "oi_tag": "L.B. (15.66 %)", "direction": "UP"},
            {"time": "12:24:08", "name": "NAUKRI-I", "min_bo": "15 D. Low", "ltp": 1149.80, "ltp_chng_pct": -3.20, "oi_tag": "S.B. (14.27 %)", "direction": "DOWN"},
            {"time": "12:21:55", "name": "ANGELONE-I", "min_bo": "0 D. High", "ltp": 382.85, "ltp_chng_pct": 1.92, "oi_tag": "L.B. (14.15 %)", "direction": "UP"},
        ]
        if q:
            new_high_low = [m for m in new_high_low if q in m["name"]]

        return {
            "mode": mode if mode in {"live", "historical"} else "live",
            "asset": asset,
            "expiry_type": expiry_type,
            "selected_date": date_str,
            "gainers": gainers,
            "losers": losers,
            "new_high_low": new_high_low,
            "meta": self._sample_meta(),
        }

    def get_banks_analysis(
        self,
        mode: str = "live",
        selected_date: str | None = None,
        interval: str = "5m",
    ) -> dict[str, Any]:
        """Return interval-wise matrix for top 6 banking weights with price%/OI% and buildup flags."""
        import hashlib
        import random
        from datetime import date as date_cls, timedelta

        date_str = selected_date or datetime.now(timezone.utc).date().isoformat()
        interval_minutes = {"1m": 1, "3m": 3, "5m": 5, "15m": 15, "30m": 30}.get(interval, 5)
        banks = ["hdfcbank", "icicibank", "axisbank", "sbin", "kotakbank", "indusindbank"]

        # Use real Dhan intraday bank candles when live provider is active
        get_candles_fn = getattr(self.provider, "get_candles", None)
        if not self.provider.is_mock and callable(get_candles_fn):
            try:
                use_date = date_str if mode == "historical" else None
                live_bank_syms = ["HDFCBANK", "ICICIBANK", "AXISBANK", "SBIN", "KOTAKBANK"]
                series_by_bank: dict[str, dict[int, dict[str, Any]]] = {}
                open_by_bank: dict[str, float] = {}
                all_ts: set[int] = set()
                for bsym in live_bank_syms:
                    cb = get_candles_fn(bsym, interval=interval, range_key="1d", selected_date=use_date)
                    if cb:
                        series_by_bank[bsym.lower()] = {int(x["time"]): x for x in cb}
                        open_by_bank[bsym.lower()] = float(cb[0]["open"]) or 1.0
                        all_ts.update(int(x["time"]) for x in cb)
                if all_ts:
                    sorted_ts = sorted(all_ts)[-48:]
                    live_rows = []
                    prev_close_map: dict[str, float] = dict(open_by_bank)
                    for ts in sorted_ts:
                        dt_end = datetime.fromtimestamp(ts, tz=timezone.utc)
                        dt_start = dt_end - timedelta(minutes=interval_minutes)
                        ist_s = dt_start + timedelta(hours=5, minutes=30)
                        ist_e = dt_end + timedelta(hours=5, minutes=30)
                        entry: dict[str, Any] = {
                            "time": f"{ist_s.strftime('%H:%M')}-{ist_e.strftime('%H:%M')}",
                            "timestamp": dt_end.isoformat(),
                            "banks": {},
                        }
                        for b in banks:
                            bar = series_by_bank.get(b, {}).get(ts)
                            if bar:
                                cur_c = float(bar["close"])
                                base_o = open_by_bank.get(b, cur_c) or 1.0
                                p_pct = round(((cur_c - base_o) / base_o) * 100.0, 2)
                                p_delta = cur_c - prev_close_map.get(b, cur_c)
                                prev_close_map[b] = cur_c
                                flag = "L.B." if p_delta > 0 else ("S.B." if p_delta < 0 else "-")
                                entry["banks"][b] = {"price_pct": p_pct, "oi_pct": 0.0, "flag": flag}
                            else:
                                entry["banks"][b] = {"price_pct": 0.0, "oi_pct": 0.0, "flag": "-"}
                        live_rows.append(entry)
                    live_rows.reverse()
                    for idx, r in enumerate(live_rows, start=1):
                        r["index"] = idx
                    return {
                        "mode": mode if mode in {"live", "historical"} else "live",
                        "selected_date": date_str,
                        "interval": interval,
                        "total_rows": len(live_rows),
                        "rows": live_rows,
                        "meta": self.provider.build_meta(),
                    }
            except Exception:
                pass

        bar_count = 39 if interval == "5m" else min(48, max(16, 195 // interval_minutes))
        rng = random.Random(int(hashlib.sha256(f"banks-{mode}-{date_str}-{interval}".encode()).hexdigest()[:12], 16))
        base_d = date_cls.fromisoformat(date_str)
        start_utc = datetime(base_d.year, base_d.month, base_d.day, 3, 45, tzinfo=timezone.utc)

        # Rolling price% and OI% state for realistic drift
        state = {
            "hdfcbank": (0.25, -1.80),
            "icicibank": (0.90, 0.70),
            "axisbank": (-0.45, 14.20),
            "sbin": (0.38, 1.95),
            "kotakbank": (1.00, -1.80),
            "indusindbank": (-0.88, -0.34),
        }

        rows = []
        for i in range(bar_count):
            t_start = start_utc + timedelta(minutes=i * interval_minutes)
            t_end = t_start + timedelta(minutes=interval_minutes)
            ist_s = t_start + timedelta(hours=5, minutes=30)
            ist_e = t_end + timedelta(hours=5, minutes=30)

            entry: dict[str, Any] = {
                "time": f"{ist_s.strftime('%H:%M')}-{ist_e.strftime('%H:%M')}",
                "timestamp": t_end.isoformat(),
                "banks": {},
            }
            for b in banks:
                p_pct, o_pct = state[b]
                p_delta = round(rng.uniform(-0.18, 0.16), 2)
                o_delta = round(rng.uniform(-0.35, 0.55), 2)
                p_pct = round(p_pct + p_delta, 2)
                o_pct = round(o_pct + o_delta, 2)
                state[b] = (p_pct, o_pct)

                if p_delta >= 0 and o_delta >= 0:
                    flag = "L.B."
                elif p_delta < 0 and o_delta >= 0:
                    flag = "S.B."
                elif p_delta >= 0 and o_delta < 0:
                    flag = "S.C."
                else:
                    flag = "L.U."

                entry["banks"][b] = {
                    "price_pct": p_pct,
                    "oi_pct": o_pct,
                    "flag": flag,
                }
            rows.append(entry)

        rows.reverse()
        for idx, r in enumerate(rows, start=1):
            r["index"] = idx

        return {
            "mode": mode if mode in {"live", "historical"} else "live",
            "selected_date": date_str,
            "interval": interval,
            "total_rows": len(rows),
            "rows": rows,
            "meta": self._sample_meta(),
        }

    def get_eod_oi_analyzer(
        self,
        symbol: str = "BANKNIFTY",
        expiry_type: str = "current",
        days: int = 45,
    ) -> dict[str, Any]:
        """Return historical EOD Futures OI analysis rows with range, cumulative OI, and buildup interpretation."""
        import hashlib
        import random
        from datetime import date as date_cls, timedelta

        sym = symbol.upper()

        # Use real Dhan daily historical candles when live provider is active
        get_candles_fn = getattr(self.provider, "get_candles", None)
        if not self.provider.is_mock and callable(get_candles_fn):
            try:
                range_k = "3m" if days <= 60 else ("6m" if days <= 130 else "1y")
                daily_bars = get_candles_fn(symbol=sym, interval="1d", range_key=range_k)
                if daily_bars:
                    bars_slice = daily_bars[-max(10, min(days, len(daily_bars))):]
                    live_eod_rows = []
                    prev_close_p = float(bars_slice[0]["open"])
                    prev_oi_v = int(bars_slice[0].get("oi") or 0)
                    running_oi_chg = 0
                    for b in bars_slice:
                        d_obj = datetime.fromtimestamp(int(b["time"]), tz=timezone.utc).date()
                        d_open = float(b["open"])
                        d_high = float(b["high"])
                        d_low = float(b["low"])
                        d_close = float(b["close"])
                        d_range = round(d_high - d_low, 1)
                        d_range_pct = round((d_range / max(1.0, d_close)) * 100.0, 2)
                        ltp_chg = round(d_close - prev_close_p, 2)
                        ltp_chg_pct = round((ltp_chg / max(1.0, prev_close_p)) * 100.0, 2)
                        cur_oi_v = int(b.get("oi") or 0)
                        oi_chg = cur_oi_v - prev_oi_v
                        oi_chg_pct = round((oi_chg / max(1, prev_oi_v)) * 100.0, 2) if prev_oi_v > 0 else 0.0
                        running_oi_chg += oi_chg
                        buildup, _ = classify_buildup(ltp_chg, oi_chg)
                        interp_map = {
                            "Long Build-up": "Long Build Up",
                            "Short Build-up": "Short Build Up",
                            "Short Covering": "Short Covering",
                            "Long Unwinding": "Long Unwinding",
                            "Neutral": "Short Covering" if ltp_chg >= 0 else "Long Unwinding",
                        }
                        live_eod_rows.append({
                            "date": d_obj.strftime("%d-%m-%Y"),
                            "iso_date": d_obj.isoformat(),
                            "total_oi": cur_oi_v,
                            "day_open": round(d_open, 2),
                            "day_high": round(d_high, 2),
                            "day_low": round(d_low, 2),
                            "volume": int(b.get("volume") or 0),
                            "ltp": round(d_close, 2),
                            "day_range": d_range,
                            "day_range_pct": d_range_pct,
                            "ltp_change": ltp_chg,
                            "oi_change": oi_chg,
                            "ltp_change_pct": ltp_chg_pct,
                            "oi_change_pct": oi_chg_pct,
                            "cumulative_oi_chg": running_oi_chg,
                            "interpretation": interp_map.get(buildup, "Short Covering"),
                        })
                        prev_close_p = d_close
                        prev_oi_v = cur_oi_v
                    live_eod_rows.reverse()
                    for idx, r in enumerate(live_eod_rows, start=1):
                        r["index"] = idx
                    return {
                        "symbol": sym,
                        "expiry_type": expiry_type,
                        "total_rows": len(live_eod_rows),
                        "rows": live_eod_rows,
                        "meta": self.provider.build_meta(),
                    }
            except Exception:
                pass

        base_map = {"NIFTY": 25390.0, "BANKNIFTY": 62920.0, "FINNIFTY": 28290.0, "MIDCPNIFTY": 14198.0}
        ltp = base_map.get(sym, 62920.0)
        factor = 1.0 if expiry_type == "current" else 0.38
        rng = random.Random(int(hashlib.sha256(f"eod-{sym}-{expiry_type}".encode()).hexdigest()[:12], 16))

        cur_date = date_cls.today()
        total_oi = int(1_011_090 * factor)
        rows = []

        # Walk backward over business days
        d = cur_date
        created = 0
        while created < days:
            if d.weekday() < 5:
                ltp_chg = round(rng.uniform(-1060, 580), 2)
                prev_close = round(ltp - ltp_chg, 2)
                day_open = round(prev_close + rng.uniform(-180, 180), 2)
                day_high = round(max(day_open, ltp) + rng.uniform(80, 380), 2)
                day_low = round(min(day_open, ltp) - rng.uniform(80, 360), 2)
                day_range = round(day_high - day_low, 1)
                day_range_pct = round((day_range / max(1.0, ltp)) * 100.0, 2)
                ltp_chg_pct = round((ltp_chg / max(1.0, prev_close)) * 100.0, 2)

                oi_chg = int(rng.uniform(-195_000, 72_000) * factor)
                prev_oi = max(100_000, total_oi - oi_chg)
                oi_chg_pct = round((oi_chg / max(1, prev_oi)) * 100.0, 2)
                volume = int(rng.uniform(320_000, 720_000) * factor)

                buildup, _ = classify_buildup(ltp_chg, oi_chg)
                interp_map = {
                    "Long Build-up": "Long Build Up",
                    "Short Build-up": "Short Build Up",
                    "Short Covering": "Short Covering",
                    "Long Unwinding": "Long Unwinding",
                    "Neutral": "Long Unwinding",
                }
                rows.append({
                    "index": created + 1,
                    "date": d.strftime("%d-%m-%Y"),
                    "iso_date": d.isoformat(),
                    "total_oi": total_oi,
                    "day_open": day_open,
                    "day_high": day_high,
                    "day_low": day_low,
                    "volume": volume,
                    "ltp": round(ltp, 2),
                    "day_range": day_range,
                    "day_range_pct": day_range_pct,
                    "ltp_change": ltp_chg,
                    "oi_change": oi_chg,
                    "ltp_change_pct": ltp_chg_pct,
                    "oi_change_pct": oi_chg_pct,
                    "interpretation": interp_map.get(buildup, "Long Unwinding"),
                })

                ltp = prev_close
                total_oi = prev_oi
                created += 1
            d -= timedelta(days=1)

        # Compute cumulative OI relative to oldest loaded row
        running = 0
        for r in reversed(rows):
            running += r["oi_change"]
            r["cumulative_oi_chg"] = running

        return {
            "symbol": sym,
            "expiry_type": expiry_type,
            "total_rows": len(rows),
            "rows": rows,
            "meta": self._sample_meta(),
        }

    def get_options_strike_analysis(
        self,
        symbol: str = "BANKNIFTY",
        mode: str = "live",
        expiry: str | None = None,
        strike_price: float | None = None,
        selected_date: str | None = None,
        interval: str = "5m",
    ) -> dict[str, Any]:
        """Return interval-wise CE/PE OI, LTP, VWAP, IV, Volume, and interpretations for one strike."""
        import hashlib
        import math
        import random
        from datetime import date as date_cls, timedelta

        sym = symbol.upper()
        spec_chain = self.provider.get_option_chain(sym, expiry)
        strikes_avail = [s["strike_price"] for s in spec_chain["strikes"]]
        atm = spec_chain["atm_strike"]
        chosen_strike = strike_price if strike_price in strikes_avail else atm
        resolved_exp = spec_chain["expiry"]
        date_str = selected_date or datetime.now(timezone.utc).date().isoformat()
        interval_minutes = {"1m": 1, "3m": 3, "5m": 5, "15m": 15, "30m": 30}.get(interval, 5)
        bar_count = 41 if interval == "5m" else min(50, max(16, 205 // interval_minutes))

        rng = random.Random(
            int(hashlib.sha256(f"osa-{sym}-{resolved_exp}-{chosen_strike}-{mode}-{date_str}-{interval}".encode()).hexdigest()[:12], 16)
        )
        base_d = date_cls.fromisoformat(date_str)
        start_utc = datetime(base_d.year, base_d.month, base_d.day, 3, 45, tzinfo=timezone.utc)

        ce_oi = 198_000 if sym == "BANKNIFTY" else 680_000
        pe_oi = 180_000 if sym == "BANKNIFTY" else 710_000
        ce_init_oi, pe_init_oi = ce_oi, pe_oi
        ce_ltp = 200.0 if sym == "BANKNIFTY" else 145.0
        pe_ltp = 470.0 if sym == "BANKNIFTY" else 160.0
        ce_iv, pe_iv = 18.8, 19.4
        ce_cum_pv, ce_cum_v = 0.0, 0.0
        pe_cum_pv, pe_cum_v = 0.0, 0.0

        interp_map = {
            "Long Build-up": "Long Build Up",
            "Short Build-up": "Short Build Up",
            "Short Covering": "Shorts Covering",
            "Long Unwinding": "Long Unwinding",
            "Neutral": "Long Build Up",
        }

        series = []
        for i in range(bar_count):
            t_start = start_utc + timedelta(minutes=i * interval_minutes)
            t_end = t_start + timedelta(minutes=interval_minutes)
            ist_s = t_start + timedelta(hours=5, minutes=30)
            ist_e = t_end + timedelta(hours=5, minutes=30)

            ce_open = round(ce_ltp, 2)
            pe_open = round(pe_ltp, 2)
            ce_ltp_chg = round(rng.uniform(-42, 46) + math.sin(i * 0.14) * 14, 2)
            pe_ltp_chg = round(-ce_ltp_chg * rng.uniform(0.55, 0.95) + rng.uniform(-12, 12), 2)
            ce_ltp = max(12.0, round(ce_open + ce_ltp_chg, 2))
            pe_ltp = max(12.0, round(pe_open + pe_ltp_chg, 2))

            ce_high = round(max(ce_open, ce_ltp) + rng.uniform(3, 18), 2)
            ce_low = round(max(1.0, min(ce_open, ce_ltp) - rng.uniform(3, 18)), 2)
            pe_high = round(max(pe_open, pe_ltp) + rng.uniform(3, 20), 2)
            pe_low = round(max(1.0, min(pe_open, pe_ltp) - rng.uniform(3, 18)), 2)

            ce_oi_chg = int(rng.uniform(-22_000, 42_000) * (1 if i < 20 else 0.7))
            pe_oi_chg = int(rng.uniform(-18_000, 58_000) * (1.2 if 4 < i < 16 else 0.45))
            ce_oi = max(50_000, ce_oi + ce_oi_chg)
            pe_oi = max(50_000, pe_oi + pe_oi_chg)

            ce_vol = int(rng.uniform(45_000, 520_000))
            pe_vol = int(rng.uniform(45_000, 580_000))
            ce_iv = round(max(12.0, min(28.0, ce_iv + rng.uniform(-0.6, 0.55))), 2)
            pe_iv = round(max(12.0, min(28.0, pe_iv + rng.uniform(-0.55, 0.6))), 2)

            ce_cum_pv += ((ce_high + ce_low + ce_ltp) / 3.0) * ce_vol
            ce_cum_v += ce_vol
            pe_cum_pv += ((pe_high + pe_low + pe_ltp) / 3.0) * pe_vol
            pe_cum_v += pe_vol

            ce_b, _ = classify_buildup(ce_ltp_chg, ce_oi_chg)
            pe_b, _ = classify_buildup(pe_ltp_chg, pe_oi_chg)

            series.append({
                "time_range": f"{ist_s.strftime('%H:%M')}-{ist_e.strftime('%H:%M')}",
                "time": ist_e.strftime("%H:%M"),
                "unix_time": int(t_end.timestamp()),
                "strike": chosen_strike,
                "call_oi": ce_oi,
                "call_total_oi_chng": ce_oi - ce_init_oi,
                "call_hl_break": "D.H.B." if i % 13 == 4 else "-",
                "call_open": ce_open,
                "call_high": ce_high,
                "call_low": ce_low,
                "call_ltp": ce_ltp,
                "call_ltp_chng": ce_ltp_chg,
                "call_oi_chng": ce_oi_chg,
                "call_interp": interp_map.get(ce_b, "Long Build Up"),
                "call_vwap": round(ce_cum_pv / max(1.0, ce_cum_v), 2),
                "call_iv": ce_iv,
                "call_vol": ce_vol,
                "put_oi": pe_oi,
                "put_total_oi_chng": pe_oi - pe_init_oi,
                "put_hl_break": "D.L.B." if i % 15 == 6 else "-",
                "put_open": pe_open,
                "put_high": pe_high,
                "put_low": pe_low,
                "put_ltp": pe_ltp,
                "put_ltp_chng": pe_ltp_chg,
                "put_oi_chng": pe_oi_chg,
                "put_interp": interp_map.get(pe_b, "Short Build Up"),
                "put_vwap": round(pe_cum_pv / max(1.0, pe_cum_v), 2),
                "put_iv": pe_iv,
                "put_vol": pe_vol,
            })

        table_rows = list(reversed(series))
        for idx, r in enumerate(table_rows, start=1):
            r["index"] = idx

        return {
            "mode": mode if mode in {"live", "historical"} else "live",
            "symbol": sym,
            "expiry": resolved_exp,
            "available_expiries": self.provider.list_instruments()[0]["expiries"],
            "strike_price": chosen_strike,
            "available_strikes": strikes_avail,
            "spot_price": spec_chain["spot_price"],
            "interval": interval,
            "selected_date": date_str,
            "rows": table_rows,
            "chart_series": series,
            "meta": self._sample_meta(),
        }

    def get_options_oi_spurt(
        self,
        symbol: str = "BANKNIFTY",
        mode: str = "live",
        expiry: str | None = None,
        selected_date: str | None = None,
        search: str | None = None,
    ) -> dict[str, Any]:
        """Return 4 categorized build-up tables (Long Build Up, Short Build Up, Short Unwinding, Long Unwinding)."""
        chain = self.provider.get_option_chain(symbol.upper(), expiry)
        q = (search or "").strip()

        long_build_up, short_build_up, short_unwinding, long_unwinding = [], [], [], []
        for s in chain["strikes"]:
            if q and q not in str(int(s["strike_price"])):
                continue
            for opt in ("CE", "PE"):
                p = "ce" if opt == "CE" else "pe"
                ltp = s[f"{p}_ltp"]
                chg = s[f"{p}_change"]
                prev_close = round(max(0.05, ltp - chg), 2)
                ltp_pct = s[f"{p}_change_pct"]
                new_oi = s[f"{p}_oi"]
                oi_chg = s[f"{p}_oi_change"]
                old_oi = max(1, new_oi - oi_chg)
                oi_pct = s[f"{p}_oi_change_pct"]
                vol = s[f"{p}_volume"]

                row = {
                    "strike": s["strike_price"],
                    "type": opt,
                    "ltp": ltp,
                    "prev_close": prev_close,
                    "ltp_chng_pct": ltp_pct,
                    "oi_chng_pct": oi_pct,
                    "new_oi": new_oi,
                    "old_oi": old_oi,
                    "oi_chng": oi_chg,
                    "volume": vol,
                }
                buildup, _ = classify_buildup(chg, oi_chg)
                if buildup == "Long Build-up":
                    long_build_up.append(row)
                elif buildup == "Short Build-up":
                    short_build_up.append(row)
                elif buildup == "Short Covering":
                    short_unwinding.append(row)
                else:
                    long_unwinding.append(row)

        long_build_up.sort(key=lambda r: r["oi_chng"], reverse=True)
        short_build_up.sort(key=lambda r: r["oi_chng"], reverse=True)
        short_unwinding.sort(key=lambda r: abs(r["oi_chng"]), reverse=True)
        long_unwinding.sort(key=lambda r: abs(r["oi_chng"]), reverse=True)

        return {
            "mode": mode if mode in {"live", "historical"} else "live",
            "symbol": chain["symbol"],
            "expiry": chain["expiry"],
            "available_expiries": chain.get("available_expiries") or self.provider.list_instruments()[0]["expiries"],
            "spot_price": chain["spot_price"],
            "selected_date": selected_date or datetime.now(timezone.utc).date().isoformat(),
            "long_build_up": long_build_up,
            "short_build_up": short_build_up,
            "short_unwinding": short_unwinding,
            "long_unwinding": long_unwinding,
            "meta": self.provider.build_meta(),
        }

    def get_equity_announcements(
        self,
        search: str | None = None,
        start_date: str | None = None,
        end_date: str | None = None,
        page: int = 1,
        limit: int = 10,
    ) -> dict[str, Any]:
        """Return paginated, filterable corporate exchange announcements."""
        import hashlib
        import random
        from datetime import date as date_cls, timedelta

        today = datetime.now(timezone.utc).date()
        try:
            end_d = date_cls.fromisoformat(end_date) if end_date else today
        except ValueError:
            end_d = today
        try:
            start_d = date_cls.fromisoformat(start_date) if start_date else (end_d - timedelta(days=7))
        except ValueError:
            start_d = end_d - timedelta(days=7)
        if start_d > end_d:
            start_d, end_d = end_d, start_d

        # Cap span to 90 days for deterministic fast generation
        span_days = min(90, max(0, (end_d - start_d).days))

        companies: list[tuple[str, str]] = [
            ("HDFCBANK", "HDFC Bank Limited"),
            ("RELIANCE", "Reliance Industries Limited"),
            ("ICICIBANK", "ICICI Bank Limited"),
            ("TCS", "Tata Consultancy Services Limited"),
            ("INFY", "Infosys Limited"),
            ("SBIN", "State Bank of India"),
            ("AXISBANK", "Axis Bank Limited"),
            ("LT", "Larsen & Toubro Limited"),
            ("BHARTIARTL", "Bharti Airtel Limited"),
            ("ITC", "ITC Limited"),
            ("SUNPHARMA", "Sun Pharmaceutical Industries Limited"),
            ("HAL", "Hindustan Aeronautics Limited"),
            ("BEL", "Bharat Electronics Limited"),
            ("MAZDOCK", "Mazagon Dock Shipbuilders Limited"),
            ("BDL", "Bharat Dynamics Limited"),
            ("IDEA", "Vodafone Idea Limited"),
            ("TATAMOTORS", "Tata Motors Limited"),
            ("ADANIENT", "Adani Enterprises Limited"),
            ("KOTAKBANK", "Kotak Mahindra Bank Limited"),
            ("WIPRO", "Wipro Limited"),
            ("DRREDDY", "Dr. Reddy's Laboratories Limited"),
            ("BAJFINANCE", "Bajaj Finance Limited"),
            ("VIKASECO", "Vikas EcoTech Limited"),
            ("PLASTIBLEN", "Plastiblends India Limited"),
            ("MANGALAM", "Mangalam Drugs And Organics Limited"),
            ("SAILIFE", "Sai Life Sciences Limited"),
            ("OSWALAGRO", "Oswal Agro Mills Limited"),
            ("TPHQ", "Teamo Productions HQ Limited"),
        ]
        subjects: list[tuple[str, str]] = [
            (
                "Trading Window",
                "{company} has informed the Exchange regarding the Trading Window closure pursuant to SEBI (Prohibition of Insider Trading) Regulations, 2015",
            ),
            (
                "Action(s) taken or orders passed",
                "{company} has informed the Exchange about the Disclosure under Regulation 30 of the SEBI (Listing Obligations and Disclosure Requirements) Regulations, 2015",
            ),
            (
                "Board Meeting Intimation",
                "{company} has informed the Exchange that a meeting of the Board of Directors is scheduled to consider unaudited financial results and corporate actions",
            ),
            (
                "Press Release",
                "{company} has submitted a quarterly business and operational update to the Exchange under Regulation 30 of SEBI LODR Regulations, 2015",
            ),
            (
                "Investor Presentation",
                "{company} has filed the analyst and institutional investor meet schedule pursuant to Regulation 30 of SEBI LODR Regulations, 2015",
            ),
            (
                "Order Win / Contract",
                "{company} disclosed receipt of a material domestic commercial and institutional contract order exceeding disclosure threshold norms",
            ),
        ]

        q = (search or "").strip().upper()
        all_items: list[dict[str, Any]] = []
        for offset in range(span_days + 1):
            cur_d = end_d - timedelta(days=offset)
            day_seed = int(hashlib.sha256(f"ann-{cur_d.isoformat()}".encode()).hexdigest()[:12], 16)
            rng = random.Random(day_seed)
            daily_count = rng.randint(6, 12)
            for idx in range(daily_count):
                sym, cname = rng.choice(companies)
                subj, tmpl = rng.choice(subjects)
                hh = rng.randint(9, 19)
                mm = rng.randint(0, 59)
                ss = rng.randint(0, 59)
                detail = tmpl.format(company=cname)
                item = {
                    "id": f"{cur_d.isoformat()}-{sym}-{idx}",
                    "date": cur_d.strftime("%d-%b-%Y"),
                    "iso_date": cur_d.isoformat(),
                    "time": f"{hh:02d}:{mm:02d}:{ss:02d}",
                    "symbol": sym,
                    "company_name": cname,
                    "subject": subj,
                    "detail": detail,
                    "attachment_name": f"{sym}_{cur_d.strftime('%Y%m%d')}_{idx + 1}.pdf",
                    "attachment_available": False,
                }
                if not q or q in sym or q in cname.upper() or q in subj.upper() or q in detail.upper():
                    all_items.append(item)

        all_items.sort(key=lambda x: (x["iso_date"], x["time"]), reverse=True)
        total = len(all_items)
        safe_limit = max(1, min(100, limit))
        safe_page = max(1, page)
        start_idx = (safe_page - 1) * safe_limit
        paged = all_items[start_idx : start_idx + safe_limit]

        return {
            "start_date": start_d.isoformat(),
            "end_date": end_d.isoformat(),
            "search": search or "",
            "page": safe_page,
            "limit": safe_limit,
            "total": total,
            "items": paged,
            "meta": self._sample_meta(),
        }

    def get_fii_dii_capital_market(
        self,
        period: str = "day",
        page: int = 1,
        limit: int = 15,
    ) -> dict[str, Any]:
        """Return dynamic FII/DII Capital Market cash flows (in Crores) with Day/Week/Month aggregation."""
        import hashlib
        import math
        import random
        from collections import OrderedDict
        from datetime import date as date_cls, timedelta

        today = datetime.now(timezone.utc).date()
        # Generate 300 trading days ending today
        trading_days: list[date_cls] = []
        cursor = today
        while len(trading_days) < 300:
            if cursor.weekday() < 5:
                trading_days.append(cursor)
            cursor -= timedelta(days=1)
        trading_days.reverse()  # oldest -> newest

        spot = self.provider.get_dashboard_data()["indices"][0]["spot_price"]
        daily_records: list[dict[str, Any]] = []
        # Walk backwards from spot so latest day aligns closely with NIFTY 50 quote
        nifty_walk: list[float] = [spot]
        for i in range(1, len(trading_days)):
            s = int(hashlib.sha256(f"fii-n-{trading_days[-i].isoformat()}".encode()).hexdigest()[:12], 16)
            r = random.Random(s)
            chg = r.uniform(-0.011, 0.0115)
            nifty_walk.append(round(nifty_walk[-1] / (1 + chg), 2))
        nifty_walk.reverse()

        for i, d in enumerate(trading_days):
            s = int(hashlib.sha256(f"fii-flow-{d.isoformat()}".encode()).hexdigest()[:12], 16)
            r = random.Random(s)
            wave = math.sin(i / 22.0) * 3200.0
            fii_buy = round(r.uniform(8_500.0, 21_000.0) + max(0.0, wave * 0.45), 2)
            fii_sell = round(r.uniform(8_500.0, 21_500.0) + max(0.0, -wave * 0.55), 2)
            if i % 19 == 0:
                fii_buy = round(fii_buy * 1.45, 2)
            if i % 23 == 0:
                fii_sell = round(fii_sell * 1.4, 2)
            fii_net = round(fii_buy - fii_sell, 2)

            # DIIs typically absorb a portion of FII selling
            dii_bias = -fii_net * r.uniform(0.55, 1.15) + r.uniform(-1200.0, 2600.0)
            dii_sell = round(r.uniform(9_000.0, 17_500.0), 2)
            dii_buy = round(max(3_500.0, dii_sell + dii_bias), 2)
            dii_net = round(dii_buy - dii_sell, 2)
            in_market = round(fii_net + dii_net, 2)

            daily_records.append({
                "date_obj": d,
                "date": d.strftime("%d-%b-%Y"),
                "iso_date": d.isoformat(),
                "fii_buy": fii_buy,
                "fii_sell": fii_sell,
                "fii_net": fii_net,
                "dii_buy": dii_buy,
                "dii_sell": dii_sell,
                "dii_net": dii_net,
                "in_market": in_market,
                "nifty_50": nifty_walk[i],
            })

        norm_period = period.lower()
        if norm_period == "week":
            buckets: OrderedDict[str, dict[str, Any]] = OrderedDict()
            for rec in daily_records:
                iso_y, iso_w, _ = rec["date_obj"].isocalendar()
                key = f"{iso_y}-W{iso_w:02d}"
                if key not in buckets:
                    buckets[key] = {
                        "date": f"W{iso_w:02d} {rec['date_obj'].strftime('%b %Y')}",
                        "iso_date": rec["iso_date"],
                        "fii_buy": 0.0,
                        "fii_sell": 0.0,
                        "fii_net": 0.0,
                        "dii_buy": 0.0,
                        "dii_sell": 0.0,
                        "dii_net": 0.0,
                        "in_market": 0.0,
                        "nifty_50": rec["nifty_50"],
                    }
                b = buckets[key]
                b["fii_buy"] = round(b["fii_buy"] + rec["fii_buy"], 2)
                b["fii_sell"] = round(b["fii_sell"] + rec["fii_sell"], 2)
                b["fii_net"] = round(b["fii_net"] + rec["fii_net"], 2)
                b["dii_buy"] = round(b["dii_buy"] + rec["dii_buy"], 2)
                b["dii_sell"] = round(b["dii_sell"] + rec["dii_sell"], 2)
                b["dii_net"] = round(b["dii_net"] + rec["dii_net"], 2)
                b["in_market"] = round(b["in_market"] + rec["in_market"], 2)
                b["nifty_50"] = rec["nifty_50"]
            aggregated = list(buckets.values())
        elif norm_period == "month":
            buckets = OrderedDict()
            for rec in daily_records:
                key = rec["date_obj"].strftime("%Y-%m")
                if key not in buckets:
                    buckets[key] = {
                        "date": rec["date_obj"].strftime("%b-%Y"),
                        "iso_date": rec["iso_date"],
                        "fii_buy": 0.0,
                        "fii_sell": 0.0,
                        "fii_net": 0.0,
                        "dii_buy": 0.0,
                        "dii_sell": 0.0,
                        "dii_net": 0.0,
                        "in_market": 0.0,
                        "nifty_50": rec["nifty_50"],
                    }
                b = buckets[key]
                b["fii_buy"] = round(b["fii_buy"] + rec["fii_buy"], 2)
                b["fii_sell"] = round(b["fii_sell"] + rec["fii_sell"], 2)
                b["fii_net"] = round(b["fii_net"] + rec["fii_net"], 2)
                b["dii_buy"] = round(b["dii_buy"] + rec["dii_buy"], 2)
                b["dii_sell"] = round(b["dii_sell"] + rec["dii_sell"], 2)
                b["dii_net"] = round(b["dii_net"] + rec["dii_net"], 2)
                b["in_market"] = round(b["in_market"] + rec["in_market"], 2)
                b["nifty_50"] = rec["nifty_50"]
            aggregated = list(buckets.values())
        else:
            norm_period = "day"
            aggregated = [{k: v for k, v in rec.items() if k != "date_obj"} for rec in daily_records]

        # Chart uses oldest -> newest
        chart_series = aggregated[-180:] if norm_period == "day" else aggregated
        # Table uses newest -> oldest
        desc_rows = list(reversed(aggregated))
        total = len(desc_rows)
        safe_limit = max(1, min(100, limit))
        safe_page = max(1, page)
        start_idx = (safe_page - 1) * safe_limit
        paged = desc_rows[start_idx : start_idx + safe_limit]
        for idx, row in enumerate(paged, start=start_idx + 1):
            row["index"] = idx

        return {
            "period": norm_period,
            "page": safe_page,
            "limit": safe_limit,
            "total": total,
            "chart_series": chart_series,
            "rows": paged,
            "meta": self._sample_meta(),
        }

    def get_fii_derivative_stats(
        self,
        page: int = 1,
        limit: int = 15,
    ) -> dict[str, Any]:
        """Return daily FII derivative net stats (Index/Stock Futures & Options in Crores)."""
        import hashlib
        import math
        import random
        from datetime import date as date_cls, timedelta

        today = datetime.now(timezone.utc).date()
        trading_days: list[date_cls] = []
        cursor = today
        while len(trading_days) < 365:
            if cursor.weekday() < 5:
                trading_days.append(cursor)
            cursor -= timedelta(days=1)
        trading_days.reverse()

        all_rows: list[dict[str, Any]] = []
        for i, d in enumerate(trading_days):
            s = int(hashlib.sha256(f"fii-deriv-{d.isoformat()}".encode()).hexdigest()[:12], 16)
            r = random.Random(s)
            wave = math.sin(i / 24.0)
            idx_fut = round(r.uniform(-3800.0, 3800.0) + wave * 1800.0, 2)
            idx_opt = round(r.uniform(-24000.0, 26000.0) + (r.uniform(-35000, 35000) if i % 15 == 0 else 0), 2)
            stk_fut = round(r.uniform(-4200.0, 4800.0) + math.cos(i / 18.0) * 1200.0, 2)
            stk_opt = round(r.uniform(-2200.0, 2200.0) + (r.uniform(-1600, 1600) if i % 12 == 0 else 0), 2)
            all_rows.append({
                "date": d.strftime("%d-%m-%Y"),
                "label": d.strftime("%d-%m-%y"),
                "iso_date": d.isoformat(),
                "index_futures": idx_fut,
                "index_options": idx_opt,
                "stock_futures": stk_fut,
                "stock_options": stk_opt,
            })

        chart_series = all_rows[-200:]
        desc_rows = list(reversed(all_rows))
        total = len(desc_rows)
        safe_limit = max(1, min(100, limit))
        safe_page = max(1, page)
        start_idx = (safe_page - 1) * safe_limit
        paged = desc_rows[start_idx : start_idx + safe_limit]
        for idx, row in enumerate(paged, start=start_idx + 1):
            row["index"] = idx

        return {
            "page": safe_page,
            "limit": safe_limit,
            "total": total,
            "chart_series": chart_series,
            "rows": paged,
            "meta": self._sample_meta(),
        }

    def get_participant_wise_oi(self, selected_date: str | None = None) -> dict[str, Any]:
        """Return participant-wise OI breakdown (FII, Pro, DII, Client) across 6 contract types."""
        import hashlib
        import random
        from datetime import date as date_cls

        today = datetime.now(timezone.utc).date()
        date_str = selected_date or today.isoformat()
        try:
            d_obj = date_cls.fromisoformat(date_str)
        except ValueError:
            d_obj = today
            date_str = today.isoformat()

        participants = ["FII", "Pro", "DII", "Client"]
        categories = [
            "Future Index",
            "Future Stock",
            "Option Index Call",
            "Option Index Put",
            "Option Stock Call",
            "Option Stock Put",
        ]
        # Base shares so each category sums realistically across participants
        shares: dict[str, list[tuple[int, int]]] = {
            "Future Index": [(49_000, 160_000), (34_000, 58_000), (41_000, 27_500), (189_000, 67_000)],
            "Future Stock": [(3_547_000, 2_827_000), (865_000, 525_000), (383_500, 4_585_000), (3_405_000, 264_000)],
            "Option Index Call": [(657_000, 871_000), (1_165_000, 1_168_000), (8_700, 2_200), (4_197_000, 3_987_000)],
            "Option Index Put": [(890_000, 509_000), (996_000, 777_000), (48_000, 1_800), (2_613_000, 3_260_000)],
            "Option Stock Call": [(285_000, 517_000), (1_198_000, 1_734_000), (34_600, 557_600), (2_605_000, 1_315_000)],
            "Option Stock Put": [(418_700, 297_200), (1_170_000, 1_092_000), (45_700, 34_200), (808_800, 1_019_900)],
        }

        groups: list[dict[str, Any]] = []
        raw_grid: dict[tuple[str, str], tuple[int, int]] = {}
        cat_long_tot: dict[str, int] = {c: 0 for c in categories}
        cat_short_tot: dict[str, int] = {c: 0 for c in categories}

        for p_idx, p in enumerate(participants):
            for c in categories:
                base_l, base_s = shares[c][p_idx]
                seed = int(hashlib.sha256(f"pwoi-{date_str}-{p}-{c}".encode()).hexdigest()[:12], 16)
                rng = random.Random(seed)
                long_v = int(base_l * rng.uniform(0.92, 1.08))
                short_v = int(base_s * rng.uniform(0.92, 1.08))
                raw_grid[(p, c)] = (long_v, short_v)
                cat_long_tot[c] += long_v
                cat_short_tot[c] += short_v

        idx_counter = 1
        for p in participants:
            rows = []
            for c in categories:
                long_v, short_v = raw_grid[(p, c)]
                seed = int(hashlib.sha256(f"pwoi-chng-{date_str}-{p}-{c}".encode()).hexdigest()[:12], 16)
                rng = random.Random(seed)
                chng_long = int(long_v * rng.uniform(-0.14, 0.16))
                chng_short = int(short_v * rng.uniform(-0.14, 0.16))
                chng_total = chng_long - chng_short
                total_diff = long_v - short_v
                long_pct = round((long_v / max(1, cat_long_tot[c])) * 100)
                short_pct = round((short_v / max(1, cat_short_tot[c])) * 100)
                # Put writing/shorting is bullish; otherwise positive net change is bullish
                interp = "Bullish" if (chng_total >= 0 if "Put" not in c else chng_total <= 0) else "Bearish"
                rows.append({
                    "index": idx_counter,
                    "participant": p,
                    "type": c,
                    "long": long_v,
                    "long_pct": long_pct,
                    "short": short_v,
                    "short_pct": short_pct,
                    "total_diff": total_diff,
                    "chng_long": chng_long,
                    "chng_short": chng_short,
                    "chng_total": chng_total,
                    "interpretation": interp,
                })
                idx_counter += 1
            groups.append({"participant": p, "rows": rows})

        return {
            "selected_date": date_str,
            "display_date": d_obj.strftime("%a, %b %d, %Y"),
            "groups": groups,
            "meta": self._sample_meta(),
        }

    def get_fii_long_short_ratio(self, days: int = 240) -> dict[str, Any]:
        """Return historical FII Index Futures Long-Short Ratio overlaid with NIFTY 50 OHLC candles."""
        import hashlib
        import math
        import random
        from datetime import date as date_cls, timedelta

        safe_days = max(60, min(365, days))
        today = datetime.now(timezone.utc).date()
        trading_days: list[date_cls] = []
        cursor = today
        while len(trading_days) < safe_days:
            if cursor.weekday() < 5:
                trading_days.append(cursor)
            cursor -= timedelta(days=1)
        trading_days.reverse()

        spot = self.provider.get_dashboard_data()["indices"][0]["spot_price"]
        closes: list[float] = [spot]
        for i in range(1, len(trading_days)):
            s = int(hashlib.sha256(f"lsr-c-{trading_days[-i].isoformat()}".encode()).hexdigest()[:12], 16)
            r = random.Random(s)
            closes.append(round(closes[-1] / (1 + r.uniform(-0.009, 0.0095)), 2))
        closes.reverse()

        lsr = 16.0
        series: list[dict[str, Any]] = []
        for i, d in enumerate(trading_days):
            s = int(hashlib.sha256(f"lsr-v-{d.isoformat()}".encode()).hexdigest()[:12], 16)
            r = random.Random(s)
            close_p = closes[i]
            open_p = closes[i - 1] if i > 0 else round(close_p * 0.996, 2)
            wick_up = abs(r.uniform(25.0, 145.0))
            wick_dn = abs(r.uniform(25.0, 145.0))
            high_p = round(max(open_p, close_p) + wick_up, 2)
            low_p = round(min(open_p, close_p) - wick_dn, 2)
            price_chg = (close_p - open_p) / max(1.0, open_p)
            lsr = max(5.5, min(42.0, lsr + price_chg * 260.0 + math.sin(i / 19.0) * 1.1 + r.uniform(-1.2, 1.2)))
            ts = int(datetime(d.year, d.month, d.day, 10, 0, tzinfo=timezone.utc).timestamp())
            series.append({
                "date": d.isoformat(),
                "display_date": d.strftime("%d-%m-%Y"),
                "unix_time": ts,
                "open": open_p,
                "high": high_p,
                "low": low_p,
                "close": close_p,
                "lsr": round(lsr, 2),
            })

        latest = series[-1]
        return {
            "as_on": latest["display_date"],
            "latest_lsr": latest["lsr"],
            "series": series,
            "meta": self._sample_meta(),
        }

    def get_world_indices(self) -> dict[str, Any]:
        """Return global indices and commodities quotes with map coordinates."""
        import hashlib
        import random

        now = datetime.now(timezone.utc)
        minute_bucket = now.strftime("%Y-%m-%d-%H-%M")
        nifty_spot = self.provider.get_dashboard_data()["indices"][0]["spot_price"]

        items_spec: list[dict[str, Any]] = [
            {"id": "sp500", "name": "S&P 500 (F)", "region": "US", "base": 7455.25, "x": 19, "y": 40},
            {"id": "dow", "name": "Dow Jones (F)", "region": "US", "base": 50776.0, "x": 24, "y": 35},
            {"id": "nasdaq", "name": "NASDAQ 100 (F)", "region": "US", "base": 27965.25, "x": 30, "y": 41},
            {"id": "ftse", "name": "FTSE", "region": "EU", "base": 10947.0, "x": 47, "y": 29},
            {"id": "cac", "name": "CAC 40 (F)", "region": "EU", "base": 8405.6, "x": 50, "y": 35},
            {"id": "dax", "name": "DAX 40 (F)", "region": "EU", "base": 26630.0, "x": 55, "y": 31},
            {"id": "nifty", "name": "NIFTY 50 (F)", "region": "ASIA", "base": nifty_spot, "x": 70, "y": 48},
            {"id": "china_a50", "name": "China A50 (F)", "region": "ASIA", "base": 12629.7, "x": 77, "y": 40},
            {"id": "hang_seng", "name": "Hang Seng (F)", "region": "ASIA", "base": 22361.8, "x": 81, "y": 46},
            {"id": "nikkei", "name": "Nikkei 225 (F)", "region": "ASIA", "base": 59942.5, "x": 87, "y": 39},
            {"id": "gold", "name": "Gold/USD", "region": "COMM", "base": 3601.79, "x": 43, "y": 78},
            {"id": "silver", "name": "Silver/USD", "region": "COMM", "base": 41.729, "x": 49, "y": 80},
            {"id": "crude", "name": "Crude Oil (F)", "region": "COMM", "base": 81.0, "x": 54, "y": 83},
        ]

        indices: list[dict[str, Any]] = []
        for spec in items_spec:
            s = int(hashlib.sha256(f"wi-{spec['id']}-{minute_bucket}".encode()).hexdigest()[:12], 16)
            rng = random.Random(s)
            pct = round(rng.uniform(-1.65, 1.35), 2)
            price = round(spec["base"] * (1 + pct / 100.0), 3 if spec["id"] == "silver" else 2)
            chg = round(price - spec["base"], 3 if spec["id"] == "silver" else 2)
            indices.append({
                "id": spec["id"],
                "name": spec["name"],
                "region": spec["region"],
                "price": price,
                "change": chg,
                "change_pct": pct,
                "x": spec["x"],
                "y": spec["y"],
            })

        return {
            "last_updated": self._sample_meta()["market_session"]["exchange_time"],
            "indices": indices,
            "meta": self._sample_meta(),
        }

    def get_vix_index(self, mode: str = "live", selected_date: str | None = None) -> dict[str, Any]:
        """Return synchronized intraday India VIX vs NIFTY 50 & BANKNIFTY series."""
        import hashlib
        import math
        import random
        from datetime import date as date_cls, timedelta

        date_str = selected_date or datetime.now(timezone.utc).date().isoformat()
        try:
            d_obj = date_cls.fromisoformat(date_str)
        except ValueError:
            d_obj = datetime.now(timezone.utc).date()
            date_str = d_obj.isoformat()

        # Use real Dhan intraday candles for India VIX, NIFTY, and BANKNIFTY when live provider is active
        get_candles_fn = getattr(self.provider, "get_candles", None)
        if not self.provider.is_mock and callable(get_candles_fn):
            try:
                use_date = date_str if mode == "historical" else None
                vix_bars = get_candles_fn("INDIAVIX", interval="5m", range_key="1d", selected_date=use_date)
                nifty_bars = get_candles_fn("NIFTY", interval="5m", range_key="1d", selected_date=use_date)
                bank_bars = get_candles_fn("BANKNIFTY", interval="5m", range_key="1d", selected_date=use_date)
                if nifty_bars:
                    vix_map = {int(b["time"]): float(b["close"]) for b in vix_bars}
                    bank_map = {int(b["time"]): float(b["close"]) for b in bank_bars}
                    last_vix = vix_bars[0]["close"] if vix_bars else 0.0
                    last_bank = bank_bars[0]["close"] if bank_bars else 0.0
                    live_series: list[dict[str, Any]] = []
                    for nb in nifty_bars:
                        ts = int(nb["time"])
                        last_vix = vix_map.get(ts, last_vix)
                        last_bank = bank_map.get(ts, last_bank)
                        t_ist = datetime.fromtimestamp(ts, tz=timezone.utc) + timedelta(hours=5, minutes=30)
                        live_series.append({
                            "time": t_ist.strftime("%H:%M"),
                            "vix": round(float(last_vix), 2),
                            "nifty": round(float(nb["close"]), 2),
                            "banknifty": round(float(last_bank), 2),
                        })
                    return {
                        "mode": mode if mode in {"live", "historical"} else "live",
                        "selected_date": date_str,
                        "series": live_series,
                        "meta": self.provider.build_meta(),
                    }
            except Exception:
                pass

        dash = self.provider.get_dashboard_data()["indices"]
        nifty_base = dash[0]["spot_price"]
        bank_base = dash[1]["spot_price"] if len(dash) > 1 else 52410.75
        vix_base = 13.4

        seed = int(hashlib.sha256(f"vix-idx-{mode}-{date_str}".encode()).hexdigest()[:12], 16)
        rng = random.Random(seed)
        start_ist = datetime(d_obj.year, d_obj.month, d_obj.day, 9, 15)

        vix = vix_base
        nifty = nifty_base - 95.0
        bank = bank_base - 260.0
        series: list[dict[str, Any]] = []
        for i in range(95):
            t_lbl = (start_ist + timedelta(minutes=i * 3)).strftime("%H:%M")
            wave = math.sin(i / 14.0)
            nifty_step = rng.uniform(-14.0, 16.5) + wave * 3.5
            bank_step = nifty_step * 2.4 + rng.uniform(-18.0, 18.0)
            # VIX typically moves inversely to index price
            vix_step = -nifty_step * 0.0028 + rng.uniform(-0.04, 0.04)

            nifty = round(nifty + nifty_step, 2)
            bank = round(bank + bank_step, 2)
            vix = round(max(10.5, min(22.0, vix + vix_step)), 2)

            series.append({
                "time": t_lbl,
                "vix": vix,
                "nifty": nifty,
                "banknifty": bank,
            })

        return {
            "mode": mode if mode in {"live", "historical"} else "live",
            "selected_date": date_str,
            "series": series,
            "meta": self._sample_meta(),
        }

    def get_market_holidays(self, year: int = 2026) -> dict[str, Any]:
        """Return dynamic NSE trading holiday calendar with live server-side validity status."""
        from datetime import date as date_cls

        today = datetime.now(timezone.utc).date()
        # Base holiday calendar (MM-DD, description)
        base_2026: list[tuple[str, str]] = [
            ("2026-01-15", "Municipal Corporation Election - Maharashtra"),
            ("2026-01-26", "Republic Day"),
            ("2026-02-15", "Mahashivratri"),
            ("2026-03-03", "Holi"),
            ("2026-03-21", "Id-Ul-Fitr (Ramadan Eid)"),
            ("2026-03-26", "Shri Ram Navami"),
            ("2026-03-31", "Shri Mahavir Jayanti"),
            ("2026-04-03", "Good Friday"),
            ("2026-04-14", "Dr. Baba Saheb Ambedkar Jayanti"),
            ("2026-05-01", "Maharashtra Day"),
            ("2026-05-28", "Bakri Id"),
            ("2026-06-26", "Muharram"),
            ("2026-08-15", "Independence Day"),
            ("2026-09-14", "Ganesh Chaturthi"),
            ("2026-10-02", "Mahatma Gandhi Jayanti"),
            ("2026-10-20", "Dussehra"),
            ("2026-11-08", "Diwali Laxmi Pujan*"),
            ("2026-11-10", "Diwali-Balipratipada"),
            ("2026-11-24", "Prakash Gurpurb Sri Guru Nanak Dev"),
            ("2026-12-25", "Christmas"),
        ]
        safe_year = year if 2024 <= year <= 2030 else today.year
        holidays: list[dict[str, Any]] = []
        for idx, (iso_raw, desc) in enumerate(base_2026, start=1):
            _, mm, dd = iso_raw.split("-")
            d_obj = date_cls(safe_year, int(mm), int(dd))
            if d_obj < today:
                validity = "Passed"
            elif d_obj == today:
                validity = "Today"
            else:
                validity = "Upcoming"
            holidays.append({
                "index": idx,
                "iso_date": d_obj.isoformat(),
                "date": d_obj.strftime("%d-%b-%Y"),
                "day": d_obj.strftime("%A"),
                "description": desc,
                "validity": validity,
            })

        return {
            "year": safe_year,
            "available_years": [2025, 2026, 2027],
            "server_date": today.isoformat(),
            "total": len(holidays),
            "holidays": holidays,
            "meta": self._sample_meta(),
        }

    def get_update_logs(self) -> dict[str, Any]:
        """Return Smart Profit platform changelog timeline entries."""
        entries: list[dict[str, Any]] = [
            {
                "date": "28-12-2026",
                "iso_date": "2026-12-28",
                "items": [
                    {"type": "Release", "description": "Added Market Holidays calendar and Update Logs timeline backed by live API endpoints"},
                    {"type": "Update", "description": "Upgraded Multiple Window terminal with 11 switchable live analytics panes"},
                    {"type": "Release", "description": "Added World Indices global map and dual-axis India VIX vs NIFTY/BANKNIFTY charts"},
                ],
            },
            {
                "date": "28-12-2026",
                "iso_date": "2026-12-28",
                "items": [
                    {"type": "Release", "description": "Added FII/DII Capital Market, Derivative Stats, Participant-wise OI, and Long-Short Ratio"},
                    {"type": "Release", "description": "Added dynamic Equity Announcements, Delivery Data, Equity Returns, Sector Heatmap, and Sector Stats (with NIFTY IND DEFENCE)"},
                ],
            },
            {
                "date": "28-12-2026",
                "iso_date": "2026-12-28",
                "items": [
                    {"type": "Release", "description": "Added interactive Strategy Builder, Calendar Spread, and Multi Leg Price charts with RSI(14)"},
                    {"type": "Update", "description": "Added Dark Mode and Light Mode theme switching across all charts and tables"},
                ],
            },
            {
                "date": "27-12-2026",
                "iso_date": "2026-12-27",
                "items": [
                    {"type": "Release", "description": "Launched Connecting Dots confluence engine and dual-chart Multiframe View"},
                    {"type": "Update", "description": "Added Trending OI - PA, Active Strikes OI/IV, Interval wise OI, and Multiple OI Chart auto-load"},
                ],
            },
            {
                "date": "26-12-2026",
                "iso_date": "2026-12-26",
                "items": [
                    {"type": "Release", "description": "Launched Futures OI Analysis, OI Chart, OI Buzz treemap, Pre-open market, Market Movers, Banks Analysis, and EOD OI Analyzer"},
                    {"type": "Update", "description": "Added ascending timestamp sorting safeguards for candlestick markers across TradingView charts"},
                ],
            },
            {
                "date": "24-12-2026",
                "iso_date": "2026-12-24",
                "items": [
                    {"type": "Release", "description": "Initial Smart Profit FastAPI + SQLAlchemy 2.0 + Alembic PostgreSQL schema (12 tables)"},
                    {"type": "Release", "description": "Implemented JWT authentication, Argon2id hashing, rate limiting, and WebSocket /ws/market streaming"},
                ],
            },
        ]
        return {
            "total_groups": len(entries),
            "logs": entries,
            "meta": self._sample_meta(),
        }

