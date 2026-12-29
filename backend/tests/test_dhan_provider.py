from unittest.mock import MagicMock, patch

from app.providers.dhan_provider import DhanMarketDataProvider, _mask_secret
from app.providers.factory import switch_market_data_provider


def test_mask_secret_never_exposes_full_token():
    token = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.verysecretpayload1234"
    masked = _mask_secret(token)
    assert masked.endswith("1234")
    assert "verysecret" not in masked


def test_dhan_provider_verify_and_option_chain_mapping():
    provider = DhanMarketDataProvider(client_id="1000000123", access_token="dummy_jwt_token_value_for_test")

    def fake_request(self, method, url, headers=None, json=None):
        assert headers["client-id"] == "1000000123"
        assert headers["access-token"] == "dummy_jwt_token_value_for_test"
        resp = MagicMock()
        resp.status_code = 200
        resp.raise_for_status = lambda: None
        if url.endswith("/profile"):
            resp.json.return_value = {"dhanClientId": "1000000123", "tokenValidity": "24h", "activeSegment": "NSE_FNO"}
        elif url.endswith("/fundlimit"):
            resp.json.return_value = {"availabelBalance": 50000.0}
        elif url.endswith("/optionchain/expirylist"):
            resp.json.return_value = {"status": "success", "data": ["2026-12-31", "2027-01-07"]}
        elif url.endswith("/optionchain"):
            resp.json.return_value = {
                "status": "success",
                "data": {
                    "last_price": 24705.5,
                    "oc": {
                        "24700.000000": {
                            "ce": {
                                "last_price": 145.5,
                                "previous_close_price": 120.0,
                                "oi": 1500000,
                                "oi_change": 120000,
                                "implied_volatility": 13.2,
                                "volume": 250000,
                                "top_bid_price": 145.0,
                                "top_ask_price": 146.0,
                                "greeks": {"delta": 0.54},
                            },
                            "pe": {
                                "last_price": 110.25,
                                "previous_close_price": 130.0,
                                "oi": 1800000,
                                "oi_change": 200000,
                                "implied_volatility": 14.1,
                                "volume": 310000,
                                "top_bid_price": 110.0,
                                "top_ask_price": 110.5,
                                "greeks": {"delta": -0.46},
                            },
                        }
                    },
                },
            }
        else:
            resp.json.return_value = {"status": "success", "data": {}}
        return resp

    with patch("httpx.Client.request", new=fake_request):
        verify = provider.verify_connection()
        assert verify["verified"] is True
        assert verify["client_id_masked"].endswith("0123")
        assert verify["available_balance"] == 50000.0

        oc = provider.get_option_chain("NIFTY")
        assert oc["symbol"] == "NIFTY"
        assert oc["expiry"] == "2026-12-31"
        assert oc["spot_price"] == 24705.5
        assert oc["strikes"][0]["ce_ltp"] == 145.5
        assert oc["strikes"][0]["pe_oi"] == 1800000
        assert oc["strikes"][0]["ce_delta"] == 0.54

        health = provider.health_check()
        assert health["provider"] == "DHAN_LIVE"
        assert health["is_mock"] is False
        assert "dummy_jwt_token_value_for_test" not in str(health)


def test_provider_switch_endpoint_back_to_sample(client):
    r = client.post("/api/v1/provider/switch", json={"provider": "sample"})
    assert r.status_code == 200
    assert r.json()["is_mock"] is True
    assert r.json()["provider"] == "SAMPLE_DATASET"
    switch_market_data_provider("sample")


def test_dhan_dashboard_has_top_level_breadth_keys_and_caches():
    provider = DhanMarketDataProvider(client_id="1000000123", access_token="dummy_jwt_token_value_for_test")
    calls = {"count": 0}

    def fake_quote(self, method, url, headers=None, json=None):
        calls["count"] += 1
        resp = MagicMock()
        resp.status_code = 200
        resp.raise_for_status = lambda: None
        resp.json.return_value = {
            "status": "success",
            "data": {
                "IDX_I": {
                    "13": {"last_price": 24750.0, "ohlc": {"open": 24680.0, "high": 24790.0, "low": 24650.0, "close": 24700.0}, "volume": 0},
                    "21": {"last_price": 13.5, "ohlc": {"close": 13.2}},
                },
                "NSE_EQ": {
                    "2885": {"last_price": 1330.0, "ohlc": {"close": 1310.0}, "volume": 120000},
                },
            },
        }
        return resp

    with patch("httpx.Client.request", new=fake_quote):
        d1 = provider.get_dashboard_data()
        d2 = provider.get_dashboard_data()
        assert "advances" in d1 and "declines" in d1 and "unchanged" in d1
        assert d1["indices"][0]["spot_price"] == 24750.0
        assert d2["indices"][0]["spot_price"] == 24750.0
        assert calls["count"] == 1  # served from cache!


