"use client";

import React, { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, SlidersHorizontal } from "lucide-react";
import { apiFetch, buildQuery } from "@/lib/api";
import { useMarket } from "@/context/MarketContext";
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";
import { ErrorState } from "@/components/common/ErrorState";
import { Select } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { OptionChainResponse } from "@/types/market";

function ChainFlag({ buildup }: { buildup: string }) {
  const low = buildup.toLowerCase();
  if (low.includes("long build")) {
    return <span className="inline-flex min-w-[46px] items-center justify-center gap-0.5 rounded-[3px] bg-[#22a03c] px-1.5 py-0.5 text-[10px] font-bold text-white"><ArrowUp className="h-2.5 w-2.5" /> L.B.</span>;
  }
  if (low.includes("short cover")) {
    return <span className="inline-flex min-w-[46px] items-center justify-center gap-0.5 rounded-[3px] bg-[#0b3a75] px-1.5 py-0.5 text-[10px] font-bold text-white"><ArrowUp className="h-2.5 w-2.5" /> S.C.</span>;
  }
  if (low.includes("long unwind")) {
    return <span className="inline-flex min-w-[46px] items-center justify-center gap-0.5 rounded-[3px] bg-[#f59e0b] px-1.5 py-0.5 text-[10px] font-bold text-[#0b1222]"><ArrowDown className="h-2.5 w-2.5" /> L.U.</span>;
  }
  return <span className="inline-flex min-w-[46px] items-center justify-center gap-0.5 rounded-[3px] bg-[#e53924] px-1.5 py-0.5 text-[10px] font-bold text-white"><ArrowDown className="h-2.5 w-2.5" /> S.B.</span>;
}

