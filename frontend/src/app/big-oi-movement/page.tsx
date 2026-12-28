"use client";

import React, { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight } from "lucide-react";
import { apiFetch, buildQuery } from "@/lib/api";
import { useMarket } from "@/context/MarketContext";
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";
import { ErrorState } from "@/components/common/ErrorState";
import { Select } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { BigOIMovementItem, BigOIMovementResponse, OptionChainResponse } from "@/types/market";

function MoneynessBadge({ m }: { m: "ITM" | "ATM" | "OTM" }) {
  const cls =
    m === "ITM"
      ? "bg-[#22a03c] text-white"
      : m === "ATM"
      ? "bg-[#f59e0b] text-[#0b1222]"
      : "bg-[#e53924] text-white";
  return <span className={cn("inline-flex min-w-[38px] justify-center rounded-[3px] px-1.5 py-0.5 text-[10px] font-bold", cls)}>{m}</span>;
}

function InterpBadge({ label }: { label: string }) {
  const low = label.toLowerCase();
  if (low.includes("writing") || low.includes("short build")) {
    return <span className="inline-flex min-w-[108px] items-center justify-center gap-0.5 rounded-[4px] bg-[#e53924] px-2 py-0.5 text-[10px] font-semibold text-white whitespace-nowrap">Short Build Up <ArrowDown className="h-2.5 w-2.5" /></span>;
  }
  if (low.includes("covering")) {
    return <span className="inline-flex min-w-[108px] items-center justify-center gap-0.5 rounded-[4px] bg-[#0b3a75] px-2 py-0.5 text-[10px] font-semibold text-white whitespace-nowrap">Short Covering <ArrowUp className="h-2.5 w-2.5" /></span>;
  }
  if (low.includes("unwinding")) {
    return <span className="inline-flex min-w-[108px] items-center justify-center gap-0.5 rounded-[4px] bg-[#f59e0b] px-2 py-0.5 text-[10px] font-semibold text-[#0b1222] whitespace-nowrap">Long Unwinding <ArrowDown className="h-2.5 w-2.5" /></span>;
  }
  return <span className="inline-flex min-w-[108px] items-center justify-center gap-0.5 rounded-[4px] bg-[#22a03c] px-2 py-0.5 text-[10px] font-semibold text-white whitespace-nowrap">Long Build Up <ArrowUp className="h-2.5 w-2.5" /></span>;
}