def test_dhan_historical_and_intraday_candles_and_service_meta():
    from app.services.market_service import MarketAnalyticsService

    provider = DhanMarketDataProvider(client_id="1000000123", access_token="dummy_jwt_token_value_for_test")
    seen_urls: list[str] = []

    def fake_charts(self, method, url, headers=None, json=None):
        seen_urls.append(url)
        resp = MagicMock()
        resp.status_code = 200
        resp.raise_for_status = lambda: None
        if url.endswith("/charts/historical"):
            assert json["expiryCode"] == 0
            assert json["oi"] is False
            resp.json.return_value = {
                "open": [24500.0, 24600.0],
                "high": [24650.0, 24720.0],
                "low": [24450.0, 24580.0],
                "close": [24610.0, 24705.0],
                "volume": [0, 0],
                "timestamp": [1735000000, 1735086400],
            }
        elif url.endswith("/charts/intraday"):
            # 6 x 1m bars -> resamples cleanly to 2 x 3m bars
            base = 1735100100
            resp.json.return_value = {
                "open": [25000.0 + i for i in range(6)],
                "high": [25010.0 + i for i in range(6)],
                "low": [24995.0 + i for i in range(6)],
                "close": [25005.0 + i for i in range(6)],
                "volume": [100] * 6,
                "timestamp": [base + i * 60 for i in range(6)],
            }
        elif url.endswith("/optionchain/expirylist"):
            resp.json.return_value = {"status": "success", "data": ["2026-12-31"]}
        elif url.endswith("/optionchain"):
            resp.json.return_value = {
                "status": "success",
                "data": {"last_price": 24705.0, "oc": {"24700.000000": {"ce": {"oi": 500000}, "pe": {"oi": 600000}}}},
            }
        else:
            resp.json.return_value = {}
        return resp

    with patch("httpx.Client.request", new=fake_charts):
        daily = provider.get_candles("NIFTY", interval="1d", range_key="1y")
        assert len(daily) == 2
        assert daily[-1]["close"] == 24705.0
        assert any(u.endswith("/charts/historical") for u in seen_urls)

        resampled = provider.get_candles("NIFTY", interval="3m", range_key="5d")
        assert len(resampled) == 2
        assert resampled[0]["volume"] == 300
        assert any(u.endswith("/charts/intraday") for u in seen_urls)

        svc = MarketAnalyticsService(provider)
        adv = svc.get_advance_chart("NIFTY", interval="1d", range_key="1y")
        assert adv["meta"]["is_mock"] is False
        assert adv["meta"]["data_source"] == "DHAN_LIVE"
        assert adv["contract"] == "NIFTY SPOT"
        assert adv["oi_profile"][0]["call_oi"] == 500000

        fa = svc.get_futures_analysis("NIFTY", mode="historical", interval="3m", selected_date="2026-12-28")
        assert fa["meta"]["is_mock"] is False
        assert fa["meta"]["data_source"] == "DHAN_LIVE"
        assert fa["total_rows"] == 2

        eod = svc.get_eod_oi_analyzer("NIFTY", days=10)
        assert eod["meta"]["is_mock"] is False
        assert eod["meta"]["data_source"] == "DHAN_LIVE"
        assert eod["total_rows"] == 2

        spurt = svc.get_options_oi_spurt("NIFTY")
        assert spurt["meta"]["is_mock"] is False
        assert spurt["meta"]["data_source"] == "DHAN_LIVE"

        vix_spec = provider._get_spec("INDIAVIX")
        assert vix_spec["security_id"] == 21
        assert vix_spec["seg"] == "IDX_I"

        vix_data = svc.get_vix_index(mode="live")
        assert vix_data["meta"]["is_mock"] is False
        assert vix_data["meta"]["data_source"] == "DHAN_LIVE"
        assert len(vix_data["series"]) == 6

        banks_data = svc.get_banks_analysis(mode="live", interval="5m")
        assert banks_data["meta"]["is_mock"] is False
        assert banks_data["meta"]["data_source"] == "DHAN_LIVE"
        assert banks_data["total_rows"] >= 1

        cd_data = svc.get_connecting_dots("BANKNIFTY", mode="live", interval="3m")
        assert cd_data["meta"]["is_mock"] is False
        assert cd_data["meta"]["data_source"] == "DHAN_LIVE"
        assert cd_data["total_rows"] == 2
        assert cd_data["rows"][0]["dow_jones"] == "NEUTRAL"


def test_dhan_trending_oi_uses_correct_pcr_and_interpretation_tuple():
    provider = DhanMarketDataProvider(client_id="1000000123", access_token="dummy_jwt_token_value_for_test")

    def fake_request(self, method, url, headers=None, json=None):
        resp = MagicMock()
        resp.status_code = 200
        resp.raise_for_status = lambda: None
        if url.endswith("/optionchain/expirylist"):
            resp.json.return_value = {"status": "success", "data": ["2026-12-29"]}
        elif url.endswith("/optionchain"):
            resp.json.return_value = {
                "status": "success",
                "data": {
                    "last_price": 62723.3,
                    "oc": {
                        "62700.000000": {
                            "ce": {"last_price": 320.0, "previous_close_price": 300.0, "oi": 1000000, "oi_change": 600000},
                            "pe": {"last_price": 290.0, "previous_close_price": 310.0, "oi": 800000, "oi_change": 100000},
                        }
                    },
                },
            }
        else:
            resp.json.return_value = {"status": "success", "data": {}}
        return resp

    with patch("httpx.Client.request", new=fake_request):
        from app.services.market_service import MarketAnalyticsService

        svc = MarketAnalyticsService(provider)
        toi = svc.get_trending_oi("BANKNIFTY", interval="5m")
        assert toi["symbol"] == "BANKNIFTY"
        assert toi["expiry"] == "2026-12-29"
        assert len(toi["series"]) == 1
        pt = toi["series"][0]
        # PCR = Put OI / Call OI = 800000 / 1000000 = 0.8
        assert pt["pcr"] == 0.8
        assert pt["diff_oi"] == -500000
        assert pt["sentiment"] == "Strong Bearish"
        assert len(pt["time"]) == 5 and ":" in pt["time"]
        assert toi["meta"]["data_source"] == "DHAN_LIVE"


