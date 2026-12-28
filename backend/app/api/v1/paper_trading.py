from __future__ import annotations

from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import bearer_scheme, get_market_service
from app.core.database import get_db
from app.core.security import decode_token
from app.models.paper_trading import PaperAccount, PaperOrder, PaperPosition
from app.services.market_service import MarketAnalyticsService

router = APIRouter(prefix="/paper-trading", tags=["Paper Trading"])


class PlaceOrderRequest(BaseModel):
    symbol: str = Field(min_length=2, max_length=32)
    instrument_type: Literal["OPT", "FUT", "EQ"] = "OPT"
    expiry: str | None = None
    strike_price: float | None = None
    option_type: Literal["CE", "PE"] | None = None
    side: Literal["BUY", "SELL"]
    order_type: Literal["MARKET", "LIMIT"] = "MARKET"
    lots: int = Field(ge=1, le=200, default=1)
    limit_price: float | None = Field(default=None, gt=0)
    stop_loss: float | None = Field(default=None, gt=0)
    target: float | None = Field(default=None, gt=0)


class ResetWalletRequest(BaseModel):
    initial_capital: float = Field(default=1_000_000.0, ge=10_000.0, le=100_000_000.0)


def _get_account_key(credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme)) -> str:
    if credentials:
        payload = decode_token(credentials.credentials, expected_type="access")
        if payload and payload.get("sub"):
            return f"user:{payload['sub']}"
    return "local:default"


def _get_or_create_account(db: Session, account_key: str) -> PaperAccount:
    acc = db.scalar(select(PaperAccount).where(PaperAccount.account_key == account_key))
    if not acc:
        acc = PaperAccount(
            account_key=account_key,
            initial_capital=1_000_000.0,
            available_balance=1_000_000.0,
            realized_pnl=0.0,
        )
        db.add(acc)
        db.commit()
        db.refresh(acc)
    return acc


def _lot_size_for(service: MarketAnalyticsService, symbol: str, inst_type: str) -> int:
    if inst_type == "EQ":
        return 1
    sym = symbol.upper()
    for item in service.provider.list_instruments():
        if item["symbol"].upper() == sym:
            return int(item["lot_size"])
    return {"NIFTY": 75, "BANKNIFTY": 30, "FINNIFTY": 65, "MIDCPNIFTY": 120}.get(sym, 1)


def _resolve_ltp(
    service: MarketAnalyticsService,
    symbol: str,
    inst_type: str,
    expiry: str | None = None,
    strike_price: float | None = None,
    option_type: str | None = None,
) -> tuple[float, str | None, float | None]:
    """Fetch current price from the active MarketDataProvider (sample or live external)."""
    sym = symbol.upper()
    if inst_type == "OPT":
        chain = service.provider.get_option_chain(sym, expiry)
        target_strike = strike_price if strike_price is not None else chain["atm_strike"]
        row = next(
            (s for s in chain["strikes"] if float(s["strike_price"]) == float(target_strike)),
            None,
        )
        if not row:
            # Pick nearest strike
            row = min(chain["strikes"], key=lambda s: abs(float(s["strike_price"]) - float(target_strike)))
        side_key = "pe_ltp" if (option_type or "CE").upper() == "PE" else "ce_ltp"
        return float(row[side_key]), str(chain["expiry"]), float(row["strike_price"])

    fut_rows = service.provider.get_futures_oi(segment="all", expiry_type="current")
    match = next((r for r in fut_rows if r["symbol"].upper() == sym), None)
    if match:
        price = float(match["ltp"] if inst_type == "FUT" else match["spot_price"])
        return price, str(match["expiry"]) if inst_type == "FUT" else None, None

    dash = service.provider.get_dashboard_data()["indices"]
    idx = next((i for i in dash if i["symbol"].upper() == sym), dash[0])
    return float(idx["spot_price"]), None, None


