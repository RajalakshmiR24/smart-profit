def _register(client, email="trader@smartprofit.io", password="StrongPassword@123"):
    return client.post(
        "/api/v1/auth/register",
        json={"email": email, "full_name": "Test Trader", "password": password},
    )


def test_register_login_me_refresh_flow(client):
    reg = _register(client)
    assert reg.status_code == 201
    body = reg.json()
    assert body["user"]["email"] == "trader@smartprofit.io"
    access = body["tokens"]["access_token"]
    refresh = body["tokens"]["refresh_token"]

    # Duplicate email rejected
    dup = _register(client)
    assert dup.status_code == 409

    # /me protected
    assert client.get("/api/v1/auth/me").status_code == 401
    me = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {access}"})
    assert me.status_code == 200
    assert me.json()["full_name"] == "Test Trader"

    # Bad login rejected
    bad = client.post(
        "/api/v1/auth/login",
        json={"email": "trader@smartprofit.io", "password": "wrong"},
    )
    assert bad.status_code == 401

    # Valid login
    login = client.post(
        "/api/v1/auth/login",
        json={"email": "trader@smartprofit.io", "password": "StrongPassword@123"},
    )
    assert login.status_code == 200

    # Refresh token
    ref = client.post("/api/v1/auth/refresh", json={"refresh_token": refresh})
    assert ref.status_code == 200
    assert "access_token" in ref.json()


def test_watchlists_and_settings_crud(client):
    reg = _register(client, email="workspace@smartprofit.io")
    headers = {"Authorization": f"Bearer {reg.json()['tokens']['access_token']}"}

    # Settings
    s_get = client.get("/api/v1/settings", headers=headers)
    assert s_get.status_code == 200
    assert s_get.json()["default_instrument"] == "NIFTY"

    s_put = client.put(
        "/api/v1/settings",
        headers=headers,
        json={"default_instrument": "BANKNIFTY", "auto_refresh_seconds": 15, "oi_alert_threshold_pct": 20.0},
    )
    assert s_put.status_code == 200
    assert s_put.json()["default_instrument"] == "BANKNIFTY"
    assert s_put.json()["auto_refresh_seconds"] == 15

    # Watchlists (default watchlist seeded on register)
    wl_list = client.get("/api/v1/watchlists", headers=headers)
    assert wl_list.status_code == 200
    assert len(wl_list.json()) == 1

    wl_create = client.post(
        "/api/v1/watchlists",
        headers=headers,
        json={"name": "Banking Picks", "description": "High beta banks", "symbols": ["HDFCBANK", "icicibank", "SBIN"]},
    )
    assert wl_create.status_code == 201
    wl_id = wl_create.json()["id"]
    assert wl_create.json()["symbols"] == ["HDFCBANK", "ICICIBANK", "SBIN"]

    wl_upd = client.put(
        f"/api/v1/watchlists/{wl_id}",
        headers=headers,
        json={"symbols": ["HDFCBANK", "AXISBANK"]},
    )
    assert wl_upd.status_code == 200
    assert wl_upd.json()["symbols"] == ["HDFCBANK", "AXISBANK"]

    wl_del = client.delete(f"/api/v1/watchlists/{wl_id}", headers=headers)
    assert wl_del.status_code == 204
