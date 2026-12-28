"use client";

import React, { useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight } from "lucide-react";
import { apiFetch, buildQuery } from "@/lib/api";
import { useMarket } from "@/context/MarketContext";
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";
import { ErrorState } from "@/components/common/ErrorState";
import { OITrendChart } from "@/components/charts/OIChart";
import { Select } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { TrendingOIResponse } from "@/types/market";

interface EnrichedTrendingRow {
  index: number;
  date: string;
  time: string;
  ltp: number;
  hlBreak: string;
  callOiChg: number;
  putOiChg: number;
  diffOi: number;
  strengthPct: number;
  dotsCount: number;
  dirDelta: number;
  dirDeltaPct: number;
  pcr: number;
  hlDiffOi: string;
  sentiment: "Bullish" | "Bearish" | "Neutral";
}

function StrengthBadge({ pct, dots }: { pct: number; dots: number }) {
  const isBull = pct >= 0;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-1.5 py-0.5 text-[10px] font-bold tabular-nums",
        isBull
          ? "border-[#22a03c]/50 bg-emerald-500/10 text-emerald-400"
          : "border-[#e53924]/50 bg-rose-500/10 text-rose-400"
      )}
    >
      <span
        className={cn(
          "rounded-full px-1.5 py-0.5 text-white",
          isBull ? "bg-[#22a03c]" : "bg-[#e53924]"
        )}
      >
        {isBull ? "+" : ""}
        {pct}%
      </span>
      <span className="inline-flex items-center gap-0.5 pr-1">
        {Array.from({ length: Math.min(4, Math.max(1, dots)) }).map((_, i) => (
          <span
            key={i}
            className={cn("h-1.5 w-1.5 rounded-full", isBull ? "bg-[#22a03c]" : "bg-[#e53924]")}
          />
        ))}
      </span>
    </span>
  );
}