def _required_margin(inst_type: str, side: str, price: float, qty: int) -> float:
    if inst_type == "OPT" and side == "BUY":
        return round(price * qty, 2)
    if inst_type == "OPT" and side == "SELL":
        # Option writing margin approximation (premium + 35% notional buffer)
        return round(max(price * qty * 2.5, 45_000.0 * (qty / 50.0)), 2)
    if inst_type == "FUT":
        return round(price * qty * 0.14, 2)
    return round(price * qty, 2)


def _contract_label(symbol: str, inst_type: str, expiry: str | None, strike: float | None, opt_type: str | None) -> str:
    if inst_type == "OPT" and strike is not None and opt_type:
        return f"{symbol} {int(strike) if strike == int(strike) else strike} {opt_type} ({expiry or ''})".strip()
    if inst_type == "FUT":
        return f"{symbol} FUT ({expiry or 'CUR'})"
    return f"{symbol} EQ"


def _close_position_internal(
    db: Session,
    acc: PaperAccount,
    pos: PaperPosition,
    exit_price: float,
    data_source: str,
    note: str = "Closed at market",
) -> PaperOrder:
    sign = 1.0 if pos.side == "BUY" else -1.0
    pnl = round((exit_price - pos.avg_entry_price) * sign * pos.quantity, 2)
    pos.status = "CLOSED"
    pos.exit_price = exit_price
    pos.realized_pnl = pnl
    pos.closed_at = datetime.now(timezone.utc)

    acc.available_balance = round(acc.available_balance + pos.margin_blocked + pnl, 2)
    acc.realized_pnl = round(acc.realized_pnl + pnl, 2)

    exit_order = PaperOrder(
        account_id=acc.id,
        symbol=pos.symbol,
        instrument_type=pos.instrument_type,
        expiry=pos.expiry,
        strike_price=pos.strike_price,
        option_type=pos.option_type,
        side="SELL" if pos.side == "BUY" else "BUY",
        order_type="MARKET",
        lots=pos.lots,
        lot_size=pos.lot_size,
        quantity=pos.quantity,
        price=exit_price,
        status="FILLED",
        realized_pnl=pnl,
        data_source=data_source,
        note=note,
    )
    db.add(exit_order)
    return exit_order


def _sync_open_orders_and_stops(
    db: Session,
    acc: PaperAccount,
    service: MarketAnalyticsService,
    data_source: str,
) -> bool:
    """Check pending LIMIT orders and open position SL/Target triggers against active LTP."""
    changed = False

    # Pending LIMIT orders
    pending = db.scalars(
        select(PaperOrder).where(PaperOrder.account_id == acc.id, PaperOrder.status == "OPEN")
    ).all()
    for ord_obj in pending:
        ltp, resolved_exp, resolved_strike = _resolve_ltp(
            service, ord_obj.symbol, ord_obj.instrument_type, ord_obj.expiry, ord_obj.strike_price, ord_obj.option_type
        )
        triggered = (ord_obj.side == "BUY" and ltp <= ord_obj.price) or (
            ord_obj.side == "SELL" and ltp >= ord_obj.price
        )
        if triggered:
            margin = _required_margin(ord_obj.instrument_type, ord_obj.side, ord_obj.price, ord_obj.quantity)
            if acc.available_balance >= margin:
                acc.available_balance = round(acc.available_balance - margin, 2)
                ord_obj.status = "FILLED"
                ord_obj.note = f"Limit filled at {ltp:.2f}"
                pos = PaperPosition(
                    account_id=acc.id,
                    symbol=ord_obj.symbol,
                    instrument_type=ord_obj.instrument_type,
                    expiry=resolved_exp,
                    strike_price=resolved_strike,
                    option_type=ord_obj.option_type,
                    side=ord_obj.side,
                    lots=ord_obj.lots,
                    lot_size=ord_obj.lot_size,
                    quantity=ord_obj.quantity,
                    avg_entry_price=ord_obj.price,
                    margin_blocked=margin,
                    stop_loss=ord_obj.stop_loss,
                    target=ord_obj.target,
                    status="OPEN",
                )
                db.add(pos)
                changed = True

    # Auto SL / Target triggers on OPEN positions
    open_pos = db.scalars(
        select(PaperPosition).where(PaperPosition.account_id == acc.id, PaperPosition.status == "OPEN")
    ).all()
    for pos in open_pos:
        if pos.stop_loss is None and pos.target is None:
            continue
        ltp, _, _ = _resolve_ltp(
            service, pos.symbol, pos.instrument_type, pos.expiry, pos.strike_price, pos.option_type
        )
        hit_sl = pos.stop_loss is not None and (
            (pos.side == "BUY" and ltp <= pos.stop_loss) or (pos.side == "SELL" and ltp >= pos.stop_loss)
        )
        hit_tp = pos.target is not None and (
            (pos.side == "BUY" and ltp >= pos.target) or (pos.side == "SELL" and ltp <= pos.target)
        )
        if hit_sl:
            _close_position_internal(db, acc, pos, ltp, data_source, note=f"Stop-loss triggered @ {ltp:.2f}")
            changed = True
        elif hit_tp:
            _close_position_internal(db, acc, pos, ltp, data_source, note=f"Target hit @ {ltp:.2f}")
            changed = True

    if changed:
        db.commit()
    return changed


