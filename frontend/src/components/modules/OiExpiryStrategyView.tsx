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
import type { OptionChainResponse } from "@/types/market";
import { getDefaultMarketMode, getDefaultTradingDate } from "@/lib/marketMode";

interface ExpiryDayRow {
  idx: number;
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  chgClosePct: number;
  chgOiPct: number;
  oi: number;
  interp: "Long Build Up" | "Short Build Up" | "Short Covering" | "Long Unwinding";
}

function buildStrikeHistory(strike: number, side: "CE" | "PE", baseLtp: number, baseOi: number): ExpiryDayRow[] {
  const rows: ExpiryDayRow[] = [];
  let close = baseLtp;
  let oi = baseOi;
  const seed = (strike + (side === "CE" ? 13 : 29)) % 97;
  const today = new Date();

  for (let i = 0; i < 14; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() - i * 2);
    const label = d.toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
    const wave = Math.sin(seed + i * 1.13);
    const chgPct = Number((wave * 32 + (side === "PE" ? -12 : 4)).toFixed(2));
    const prevClose = Math.max(2, Number((close / (1 + chgPct / 100)).toFixed(2)));
    const open = Number((prevClose * (1 + wave * 0.04)).toFixed(2));
    const high = Number((Math.max(open, close) * 1.18).toFixed(2));
    const low = Number((Math.max(0.5, Math.min(open, close) * 0.72)).toFixed(2));
    const oiPct = Number((Math.cos(seed + i * 0.9) * 48).toFixed(2));
    const vol = Math.round(baseOi * (1.8 + Math.abs(wave) * 3.5));

    const interp: ExpiryDayRow["interp"] =
      chgPct >= 0 && oiPct >= 0
        ? "Long Build Up"
        : chgPct < 0 && oiPct >= 0
        ? "Short Build Up"
        : chgPct >= 0 && oiPct < 0
        ? "Short Covering"
        : "Long Unwinding";

    rows.push({
      idx: i + 1,
      date: label,
      open,
      high,
      low,
      close,
      volume: vol,
      chgClosePct: chgPct,
      chgOiPct: oiPct,
      oi,
      interp,
    });
    close = prevClose;
    oi = Math.max(10_000, Math.round(oi / (1 + oiPct / 100)));
  }
  return rows;
}

function InterpPill({ label }: { label: ExpiryDayRow["interp"] }) {
  if (label === "Long Build Up") return <span className="inline-flex min-w-[104px] items-center justify-center gap-0.5 rounded-[4px] bg-[#22a03c] px-2 py-0.5 text-[10px] font-semibold text-white whitespace-nowrap">Long Build Up <ArrowUp className="h-2.5 w-2.5" /></span>;
  if (label === "Short Covering") return <span className="inline-flex min-w-[104px] items-center justify-center gap-0.5 rounded-[4px] bg-[#0b3a75] px-2 py-0.5 text-[10px] font-semibold text-white whitespace-nowrap">Short Covering <ArrowUp className="h-2.5 w-2.5" /></span>;
  if (label === "Short Build Up") return <span className="inline-flex min-w-[104px] items-center justify-center gap-0.5 rounded-[4px] bg-[#e53924] px-2 py-0.5 text-[10px] font-semibold text-white whitespace-nowrap">Short Build Up <ArrowDown className="h-2.5 w-2.5" /></span>;
  return <span className="inline-flex min-w-[104px] items-center justify-center gap-0.5 rounded-[4px] bg-[#f59e0b] px-2 py-0.5 text-[10px] font-semibold text-[#0b1222] whitespace-nowrap">Long Unwinding <ArrowDown className="h-2.5 w-2.5" /></span>;
}

