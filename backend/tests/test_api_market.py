def test_health_and_provider_disclosure(client):
    h = client.get("/health")
    assert h.status_code == 200
    assert h.json()["is_mock_data"] is True

    ph = client.get("/api/v1/provider/health")
    assert ph.status_code == 200
    assert ph.json()["is_mock"] is True
    assert ph.json()["provider"] == "SAMPLE_DATASET"


def test_dashboard_and_instruments(client):
    dash = client.get("/api/v1/dashboard")
    assert dash.status_code == 200
    data = dash.json()
    assert data["meta"]["is_mock"] is True
    assert "Not Live Market Data" in data["meta"]["data_label"]
    symbols = [i["symbol"] for i in data["indices"]]
    assert "NIFTY" in symbols and "BANKNIFTY" in symbols and "FINNIFTY" in symbols
    assert len(data["global_markets"]) > 0
    assert len(data["top_gainers"]) == 5

    inst = client.get("/api/v1/instruments")
    assert inst.status_code == 200
    assert len(inst.json()["instruments"]) >= 12


def test_futures_oi_filtering_and_sorting(client):
    res = client.get("/api/v1/futures-oi?segment=index&expiry_type=current&sort_by=oi&sort_dir=desc")
    assert res.status_code == 200
    rows = res.json()["rows"]
    assert all(r["instrument_type"] == "INDEX" for r in rows)
    assert rows[0]["oi"] >= rows[-1]["oi"]

    nxt = client.get("/api/v1/futures-oi?segment=equity&expiry_type=next&search=HDFC")
    assert nxt.status_code == 200
    assert len(nxt.json()["rows"]) == 1
    assert nxt.json()["rows"][0]["symbol"] == "HDFCBANK"


def test_trending_oi_and_big_oi_movement(client):
    toi = client.get("/api/v1/trending-oi?symbol=NIFTY&interval=5m")
    assert toi.status_code == 200
    assert len(toi.json()["series"]) >= 10
    assert "sentiment" in toi.json()["latest"]

    big = client.get("/api/v1/big-oi-movement?symbol=BANKNIFTY&threshold_pct=10&option_type=ALL")
    assert big.status_code == 200
    assert big.json()["symbol"] == "BANKNIFTY"
    assert all(abs(m["oi_change_pct"]) >= 10 for m in big.json()["movements"])


def test_option_chain_stats_charts_premium_historical_analytics(client):
    oc = client.get("/api/v1/option-chain?symbol=NIFTY&strike_range=6")
    assert oc.status_code == 200
    assert len(oc.json()["strikes"]) == 13
    assert any(s["is_atm"] for s in oc.json()["strikes"])

    stats = client.get("/api/v1/oi-statistics?symbol=FINNIFTY")
    assert stats.status_code == 200
    assert stats.json()["pcr_oi"] > 0

    charts = client.get("/api/v1/oi-charts?symbol=NIFTY&interval=15m")
    assert charts.status_code == 200
    assert len(charts.json()["candles"]) > 0

    prem = client.get("/api/v1/options-premium?symbol=NIFTY")
    assert prem.status_code == 200
    assert prem.json()["atm_straddle_premium"] > 0

    hist = client.get("/api/v1/historical-data?symbol=NIFTY&dataset_type=oi&interval=1d")
    assert hist.status_code == 200
    assert len(hist.json()["records"]) == 30

    adv = client.get("/api/v1/analytics?symbol=NIFTY")
    assert adv.status_code == 200
    assert len(adv.json()["participant_oi"]) == 4
    assert len(adv.json()["fii_dii_activity"]) > 0
    assert "intraday_curve" in adv.json()["straddle_strangle"]

    cd = client.get("/api/v1/connecting-dots?symbol=BANKNIFTY&mode=live&interval=3m")
    assert cd.status_code == 200
    cd_body = cd.json()
    assert cd_body["symbol"] == "BANKNIFTY"
    assert cd_body["meta"]["is_mock"] is True
    assert len(cd_body["rows"]) == 125
    assert cd_body["rows"][0]["date_time"] == "15:27-15:30"
    assert cd_body["rows"][0]["trend"] in {"Ext. Bullish", "Bullish", "Neutral", "Bearish", "Ext. Bearish"}
    assert cd_body["rows"][0]["dow_jones"] in {"UP", "DOWN", "NEUTRAL"}

    adv_chart = client.get("/api/v1/advance-chart?symbol=NIFTY&interval=3m&range_key=5d")
    assert adv_chart.status_code == 200
    assert adv_chart.json()["symbol"] == "NIFTY-I"
    assert len(adv_chart.json()["candles"]) >= 100
    assert len(adv_chart.json()["oi_profile"]) == 11

    fa = client.get("/api/v1/futures-analysis?symbol=BANKNIFTY&mode=live&interval=5m")
    assert fa.status_code == 200
    assert len(fa.json()["rows"]) == 24
    assert len(fa.json()["chart_series"]) == 24

    fb = client.get("/api/v1/futures-buzz?index=NIFTY50")
    assert fb.status_code == 200
    assert len(fb.json()["items"]) == 50
    assert fb.json()["advances"] + fb.json()["declines"] == 50

    po = client.get("/api/v1/futures-pre-open")
    assert po.status_code == 200
    assert "stock_advances" in po.json() and "index_declines" in po.json()

    mm = client.get("/api/v1/market-movers")
    assert mm.status_code == 200
    assert len(mm.json()["gainers"]) > 0 and len(mm.json()["new_high_low"]) > 0

    ba = client.get("/api/v1/banks-analysis?interval=5m")
    assert ba.status_code == 200
    assert len(ba.json()["rows"]) == 39

    eod = client.get("/api/v1/eod-oi-analyzer?symbol=BANKNIFTY&days=30")
    assert eod.status_code == 200
    assert len(eod.json()["rows"]) == 30

    osa = client.get("/api/v1/options-strike-analysis?symbol=BANKNIFTY&interval=5m")
    assert osa.status_code == 200
    assert len(osa.json()["rows"]) == 41
    assert len(osa.json()["available_strikes"]) > 10

    osp = client.get("/api/v1/options-oi-spurt?symbol=BANKNIFTY")
    assert osp.status_code == 200
    assert "long_build_up" in osp.json() and "short_build_up" in osp.json()