@router.get("/summary")
def get_paper_summary(
    db: Session = Depends(get_db),
    account_key: str = Depends(_get_account_key),
    service: MarketAnalyticsService = Depends(get_market_service),
):
    meta = service.provider.build_meta()
    acc = _get_or_create_account(db, account_key)
    _sync_open_orders_and_stops(db, acc, service, meta["data_source"])

    open_positions = db.scalars(
        select(PaperPosition)
        .where(PaperPosition.account_id == acc.id, PaperPosition.status == "OPEN")
        .order_by(PaperPosition.opened_at.desc())
    ).all()

    closed_positions = db.scalars(
        select(PaperPosition)
        .where(PaperPosition.account_id == acc.id, PaperPosition.status == "CLOSED")
        .order_by(PaperPosition.closed_at.desc())
        .limit(100)
    ).all()

    orders = db.scalars(
        select(PaperOrder)
        .where(PaperOrder.account_id == acc.id)
        .order_by(PaperOrder.created_at.desc())
        .limit(100)
    ).all()

    pos_out = []
    unrealized_total = 0.0
    used_margin = 0.0
    for p in open_positions:
        ltp, _, _ = _resolve_ltp(service, p.symbol, p.instrument_type, p.expiry, p.strike_price, p.option_type)
        sign = 1.0 if p.side == "BUY" else -1.0
        mtm = round((ltp - p.avg_entry_price) * sign * p.quantity, 2)
        unrealized_total += mtm
        used_margin += p.margin_blocked
        pos_out.append({
            "id": p.id,
            "symbol": p.symbol,
            "contract": _contract_label(p.symbol, p.instrument_type, p.expiry, p.strike_price, p.option_type),
            "instrument_type": p.instrument_type,
            "expiry": p.expiry,
            "strike_price": p.strike_price,
            "option_type": p.option_type,
            "side": p.side,
            "lots": p.lots,
            "lot_size": p.lot_size,
            "quantity": p.quantity,
            "avg_entry_price": p.avg_entry_price,
            "ltp": ltp,
            "unrealized_pnl": mtm,
            "margin_blocked": p.margin_blocked,
            "stop_loss": p.stop_loss,
            "target": p.target,
            "opened_at": p.opened_at.isoformat(),
        })

    wins = sum(1 for c in closed_positions if c.realized_pnl > 0)
    total_closed = len(closed_positions)
    win_rate = round((wins / total_closed) * 100.0, 1) if total_closed > 0 else 0.0

    return {
        "account": {
            "initial_capital": round(acc.initial_capital, 2),
            "available_balance": round(acc.available_balance, 2),
            "used_margin": round(used_margin, 2),
            "realized_pnl": round(acc.realized_pnl, 2),
            "unrealized_pnl": round(unrealized_total, 2),
            "total_pnl": round(acc.realized_pnl + unrealized_total, 2),
            "net_equity": round(acc.available_balance + used_margin + unrealized_total, 2),
            "win_rate": win_rate,
            "total_closed_trades": total_closed,
        },
        "positions": pos_out,
        "closed_positions": [
            {
                "id": c.id,
                "contract": _contract_label(c.symbol, c.instrument_type, c.expiry, c.strike_price, c.option_type),
                "symbol": c.symbol,
                "side": c.side,
                "lots": c.lots,
                "quantity": c.quantity,
                "avg_entry_price": c.avg_entry_price,
                "exit_price": c.exit_price,
                "realized_pnl": c.realized_pnl,
                "closed_at": c.closed_at.isoformat() if c.closed_at else None,
            }
            for c in closed_positions
        ],
        "orders": [
            {
                "id": o.id,
                "contract": _contract_label(o.symbol, o.instrument_type, o.expiry, o.strike_price, o.option_type),
                "symbol": o.symbol,
                "instrument_type": o.instrument_type,
                "side": o.side,
                "order_type": o.order_type,
                "lots": o.lots,
                "quantity": o.quantity,
                "price": o.price,
                "stop_loss": o.stop_loss,
                "target": o.target,
                "status": o.status,
                "realized_pnl": o.realized_pnl,
                "data_source": o.data_source,
                "note": o.note,
                "created_at": o.created_at.isoformat(),
            }
            for o in orders
        ],
        "meta": meta,
    }


