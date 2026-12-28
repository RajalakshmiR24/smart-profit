from app.services.oi_engine import (
    calculate_max_pain,
    calculate_pcr,
    classify_buildup,
    classify_oi_significance,
    classify_overall_sentiment,
    compute_straddle_metrics,
    find_atm_strike,
    interpret_option_movement,
    interpret_trending_oi,
    safe_pct_change,
)


def test_classify_buildup_matrix():
    assert classify_buildup(12.5, 1000) == ("Long Build-up", "BULLISH")
    assert classify_buildup(-8.0, 2500) == ("Short Build-up", "BEARISH")
    assert classify_buildup(5.0, -900) == ("Short Covering", "MILD_BULLISH")
    assert classify_buildup(-4.2, -750) == ("Long Unwinding", "MILD_BEARISH")
    assert classify_buildup(0.0, 0) == ("Neutral", "NEUTRAL")


def test_calculate_pcr_and_safe_pct():
    assert calculate_pcr(1_200_000, 1_000_000) == 1.2
    assert calculate_pcr(500_000, 0) == 0.0
    assert safe_pct_change(50, 200) == 25.0
    assert safe_pct_change(50, 0) == 0.0


def test_find_atm_strike():
    strikes = [24500.0, 24550.0, 24600.0, 24650.0, 24700.0]
    assert find_atm_strike(24622.0, strikes) == 24600.0
    assert find_atm_strike(24638.0, strikes) == 24650.0
    assert find_atm_strike(24600.0, []) == 24600.0


def test_calculate_max_pain():
    strikes_data = [
        {"strike_price": 24500.0, "ce_oi": 100, "pe_oi": 500},
        {"strike_price": 24600.0, "ce_oi": 400, "pe_oi": 400},
        {"strike_price": 24700.0, "ce_oi": 600, "pe_oi": 100},
    ]
    assert calculate_max_pain(strikes_data) == 24600.0


def test_interpret_trending_oi():
    cw, pw, sentiment, _ = interpret_trending_oi(900_000, 200_000)
    assert cw == "Writing"
    assert pw == "Heavy Writing"
    assert sentiment == "Strong Bullish"

    _, _, sentiment_bear, _ = interpret_trending_oi(100_000, 800_000)
    assert sentiment_bear == "Strong Bearish"

    _, _, sentiment_flat, _ = interpret_trending_oi(500_000, 480_000)
    assert sentiment_flat == "Neutral / Sideways"


def test_significance_and_interpretation():
    assert classify_oi_significance(45.0, 15.0) == "EXTREME"
    assert classify_oi_significance(25.0, 15.0) == "HIGH"
    assert classify_oi_significance(16.0, 15.0) == "MODERATE"
    assert interpret_option_movement("CE", 5000, -10.0) == "Call Writing (Resistance)"
    assert interpret_option_movement("PE", 5000, -8.0) == "Put Writing (Support)"


def test_overall_sentiment_and_straddle():
    sent = classify_overall_sentiment(1.3, 2.1, 12.5)
    assert sent["label"] in {"Bullish", "Mild Bullish"}
    assert sent["vix_regime"] == "Low Volatility"

    straddle = compute_straddle_metrics(24600.0, 145.5, 134.5)
    assert straddle["combined_premium"] == 280.0
    assert straddle["upper_breakeven"] == 24880.0
    assert straddle["lower_breakeven"] == 24320.0

