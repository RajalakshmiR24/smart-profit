def test_paper_trading_full_lifecycle(client):
    # Reset wallet cleanly
    r_reset = client.post("/api/v1/paper-trading/reset", json={"initial_capital": 500000})
    assert r_reset.status_code == 200
    assert r_reset.json()["available_balance"] == 500000

    # Check initial summary
    r_sum = client.get("/api/v1/paper-trading/summary")
    assert r_sum.status_code == 200
    assert r_sum.json()["account"]["available_balance"] == 500000
    assert r_sum.json()["positions"] == []

    # Place a Market BUY Option order
    r_buy = client.post(
        "/api/v1/paper-trading/orders",
        json={
            "symbol": "NIFTY",
            "instrument_type": "OPT",
            "option_type": "CE",
            "side": "BUY",
            "order_type": "MARKET",
            "lots": 1,
        },
    )
    assert r_buy.status_code == 201
    assert r_buy.json()["status"] == "FILLED"
    assert r_buy.json()["available_balance"] < 500000

    # Verify open position shows up
    r_sum2 = client.get("/api/v1/paper-trading/summary")
    assert len(r_sum2.json()["positions"]) == 1
    pos_id = r_sum2.json()["positions"][0]["id"]

    # Place a pending LIMIT BUY order and cancel it
    r_lim = client.post(
        "/api/v1/paper-trading/orders",
        json={
            "symbol": "BANKNIFTY",
            "instrument_type": "OPT",
            "option_type": "PE",
            "side": "BUY",
            "order_type": "LIMIT",
            "lots": 1,
            "limit_price": 1.0,
        },
    )
    assert r_lim.status_code == 201
    assert r_lim.json()["status"] == "OPEN"
    lim_id = r_lim.json()["order_id"]

    r_cancel = client.post(f"/api/v1/paper-trading/orders/{lim_id}/cancel")
    assert r_cancel.status_code == 200
    assert r_cancel.json()["status"] == "CANCELLED"

    # Close open position
    r_close = client.post(f"/api/v1/paper-trading/positions/{pos_id}/close")
    assert r_close.status_code == 200
    assert "exit_price" in r_close.json()

    r_sum3 = client.get("/api/v1/paper-trading/summary")
    assert len(r_sum3.json()["positions"]) == 0
    assert len(r_sum3.json()["closed_positions"]) == 1

