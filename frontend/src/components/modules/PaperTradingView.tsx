"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  RotateCcw,
  Settings,
  XCircle,
} from "lucide-react";
import { apiFetch, buildQuery } from "@/lib/api";
import { useMarket } from "@/context/MarketContext";
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";
import { ErrorState } from "@/components/common/ErrorState";
import { Select } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { DataMeta, OptionChainResponse } from "@/types/market";

interface PaperAccount {
  initial_capital: number;
  available_balance: number;
  used_margin: number;
  realized_pnl: number;
  unrealized_pnl: number;
  total_pnl: number;
  net_equity: number;
  win_rate: number;
  total_closed_trades: number;
}

interface PaperPositionItem {
  id: number;
  symbol: string;
  contract: string;
  instrument_type: string;
  expiry: string | null;
  strike_price: number | null;
  option_type: string | null;
  side: "BUY" | "SELL";
  lots: number;
  lot_size: number;
  quantity: number;
  avg_entry_price: number;
  ltp: number;
  unrealized_pnl: number;
  margin_blocked: number;
  stop_loss: number | null;
  target: number | null;
  opened_at: string;
}

interface PaperClosedItem {
  id: number;
  contract: string;
  symbol: string;
  side: string;
  lots: number;
  quantity: number;
  avg_entry_price: number;
  exit_price: number;
  realized_pnl: number;
  closed_at: string | null;
}

interface PaperOrderItem {
  id: number;
  contract: string;
  symbol: string;
  instrument_type: string;
  side: "BUY" | "SELL";
  order_type: "MARKET" | "LIMIT";
  lots: number;
  quantity: number;
  price: number;
  stop_loss: number | null;
  target: number | null;
  status: "FILLED" | "OPEN" | "CANCELLED";
  realized_pnl: number;
  data_source: string;
  note: string | null;
  created_at: string;
}

interface PaperSummaryResponse {
  account: PaperAccount;
  positions: PaperPositionItem[];
  closed_positions: PaperClosedItem[];
  orders: PaperOrderItem[];
  meta: DataMeta;
}

const SYMBOLS_OPT_FUT = ["NIFTY", "BANKNIFTY", "FINNIFTY", "MIDCPNIFTY"];
const SYMBOLS_EQ = ["RELIANCE", "HDFCBANK", "ICICIBANK", "TCS", "INFY", "SBIN", "LT", "AXISBANK"];
const LOT_SIZES: Record<string, number> = {
  NIFTY: 75,
  BANKNIFTY: 30,
  FINNIFTY: 65,
  MIDCPNIFTY: 120,
};