@router.post("/orders", status_code=status.HTTP_201_CREATED)
def place_paper_order(
    req: PlaceOrderRequest,
    db: Session = Depends(get_db),
    account_key: str = Depends(_get_account_key),
    service: MarketAnalyticsService = Depends(get_market_service),
):
    sym = req.symbol.upper()
    meta = service.provider.build_meta()
    acc = _get_or_create_account(db, account_key)

    ltp, resolved_exp, resolved_strike = _resolve_ltp(
        service,
        sym,
        req.instrument_type,
        req.expiry,
        req.strike_price,
        req.option_type,
    )
    lot_size = _lot_size_for(service, sym, req.instrument_type)
    qty = req.lots * lot_size
    exec_price = float(req.limit_price) if req.order_type == "LIMIT" and req.limit_price else ltp

    if req.order_type == "LIMIT" and req.limit_price is None:
        raise HTTPException(status_code=400, detail="limit_price is required for LIMIT orders.")

    margin = _required_margin(req.instrument_type, req.side, exec_price, qty)
    if acc.available_balance < margin:
        raise HTTPException(
            status_code=400,
            detail=f"Insufficient paper margin. Required ₹{margin:,.2f}, available ₹{acc.available_balance:,.2f}.",
        )

    is_limit_pending = req.order_type == "LIMIT" and (
        (req.side == "BUY" and exec_price < ltp) or (req.side == "SELL" and exec_price > ltp)
    )

    order = PaperOrder(
        account_id=acc.id,
        symbol=sym,
        instrument_type=req.instrument_type,
        expiry=resolved_exp,
        strike_price=resolved_strike,
        option_type=req.option_type if req.instrument_type == "OPT" else None,
        side=req.side,
        order_type=req.order_type,
        lots=req.lots,
        lot_size=lot_size,
        quantity=qty,
        price=round(exec_price, 2),
        stop_loss=req.stop_loss,
        target=req.target,
        status="OPEN" if is_limit_pending else "FILLED",
        data_source=meta["data_source"],
        note="Pending limit order" if is_limit_pending else f"Filled @ {exec_price:.2f} ({meta['data_source']})",
    )
    db.add(order)

    if not is_limit_pending:
        acc.available_balance = round(acc.available_balance - margin, 2)
        pos = PaperPosition(
            account_id=acc.id,
            symbol=sym,
            instrument_type=req.instrument_type,
            expiry=resolved_exp,
            strike_price=resolved_strike,
            option_type=req.option_type if req.instrument_type == "OPT" else None,
            side=req.side,
            lots=req.lots,
            lot_size=lot_size,
            quantity=qty,
            avg_entry_price=round(exec_price, 2),
            margin_blocked=margin,
            stop_loss=req.stop_loss,
            target=req.target,
            status="OPEN",
        )
        db.add(pos)

    db.commit()
    db.refresh(order)
    return {
        "order_id": order.id,
        "status": order.status,
        "price": order.price,
        "quantity": order.quantity,
        "margin_required": margin,
        "available_balance": round(acc.available_balance, 2),
        "meta": meta,
    }