def test_websocket_connection_and_subscribe(client):
    with client.websocket_connect("/ws/market?symbol=NIFTY") as ws:
        welcome = ws.receive_json()
        assert welcome["type"] == "connected"
        assert welcome["is_mock"] is True
        assert welcome["symbol"] == "NIFTY"

        ws.send_json({"action": "subscribe", "symbol": "BANKNIFTY"})
        sub = ws.receive_json()
        assert sub["type"] == "subscribed"
        assert sub["symbol"] == "BANKNIFTY"

        ws.send_json({"action": "ping"})
        pong = ws.receive_json()
        assert pong["type"] == "pong"


def test_websocket_rejects_invalid_token(client):
    try:
        with client.websocket_connect("/ws/market?symbol=NIFTY&token=invalid.jwt.token"):
            assert False, "Expected invalid token WebSocket to be rejected"
    except Exception:
        pass


def test_equity_announcements_dynamic_filter_and_pagination(client):
    r1 = client.get("/api/v1/equity-announcements?start_date=2026-12-21&end_date=2026-12-28&page=1&limit=10")
    assert r1.status_code == 200
    body = r1.json()
    assert body["total"] > 0
    assert len(body["items"]) == 10
    assert body["meta"]["is_mock"] is True
    assert "symbol" in body["items"][0]

    r2 = client.get("/api/v1/equity-announcements?search=HDFCBANK&start_date=2026-12-01&end_date=2026-12-28&page=1&limit=25")
    assert r2.status_code == 200
    filtered = r2.json()
    for item in filtered["items"]:
        assert (
            "HDFCBANK" in item["symbol"]
            or "HDFC" in item["company_name"].upper()
            or "HDFCBANK" in item["detail"].upper()
        )


def test_fii_dii_capital_market_dynamic(client):
    r_day = client.get("/api/v1/fii-dii-capital-market?period=day&page=1&limit=15")
    assert r_day.status_code == 200
    body = r_day.json()
    assert body["total"] == 300
    assert len(body["rows"]) == 15
    assert len(body["chart_series"]) > 50
    assert body["meta"]["is_mock"] is True
    row = body["rows"][0]
    assert round(row["fii_buy"] - row["fii_sell"], 2) == row["fii_net"]
    assert round(row["dii_buy"] - row["dii_sell"], 2) == row["dii_net"]
    assert round(row["fii_net"] + row["dii_net"], 2) == row["in_market"]

    r_month = client.get("/api/v1/fii-dii-capital-market?period=month&page=1&limit=15")
    assert r_month.status_code == 200
    assert r_month.json()["total"] < body["total"]


def test_fii_derivative_participant_and_lsr_endpoints(client):
    r_deriv = client.get("/api/v1/fii-derivative-stats?page=1&limit=15")
    assert r_deriv.status_code == 200
    d_body = r_deriv.json()
    assert d_body["total"] == 365
    assert len(d_body["rows"]) == 15
    assert "index_futures" in d_body["rows"][0]

    r_part = client.get("/api/v1/participant-wise-oi?date=2026-12-24")
    assert r_part.status_code == 200
    p_body = r_part.json()
    assert len(p_body["groups"]) == 4
    assert sum(len(g["rows"]) for g in p_body["groups"]) == 24

    r_lsr = client.get("/api/v1/fii-long-short-ratio?days=180")
    assert r_lsr.status_code == 200
    l_body = r_lsr.json()
    assert len(l_body["series"]) == 180
    assert 0 <= l_body["latest_lsr"] <= 100


def test_world_indices_and_vix_index_endpoints(client):
    r_wi = client.get("/api/v1/world-indices")
    assert r_wi.status_code == 200
    w_body = r_wi.json()
    assert len(w_body["indices"]) >= 12
    assert w_body["meta"]["is_mock"] is True

    r_vix = client.get("/api/v1/vix-index?mode=live")
    assert r_vix.status_code == 200
    v_body = r_vix.json()
    assert len(v_body["series"]) > 50
    assert "vix" in v_body["series"][0] and "nifty" in v_body["series"][0]


def test_market_holidays_and_update_logs_dynamic(client):
    r_hol = client.get("/api/v1/market-holidays?year=2026")
    assert r_hol.status_code == 200
    h_body = r_hol.json()
    assert h_body["total"] == 20
    assert h_body["holidays"][0]["validity"] in {"Passed", "Today", "Upcoming"}

    r_hol27 = client.get("/api/v1/market-holidays?year=2027")
    assert r_hol27.status_code == 200
    assert r_hol27.json()["holidays"][0]["validity"] == "Upcoming"

    r_logs = client.get("/api/v1/update-logs")
    assert r_logs.status_code == 200
    l_body = r_logs.json()
    assert l_body["total_groups"] > 0
    assert "Smart Profit" in str(l_body["logs"])

