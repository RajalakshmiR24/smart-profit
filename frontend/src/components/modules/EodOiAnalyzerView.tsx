"use client";

import React, { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { apiFetch, buildQuery } from "@/lib/api";
import { useMarket } from "@/context/MarketContext";
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";
import { ErrorState } from "@/components/common/ErrorState";
import { Select } from "@/components/ui/select";
import { formatCompact, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { DataMeta } from "@/types/market";

interface EodRow {
  index: number;
  date: string;
  iso_date: string;
  total_oi: number;
  day_open: number;
  day_high: number;
  day_low: number;
  volume: number;
  ltp: number;
  day_range: number;
  day_range_pct: number;
  ltp_change: number;
  oi_change: number;
  ltp_change_pct: number;
  oi_change_pct: number;
  cumulative_oi_chg: number;
  interpretation: string;
}

interface EodResponse {
  symbol: string;
  expiry_type: string;
  total_rows: number;
  rows: EodRow[];
  meta: DataMeta;
}

function EodInterpPill({ label }: { label: string }) {
  const low = label.toLowerCase();
  if (low.includes("long build")) {
    return <span className="inline-flex min-w-[104px] justify-center rounded-[4px] bg-[#22a03c] px-2 py-1 text-[10.5px] font-semibold text-white whitespace-nowrap">Long Build Up</span>;
  }
  if (low.includes("short cover")) {
    return <span className="inline-flex min-w-[104px] justify-center rounded-[4px] bg-[#0b3a75] px-2 py-1 text-[10.5px] font-semibold text-white whitespace-nowrap">Short Covering</span>;
  }
  if (low.includes("short build")) {
    return <span className="inline-flex min-w-[104px] justify-center rounded-[4px] bg-[#e53924] px-2 py-1 text-[10.5px] font-semibold text-white whitespace-nowrap">Short Build Up</span>;
  }
  return <span className="inline-flex min-w-[104px] justify-center rounded-[4px] bg-[#f59e0b] px-2 py-1 text-[10.5px] font-semibold text-[#0b1222] whitespace-nowrap">Long Unwinding</span>;
}

export function EodOiAnalyzerView() {
  const { setMeta, refreshTick } = useMarket();
  const [symbol, setSymbol] = useState("BANKNIFTY");
  const [expiryType, setExpiryType] = useState<"current" | "next">("current");
  const [query, setQuery] = useState({
    symbol: "BANKNIFTY",
    expiryType: "current" as "current" | "next",
    nonce: 0,
  });

  const [showChart, setShowChart] = useState(false);
  const [showCumulative, setShowCumulative] = useState(false);
  const [showRange, setShowRange] = useState(true);
  const [rowsPerPage, setRowsPerPage] = useState(25);
  const [page, setPage] = useState(1);

  const [data, setData] = useState<EodResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const qs = buildQuery({ symbol: query.symbol, expiry_type: query.expiryType, days: 45 });
    apiFetch<EodResponse>(`/eod-oi-analyzer${qs}`)
      .then((res) => {
        if (!active) return;
        setError(null);
        setData(res);
        setMeta(res.meta);
        setPage(1);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load EOD OI Analyzer.");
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
    setQuery({ symbol, expiryType, nonce: Date.now() });
  };

  const rows = data?.rows ?? [];
  const total = rows.length;
  const totalPages = Math.max(1, Math.ceil(total / rowsPerPage));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * rowsPerPage;
  const endIdx = Math.min(total, startIdx + rowsPerPage);
  const visible = rows.slice(startIdx, endIdx);

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-sm">
        <h1 className="font-semibold text-white">EOD Oi Analyzer</h1>
        <span className="text-slate-600">|</span>
        <span className="text-xs text-slate-400">Futures Analysis</span>
      </div>

      {/* Filter Bar with exact 3 checkboxes */}
      <form onSubmit={handleGo} className="rounded-lg border border-[#1e2a45] bg-[#0e1628] px-4 py-3 shadow-sm">
        <div className="flex flex-wrap items-end gap-4">
          <div className="w-44">
            <label htmlFor="eod-symbol" className="mb-1.5 block text-[11px] font-medium text-slate-400">Name</label>
            <Select id="eod-symbol" className="w-full" value={symbol} onChange={(e) => setSymbol(e.target.value)}>
              <option value="NIFTY" className="bg-[#0e1628]">NIFTY</option>
              <option value="BANKNIFTY" className="bg-[#0e1628]">BANKNIFTY</option>
              <option value="FINNIFTY" className="bg-[#0e1628]">FINNIFTY</option>
              <option value="MIDCPNIFTY" className="bg-[#0e1628]">MIDCPNIFTY</option>
            </Select>
          </div>

          <div className="w-44">
            <label htmlFor="eod-expiry" className="mb-1.5 block text-[11px] font-medium text-slate-400">Expiry</label>
            <Select id="eod-expiry" className="w-full" value={expiryType} onChange={(e) => setExpiryType(e.target.value as "current" | "next")}>
              <option value="current" className="bg-[#0e1628]">Current Month</option>
              <option value="next" className="bg-[#0e1628]">Next Month</option>
            </Select>
          </div>

          <div>
            <div className="mb-1.5 text-[11px] font-medium text-slate-400">Actions</div>
            <button type="submit" className="h-8 rounded-[4px] bg-[#c92a1d] px-5 text-xs font-semibold text-white hover:bg-[#b02216] cursor-pointer">
              Go
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-4 pb-1.5 text-xs text-slate-300">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={showChart} onChange={(e) => setShowChart(e.target.checked)} className="accent-[#e53924]" />
              <span>Show chart data</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={showCumulative} onChange={(e) => setShowCumulative(e.target.checked)} className="accent-[#e53924]" />
              <span>Show Cumulative Oi</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={showRange} onChange={(e) => setShowRange(e.target.checked)} className="accent-[#e53924]" />
              <span>Show Range Data</span>
            </label>
          </div>
        </div>
      </form>

      {loading ? (
        <LoadingSkeleton rows={10} />
      ) : error || !data ? (
        <ErrorState message={error || "No EOD OI data."} onRetry={() => setQuery((q) => ({ ...q, nonce: Date.now() }))} />
      ) : (
        <>
          {showChart && (
            <div className="rounded-lg border border-[#1e2a45] bg-[#0e1628] p-4 shadow-sm">
              <div className="mb-2 text-xs font-semibold text-slate-200">
                {data.symbol} — EOD Total OI vs LTP Trend
              </div>
              <div style={{ width: "100%", height: 280 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={[...data.rows].reverse()}>
                    <CartesianGrid stroke="#1b2640" strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="date" tick={{ fill: "#8b9bb8", fontSize: 10 }} />
                    <YAxis yAxisId="oi" tickFormatter={(v) => formatCompact(Number(v))} tick={{ fill: "#8b9bb8", fontSize: 10 }} width={60} />
                    <YAxis yAxisId="p" orientation="right" domain={["auto", "auto"]} tick={{ fill: "#38bdf8", fontSize: 10 }} width={58} />
                    <Tooltip contentStyle={{ backgroundColor: "#0a1120", border: "1px solid #2a3b60", fontSize: "11px" }} />
                    <Legend wrapperStyle={{ fontSize: "11px" }} />
                    <Bar yAxisId="oi" dataKey="total_oi" name="Total OI" fill="#2563eb" fillOpacity={0.4} maxBarSize={18} />
                    <Line yAxisId="p" type="monotone" dataKey="ltp" name="LTP" stroke="#38bdf8" strokeWidth={2} dot={false} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          <div className="overflow-hidden rounded-lg border border-[#1e2a45] bg-[#0e1628] shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs tabular-nums">
                <thead>
                  <tr className="border-b border-[#1e2a45] bg-[#0a1222] text-[10.5px] font-semibold text-slate-300">
                    <th className="px-2 py-3 text-center w-9">#</th>
                    <th className="px-2.5 py-3 text-left whitespace-nowrap">Date</th>
                    <th className="px-2.5 py-3 text-right whitespace-nowrap">Total OI</th>
                    {showCumulative && (
                      <th className="px-2.5 py-3 text-right whitespace-nowrap">Cum. OI Chg</th>
                    )}
                    <th className="px-2 py-3 text-right whitespace-nowrap">Day Open</th>
                    <th className="px-2 py-3 text-right whitespace-nowrap">Day High</th>
                    <th className="px-2 py-3 text-right whitespace-nowrap">Day Low</th>
                    <th className="px-2 py-3 text-right whitespace-nowrap">Volume</th>
                    <th className="px-2 py-3 text-right whitespace-nowrap">LTP</th>
                    {showRange && (
                      <th className="px-2.5 py-3 text-right whitespace-nowrap">Day Range</th>
                    )}
                    <th className="px-2 py-3 text-right whitespace-nowrap">LTP Change</th>
                    <th className="px-2 py-3 text-right whitespace-nowrap">OI Change</th>
                    <th className="px-2 py-3 text-right whitespace-nowrap">% Chng. in LTP</th>
                    <th className="px-2 py-3 text-right whitespace-nowrap">% Chng. in OI</th>
                    <th className="px-2.5 py-3 text-center whitespace-nowrap">OI Interpretation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1e2a45]/60">
                  {visible.map((row) => (
                    <tr key={row.date} className="hover:bg-[#16223d]/70">
                      <td className="px-2 py-2 text-center text-slate-400 text-[11px]">{row.index}</td>
                      <td className="px-2.5 py-2 font-semibold text-white whitespace-nowrap">{row.date}</td>
                      <td className="px-2.5 py-2 text-right text-slate-200">{row.total_oi.toLocaleString("en-IN")}</td>
                      {showCumulative && (
                        <td className={cn("px-2.5 py-2 text-right font-medium", row.cumulative_oi_chg >= 0 ? "text-emerald-400" : "text-rose-400")}>
                          {row.cumulative_oi_chg.toLocaleString("en-IN")}
                        </td>
                      )}
                      <td className="px-2 py-2 text-right text-slate-300">{formatNumber(row.day_open, 1)}</td>
                      <td className="px-2 py-2 text-right text-slate-300">{formatNumber(row.day_high, 1)}</td>
                      <td className="px-2 py-2 text-right text-slate-300">{formatNumber(row.day_low, 1)}</td>
                      <td className="px-2 py-2 text-right text-slate-300">{row.volume.toLocaleString("en-IN")}</td>
                      <td className="px-2 py-2 text-right font-bold text-white">{formatNumber(row.ltp)}</td>
                      {showRange && (
                        <td className="px-2.5 py-2 text-right text-slate-200 whitespace-nowrap">
                          {row.day_range.toFixed(1)} <span className="text-slate-400">({row.day_range_pct.toFixed(2)} %)</span>
                        </td>
                      )}
                      <td className={cn("px-2 py-2 text-right font-medium", row.ltp_change >= 0 ? "text-emerald-400" : "text-rose-400")}>
                        {formatNumber(row.ltp_change)}
                      </td>
                      <td className="px-2 py-2 text-right text-slate-200">{row.oi_change.toLocaleString("en-IN")}</td>
                      <td className={cn("px-2 py-2 text-right font-medium", row.ltp_change_pct >= 0 ? "text-emerald-400" : "text-rose-400")}>
                        {row.ltp_change_pct.toFixed(2)} %
                      </td>
                      <td className={cn("px-2 py-2 text-right font-semibold", row.oi_change_pct >= 0 ? "text-emerald-400" : "text-rose-400")}>
                        {row.oi_change_pct.toFixed(2)} %
                      </td>
                      <td className="px-2.5 py-2 text-center"><EodInterpPill label={row.interpretation} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#1e2a45] bg-[#0a1222] px-4 py-2.5 text-xs text-slate-400">
              <div className="flex items-center gap-2">
                <span>Rows per page:</span>
                <Select
                  value={String(rowsPerPage)}
                  onChange={(e) => {
                    setRowsPerPage(Number(e.target.value));
                    setPage(1);
                  }}
                  className="h-7 w-16"
                >
                  <option value="10" className="bg-[#0e1628]">10</option>
                  <option value="25" className="bg-[#0e1628]">25</option>
                  <option value="50" className="bg-[#0e1628]">50</option>
                </Select>
              </div>
              <div className="flex items-center gap-4">
                <span className="text-slate-300 tabular-nums">
                  {total === 0 ? "0 - 0 of 0" : `${startIdx + 1} - ${endIdx} of ${total}`}
                </span>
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