function MovementSideCard({
  title,
  items,
  spotPrice,
  side,
}: {
  title: string;
  items: BigOIMovementItem[];
  spotPrice: number;
  side: "CE" | "PE";
}) {
  const [rowsPerPage, setRowsPerPage] = useState(20);
  const [page, setPage] = useState(1);

  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / rowsPerPage));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * rowsPerPage;
  const endIdx = Math.min(total, startIdx + rowsPerPage);
  const visible = items.slice(startIdx, endIdx);

  return (
    <div className="overflow-hidden rounded-lg border border-[#1e2a45] bg-[#0e1628] shadow-sm flex flex-col">
      <div className="border-b border-[#1e2a45] py-2.5 text-center text-sm font-semibold text-rose-400">
        {title}
      </div>
      <div className="overflow-x-auto flex-1">
        <table className="w-full border-collapse text-[11px] tabular-nums">
          <thead>
            <tr className="border-b border-[#1e2a45] bg-[#0a1222] text-[10px] font-semibold text-slate-400">
              <th className="px-2 py-2 text-center w-8">#</th>
              <th className="px-2 py-2 text-left whitespace-nowrap">Time</th>
              <th className="px-2 py-2 text-right whitespace-nowrap">Asset Price</th>
              <th className="px-2 py-2 text-right whitespace-nowrap">Strike Price</th>
              <th className="px-2 py-2 text-center whitespace-nowrap">Moneyness</th>
              <th className="px-2 py-2 text-right whitespace-nowrap">Close Price</th>
              <th className="px-2 py-2 text-right whitespace-nowrap">LTP Chg.</th>
              <th className="px-2 py-2 text-right whitespace-nowrap">OI Chg.</th>
              <th className="px-2 py-2 text-center whitespace-nowrap">OI Interpretation</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1e2a45]/60">
            {visible.length === 0 ? (
              <tr><td colSpan={9} className="py-8 text-center text-xs text-slate-500">No big OI movements detected.</td></tr>
            ) : (
              visible.map((item, idx) => {
                const diff = item.strike_price - spotPrice;
                const moneyness: "ITM" | "ATM" | "OTM" =
                  Math.abs(diff) <= 60 ? "ATM" : side === "CE" ? (diff < 0 ? "ITM" : "OTM") : (diff > 0 ? "ITM" : "OTM");
                const ltpChg = Number(((item.ltp * item.price_change_pct) / 100).toFixed(2));
                const minsAgo = (startIdx + idx) * 5;
                const hh = Math.max(9, 13 - Math.floor(minsAgo / 60));
                const mm = String((55 - (minsAgo % 60)) % 60).padStart(2, "0");
                const mmEnd = String((60 - (minsAgo % 60)) % 60).padStart(2, "0");
                return (
                  <tr key={item.id} className="hover:bg-[#16223d]/70">
                    <td className="px-2 py-1.5 text-center text-slate-400">{startIdx + idx + 1}</td>
                    <td className="px-2 py-1.5 font-semibold text-white whitespace-nowrap">{hh}:{mm}-{hh}:{mmEnd}</td>
                    <td className="px-2 py-1.5 text-right text-slate-300">{formatNumber(spotPrice - idx * 14)}</td>
                    <td className="px-2 py-1.5 text-right font-bold text-white">{item.strike_price}</td>
                    <td className="px-2 py-1.5 text-center"><MoneynessBadge m={moneyness} /></td>
                    <td className="px-2 py-1.5 text-right text-slate-200">{formatNumber(item.ltp)}</td>
                    <td className={cn("px-2 py-1.5 text-right font-semibold", ltpChg >= 0 ? "text-emerald-400" : "text-rose-400")}>{formatNumber(ltpChg)}</td>
                    <td className={cn("px-2 py-1.5 text-right font-semibold", item.oi_change >= 0 ? "text-emerald-400" : "text-rose-400")}>{item.oi_change.toLocaleString("en-IN")}</td>
                    <td className="px-2 py-1.5 text-center"><InterpBadge label={item.interpretation} /></td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#1e2a45] bg-[#0a1222] px-3 py-2 text-[11px] text-slate-400">
        <div className="flex items-center gap-1.5">
          <span>Rows per page:</span>
          <Select value={String(rowsPerPage)} onChange={(e) => { setRowsPerPage(Number(e.target.value)); setPage(1); }} className="h-6 w-14 text-[11px]">
            <option value="10" className="bg-[#0e1628]">10</option>
            <option value="20" className="bg-[#0e1628]">20</option>
          </Select>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-slate-300 tabular-nums">{total === 0 ? "0 - 0 of 0" : `${startIdx + 1} - ${endIdx} of ${total}`}</span>
          <button type="button" disabled={safePage <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="inline-flex items-center gap-0.5 hover:text-white disabled:opacity-40 cursor-pointer"><ChevronLeft className="h-3 w-3" /> Previous</button>
          <button type="button" disabled={safePage >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} className="inline-flex items-center gap-0.5 hover:text-white disabled:opacity-40 cursor-pointer">Next <ChevronRight className="h-3 w-3" /></button>
        </div>
      </div>
    </div>
  );
}

export default function BigOIMovementPage() {
  const { instruments, setMeta, refreshTick } = useMarket();
  const [mode, setMode] = useState<"live" | "historical">("live");
  const [symbol, setSymbol] = useState("BANKNIFTY");
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expiry, setExpiry] = useState("");
  const [query, setQuery] = useState({ symbol: "BANKNIFTY", expiry: "", nonce: 0 });

  const [data, setData] = useState<BigOIMovementResponse | null>(null);
  const [spotPrice, setSpotPrice] = useState(52410.75);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const qs = buildQuery({ symbol: query.symbol, expiry: query.expiry || undefined, threshold_pct: 5, option_type: "ALL" });
    Promise.all([
      apiFetch<BigOIMovementResponse>(`/big-oi-movement${qs}`),
      apiFetch<OptionChainResponse>(`/option-chain${buildQuery({ symbol: query.symbol, expiry: query.expiry || undefined, strike_range: 1 })}`),
    ])
      .then(([res, oc]) => {
        if (!active) return;
        setError(null);
        setData(res);
        setSpotPrice(oc.spot_price);
        setMeta(res.meta);
        setExpiry((prev) => prev || res.expiry);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load Big OI Movement.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [query, refreshTick, setMeta]);

  const handleGo = (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setQuery({ symbol, expiry, nonce: Date.now() });
  };

  const inst = instruments.find((i) => i.symbol === symbol);
  const expiries = inst?.expiries ?? (expiry ? [expiry] : []);
  const callItems = data?.movements.filter((m) => m.option_type === "CE") ?? [];
  const putItems = data?.movements.filter((m) => m.option_type === "PE") ?? [];

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-sm">
        <h1 className="font-semibold text-white">Big Oi Movement</h1>
        <span className="text-slate-600">|</span>
        <span className="text-xs text-slate-400">Options Analysis</span>
      </div>

      <form onSubmit={handleGo} className="rounded-lg border border-[#1e2a45] bg-[#0e1628] px-4 py-3 shadow-sm">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-2">
            <div className="mb-1.5 text-[11px] font-medium text-slate-400">Mode</div>
            <div className="flex h-8 items-center gap-3 text-xs">
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-200 whitespace-nowrap">
                <input type="radio" name="bom-mode" checked={mode === "live"} onChange={() => setMode("live")} className="accent-[#e53924]" />
                <span>Live data</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-200 whitespace-nowrap">
                <input type="radio" name="bom-mode" checked={mode === "historical"} onChange={() => setMode("historical")} className="accent-[#e53924]" />
                <span>Historical</span>
              </label>
            </div>
          </div>
          <div className="lg:col-span-3">
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Name</label>
            <Select className="w-full" value={symbol} onChange={(e) => setSymbol(e.target.value)}>
              <option value="NIFTY" className="bg-[#0e1628]">NIFTY</option>
              <option value="BANKNIFTY" className="bg-[#0e1628]">BANKNIFTY</option>
              <option value="FINNIFTY" className="bg-[#0e1628]">FINNIFTY</option>
              <option value="MIDCPNIFTY" className="bg-[#0e1628]">MIDCPNIFTY</option>
            </Select>
          </div>
          <div className="lg:col-span-3">
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Date</label>
            <Input type="date" value={selectedDate} disabled={mode === "live"} onChange={(e) => setSelectedDate(e.target.value)} />
          </div>
          <div className="lg:col-span-3">
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Select Expiry Date</label>
            <Select className="w-full" value={expiry} onChange={(e) => setExpiry(e.target.value)}>
              {expiries.map((exp) => <option key={exp} value={exp} className="bg-[#0e1628]">{exp}</option>)}
            </Select>
          </div>
          <div className="lg:col-span-1">
            <div className="mb-1.5 text-[11px] font-medium text-slate-400">Action</div>
            <button type="submit" className="h-8 w-full rounded-[4px] bg-[#c92a1d] px-3 text-xs font-semibold text-white hover:bg-[#b02216] cursor-pointer">Go</button>
          </div>
        </div>
      </form>

      {data && (
        <div className="text-right text-[11px] text-slate-400 tabular-nums">
          Underlying: <strong className="text-white">{data.symbol}</strong> at <strong className="text-white">{formatNumber(spotPrice)}</strong> as on {data.meta.market_session.exchange_time}
        </div>
      )}

      {loading ? (
        <LoadingSkeleton rows={10} />
      ) : error || !data ? (
        <ErrorState message={error || "No data."} onRetry={() => setQuery((q) => ({ ...q, nonce: Date.now() }))} />
      ) : (
        <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
          <MovementSideCard title="CALL (CE)" items={callItems} spotPrice={spotPrice} side="CE" />
          <MovementSideCard title="PUT (PE)" items={putItems} spotPrice={spotPrice} side="PE" />
        </div>
      )}
    </div>
  );
}