export function OptionsChainView() {
  const { instruments, setMeta, refreshTick } = useMarket();
  const [mode, setMode] = useState<"live" | "historical">("live");
  const [symbol, setSymbol] = useState("BANKNIFTY");
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expiry, setExpiry] = useState("");
  const [interval, setInterval] = useState("Full Day");
  const [showColMenu, setShowColMenu] = useState(false);
  const [cols, setCols] = useState({ oiInt: true, oiPct: true, iv: true, pcr: true });

  const [query, setQuery] = useState({
    symbol: "BANKNIFTY",
    expiry: "",
    nonce: 0,
  });

  const [data, setData] = useState<OptionChainResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const qs = buildQuery({ symbol: query.symbol, expiry: query.expiry || undefined, strike_range: 11 });
    apiFetch<OptionChainResponse>(`/option-chain${qs}`)
      .then((res) => {
        if (!active) return;
        setError(null);
        setData(res);
        setMeta(res.meta);
        setExpiry((prev) => prev || res.expiry);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load Options Chain.");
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

  const maxCallOi = Math.max(...(data?.strikes.map((s) => s.call.oi) ?? [1]), 1);
  const maxPutOi = Math.max(...(data?.strikes.map((s) => s.put.oi) ?? [1]), 1);
  const maxCallChg = Math.max(...(data?.strikes.map((s) => Math.max(0, s.call.oi_change)) ?? [1]), 1);
  const maxPutChg = Math.max(...(data?.strikes.map((s) => Math.max(0, s.put.oi_change)) ?? [1]), 1);

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 text-sm">
        <h1 className="font-semibold text-white">Options Chain</h1>
        <span className="text-slate-600">|</span>
        <span className="text-xs text-slate-400">Options Analysis</span>
      </div>

      {/* Filter Bar */}
      <form onSubmit={handleGo} className="rounded-lg border border-[#1e2a45] bg-[#0e1628] px-3 py-2 shadow-sm">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-2">
            <div className="mb-1.5 text-[11px] font-medium text-slate-400">Mode</div>
            <div className="flex h-8 items-center gap-3 text-xs">
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-200 whitespace-nowrap">
                <input type="radio" name="oc-mode" checked={mode === "live"} onChange={() => setMode("live")} className="accent-[#e53924]" />
                <span>Live data</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-200 whitespace-nowrap">
                <input type="radio" name="oc-mode" checked={mode === "historical"} onChange={() => setMode("historical")} className="accent-[#e53924]" />
                <span>Historical</span>
              </label>
            </div>
          </div>

          <div className="lg:col-span-2">
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Select Name</label>
            <Select className="w-full" value={symbol} onChange={(e) => setSymbol(e.target.value)}>
              <option value="NIFTY" className="bg-[#0e1628]">NIFTY</option>
              <option value="BANKNIFTY" className="bg-[#0e1628]">BANKNIFTY</option>
              <option value="FINNIFTY" className="bg-[#0e1628]">FINNIFTY</option>
              <option value="MIDCPNIFTY" className="bg-[#0e1628]">MIDCPNIFTY</option>
            </Select>
          </div>

          <div className="lg:col-span-2">
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Select Date</label>
            <Input type="date" value={selectedDate} disabled={mode === "live"} onChange={(e) => setSelectedDate(e.target.value)} />
          </div>

          <div className="lg:col-span-2">
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Expiry Date</label>
            <Select className="w-full" value={expiry} onChange={(e) => setExpiry(e.target.value)}>
              {expiries.map((eStr) => (
                <option key={eStr} value={eStr} className="bg-[#0e1628]">{eStr}</option>
              ))}
            </Select>
          </div>

          <div className="lg:col-span-2">
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Interval</label>
            <Select className="w-full" value={interval} onChange={(e) => setInterval(e.target.value)}>
              <option value="Full Day" className="bg-[#0e1628]">Full Day</option>
              <option value="15m" className="bg-[#0e1628]">15 min</option>
              <option value="30m" className="bg-[#0e1628]">30 min</option>
              <option value="1h" className="bg-[#0e1628]">1 hour</option>
            </Select>
          </div>

          <div className="lg:col-span-2 flex items-center gap-1.5 relative">
            <button type="submit" className="h-8 rounded-[4px] bg-[#c92a1d] px-4 text-xs font-semibold text-white hover:bg-[#b02216] cursor-pointer">
              Go
            </button>
            <button
              type="button"
              onClick={() => setShowColMenu((v) => !v)}
              className="inline-flex h-8 items-center gap-1 rounded-[4px] border border-rose-500/40 bg-transparent px-2.5 text-[11px] font-medium text-rose-400 hover:bg-rose-500/10 whitespace-nowrap cursor-pointer"
            >
              <SlidersHorizontal className="h-3 w-3" /> Column Setting
            </button>
            {showColMenu && (
              <div className="absolute right-0 top-9 z-40 w-44 rounded-md border border-[#2a3b60] bg-[#0e1628] p-2 shadow-xl space-y-1 text-xs">
                {([
                  ["oiInt", "OI Int. Badges"],
                  ["oiPct", "OI % Column"],
                  ["iv", "IV Column"],
                  ["pcr", "PCR Ratio Column"],
                ] as const).map(([key, label]) => (
                  <label key={key} className="flex items-center justify-between px-2 py-1 rounded hover:bg-[#141f38] cursor-pointer text-slate-200">
                    <span>{label}</span>
                    <input type="checkbox" checked={cols[key]} onChange={() => setCols((c) => ({ ...c, [key]: !c[key] }))} className="accent-[#e53924]" />
                  </label>
                ))}
              </div>
            )}
          </div>
        </div>
      </form>

      {/* Status strip */}
      {data && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] tabular-nums">
          <div className="flex flex-wrap items-center gap-4">
            <span className="text-slate-400">INDIA VIX: <strong className="text-white">13.155</strong>, Chg: <span className="text-emerald-400 font-semibold">0.49 (3.91%)</span></span>
            <span className="text-slate-400">Total PCR: <strong className="text-white">{data.pcr.toFixed(3)}</strong></span>
            <span className="text-slate-400">Max Pain: <strong className="text-sky-400">{data.max_pain}</strong></span>
          </div>
          <div className="text-slate-400">
            Underlying: <strong className="text-white">{data.symbol}</strong> at <strong className="text-white">{formatNumber(data.spot_price)}</strong> as on {data.meta.market_session.exchange_time}
          </div>
        </div>
      )}

      {loading ? (
        <LoadingSkeleton rows={12} />
      ) : error || !data ? (
        <ErrorState message={error || "No option chain data."} onRetry={() => setQuery((q) => ({ ...q, nonce: Date.now() }))} />
      ) : (
        <div className="overflow-hidden rounded-lg border border-[#1e2a45] bg-[#0e1628] shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[11px] tabular-nums">
              <thead>
                <tr className="bg-[#0a1222] text-[10px] font-bold uppercase tracking-wider text-slate-300 border-b border-[#1e2a45]">
                  <th
                    colSpan={5 + (cols.oiInt ? 1 : 0) + (cols.oiPct ? 1 : 0) + (cols.iv ? 1 : 0)}
                    className="border-r border-[#1e2a45] py-1.5 text-center"
                  >
                    CALL
                  </th>
                  <th className="border-r border-[#1e2a45] py-1.5 text-center text-sky-400">Strike</th>
                  <th
                    colSpan={5 + (cols.oiInt ? 1 : 0) + (cols.oiPct ? 1 : 0) + (cols.iv ? 1 : 0) + (cols.pcr ? 1 : 0)}
                    className="py-1.5 text-center"
                  >
                    PUT
                  </th>
                </tr>
                <tr className="bg-[#0a1222] text-[10px] font-semibold text-slate-400 border-b border-[#1e2a45]">
                  {cols.oiInt && <th className="px-1.5 py-2 text-center">OI Int.</th>}
                  {cols.oiPct && <th className="px-1.5 py-2 text-right">OI %</th>}
                  <th className="px-2 py-2 text-right">OI</th>
                  <th className="px-2 py-2 text-right">OI Chng.</th>
                  {cols.iv && <th className="px-1.5 py-2 text-right">IV</th>}
                  <th className="px-2 py-2 text-right">LTP</th>
                  <th className="px-1.5 py-2 text-right">LTP %</th>
                  <th className="px-2 py-2 text-right border-r border-[#1e2a45]">LTP Chg</th>

                  <th className="px-3 py-2 text-center border-r border-[#1e2a45] text-white">Strike</th>

                  <th className="px-2 py-2 text-left">LTP Chg</th>
                  <th className="px-1.5 py-2 text-left">LTP %</th>
                  <th className="px-2 py-2 text-left">LTP</th>
                  {cols.iv && <th className="px-1.5 py-2 text-left">IV</th>}
                  <th className="px-2 py-2 text-left">OI Chng.</th>
                  <th className="px-2 py-2 text-left">OI</th>
                  {cols.oiPct && <th className="px-1.5 py-2 text-left">OI %</th>}
                  {cols.oiInt && <th className="px-1.5 py-2 text-center">OI Int.</th>}
                  {cols.pcr && <th className="px-2 py-2 text-right">PCR Ratio</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1e2a45]/60">
                {data.strikes.map((row) => {
                  const ceBar = Math.round((row.call.oi / maxCallOi) * 100);
                  const peBar = Math.round((row.put.oi / maxPutOi) * 100);
                  const isTopCeChg = row.call.oi_change === maxCallChg && maxCallChg > 0;
                  const isTopPeChg = row.put.oi_change === maxPutChg && maxPutChg > 0;

                  return (
                    <tr
                      key={row.strike_price}
                      className={cn(
                        "hover:bg-[#16223d]/70",
                        row.is_atm && "bg-amber-400/20"
                      )}
                    >
                      {cols.oiInt && <td className="px-1.5 py-1.5 text-center"><ChainFlag buildup={row.call.buildup} /></td>}
                      {cols.oiPct && (
                        <td className={cn("px-1.5 py-1.5 text-right font-semibold", row.call.oi_change_pct >= 0 ? "text-emerald-400" : "text-rose-400")}>
                          {row.call.oi_change_pct.toFixed(2)} %
                        </td>
                      )}
                      <td className="relative px-2 py-1.5 text-right text-slate-200">
                        <div className="pointer-events-none absolute inset-y-1 right-0.5 rounded bg-rose-500/20" style={{ width: `${Math.max(4, ceBar * 0.9)}%` }} />
                        <span className="relative z-10">{row.call.oi.toLocaleString("en-IN")}</span>
                      </td>
                      <td className="px-2 py-1.5 text-right">
                        <span className={cn(
                          isTopCeChg ? "rounded bg-[#22a03c] px-1.5 py-0.5 font-bold text-white" : row.call.oi_change >= 0 ? "text-emerald-400" : "text-rose-400"
                        )}>
                          {row.call.oi_change.toLocaleString("en-IN")}
                        </span>
                      </td>
                      {cols.iv && <td className="px-1.5 py-1.5 text-right text-slate-300">{row.call.iv.toFixed(2)}</td>}
                      <td className="px-2 py-1.5 text-right font-bold text-sky-400">{formatNumber(row.call.ltp)}</td>
                      <td className={cn("px-1.5 py-1.5 text-right", row.call.change_pct >= 0 ? "text-emerald-400" : "text-rose-400")}>{row.call.change_pct.toFixed(2)} %</td>
                      <td className={cn("px-2 py-1.5 text-right border-r border-[#1e2a45]", row.call.change >= 0 ? "text-emerald-400" : "text-rose-400")}>{formatNumber(row.call.change)}</td>

                      <td className={cn("px-3 py-1.5 text-center font-bold border-r border-[#1e2a45]", row.is_atm ? "text-amber-300" : "text-white bg-[#0a1222]")}>
                        {row.strike_price}
                      </td>

                      <td className={cn("px-2 py-1.5 text-left", row.put.change >= 0 ? "text-emerald-400" : "text-rose-400")}>{formatNumber(row.put.change)}</td>
                      <td className={cn("px-1.5 py-1.5 text-left", row.put.change_pct >= 0 ? "text-emerald-400" : "text-rose-400")}>{row.put.change_pct.toFixed(2)} %</td>
                      <td className="px-2 py-1.5 text-left font-bold text-sky-400">{formatNumber(row.put.ltp)}</td>
                      {cols.iv && <td className="px-1.5 py-1.5 text-left text-slate-300">{row.put.iv.toFixed(2)}</td>}
                      <td className="px-2 py-1.5 text-left">
                        <span className={cn(
                          isTopPeChg ? "rounded bg-[#22a03c] px-1.5 py-0.5 font-bold text-white" : row.put.oi_change >= 0 ? "text-emerald-400" : "text-rose-400"
                        )}>
                          {row.put.oi_change.toLocaleString("en-IN")}
                        </span>
                      </td>
                      <td className="relative px-2 py-1.5 text-left text-slate-200">
                        <div className="pointer-events-none absolute inset-y-1 left-0.5 rounded bg-emerald-500/20" style={{ width: `${Math.max(4, peBar * 0.9)}%` }} />
                        <span className="relative z-10">{row.put.oi.toLocaleString("en-IN")}</span>
                      </td>
                      {cols.oiPct && (
                        <td className={cn("px-1.5 py-1.5 text-left font-semibold", row.put.oi_change_pct >= 0 ? "text-emerald-400" : "text-rose-400")}>
                          {row.put.oi_change_pct.toFixed(2)} %
                        </td>
                      )}
                      {cols.oiInt && <td className="px-1.5 py-1.5 text-center"><ChainFlag buildup={row.put.buildup} /></td>}
                      {cols.pcr && <td className="px-2 py-1.5 text-right text-slate-200">{row.strike_pcr.toFixed(3)}</td>}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

