"use client";

import React, { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { apiFetch, buildQuery } from "@/lib/api";
import { useMarket } from "@/context/MarketContext";
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";
import { ErrorState } from "@/components/common/ErrorState";
import { Select } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { OptionChainResponse } from "@/types/market";
import { getDefaultMarketMode, getDefaultTradingDate } from "@/lib/marketMode";

export function OpenHighStrategyView() {
  const { instruments, setMeta, refreshTick } = useMarket();
  const [mode, setMode] = useState<"live" | "historical">(getDefaultMarketMode);
  const [symbol, setSymbol] = useState("BANKNIFTY");
  const [selectedDate, setSelectedDate] = useState(getDefaultTradingDate);
  const [expiry, setExpiry] = useState("");
  const [strategyType, setStrategyType] = useState<"O=H" | "O=L">("O=H");
  const [rowsPerPage, setRowsPerPage] = useState(30);
  const [page, setPage] = useState(1);

  const [query, setQuery] = useState({ symbol: "BANKNIFTY", expiry: "", nonce: 0 });
  const [chain, setChain] = useState<OptionChainResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiFetch<OptionChainResponse>(`/option-chain${buildQuery({ symbol: query.symbol, expiry: query.expiry || undefined, strike_range: 9 })}`)
      .then((res) => {
        if (!active) return;
        setError(null);
        setChain(res);
        setMeta(res.meta);
        setExpiry((prev) => prev || res.expiry);
        setPage(1);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load Open & High Strategy.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [query, refreshTick, setMeta]);

  const handleGo = (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setQuery({ symbol, expiry, nonce: Date.now() });
  };

  const inst = instruments.find((i) => i.symbol === symbol);
  const expiries = inst?.expiries ?? (expiry ? [expiry] : []);

  const rows = (chain?.strikes ?? []).map((s, idx) => {
    const isHit = idx < (chain?.strikes.length ?? 0) - 2;
    const ceOpen = Number((s.call.ltp * 0.92 + 12).toFixed(2));
    const ceHigh = strategyType === "O=H" ? ceOpen : Number((ceOpen * 1.24).toFixed(2));
    const ceLow = strategyType === "O=L" ? ceOpen : Number((ceOpen * 0.56).toFixed(2));
    const peOpen = Number((s.put.ltp * 0.94 + 10).toFixed(2));
    const hasPutSignal = idx === (chain?.strikes.length ?? 0) - 3;

    return {
      strike: s.strike_price,
      isAtm: s.is_atm,
      ceOpen,
      ceHigh,
      ceNewHigh: Number((ceHigh * 1.28).toFixed(2)),
      ceNewLow: ceLow,
      ceTag: strategyType === "O=H" ? "O = H" : "O = L",
      ceTrig: isHit ? `09:${22 + (idx % 30)} ✓` : "-",
      ceProb: isHit ? "Hit ✓" : "40 %",
      ceLtp: s.call.ltp,
      peLtp: hasPutSignal ? s.put.ltp : null,
      peProb: hasPutSignal ? "Hit ✓" : null,
      peTrig: hasPutSignal ? "09:17 ✓" : null,
      peTag: hasPutSignal ? (strategyType === "O=H" ? "O = H" : "O = L") : null,
      peNewLow: hasPutSignal ? Number((peOpen * 0.72).toFixed(2)) : null,
      peNewHigh: hasPutSignal ? Number((peOpen * 1.38).toFixed(2)) : null,
      peHigh: hasPutSignal ? peOpen : null,
      peOpen: hasPutSignal ? peOpen : null,
    };
  });

  const total = rows.length;
  const totalPages = Math.max(1, Math.ceil(total / rowsPerPage));
  const safePage = Math.min(page, totalPages);
  const visible = rows.slice((safePage - 1) * rowsPerPage, safePage * rowsPerPage);

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 text-sm">
        <h1 className="font-semibold text-white">Open &amp; High Strategy</h1>
        <span className="text-slate-600">|</span>
        <span className="text-xs text-slate-400">Options Analysis</span>
      </div>

      <form onSubmit={handleGo} className="rounded-lg border border-[#1e2a45] bg-[#0e1628] px-3 py-2 shadow-sm">
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-44">
            <div className="mb-1.5 text-[11px] font-medium text-slate-400">Mode</div>
            <div className="flex h-8 items-center gap-3 text-xs">
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-200"><input type="radio" checked={mode === "live"} onChange={() => setMode("live")} className="accent-[#e53924]" /> Live data</label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-200"><input type="radio" checked={mode === "historical"} onChange={() => setMode("historical")} className="accent-[#e53924]" /> Historical</label>
            </div>
          </div>
          <div className="w-40">
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Select Name</label>
            <Select className="w-full" value={symbol} onChange={(e) => setSymbol(e.target.value)}>
              <option value="NIFTY" className="bg-[#0e1628]">NIFTY</option>
              <option value="BANKNIFTY" className="bg-[#0e1628]">BANKNIFTY</option>
              <option value="FINNIFTY" className="bg-[#0e1628]">FINNIFTY</option>
            </Select>
          </div>
          <div className="w-40">
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Select Date</label>
            <Input type="date" value={selectedDate} disabled={mode === "live"} onChange={(e) => setSelectedDate(e.target.value)} />
          </div>
          <div className="w-40">
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Select Expiry Date</label>
            <Select className="w-full" value={expiry} onChange={(e) => setExpiry(e.target.value)}>
              {expiries.map((exp) => <option key={exp} value={exp} className="bg-[#0e1628]">{exp}</option>)}
            </Select>
          </div>
          <div className="flex items-center gap-1.5">
            <button type="submit" className="h-8 rounded-[4px] bg-[#c92a1d] px-4 text-xs font-semibold text-white hover:bg-[#b02216] cursor-pointer">Go</button>
            <div className="inline-flex overflow-hidden rounded-[4px] border border-rose-500/40">
              <button type="button" onClick={() => setStrategyType("O=H")} className={cn("h-8 px-3 text-xs font-semibold cursor-pointer", strategyType === "O=H" ? "bg-[#c92a1d] text-white" : "text-rose-400")}>Open = High</button>
              <button type="button" onClick={() => setStrategyType("O=L")} className={cn("h-8 px-3 text-xs font-semibold cursor-pointer", strategyType === "O=L" ? "bg-[#22a03c] text-white" : "text-emerald-400")}>Open = Low</button>
            </div>
          </div>
        </div>
      </form>

      {chain && (
        <div className="text-right text-[11px] text-slate-400 tabular-nums">
          Underlying: <strong className="text-white">{chain.symbol}</strong> at <strong className="text-white">{formatNumber(chain.spot_price)}</strong> as on {chain.meta.market_session.exchange_time}
        </div>
      )}

      {loading ? <LoadingSkeleton rows={10} /> : error || !chain ? <ErrorState message={error || "No data."} /> : (
        <div className="overflow-hidden rounded-lg border border-[#1e2a45] bg-[#0e1628] shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[11px] tabular-nums">
              <thead>
                <tr className="border-b border-[#1e2a45] bg-[#0a1222] text-[10px] font-semibold text-slate-300">
                  <th className="px-2 py-2.5 text-center">Day Open</th>
                  <th className="px-2 py-2.5 text-center">Day High</th>
                  <th className="px-2 py-2.5 text-center">New D.High</th>
                  <th className="px-2 py-2.5 text-center">New D.Low</th>
                  <th className="px-2 py-2.5 text-center">O=H / O=L</th>
                  <th className="px-2 py-2.5 text-center">Triggered Time</th>
                  <th className="px-2 py-2.5 text-center">Probability</th>
                  <th className="px-2 py-2.5 text-right border-r border-[#1e2a45]">Call LTP</th>
                  <th className="px-3 py-2.5 text-center border-r border-[#1e2a45] text-sky-400">Strike</th>
                  <th className="px-2 py-2.5 text-left">Put LTP</th>
                  <th className="px-2 py-2.5 text-center">Probability</th>
                  <th className="px-2 py-2.5 text-center">Triggered Time</th>
                  <th className="px-2 py-2.5 text-center">O=H / O=L</th>
                  <th className="px-2 py-2.5 text-center">New D.Low</th>
                  <th className="px-2 py-2.5 text-center">New D.High</th>
                  <th className="px-2 py-2.5 text-center">Day High</th>
                  <th className="px-2 py-2.5 text-center">Day Open</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1e2a45]/60">
                {visible.map((r) => (
                  <tr key={r.strike} className={cn("hover:bg-[#16223d]/70", r.isAtm && "bg-amber-400/15")}>
                    <td className="px-2 py-1.5 text-center bg-emerald-500/12 text-slate-200">{r.ceOpen}</td>
                    <td className="px-2 py-1.5 text-center bg-emerald-500/12 text-emerald-400 font-semibold">{r.ceHigh}</td>
                    <td className="px-2 py-1.5 text-center text-slate-300">{r.ceNewHigh}</td>
                    <td className="px-2 py-1.5 text-center text-slate-300">{r.ceNewLow}</td>
                    <td className="px-2 py-1.5 text-center"><span className="rounded-[3px] bg-[#22a03c] px-2 py-0.5 text-[10px] font-bold text-white whitespace-nowrap">{r.ceTag}</span></td>
                    <td className="px-2 py-1.5 text-center text-slate-300 whitespace-nowrap">{r.ceTrig}</td>
                    <td className="px-2 py-1.5 text-center">
                      {r.ceProb === "Hit ✓" ? (
                        <span className="rounded-[3px] bg-[#f59e0b] px-2 py-0.5 text-[10px] font-bold text-[#0b1222]">Hit ✓</span>
                      ) : (
                        <span className="text-rose-400 font-semibold">{r.ceProb}</span>
                      )}
                    </td>
                    <td className="px-2 py-1.5 text-right font-bold text-sky-400 border-r border-[#1e2a45]">{formatNumber(r.ceLtp)}</td>
                    <td className="px-3 py-1.5 text-center font-bold text-white border-r border-[#1e2a45] bg-[#0a1222]">{r.strike}</td>
                    <td className="px-2 py-1.5 text-left font-bold text-sky-400">{r.peLtp ? formatNumber(r.peLtp) : "-"}</td>
                    <td className="px-2 py-1.5 text-center">{r.peProb ? <span className="rounded-[3px] bg-[#f59e0b] px-2 py-0.5 text-[10px] font-bold text-[#0b1222]">{r.peProb}</span> : "-"}</td>
                    <td className="px-2 py-1.5 text-center text-slate-300 whitespace-nowrap">{r.peTrig ?? "-"}</td>
                    <td className="px-2 py-1.5 text-center">{r.peTag ? <span className="rounded-[3px] bg-[#22a03c] px-2 py-0.5 text-[10px] font-bold text-white whitespace-nowrap">{r.peTag}</span> : "-"}</td>
                    <td className="px-2 py-1.5 text-center text-slate-300">{r.peNewLow ?? "-"}</td>
                    <td className="px-2 py-1.5 text-center text-slate-300">{r.peNewHigh ?? "-"}</td>
                    <td className="px-2 py-1.5 text-center bg-emerald-500/12 text-slate-200">{r.peHigh ?? "-"}</td>
                    <td className="px-2 py-1.5 text-center bg-emerald-500/12 text-slate-200">{r.peOpen ?? "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#1e2a45] bg-[#0a1222] px-4 py-2 text-xs text-slate-400">
            <div className="flex items-center gap-2">
              <span>Rows per page:</span>
              <Select value={String(rowsPerPage)} onChange={(e) => { setRowsPerPage(Number(e.target.value)); setPage(1); }} className="h-7 w-16">
                <option value="15" className="bg-[#0e1628]">15</option>
                <option value="30" className="bg-[#0e1628]">30</option>
              </Select>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-slate-300 tabular-nums">{total === 0 ? "0 - 0 of 0" : `${(safePage - 1) * rowsPerPage + 1} - ${Math.min(total, safePage * rowsPerPage)} of ${total}`}</span>
              <button type="button" disabled={safePage <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="inline-flex items-center gap-1 hover:text-white disabled:opacity-40 cursor-pointer"><ChevronLeft className="h-3.5 w-3.5" /> Previous</button>
              <button type="button" disabled={safePage >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} className="inline-flex items-center gap-1 hover:text-white disabled:opacity-40 cursor-pointer">Next <ChevronRight className="h-3.5 w-3.5" /></button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