export function PaperTradingView() {
  const { setMeta } = useMarket();

  const [summary, setSummary] = useState<PaperSummaryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [syncTick, setSyncTick] = useState(0);

  // Order ticket state
  const [instType, setInstType] = useState<"OPT" | "FUT" | "EQ">("OPT");
  const [symbol, setSymbol] = useState("BANKNIFTY");
  const [optionType, setOptionType] = useState<"CE" | "PE">("CE");
  const [side, setSide] = useState<"BUY" | "SELL">("BUY");
  const [orderType, setOrderType] = useState<"MARKET" | "LIMIT">("MARKET");
  const [lots, setLots] = useState(1);
  const [selectedStrike, setSelectedStrike] = useState("");
  const [limitPrice, setLimitPrice] = useState("");
  const [stopLoss, setStopLoss] = useState("");
  const [target, setTarget] = useState("");

  const [chain, setChain] = useState<OptionChainResponse | null>(null);
  const [tab, setTab] = useState<"positions" | "orders" | "closed">("positions");
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState<{ kind: "ok" | "err"; msg: string } | null>(null);

  // Fetch paper portfolio + live MTM
  useEffect(() => {
    let active = true;
    apiFetch<PaperSummaryResponse>("/paper-trading/summary")
      .then((res) => {
        if (!active) return;
        setError(null);
        setSummary(res);
        setMeta(res.meta);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load paper trading desk.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [syncTick, setMeta]);

  // Auto-refresh open MTM every 5 seconds
  useEffect(() => {
    const id = window.setInterval(() => {
      setSyncTick((n) => n + 1);
    }, 5000);
    return () => window.clearInterval(id);
  }, []);

  // Load option chain for strike & live quote preview when trading options
  useEffect(() => {
    if (instType !== "OPT") return;
    let active = true;
    apiFetch<OptionChainResponse>(`/option-chain${buildQuery({ symbol, strike_range: 8 })}`)
      .then((res) => {
        if (!active) return;
        setChain(res);
        setSelectedStrike((prev) =>
          res.strikes.some((s) => String(s.strike_price) === prev) ? prev : String(res.atm_strike)
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [symbol, instType, syncTick]);

  const currentLotSize = instType === "EQ" ? 1 : (LOT_SIZES[symbol] ?? 1);
  const totalQty = lots * currentLotSize;

  const estPrice = useMemo(() => {
    if (orderType === "LIMIT" && Number(limitPrice) > 0) return Number(limitPrice);
    if (instType === "OPT" && chain) {
      const strikeRow = chain.strikes.find((s) => String(s.strike_price) === selectedStrike);
      if (strikeRow) return optionType === "CE" ? strikeRow.call.ltp : strikeRow.put.ltp;
    }
    return 0;
  }, [orderType, limitPrice, instType, chain, selectedStrike, optionType]);

  const estMargin = useMemo(() => {
    if (estPrice <= 0) return 0;
    if (instType === "OPT" && side === "BUY") return estPrice * totalQty;
    if (instType === "OPT" && side === "SELL") return Math.max(estPrice * totalQty * 2.5, 45_000 * (totalQty / 50));
    if (instType === "FUT") return estPrice * totalQty * 0.14;
    return estPrice * totalQty;
  }, [estPrice, instType, side, totalQty]);

  const showToast = (kind: "ok" | "err", msg: string) => {
    setToast({ kind, msg });
    window.setTimeout(() => setToast(null), 3500);
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload = {
        symbol,
        instrument_type: instType,
        expiry: instType === "OPT" ? chain?.expiry : undefined,
        strike_price: instType === "OPT" && selectedStrike ? Number(selectedStrike) : undefined,
        option_type: instType === "OPT" ? optionType : undefined,
        side,
        order_type: orderType,
        lots,
        limit_price: orderType === "LIMIT" && limitPrice ? Number(limitPrice) : undefined,
        stop_loss: stopLoss ? Number(stopLoss) : undefined,
        target: target ? Number(target) : undefined,
      };
      const res = await apiFetch<{ order_id: number; status: string; price: number }>("/paper-trading/orders", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      showToast("ok", `Order #${res.order_id} ${res.status} @ ₹${res.price.toFixed(2)}`);
      setLimitPrice("");
      setStopLoss("");
      setTarget("");
      setSyncTick((n) => n + 1);
    } catch (err) {
      showToast("err", err instanceof Error ? err.message : "Order rejected.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleClosePosition = async (posId: number) => {
    try {
      const res = await apiFetch<{ realized_pnl: number; exit_price: number }>(
        `/paper-trading/positions/${posId}/close`,
        { method: "POST" }
      );
      showToast("ok", `Closed @ ₹${res.exit_price.toFixed(2)} | P&L: ₹${res.realized_pnl.toFixed(2)}`);
      setSyncTick((n) => n + 1);
    } catch (err) {
      showToast("err", err instanceof Error ? err.message : "Failed to close position.");
    }
  };

  const handleCloseAll = async () => {
    try {
      const res = await apiFetch<{ closed_count: number }>("/paper-trading/positions/close-all", {
        method: "POST",
      });
      showToast("ok", `Closed ${res.closed_count} open position(s).`);
      setSyncTick((n) => n + 1);
    } catch (err) {
      showToast("err", err instanceof Error ? err.message : "Failed to close all.");
    }
  };

  const handleCancelOrder = async (orderId: number) => {
    try {
      await apiFetch(`/paper-trading/orders/${orderId}/cancel`, { method: "POST" });
      showToast("ok", `Order #${orderId} cancelled.`);
      setSyncTick((n) => n + 1);
    } catch (err) {
      showToast("err", err instanceof Error ? err.message : "Failed to cancel order.");
    }
  };

  const handleReset = async () => {
    try {
      await apiFetch("/paper-trading/reset", {
        method: "POST",
        body: JSON.stringify({ initial_capital: 1_000_000 }),
      });
      showToast("ok", "Paper wallet reset to ₹10,00,000.");
      setSyncTick((n) => n + 1);
    } catch (err) {
      showToast("err", err instanceof Error ? err.message : "Failed to reset wallet.");
    }
  };

  const acct = summary?.account;
  const isMock = summary?.meta.is_mock ?? true;

  return (
    <div className="space-y-3">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm">
          <h1 className="font-semibold text-white">Paper Trading Desk</h1>
          <span className="text-slate-600">|</span>
          <span className="text-xs text-slate-400">Virtual Execution &amp; MTM Portfolio</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSyncTick((n) => n + 1)}
            className="inline-flex h-8 items-center gap-1.5 rounded border border-[#243456] bg-[#0e1628] px-3 text-xs text-slate-200 hover:bg-[#16223d] cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Sync MTM
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex h-8 items-center gap-1.5 rounded border border-rose-500/40 bg-rose-500/10 px-3 text-xs font-medium text-rose-400 hover:bg-rose-500/20 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset ₹10L Wallet
          </button>
        </div>
      </div>

      {/* Honest Data Mode Banner */}
      <div
        className={cn(
          "flex flex-wrap items-center justify-between gap-2 rounded-lg border px-4 py-2.5 text-xs",
          isMock
            ? "border-amber-500/40 bg-amber-500/10 text-amber-300"
            : "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
        )}
      >
        <div className="flex items-center gap-2">
          {isMock ? <AlertTriangle className="h-4 w-4 shrink-0" /> : <CheckCircle2 className="h-4 w-4 shrink-0" />}
          <span>
            {isMock ? (
              <>
                <strong>Data Mode: Simulated Development Feed (SAMPLE_DATASET).</strong> Orders persist in your database so you can practice now — not live NSE prices.
              </>
            ) : (
              <>
                <strong>Data Mode: Live Authorized External Feed.</strong> Virtual orders execute against live broker quotes.
              </>
            )}
          </span>
        </div>
        <Link
          href="/settings"
          className="inline-flex items-center gap-1 rounded bg-[#0b1222]/60 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#0b1222]"
        >
          <Settings className="h-3 w-3" /> Configure Live API
        </Link>
      </div>

      {toast && (
        <div
          className={cn(
            "rounded-lg border px-4 py-2 text-xs font-medium",
            toast.kind === "ok"
              ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
              : "border-rose-500/40 bg-rose-500/15 text-rose-300"
          )}
        >
          {toast.msg}
        </div>
      )}

      {loading ? (
        <LoadingSkeleton rows={10} />
      ) : error || !acct || !summary ? (
        <ErrorState message={error || "Failed to load desk."} onRetry={() => setSyncTick((n) => n + 1)} />
      ) : (
        <div className="space-y-3">
          {/* KPI Strip */}
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6 tabular-nums">
            <div className="rounded-lg border border-[#1e2a45] bg-[#0e1628] p-3">
              <div className="text-[10.5px] text-slate-400">Available Balance</div>
              <div className="mt-1 text-base font-bold text-white">₹ {formatNumber(acct.available_balance, 0)}</div>
            </div>
            <div className="rounded-lg border border-[#1e2a45] bg-[#0e1628] p-3">
              <div className="text-[10.5px] text-slate-400">Used Margin</div>
              <div className="mt-1 text-base font-bold text-amber-400">₹ {formatNumber(acct.used_margin, 0)}</div>
            </div>
            <div className="rounded-lg border border-[#1e2a45] bg-[#0e1628] p-3">
              <div className="text-[10.5px] text-slate-400">Unrealized MTM</div>
              <div className={cn("mt-1 text-base font-bold", acct.unrealized_pnl >= 0 ? "text-[#22a03c]" : "text-[#e53924]")}>
                {acct.unrealized_pnl >= 0 ? "+" : ""}₹ {formatNumber(acct.unrealized_pnl, 2)}
              </div>
            </div>
            <div className="rounded-lg border border-[#1e2a45] bg-[#0e1628] p-3">
              <div className="text-[10.5px] text-slate-400">Realized P&amp;L</div>
              <div className={cn("mt-1 text-base font-bold", acct.realized_pnl >= 0 ? "text-[#22a03c]" : "text-[#e53924]")}>
                {acct.realized_pnl >= 0 ? "+" : ""}₹ {formatNumber(acct.realized_pnl, 2)}
              </div>
            </div>
            <div className="rounded-lg border border-[#1e2a45] bg-[#0e1628] p-3">
              <div className="text-[10.5px] text-slate-400">Net Equity</div>
              <div className="mt-1 text-base font-bold text-sky-400">₹ {formatNumber(acct.net_equity, 0)}</div>
            </div>
            <div className="rounded-lg border border-[#1e2a45] bg-[#0e1628] p-3">
              <div className="text-[10.5px] text-slate-400">Win Rate ({acct.total_closed_trades} trades)</div>
              <div className="mt-1 text-base font-bold text-white">{acct.win_rate.toFixed(1)}%</div>
            </div>
          </div>

          {/* Main 2-Column Workspace */}
          <div className="grid grid-cols-1 gap-3 xl:grid-cols-[360px_1fr]">
            {/* Left Order Ticket */}
            <form
              onSubmit={handlePlaceOrder}
              className="rounded-lg border border-[#1e2a45] bg-[#0e1628] p-4 shadow-sm space-y-3 self-start"
            >
              <div className="flex items-center justify-between border-b border-[#1e2a45] pb-2">
                <h2 className="text-sm font-semibold text-white">Place Paper Order</h2>
                <div className="flex rounded border border-[#243456] bg-[#0a1222] p-0.5 text-[10.5px] font-semibold">
                  {(["OPT", "FUT", "EQ"] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => {
                        setInstType(t);
                        setSymbol(t === "EQ" ? "RELIANCE" : "BANKNIFTY");
                      }}
                      className={cn(
                        "rounded px-2 py-0.5 cursor-pointer",
                        instType === t ? "bg-[#c92a1d] text-white" : "text-slate-400 hover:text-white"
                      )}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              {/* Buy / Sell Buttons */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSide("BUY")}
                  className={cn(
                    "h-9 rounded text-xs font-bold cursor-pointer transition-colors",
                    side === "BUY"
                      ? "bg-[#22a03c] text-white shadow"
                      : "border border-[#243456] bg-[#0a1222] text-slate-400 hover:text-white"
                  )}
                >
                  BUY
                </button>
                <button
                  type="button"
                  onClick={() => setSide("SELL")}
                  className={cn(
                    "h-9 rounded text-xs font-bold cursor-pointer transition-colors",
                    side === "SELL"
                      ? "bg-[#e53924] text-white shadow"
                      : "border border-[#243456] bg-[#0a1222] text-slate-400 hover:text-white"
                  )}
                >
                  SELL
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-[11px] text-slate-400">Symbol</label>
                  <Select className="w-full" value={symbol} onChange={(e) => { setSymbol(e.target.value); setSelectedStrike(""); }}>
                    {(instType === "EQ" ? SYMBOLS_EQ : SYMBOLS_OPT_FUT).map((s) => (
                      <option key={s} value={s} className="bg-[#0e1628]">{s}</option>
                    ))}
                  </Select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-slate-400">Order Type</label>
                  <Select className="w-full" value={orderType} onChange={(e) => setOrderType(e.target.value as "MARKET" | "LIMIT")}>
                    <option value="MARKET" className="bg-[#0e1628]">MARKET</option>
                    <option value="LIMIT" className="bg-[#0e1628]">LIMIT</option>
                  </Select>
                </div>
              </div>

              {instType === "OPT" && (
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block text-[11px] text-slate-400">Strike ({chain?.expiry ?? "-"})</label>
                    <Select className="w-full" value={selectedStrike} onChange={(e) => setSelectedStrike(e.target.value)}>
                      {(chain?.strikes ?? []).map((s) => (
                        <option key={s.strike_price} value={String(s.strike_price)} className="bg-[#0e1628]">
                          {s.strike_price} {s.is_atm ? "(ATM)" : ""}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-slate-400">Option Type</label>
                    <div className="grid grid-cols-2 gap-1.5 h-8">
                      <button
                        type="button"
                        onClick={() => setOptionType("CE")}
                        className={cn(
                          "rounded text-xs font-bold cursor-pointer",
                          optionType === "CE" ? "bg-emerald-600 text-white" : "border border-[#243456] bg-[#0a1222] text-slate-400"
                        )}
                      >
                        CE
                      </button>
                      <button
                        type="button"
                        onClick={() => setOptionType("PE")}
                        className={cn(
                          "rounded text-xs font-bold cursor-pointer",
                          optionType === "PE" ? "bg-rose-600 text-white" : "border border-[#243456] bg-[#0a1222] text-slate-400"
                        )}
                      >
                        PE
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-[11px] text-slate-400">
                    {instType === "EQ" ? "Qty" : `Lots (Lot: ${currentLotSize})`}
                  </label>
                  <Input
                    type="number"
                    min={1}
                    max={200}
                    value={lots}
                    onChange={(e) => setLots(Math.max(1, Number(e.target.value) || 1))}
                  />
                </div>
                {orderType === "LIMIT" ? (
                  <div>
                    <label className="mb-1 block text-[11px] text-slate-400">Limit Price (₹)</label>
                    <Input
                      type="number"
                      step="0.05"
                      placeholder="Enter price"
                      value={limitPrice}
                      onChange={(e) => setLimitPrice(e.target.value)}
                      required
                    />
                  </div>
                ) : (
                  <div>
                    <label className="mb-1 block text-[11px] text-slate-400">Total Qty</label>
                    <div className="flex h-8 items-center rounded border border-[#243456] bg-[#0a1222] px-2.5 text-xs font-bold text-white tabular-nums">
                      {totalQty}
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-[11px] text-slate-400">Stop Loss (optional)</label>
                  <Input type="number" step="0.05" placeholder="SL price" value={stopLoss} onChange={(e) => setStopLoss(e.target.value)} />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-slate-400">Target (optional)</label>
                  <Input type="number" step="0.05" placeholder="TP price" value={target} onChange={(e) => setTarget(e.target.value)} />
                </div>
              </div>

              {estPrice > 0 && (
                <div className="rounded border border-[#1e2a45] bg-[#0a1222] px-3 py-2 text-[11px] space-y-1 tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Estimated Price</span>
                    <span className="font-bold text-white">₹ {estPrice.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Estimated Margin</span>
                    <span className="font-bold text-amber-400">₹ {formatNumber(estMargin, 0)}</span>
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className={cn(
                  "h-10 w-full rounded font-bold text-xs text-white cursor-pointer disabled:opacity-50",
                  side === "BUY" ? "bg-[#22a03c] hover:bg-emerald-700" : "bg-[#e53924] hover:bg-rose-700"
                )}
              >
                {submitting ? "Placing Order..." : `Place Paper ${side} Order`}
              </button>
            </form>

            {/* Right Portfolio Tabs */}
            <div className="rounded-lg border border-[#1e2a45] bg-[#0e1628] shadow-sm overflow-hidden flex flex-col">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1e2a45] px-4 py-2.5">
                <div className="flex items-center gap-4 text-xs">
                  <button
                    type="button"
                    onClick={() => setTab("positions")}
                    className={cn(
                      "pb-1 font-semibold border-b-2 cursor-pointer",
                      tab === "positions" ? "border-[#c92a1d] text-white" : "border-transparent text-slate-400 hover:text-white"
                    )}
                  >
                    Open Positions ({summary.positions.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab("orders")}
                    className={cn(
                      "pb-1 font-semibold border-b-2 cursor-pointer",
                      tab === "orders" ? "border-[#c92a1d] text-white" : "border-transparent text-slate-400 hover:text-white"
                    )}
                  >
                    Order Book ({summary.orders.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab("closed")}
                    className={cn(
                      "pb-1 font-semibold border-b-2 cursor-pointer",
                      tab === "closed" ? "border-[#c92a1d] text-white" : "border-transparent text-slate-400 hover:text-white"
                    )}
                  >
                    Closed Trades ({summary.closed_positions.length})
                  </button>
                </div>

                {tab === "positions" && summary.positions.length > 0 && (
                  <button
                    type="button"
                    onClick={handleCloseAll}
                    className="rounded bg-rose-500/15 px-2.5 py-1 text-[11px] font-semibold text-rose-400 hover:bg-rose-500/25 cursor-pointer"
                  >
                    Close All Positions
                  </button>
                )}
              </div>

              <div className="overflow-x-auto flex-1">
                {tab === "positions" && (
                  <table className="w-full text-xs tabular-nums">
                    <thead className="bg-[#0a1222] text-[10.5px] text-slate-400">
                      <tr className="border-b border-[#1e2a45]">
                        <th className="px-3 py-2 text-left">Contract</th>
                        <th className="px-2.5 py-2 text-center">Side</th>
                        <th className="px-2.5 py-2 text-right">Qty</th>
                        <th className="px-2.5 py-2 text-right">Avg Entry</th>
                        <th className="px-2.5 py-2 text-right">LTP</th>
                        <th className="px-2.5 py-2 text-right">SL / TP</th>
                        <th className="px-2.5 py-2 text-right">MTM P&amp;L</th>
                        <th className="px-3 py-2 text-center">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1a253d]">
                      {summary.positions.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="py-10 text-center text-xs text-slate-500">
                            No open paper positions. Place a BUY or SELL order on the left ticket to begin.
                          </td>
                        </tr>
                      ) : (
                        summary.positions.map((p) => (
                          <tr key={p.id} className="hover:bg-[#16223d]/60">
                            <td className="px-3 py-2 font-semibold text-white whitespace-nowrap">{p.contract}</td>
                            <td className="px-2.5 py-2 text-center">
                              <span className={cn("rounded px-1.5 py-0.5 text-[10px] font-bold text-white", p.side === "BUY" ? "bg-[#22a03c]" : "bg-[#e53924]")}>
                                {p.side}
                              </span>
                            </td>
                            <td className="px-2.5 py-2 text-right text-slate-200">{p.quantity}</td>
                            <td className="px-2.5 py-2 text-right text-slate-300">{p.avg_entry_price.toFixed(2)}</td>
                            <td className="px-2.5 py-2 text-right font-bold text-white">{p.ltp.toFixed(2)}</td>
                            <td className="px-2.5 py-2 text-right text-[10.5px] text-slate-400">
                              {p.stop_loss ?? "-"} / {p.target ?? "-"}
                            </td>
                            <td className={cn("px-2.5 py-2 text-right font-bold", p.unrealized_pnl >= 0 ? "text-[#22a03c]" : "text-[#e53924]")}>
                              {p.unrealized_pnl >= 0 ? "+" : ""}₹{formatNumber(p.unrealized_pnl, 2)}
                            </td>
                            <td className="px-3 py-2 text-center">
                              <button
                                type="button"
                                onClick={() => handleClosePosition(p.id)}
                                className="rounded bg-[#c92a1d] px-2.5 py-1 text-[10.5px] font-semibold text-white hover:bg-[#b02216] cursor-pointer"
                              >
                                Close
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                )}

                {tab === "orders" && (
                  <table className="w-full text-xs tabular-nums">
                    <thead className="bg-[#0a1222] text-[10.5px] text-slate-400">
                      <tr className="border-b border-[#1e2a45]">
                        <th className="px-3 py-2 text-left">#</th>
                        <th className="px-3 py-2 text-left">Contract</th>
                        <th className="px-2.5 py-2 text-center">Side</th>
                        <th className="px-2.5 py-2 text-center">Type</th>
                        <th className="px-2.5 py-2 text-right">Qty</th>
                        <th className="px-2.5 py-2 text-right">Price</th>
                        <th className="px-2.5 py-2 text-center">Status</th>
                        <th className="px-3 py-2 text-center">Note / Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1a253d]">
                      {summary.orders.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="py-10 text-center text-xs text-slate-500">
                            No orders placed yet.
                          </td>
                        </tr>
                      ) : (
                        summary.orders.map((o) => (
                          <tr key={o.id} className="hover:bg-[#16223d]/60">
                            <td className="px-3 py-2 text-slate-400">{o.id}</td>
                            <td className="px-3 py-2 font-semibold text-white whitespace-nowrap">{o.contract}</td>
                            <td className="px-2.5 py-2 text-center">
                              <span className={cn("rounded px-1.5 py-0.5 text-[10px] font-bold text-white", o.side === "BUY" ? "bg-[#22a03c]" : "bg-[#e53924]")}>
                                {o.side}
                              </span>
                            </td>
                            <td className="px-2.5 py-2 text-center text-slate-300">{o.order_type}</td>
                            <td className="px-2.5 py-2 text-right text-slate-200">{o.quantity}</td>
                            <td className="px-2.5 py-2 text-right font-semibold text-white">{o.price.toFixed(2)}</td>
                            <td className="px-2.5 py-2 text-center">
                              <span
                                className={cn(
                                  "rounded px-2 py-0.5 text-[10px] font-bold",
                                  o.status === "FILLED"
                                    ? "bg-emerald-500/20 text-[#22a03c]"
                                    : o.status === "OPEN"
                                    ? "bg-amber-500/20 text-amber-400"
                                    : "bg-slate-600/30 text-slate-400"
                                )}
                              >
                                {o.status}
                              </span>
                            </td>
                            <td className="px-3 py-2 text-center">
                              {o.status === "OPEN" ? (
                                <button
                                  type="button"
                                  onClick={() => handleCancelOrder(o.id)}
                                  className="inline-flex items-center gap-1 rounded bg-rose-500/15 px-2 py-0.5 text-[10.5px] font-semibold text-rose-400 hover:bg-rose-500/25 cursor-pointer"
                                >
                                  <XCircle className="h-3 w-3" /> Cancel
                                </button>
                              ) : (
                                <span className="text-[10.5px] text-slate-400">{o.note || "-"}</span>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                )}

                {tab === "closed" && (
                  <table className="w-full text-xs tabular-nums">
                    <thead className="bg-[#0a1222] text-[10.5px] text-slate-400">
                      <tr className="border-b border-[#1e2a45]">
                        <th className="px-3 py-2 text-left">Contract</th>
                        <th className="px-2.5 py-2 text-center">Side</th>
                        <th className="px-2.5 py-2 text-right">Qty</th>
                        <th className="px-2.5 py-2 text-right">Entry</th>
                        <th className="px-2.5 py-2 text-right">Exit</th>
                        <th className="px-3 py-2 text-right">Realized P&amp;L</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1a253d]">
                      {summary.closed_positions.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-10 text-center text-xs text-slate-500">
                            No closed trades yet.
                          </td>
                        </tr>
                      ) : (
                        summary.closed_positions.map((c) => (
                          <tr key={c.id} className="hover:bg-[#16223d]/60">
                            <td className="px-3 py-2 font-semibold text-white whitespace-nowrap">{c.contract}</td>
                            <td className="px-2.5 py-2 text-center">
                              <span className={cn("rounded px-1.5 py-0.5 text-[10px] font-bold text-white", c.side === "BUY" ? "bg-[#22a03c]" : "bg-[#e53924]")}>
                                {c.side}
                              </span>
                            </td>
                            <td className="px-2.5 py-2 text-right text-slate-200">{c.quantity}</td>
                            <td className="px-2.5 py-2 text-right text-slate-300">{c.avg_entry_price.toFixed(2)}</td>
                            <td className="px-2.5 py-2 text-right text-white">{c.exit_price.toFixed(2)}</td>
                            <td className={cn("px-3 py-2 text-right font-bold", c.realized_pnl >= 0 ? "text-[#22a03c]" : "text-[#e53924]")}>
                              {c.realized_pnl >= 0 ? "+" : ""}₹{formatNumber(c.realized_pnl, 2)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