function StrikeExpiryCard({ title, rows }: { title: string; rows: ExpiryDayRow[] }) {
  const [rowsPerPage, setRowsPerPage] = useState(7);
  const [page, setPage] = useState(1);
  const total = rows.length;
  const totalPages = Math.max(1, Math.ceil(total / rowsPerPage));
  const safePage = Math.min(page, totalPages);
  const visible = rows.slice((safePage - 1) * rowsPerPage, safePage * rowsPerPage);

  return (
    <div className="overflow-hidden rounded-lg border border-[#1e2a45] bg-[#0e1628] shadow-sm">
      <div className="border-b border-[#1e2a45] py-2 text-center text-sm font-semibold text-rose-400">
        {title}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[10.5px] tabular-nums">
          <thead>
            <tr className="border-b border-[#1e2a45] bg-[#0a1222] text-[10px] font-semibold text-slate-400">
              <th className="px-1.5 py-2 text-center w-6">#</th>
              <th className="px-2 py-2 text-left whitespace-nowrap">Date</th>
              <th className="px-1.5 py-2 text-right">Open</th>
              <th className="px-1.5 py-2 text-right">High</th>
              <th className="px-1.5 py-2 text-right">Low</th>
              <th className="px-1.5 py-2 text-right">Close</th>
              <th className="px-1.5 py-2 text-right">Volume</th>
              <th className="px-1.5 py-2 text-right">% Chg Close</th>
              <th className="px-1.5 py-2 text-right">% Chg SP</th>
              <th className="px-1.5 py-2 text-right">SP</th>
              <th className="px-2 py-2 text-center">SP Interpretation</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1e2a45]/60">
            {visible.map((r) => (
              <tr key={r.date} className="hover:bg-[#16223d]/70">
                <td className="px-1.5 py-1.5 text-center text-slate-400">{r.idx}</td>
                <td className="px-2 py-1.5 font-semibold text-white whitespace-nowrap">{r.date}</td>
                <td className="px-1.5 py-1.5 text-right text-slate-300">{formatNumber(r.open, 1)}</td>
                <td className="px-1.5 py-1.5 text-right text-slate-300">{formatNumber(r.high, 1)}</td>
                <td className="px-1.5 py-1.5 text-right bg-rose-500/12 text-rose-300">{formatNumber(r.low, 1)}</td>
                <td className="px-1.5 py-1.5 text-right font-semibold text-slate-100">{formatNumber(r.close, 1)}</td>
                <td className="px-1.5 py-1.5 text-right text-slate-400">{r.volume.toLocaleString("en-IN")}</td>
                <td className={cn("px-1.5 py-1.5 text-right font-semibold", r.chgClosePct >= 0 ? "text-emerald-400" : "text-rose-400")}>{r.chgClosePct.toFixed(2)} %</td>
                <td className={cn("px-1.5 py-1.5 text-right font-semibold", r.chgOiPct >= 0 ? "text-emerald-400" : "text-rose-400")}>{r.chgOiPct.toFixed(2)} %</td>
                <td className="px-1.5 py-1.5 text-right text-slate-200">{r.oi.toLocaleString("en-IN")}</td>
                <td className="px-2 py-1.5 text-center"><InterpPill label={r.interp} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-between border-t border-[#1e2a45] bg-[#0a1222] px-3 py-1.5 text-[10.5px] text-slate-400">
        <div className="flex items-center gap-1.5">
          <span>Rows per page:</span>
          <Select value={String(rowsPerPage)} onChange={(e) => { setRowsPerPage(Number(e.target.value)); setPage(1); }} className="h-6 w-12 text-[10px]">
            <option value="7" className="bg-[#0e1628]">7</option>
            <option value="14" className="bg-[#0e1628]">14</option>
          </Select>
        </div>
        <div className="flex items-center gap-2">
          <span className="tabular-nums text-slate-300">{(safePage - 1) * rowsPerPage + 1} - {Math.min(total, safePage * rowsPerPage)} of {total}</span>
          <button type="button" disabled={safePage <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="hover:text-white disabled:opacity-40 cursor-pointer"><ChevronLeft className="h-3.5 w-3.5" /></button>
          <button type="button" disabled={safePage >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} className="hover:text-white disabled:opacity-40 cursor-pointer"><ChevronRight className="h-3.5 w-3.5" /></button>
        </div>
      </div>
    </div>
  );
}

export function OiExpiryStrategyView() {
  const { instruments, setMeta, refreshTick } = useMarket();
  const [mode, setMode] = useState<"live" | "historical">(getDefaultMarketMode);
  const [symbol, setSymbol] = useState("BANKNIFTY");
  const [selectedDate, setSelectedDate] = useState(getDefaultTradingDate);
  const [expiry, setExpiry] = useState("");
  const [pairCount, setPairCount] = useState(2);
  const [showPicker, setShowPicker] = useState(false);

  const [query, setQuery] = useState({ symbol: "BANKNIFTY", expiry: "", nonce: 0 });
  const [chain, setChain] = useState<OptionChainResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiFetch<OptionChainResponse>(`/option-chain${buildQuery({ symbol: query.symbol, expiry: query.expiry || undefined, strike_range: 4 })}`)
      .then((res) => {
        if (!active) return;
        setError(null);
        setChain(res);
        setMeta(res.meta);
        setExpiry((prev) => prev || res.expiry);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load SP Expiry Strategy.");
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
  const selectedRows = (chain?.strikes ?? []).slice(0, pairCount);

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 text-sm">
        <h1 className="font-semibold text-white">Sp Expiry Strategy</h1>
        <span className="text-slate-600">|</span>
        <span className="text-xs text-slate-400">Options Analysis</span>
      </div>

      <form onSubmit={handleGo} className="rounded-lg border border-[#1e2a45] bg-[#0e1628] px-3 py-2 shadow-sm">
        <div className="flex flex-wrap items-end gap-3 relative">
          <div className="w-44">
            <div className="mb-1.5 text-[11px] font-medium text-slate-400">Mode</div>
            <div className="flex h-8 items-center gap-3 text-xs">
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-200"><input type="radio" checked={mode === "live"} onChange={() => setMode("live")} className="accent-[#e53924]" /> Live data</label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-200"><input type="radio" checked={mode === "historical"} onChange={() => setMode("historical")} className="accent-[#e53924]" /> Historical</label>
            </div>
          </div>
          <div className="w-40">
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Name</label>
            <Select className="w-full" value={symbol} onChange={(e) => setSymbol(e.target.value)}>
              <option value="NIFTY" className="bg-[#0e1628]">NIFTY</option>
              <option value="BANKNIFTY" className="bg-[#0e1628]">BANKNIFTY</option>
              <option value="FINNIFTY" className="bg-[#0e1628]">FINNIFTY</option>
            </Select>
          </div>
          <div className="w-40">
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Date</label>
            <Input type="date" value={selectedDate} disabled={mode === "live"} onChange={(e) => setSelectedDate(e.target.value)} />
          </div>
          <div className="w-40">
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Expiry Date</label>
            <Select className="w-full" value={expiry} onChange={(e) => setExpiry(e.target.value)}>
              {expiries.map((exp) => <option key={exp} value={exp} className="bg-[#0e1628]">{exp}</option>)}
            </Select>
          </div>
          <div className="flex items-center gap-2">
            <button type="submit" className="h-8 rounded-[4px] bg-[#c92a1d] px-4 text-xs font-semibold text-white hover:bg-[#b02216] cursor-pointer">Go</button>
            <button type="button" onClick={() => setShowPicker((v) => !v)} className="h-8 rounded-[4px] border border-rose-500/40 px-3 text-xs font-medium text-rose-400 hover:bg-rose-500/10 cursor-pointer">
              Change Strike Prices
            </button>
          </div>
          {showPicker && (
            <div className="absolute right-0 top-14 z-40 w-48 rounded-md border border-[#2a3b60] bg-[#0e1628] p-2.5 shadow-xl text-xs space-y-1.5">
              <div className="font-semibold text-white">Strike Pairs Shown</div>
              <Select className="w-full" value={String(pairCount)} onChange={(e) => setPairCount(Number(e.target.value))}>
                <option value="2" className="bg-[#0e1628]">2 Strikes (4 tables)</option>
                <option value="3" className="bg-[#0e1628]">3 Strikes (6 tables)</option>
                <option value="4" className="bg-[#0e1628]">4 Strikes (8 tables)</option>
              </Select>
            </div>
          )}
        </div>
      </form>

      {chain && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] tabular-nums">
          <span className="text-slate-400">Selected Strike Prices: <strong className="text-white">{selectedRows.map((s) => s.strike_price).join(", ")}</strong></span>
          <span className="text-slate-400">Underlying: <strong className="text-white">{chain.symbol}</strong> at <strong className="text-white">{formatNumber(chain.spot_price)}</strong></span>
        </div>
      )}

      {loading ? <LoadingSkeleton rows={10} /> : error || !chain ? <ErrorState message={error || "No data."} /> : (
        <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
          {selectedRows.flatMap((s) => [
            <StrikeExpiryCard key={`${s.strike_price}-ce`} title={`${s.strike_price} CE`} rows={buildStrikeHistory(s.strike_price, "CE", s.call.ltp, s.call.oi)} />,
            <StrikeExpiryCard key={`${s.strike_price}-pe`} title={`${s.strike_price} PE`} rows={buildStrikeHistory(s.strike_price, "PE", s.put.ltp, s.put.oi)} />,
          ])}
        </div>
      )}
    </div>
  );
}

