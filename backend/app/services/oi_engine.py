"""Quantitative Open Interest (OI) and derivatives calculation engine.

All functions are pure and deterministic so they can be thoroughly unit-tested
and reused across REST endpoints, background workers, and WebSocket streams.
"""

from __future__ import annotations

from typing import Literal


BuildupType = Literal["Long Build-up", "Short Build-up", "Short Covering", "Long Unwinding", "Neutral"]


def classify_buildup(price_change: float, oi_change: int) -> tuple[BuildupType, str]:
    """Classify derivatives positioning from simultaneous price and OI changes.

    Standard institutional matrix:
    - Price up   + OI up   => Long Build-up    (Bullish fresh buying)
    - Price down + OI up   => Short Build-up   (Bearish fresh selling)
    - Price up   + OI down => Short Covering   (Bullish squeeze / covering)
    - Price down + OI down => Long Unwinding   (Bearish profit booking)
    """
    if price_change > 0 and oi_change > 0:
        return "Long Build-up", "BULLISH"
    if price_change < 0 and oi_change > 0:
        return "Short Build-up", "BEARISH"
    if price_change > 0 and oi_change < 0:
        return "Short Covering", "MILD_BULLISH"
    if price_change < 0 and oi_change < 0:
        return "Long Unwinding", "MILD_BEARISH"
    return "Neutral", "NEUTRAL"


def safe_pct_change(delta: float, base: float) -> float:
    """Calculate percentage change safely avoiding division by zero."""
    if base == 0:
        return 0.0
    return round((delta / abs(base)) * 100.0, 2)


def calculate_pcr(total_put_oi: int, total_call_oi: int) -> float:
    """Compute Put-Call Ratio (Put OI / Call OI)."""
    if total_call_oi <= 0:
        return 0.0
    return round(total_put_oi / total_call_oi, 2)


def find_atm_strike(spot_price: float, strikes: list[float]) -> float:
    """Find the strike price closest to the current spot price."""
    if not strikes:
        return spot_price
    return min(strikes, key=lambda strike: abs(strike - spot_price))


def calculate_max_pain(strikes_data: list[dict]) -> float:
    """Calculate Option Max Pain strike where total intrinsic payout to buyers is minimized.

    Each item in `strikes_data` must contain: `strike_price`, `ce_oi`, `pe_oi`.
    """
    if not strikes_data:
        return 0.0

    best_strike = strikes_data[0]["strike_price"]
    min_pain = float("inf")

    for candidate in strikes_data:
        settlement = candidate["strike_price"]
        total_loss = 0.0
        for row in strikes_data:
            k = row["strike_price"]
            if settlement > k:
                total_loss += (settlement - k) * row.get("ce_oi", 0)
            if settlement < k:
                total_loss += (k - settlement) * row.get("pe_oi", 0)
        if total_loss < min_pain:
            min_pain = total_loss
            best_strike = settlement

    return float(best_strike)


def interpret_trending_oi(put_oi_change: int, call_oi_change: int) -> tuple[str, str, str, str]:
    """Interpret intraday Call vs Put OI change difference.

    Difference = Put OI Change - Call OI Change:
    - Positive difference means Put writers dominate (bullish support).
    - Negative difference means Call writers dominate (bearish resistance).
    Returns: (call_writing_label, put_writing_label, sentiment, interpretation)
    """
    call_label = "Heavy Writing" if call_oi_change > 500_000 else (
        "Writing" if call_oi_change > 0 else "Unwinding"
    )
    put_label = "Heavy Writing" if put_oi_change > 500_000 else (
        "Writing" if put_oi_change > 0 else "Unwinding"
    )

    diff = put_oi_change - call_oi_change
    magnitude = max(abs(put_oi_change), abs(call_oi_change), 1)
    ratio = diff / magnitude

    if ratio >= 0.45:
        return call_label, put_label, "Strong Bullish", "Aggressive put writing outpacing call buildup."
    if ratio >= 0.15:
        return call_label, put_label, "Bullish", "Support building on put side; positive bias."
    if ratio <= -0.45:
        return call_label, put_label, "Strong Bearish", "Heavy call writing capping upside momentum."
    if ratio <= -0.15:
        return call_label, put_label, "Bearish", "Call writers active; overhead resistance rising."
    return call_label, put_label, "Neutral / Sideways", "Balanced call and put activity; range-bound view."


def classify_oi_significance(oi_change_pct: float, threshold_pct: float = 15.0) -> Literal["EXTREME", "HIGH", "MODERATE"]:
    """Classify OI movement significance relative to user threshold."""
    abs_pct = abs(oi_change_pct)
    if abs_pct >= threshold_pct * 2.5:
        return "EXTREME"
    if abs_pct >= threshold_pct * 1.5:
        return "HIGH"
    return "MODERATE"


def interpret_option_movement(option_type: str, oi_change: int, price_change_pct: float) -> str:
    """Interpret large strike-wise OI movement for options buyers and writers."""
    if option_type == "CE":
        if oi_change > 0 and price_change_pct <= 0:
            return "Call Writing (Resistance)"
        if oi_change > 0 and price_change_pct > 0:
            return "Long Call Build-up"
        if oi_change < 0 and price_change_pct > 0:
            return "Call Short Covering"
        return "Call Long Unwinding"
    else:
        if oi_change > 0 and price_change_pct <= 0:
            return "Put Writing (Support)"
        if oi_change > 0 and price_change_pct > 0:
            return "Long Put Build-up"
        if oi_change < 0 and price_change_pct > 0:
            return "Put Short Covering"
        return "Put Long Unwinding"


def classify_overall_sentiment(pcr: float, advance_decline_ratio: float, vix: float) -> dict:
    """Combine PCR, market breadth, and volatility into a composite sentiment score (0-100)."""
    pcr_score = max(0.0, min(100.0, (pcr - 0.5) / 1.0 * 100.0))
    breadth_score = max(0.0, min(100.0, advance_decline_ratio / 2.5 * 100.0))
    vix_penalty = max(0.0, (vix - 15.0) * 2.0)

    composite = round(max(0.0, min(100.0, pcr_score * 0.55 + breadth_score * 0.45 - vix_penalty)), 1)
    if composite >= 68:
        label = "Bullish"
    elif composite >= 55:
        label = "Mild Bullish"
    elif composite >= 45:
        label = "Neutral"
    elif composite >= 32:
        label = "Mild Bearish"
    else:
        label = "Bearish"

    return {
        "score": composite,
        "label": label,
        "pcr_contribution": round(pcr_score, 1),
        "breadth_contribution": round(breadth_score, 1),
        "vix_regime": "Low Volatility" if vix < 14 else ("Elevated" if vix < 20 else "High Volatility"),
    }


def compute_straddle_metrics(spot: float, atm_ce_ltp: float, atm_pe_ltp: float) -> dict:
    """Compute ATM straddle premium and implied breakeven boundaries."""
    premium = round(atm_ce_ltp + atm_pe_ltp, 2)
    upper_be = round(spot + premium, 2)
    lower_be = round(spot - premium, 2)
    expected_move_pct = round((premium / spot) * 100.0, 2) if spot > 0 else 0.0
    return {
        "combined_premium": premium,
        "upper_breakeven": upper_be,
        "lower_breakeven": lower_be,
        "expected_move_pct": expected_move_pct,
    }

