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

