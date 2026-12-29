"""Download and normalize the complete active F&O underlying universe from DhanHQ.

Source: https://images.dhan.co/api-data/api-scrip-master-detailed.csv (official public CSV)
Output: backend/app/data/dhan_fno_universe.json
"""

from __future__ import annotations

import csv
import io
import json
import re
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

DHAN_SCRIP_MASTER_URL = "https://images.dhan.co/api-data/api-scrip-master-detailed.csv"
OUTPUT_PATH = Path(__file__).resolve().parent.parent / "app" / "data" / "dhan_fno_universe.json"

INDEX_PRIORITY = [
    "BANKNIFTY",
    "NIFTY",
    "FINNIFTY",
    "MIDCPNIFTY",
    "NIFTYNXT50",
    "BANKEX",
    "FOCIT",
    "SENSEX",
    "SENSEX50",
]

DEFAULT_INDEX_STRIKE_STEP: dict[str, float] = {
    "NIFTY": 50.0,
    "BANKNIFTY": 100.0,
    "FINNIFTY": 50.0,
    "MIDCPNIFTY": 25.0,
    "NIFTYNXT50": 100.0,
    "SENSEX": 100.0,
    "SENSEX50": 50.0,
    "BANKEX": 100.0,
    "FOCIT": 100.0,
}

_TEST_SYMBOL_RE = re.compile(r"(NSETEST|BSETEST|^TEST\d*$|^\d+TEST)", re.IGNORECASE)


def _is_test_symbol(sym: str) -> bool:
    return bool(_TEST_SYMBOL_RE.search(sym))


VERIFIED_IDX_SECURITY_IDS: dict[str, int] = {
    "NIFTY": 13,
    "BANKNIFTY": 25,
    "FINNIFTY": 27,
    "MIDCPNIFTY": 442,
}


def build_fno_universe(csv_text: str) -> dict[str, Any]:
    rows = list(csv.DictReader(io.StringIO(csv_text)))

    # First pass: collect real Dhan IDX_I security IDs and clean Equity display names
    idx_sec_ids: dict[str, int] = dict(VERIFIED_IDX_SECURITY_IDS)
    idx_names: dict[str, str] = {}
    eq_names: dict[tuple[str, int], str] = {}

    for row in rows:
        inst = (row.get("INSTRUMENT") or "").strip().upper()
        ex = (row.get("EXCH_ID") or "").strip().upper()
        seg = (row.get("SEGMENT") or "").strip().upper()
        sid = (row.get("SECURITY_ID") or "").strip()
        sym = (row.get("UNDERLYING_SYMBOL") or "").strip().upper()
        sname = (row.get("SYMBOL_NAME") or row.get("DISPLAY_NAME") or sym).strip()

        if (inst == "INDEX" or seg == "I") and sid.isdigit() and sym:
            idx_sec_ids.setdefault(sym, int(sid))
            if sname:
                idx_names.setdefault(sym, sname)
        elif inst == "EQUITY" and ex in ("NSE", "BSE") and sid.isdigit() and sname:
            eq_names[(ex, int(sid))] = sname

    # Second pass: collect every active FUTIDX and FUTSTK underlying
    indices: dict[str, dict[str, Any]] = {}
    stocks: dict[str, dict[str, Any]] = {}

    for row in rows:
        inst = (row.get("INSTRUMENT") or "").strip().upper()
        ex = (row.get("EXCH_ID") or "").strip().upper()
        if inst not in ("FUTIDX", "FUTSTK") or ex not in ("NSE", "BSE"):
            continue

        sym = (row.get("UNDERLYING_SYMBOL") or "").strip().upper()
        uid = (row.get("UNDERLYING_SECURITY_ID") or "").strip()
        if not sym or not uid.isdigit() or _is_test_symbol(sym):
            continue

        # Also skip synthetic dummy rows like 011NSETEST or numeric-only symbols
        if sym.isdigit():
            continue

        try:
            lot_size = max(1, int(float(row.get("LOT_SIZE") or 1)))
        except ValueError:
            lot_size = 1

        raw_uid = int(uid)
        if inst == "FUTIDX":
            resolved_sid = idx_sec_ids.get(sym, raw_uid)
            clean_name = idx_names.get(sym, sym)
        else:
            resolved_sid = raw_uid
            clean_name = eq_names.get((ex, raw_uid), sym)

        entry: dict[str, Any] = {
            "symbol": sym,
            "name": clean_name,
            "exchange": ex,
            "seg": "IDX_I" if inst == "FUTIDX" else f"{ex}_EQ",
            "fno_seg": f"{ex}_FNO",
            "security_id": resolved_sid,
            "lot_size": lot_size,
            "instrument_type": "INDEX" if inst == "FUTIDX" else "EQUITY",
            "sector": "Index" if inst == "FUTIDX" else "F&O Stock",
            "strike_step": DEFAULT_INDEX_STRIKE_STEP.get(sym, 10.0 if inst == "FUTSTK" else 50.0),
        }

        target = indices if inst == "FUTIDX" else stocks
        existing = target.get(sym)
        # Prefer NSE entry when a symbol exists on both NSE and BSE
        if existing is None or (existing["exchange"] == "BSE" and ex == "NSE"):
            target[sym] = entry

    def _index_sort_key(item: dict[str, Any]) -> tuple[int, str]:
        sym = item["symbol"]
        return (INDEX_PRIORITY.index(sym) if sym in INDEX_PRIORITY else 999, sym)

    index_list = sorted(indices.values(), key=_index_sort_key)
    stock_list = sorted(stocks.values(), key=lambda x: x["symbol"])

    return {
        "source": DHAN_SCRIP_MASTER_URL,
        "updated_at": datetime.now(timezone.utc).isoformat(),
        "index_count": len(index_list),
        "stock_count": len(stock_list),
        "indices": index_list,
        "stocks": stock_list,
    }


def main() -> None:
    req = urllib.request.Request(DHAN_SCRIP_MASTER_URL, headers={"User-Agent": "SmartProfit/1.0"})
    with urllib.request.urlopen(req, timeout=45) as resp:
        csv_text = resp.read().decode("utf-8", errors="replace")

    payload = build_fno_universe(csv_text)
    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT_PATH.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    print(
        f"Saved {payload['index_count']} indices + {payload['stock_count']} F&O stocks "
        f"to {OUTPUT_PATH}"
    )


if __name__ == "__main__":
    main()