@router.post("/positions/{position_id}/close")
def close_paper_position(
    position_id: int,
    db: Session = Depends(get_db),
    account_key: str = Depends(_get_account_key),
    service: MarketAnalyticsService = Depends(get_market_service),
):
    acc = _get_or_create_account(db, account_key)
    pos = db.scalar(
        select(PaperPosition).where(
            PaperPosition.id == position_id,
            PaperPosition.account_id == acc.id,
            PaperPosition.status == "OPEN",
        )
    )
    if not pos:
        raise HTTPException(status_code=404, detail="Open position not found.")

    meta = service.provider.build_meta()
    ltp, _, _ = _resolve_ltp(service, pos.symbol, pos.instrument_type, pos.expiry, pos.strike_price, pos.option_type)
    _close_position_internal(db, acc, pos, ltp, meta["data_source"], note=f"Manual square-off @ {ltp:.2f}")
    db.commit()
    return {
        "position_id": pos.id,
        "exit_price": ltp,
        "realized_pnl": pos.realized_pnl,
        "available_balance": acc.available_balance,
        "meta": meta,
    }


@router.post("/positions/close-all")
def close_all_paper_positions(
    db: Session = Depends(get_db),
    account_key: str = Depends(_get_account_key),
    service: MarketAnalyticsService = Depends(get_market_service),
):
    acc = _get_or_create_account(db, account_key)
    meta = service.provider.build_meta()
    open_positions = db.scalars(
        select(PaperPosition).where(PaperPosition.account_id == acc.id, PaperPosition.status == "OPEN")
    ).all()
    closed_count = 0
    for pos in open_positions:
        ltp, _, _ = _resolve_ltp(service, pos.symbol, pos.instrument_type, pos.expiry, pos.strike_price, pos.option_type)
        _close_position_internal(db, acc, pos, ltp, meta["data_source"], note=f"Close-all @ {ltp:.2f}")
        closed_count += 1
    db.commit()
    return {"closed_count": closed_count, "available_balance": acc.available_balance, "meta": meta}


@router.post("/orders/{order_id}/cancel")
def cancel_paper_order(
    order_id: int,
    db: Session = Depends(get_db),
    account_key: str = Depends(_get_account_key),
):
    acc = _get_or_create_account(db, account_key)
    ord_obj = db.scalar(
        select(PaperOrder).where(
            PaperOrder.id == order_id,
            PaperOrder.account_id == acc.id,
            PaperOrder.status == "OPEN",
        )
    )
    if not ord_obj:
        raise HTTPException(status_code=404, detail="Pending limit order not found.")
    ord_obj.status = "CANCELLED"
    ord_obj.note = "Cancelled by trader"
    db.commit()
    return {"order_id": ord_obj.id, "status": ord_obj.status}


@router.post("/reset")
def reset_paper_wallet(
    req: ResetWalletRequest,
    db: Session = Depends(get_db),
    account_key: str = Depends(_get_account_key),
):
    acc = _get_or_create_account(db, account_key)
    for p in list(acc.positions):
        db.delete(p)
    for o in list(acc.orders):
        db.delete(o)
    acc.initial_capital = req.initial_capital
    acc.available_balance = req.initial_capital
    acc.realized_pnl = 0.0
    db.commit()
    return {
        "initial_capital": acc.initial_capital,
        "available_balance": acc.available_balance,
        "realized_pnl": 0.0,
    }
