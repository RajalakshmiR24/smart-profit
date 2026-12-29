from unittest.mock import MagicMock, patch

from app.providers.dhan_auth import (
    generate_dhan_access_token_with_totp,
    generate_totp,
    renew_dhan_access_token,
)
from app.providers.dhan_provider import DhanMarketDataProvider


def test_generate_totp_matches_rfc6238_vector():
    # RFC 6238 test secret for SHA1 ("12345678901234567890")
    secret_b32 = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"
    assert generate_totp(secret_b32, for_time=59, step=30, digits=6) == "287082"
    assert generate_totp(secret_b32, for_time=1111111109, step=30, digits=6) == "081804"


def test_renew_dhan_access_token_success():
    def fake_get(self, url, headers=None):
        assert url.endswith("/RenewToken")
        assert headers["dhanClientId"] == "1000000123"
        assert headers["access-token"] == "old_jwt_token"
        resp = MagicMock()
        resp.status_code = 200
        resp.raise_for_status = lambda: None
        resp.json.return_value = {"accessToken": "renewed_jwt_token", "expiryTime": "2026-12-30T19:00:00"}
        return resp

    with patch("httpx.Client.get", new=fake_get):
        res = renew_dhan_access_token("1000000123", "old_jwt_token")
        assert res["access_token"] == "renewed_jwt_token"
        assert res["expiry_time"] == "2026-12-30T19:00:00"


def test_generate_token_with_totp_and_auto_retry_on_401():
    persisted: list[str] = []
    provider = DhanMarketDataProvider(
        client_id="1000000123",
        access_token="expired_token",
        pin="123456",
        totp_secret="GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ",
        on_token_refreshed=lambda tok: persisted.append(tok),
    )

    def fake_post(self, url, params=None, headers=None):
        assert url.endswith("/app/generateAccessToken")
        assert params["dhanClientId"] == "1000000123"
        assert params["pin"] == "123456"
        assert len(params["totp"]) == 6 and params["totp"].isdigit()
        resp = MagicMock()
        resp.status_code = 200
        resp.raise_for_status = lambda: None
        resp.json.return_value = {"accessToken": "fresh_totp_jwt", "expiryTime": "2026-12-30T19:00:00"}
        return resp

    call_count = {"n": 0}

    def fake_request(self, method, url, headers=None, json=None):
        call_count["n"] += 1
        resp = MagicMock()
        if call_count["n"] == 1:
            assert headers["access-token"] == "expired_token"
            resp.status_code = 401
            resp.text = "Invalid token"
            return resp
        assert headers["access-token"] == "fresh_totp_jwt"
        resp.status_code = 200
        resp.raise_for_status = lambda: None
        resp.json.return_value = {"dhanClientId": "1000000123", "tokenValidity": "24h", "activeSegment": "NSE_FNO"}
        return resp

    with patch("httpx.Client.post", new=fake_post), patch("httpx.Client.request", new=fake_request):
        direct = generate_dhan_access_token_with_totp("1000000123", "123456", "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ")
        assert direct["access_token"] == "fresh_totp_jwt"

        verify = provider.verify_connection()
        assert verify["verified"] is True
        assert persisted == ["fresh_totp_jwt"]

        health = provider.health_check()
        assert health["auto_login_configured"] is True
        assert health["last_token_refresh_mode"] == "TOTP_AUTO_LOGIN"
        # Ensure secrets are never exposed in health diagnostics
        assert "123456" not in str(health)
        assert "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ" not in str(health)
        assert "fresh_totp_jwt" not in str(health)