export default function TrendingOIPage() {
  const { instruments, setMeta, refreshTick } = useMarket();

  const [mode, setMode] = useState<"live" | "historical">("live");
  const [symbol, setSymbol] = useState("BANKNIFTY");
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expiry, setExpiry] = useState("");
  const [interval, setInterval] = useState("5m");
  const [showGraph, setShowGraph] = useState(false);
  const [showPositional, setShowPositional] = useState(false);
  const [showStrikePicker, setShowStrikePicker] = useState(false);
  const [customStrikeCount, setCustomStrikeCount] = useState(12);

  const [query, setQuery] = useState({
    symbol: "BANKNIFTY",
    expiry: "",
    interval: "5m",
    nonce: 0,
  });

  const [rowsPerPage, setRowsPerPage] = useState(100);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<TrendingOIResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const qs = buildQuery({
      symbol: query.symbol,
      expiry: query.expiry || undefined,
      interval: query.interval,
    });
    apiFetch<TrendingOIResponse>(`/trending-oi${qs}`)
      .then((res) => {
        if (!active) return;
        setError(null);
        setData(res);
        setMeta(res.meta);
        setExpiry((prev) => prev || res.expiry);
        setPage(1);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load Trending OI.");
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
    setQuery({ symbol, expiry, interval, nonce: Date.now() });
  };

  const inst = instruments.find((i) => i.symbol === symbol);
  const expiries = inst?.expiries ?? (expiry ? [expiry] : []);

  const selectedStrikeLabels = useMemo(() => {
    const base = symbol === "BANKNIFTY" ? 62900 : symbol === "NIFTY" ? 24700 : 23900;
    const step = symbol === "BANKNIFTY" ? 100 : 50;
    const half = Math.floor(customStrikeCount / 2);
    return Array.from({ length: customStrikeCount + 1 }, (_, i) => base + (i - half) * step);
  }, [symbol, customStrikeCount]);

  const rows = useMemo<EnrichedTrendingRow[]>(() => {
    if (!data) return [];
    const displayDate = selectedDate.split("-").reverse().join("-");
    const series = data.series;
    const enriched: EnrichedTrendingRow[] = [];
    for (let i = 0; i < series.length; i++) {
      const cur = series[i];
      const prev = i > 0 ? series[i - 1] : cur;
      const diff = cur.diff_oi;
      const prevDiff = prev.diff_oi;
      const dirDelta = diff - prevDiff;
      const dirDeltaPct = prevDiff !== 0 ? (dirDelta / Math.abs(prevDiff)) * 100 : 0;
      const strengthPct = Math.max(-99, Math.min(99, Math.round(cur.diff_oi_pct)));
      const dotsCount = Math.min(4, Math.max(1, Math.floor(Math.abs(strengthPct) / 20) + 1));
      const sentiment: EnrichedTrendingRow["sentiment"] = cur.sentiment.includes("Bull")
        ? "Bullish"
        : cur.sentiment.includes("Bear")
        ? "Bearish"
        : "Neutral";

      enriched.push({
        index: 0,
        date: displayDate,
        time: `${cur.time}:00`,
        ltp: cur.spot_price,
        hlBreak: "-",
        callOiChg: showPositional ? cur.call_oi : cur.call_oi_change,
        putOiChg: showPositional ? cur.put_oi : cur.put_oi_change,
        diffOi: showPositional ? cur.put_oi - cur.call_oi : diff,
        strengthPct,
        dotsCount,
        dirDelta,
        dirDeltaPct,
        pcr: cur.pcr,
        hlDiffOi: "-",
        sentiment,
      });
    }
    enriched.reverse();
    enriched.forEach((r, idx) => {
      r.index = idx + 1;
    });
    return enriched;
  }, [data, selectedDate, showPositional]);

  const total = rows.length;
  const totalPages = Math.max(1, Math.ceil(total / rowsPerPage));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * rowsPerPage;
  const endIdx = Math.min(total, startIdx + rowsPerPage);
  const visible = rows.slice(startIdx, endIdx);

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-sm">
        <h1 className="font-semibold text-white">Trending OI</h1>
        <span className="text-slate-600">|</span>
        <span className="text-xs text-slate-400">Options Analysis</span>
      </div>

      {/* Filter Bar */}
      <form
        onSubmit={handleGo}
        className="rounded-lg border border-[#1e2a45] bg-[#0e1628] px-4 py-3 shadow-sm"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-2">
            <div className="mb-1.5 text-[11px] font-medium text-slate-400">Mode</div>
            <div className="flex h-8 items-center gap-3 text-xs">
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-200 whitespace-nowrap">
                <input type="radio" name="toi-mode" checked={mode === "live"} onChange={() => setMode("live")} className="accent-[#e53924]" />
                <span>Live data</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-200 whitespace-nowrap">
                <input type="radio" name="toi-mode" checked={mode === "historical"} onChange={() => setMode("historical")} className="accent-[#e53924]" />
                <span>Historical</span>
              </label>
            </div>
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="toi-symbol" className="mb-1.5 block text-[11px] font-medium text-slate-400">Name</label>
            <Select id="toi-symbol" className="w-full" value={symbol} onChange={(e) => setSymbol(e.target.value)}>
              <option value="NIFTY" className="bg-[#0e1628]">NIFTY</option>
              <option value="BANKNIFTY" className="bg-[#0e1628]">BANKNIFTY</option>
              <option value="FINNIFTY" className="bg-[#0e1628]">FINNIFTY</option>
              <option value="MIDCPNIFTY" className="bg-[#0e1628]">MIDCPNIFTY</option>
            </Select>
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="toi-date" className="mb-1.5 block text-[11px] font-medium text-slate-400">Date</label>
            <Input id="toi-date" type="date" value={selectedDate} disabled={mode === "live"} onChange={(e) => setSelectedDate(e.target.value)} />
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="toi-expiry" className="mb-1.5 block text-[11px] font-medium text-slate-400">Expiry Date</label>
            <Select id="toi-expiry" className="w-full" value={expiry} onChange={(e) => setExpiry(e.target.value)}>
              {expiries.map((exp) => (
                <option key={exp} value={exp} className="bg-[#0e1628]">{exp}</option>
              ))}
            </Select>
          </div>

          <div className="lg:col-span-1">
            <label htmlFor="toi-interval" className="mb-1.5 block text-[11px] font-medium text-slate-400">Time Interval</label>
            <Select id="toi-interval" className="w-full" value={interval} onChange={(e) => setInterval(e.target.value)}>
              <option value="1m" className="bg-[#0e1628]">1 min</option>
              <option value="3m" className="bg-[#0e1628]">3 min</option>
              <option value="5m" className="bg-[#0e1628]">5 min</option>
              <option value="15m" className="bg-[#0e1628]">15 min</option>
              <option value="30m" className="bg-[#0e1628]">30 min</option>
            </Select>
          </div>

          <div className="lg:col-span-3 flex flex-wrap items-center gap-2 relative">
            <button type="submit" className="h-8 rounded-[4px] bg-[#c92a1d] px-4 text-xs font-semibold text-white hover:bg-[#b02216] cursor-pointer">
              Go
            </button>
            <button
              type="button"
              onClick={() => setShowStrikePicker((v) => !v)}
              className="h-8 rounded-[4px] border border-rose-500/40 px-2.5 text-[11px] font-medium text-rose-400 hover:bg-rose-500/10 whitespace-nowrap cursor-pointer"
            >
              Change Strike Prices
            </button>
            <div className="flex flex-col gap-0.5 text-[10.5px] text-slate-300">
              <label className="inline-flex items-center gap-1 cursor-pointer whitespace-nowrap">
                <input type="checkbox" checked={showGraph} onChange={(e) => setShowGraph(e.target.checked)} className="accent-[#e53924]" />
                <span>Show Graph View</span>
              </label>
              <label className="inline-flex items-center gap-1 cursor-pointer whitespace-nowrap">
                <input type="checkbox" checked={showPositional} onChange={(e) => setShowPositional(e.target.checked)} className="accent-[#e53924]" />
                <span>Show positional Data</span>
              </label>
            </div>

            {showStrikePicker && (
              <div className="absolute right-0 top-10 z-40 w-56 rounded-md border border-[#2a3b60] bg-[#0e1628] p-3 shadow-xl text-xs space-y-2">
                <div className="font-semibold text-white">Strike Range Around ATM</div>
                <Select className="w-full" value={String(customStrikeCount)} onChange={(e) => setCustomStrikeCount(Number(e.target.value))}>
                  <option value="6" className="bg-[#0e1628]">ATM ± 3 Strikes (7)</option>
                  <option value="10" className="bg-[#0e1628]">ATM ± 5 Strikes (11)</option>
                  <option value="12" className="bg-[#0e1628]">ATM ± 6 Strikes (13)</option>
                  <option value="16" className="bg-[#0e1628]">ATM ± 8 Strikes (17)</option>
                </Select>
              </div>
            )}
          </div>
        </div>
      </form>

      {/* Selected Strike Prices + Underlying */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] tabular-nums">
        <div className="text-slate-400">
          <strong className="text-slate-200">Selected Strike Prices:</strong>{" "}
          {selectedStrikeLabels.join(", ")}
        </div>
        {data && (
          <div className="text-slate-400">
            Underlying: <strong className="text-white">{data.symbol}</strong> at{" "}
            <strong className="text-white">{formatNumber(data.latest.spot_price)}</strong> • PCR:{" "}
            <strong className="text-sky-400">{data.latest.pcr.toFixed(2)}</strong>
          </div>
        )}
      </div>

      {loading ? (
        <LoadingSkeleton rows={10} />
      ) : error || !data ? (
        <ErrorState message={error || "No Trending OI data."} onRetry={() => setQuery((q) => ({ ...q, nonce: Date.now() }))} />
      ) : (
        <>
          {showGraph && (
            <div className="rounded-lg border border-[#1e2a45] bg-[#0e1628] p-4 shadow-sm">
              <div className="mb-2 text-xs font-semibold text-rose-400 text-center">
                {data.symbol} — Trending OI vs Spot
              </div>
              <OITrendChart data={data.series} height={280} />
            </div>
          )}

          <div className="overflow-hidden rounded-lg border border-[#1e2a45] bg-[#0e1628] shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-[11px] tabular-nums">
                <thead>
                  <tr className="border-b border-[#1e2a45] bg-[#0a1222] text-[10px] font-semibold text-slate-300">
                    <th className="px-2 py-2.5 text-center w-8">#</th>
                    <th className="px-2 py-2.5 text-left whitespace-nowrap">Date</th>
                    <th className="px-2 py-2.5 text-left whitespace-nowrap">Time</th>
                    <th className="px-2 py-2.5 text-right whitespace-nowrap">LTP</th>
                    <th className="px-2 py-2.5 text-center whitespace-nowrap">Day H/L Break</th>
                    <th className="px-2 py-2.5 text-right whitespace-nowrap">Chng. In Call OI</th>
                    <th className="px-2 py-2.5 text-right whitespace-nowrap">Chng. In Put OI</th>
                    <th className="px-2 py-2.5 text-right whitespace-nowrap">Diff. in OI</th>
                    <th className="px-2 py-2.5 text-center whitespace-nowrap">Strength</th>
                    <th className="px-2 py-2.5 text-center whitespace-nowrap">Direction of chng.</th>
                    <th className="px-2 py-2.5 text-right whitespace-nowrap">Chng. In Direction</th>
                    <th className="px-2 py-2.5 text-right whitespace-nowrap">Direction of chng. %</th>
                    <th className="px-2 py-2.5 text-right whitespace-nowrap">Net PCR</th>
                    <th className="px-2 py-2.5 text-center whitespace-nowrap">Day High/Low Diff. in OI</th>
                    <th className="px-2.5 py-2.5 text-center whitespace-nowrap">Sentiment</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1e2a45]/60">
                  {visible.map((r) => (
                    <tr key={r.index} className="hover:bg-[#16223d]/70">
                      <td className="px-2 py-2 text-center text-slate-400">{r.index}</td>
                      <td className="px-2 py-2 text-slate-300 whitespace-nowrap">{r.date}</td>
                      <td className="px-2 py-2 font-semibold text-white whitespace-nowrap">{r.time}</td>
                      <td className="px-2 py-2 text-right font-semibold text-slate-100">{formatNumber(r.ltp)}</td>
                      <td className="px-2 py-2 text-center text-slate-400">{r.hlBreak}</td>
                      <td className="px-2 py-2 text-right text-slate-200">{r.callOiChg.toLocaleString("en-IN")}</td>
                      <td className="px-2 py-2 text-right text-slate-200">{r.putOiChg.toLocaleString("en-IN")}</td>
                      <td className={cn("px-2 py-2 text-right font-semibold", r.diffOi >= 0 ? "text-emerald-400" : "text-rose-400")}>
                        {r.diffOi.toLocaleString("en-IN")}
                      </td>
                      <td className="px-2 py-2 text-center">
                        <StrengthBadge pct={r.strengthPct} dots={r.dotsCount} />
                      </td>
                      <td className="px-2 py-2 text-center">
                        {r.dirDelta >= 0 ? (
                          <span className="inline-flex h-6 w-6 items-center justify-center rounded-[4px] bg-[#22a03c] text-white">
                            <ArrowUp className="h-3.5 w-3.5" strokeWidth={2.75} />
                          </span>
                        ) : (
                          <span className="inline-flex h-6 w-6 items-center justify-center rounded-[4px] bg-[#e53924] text-white">
                            <ArrowDown className="h-3.5 w-3.5" strokeWidth={2.75} />
                          </span>
                        )}
                      </td>
                      <td className={cn("px-2 py-2 text-right font-semibold", r.dirDelta >= 0 ? "text-emerald-400" : "text-rose-400")}>
                        {r.dirDelta.toLocaleString("en-IN")}
                      </td>
                      <td className={cn("px-2 py-2 text-right font-semibold", r.dirDeltaPct >= 0 ? "text-emerald-400" : "text-rose-400")}>
                        {r.dirDeltaPct.toFixed(2)} %
                      </td>
                      <td className="px-2 py-2 text-right font-semibold text-white">{r.pcr.toFixed(2)}</td>
                      <td className="px-2 py-2 text-center text-slate-400">{r.hlDiffOi}</td>
                      <td className="px-2.5 py-2 text-center">
                        <span
                          className={cn(
                            "inline-flex min-w-[66px] justify-center rounded-[4px] px-2.5 py-1 text-[10.5px] font-semibold text-white",
                            r.sentiment === "Bullish"
                              ? "bg-[#22a03c]"
                              : r.sentiment === "Bearish"
                              ? "bg-[#e53924]"
                              : "bg-[#0b3a75]"
                          )}
                        >
                          {r.sentiment}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#1e2a45] bg-[#0a1222] px-4 py-2.5 text-xs text-slate-400">
              <div className="flex items-center gap-2">
                <span>Rows per page:</span>
                <Select value={String(rowsPerPage)} onChange={(e) => { setRowsPerPage(Number(e.target.value)); setPage(1); }} className="h-7 w-16">
                  <option value="25" className="bg-[#0e1628]">25</option>
                  <option value="50" className="bg-[#0e1628]">50</option>
                  <option value="100" className="bg-[#0e1628]">100</option>
                </Select>
              </div>
              <div className="flex items-center gap-4">
                <span className="text-slate-300 tabular-nums">{total === 0 ? "0 - 0 of 0" : `${startIdx + 1} - ${endIdx} of ${total}`}</span>
                <button type="button" disabled={safePage <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="inline-flex items-center gap-1 hover:text-white disabled:opacity-40 cursor-pointer">
                  <ChevronLeft className="h-3.5 w-3.5" /> Previous
                </button>
                <button type="button" disabled={safePage >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} className="inline-flex items-center gap-1 hover:text-white disabled:opacity-40 cursor-pointer">
                  Next <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
