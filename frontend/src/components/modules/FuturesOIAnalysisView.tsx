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
import type { DataMeta } from "@/types/market";

interface FuturesAnalysisRow {
  index: number;
  date_time: string;
  time: string;
  timestamp: string;
  unix_time: number;
  total_oi: number;
  total_chg_oi: number;
  day_high: number;
  day_low: number;
  level_break: string;
  volume: number;
  open: number;
  high: number;
  low: number;
  close: number;
  ltp: number;
  ltp_change: number;
  oi_change: number;
  interpretation: string;
}

export interface FuturesAnalysisResponse {
  mode: "live" | "historical";
  symbol: string;
  expiry_type: string;
  selected_date: string;
  interval: string;
  day_high: number;
  day_low: number;
  total_rows: number;
  rows: FuturesAnalysisRow[];
  chart_series: FuturesAnalysisRow[];
  meta: DataMeta;
}

function InterpBadge({ label }: { label: string }) {
  const low = label.toLowerCase();
  if (low.includes("long build")) {
    return (
      <span className="inline-flex min-w-[116px] items-center justify-center gap-1 rounded-[4px] bg-[#22a03c] px-2 py-1 text-[11px] font-semibold text-white whitespace-nowrap">
        Long Build Up <ArrowUp className="h-3 w-3" strokeWidth={2.75} />
      </span>
    );
  }
  if (low.includes("short cover")) {
    return (
      <span className="inline-flex min-w-[116px] items-center justify-center gap-1 rounded-[4px] bg-[#0b3a75] px-2 py-1 text-[11px] font-semibold text-white whitespace-nowrap">
        Short Covering <ArrowUp className="h-3 w-3" strokeWidth={2.75} />
      </span>
    );
  }
  if (low.includes("short build")) {
    return (
      <span className="inline-flex min-w-[116px] items-center justify-center gap-1 rounded-[4px] bg-[#e53924] px-2 py-1 text-[11px] font-semibold text-white whitespace-nowrap">
        Short Build Up <ArrowDown className="h-3 w-3" strokeWidth={2.75} />
      </span>
    );
  }
  return (
    <span className="inline-flex min-w-[116px] items-center justify-center gap-1 rounded-[4px] bg-[#f59e0b] px-2 py-1 text-[11px] font-semibold text-[#0b1222] whitespace-nowrap">
      Long Unwinding <ArrowDown className="h-3 w-3" strokeWidth={2.75} />
    </span>
  );
}

function LevelBreakBadge({ value }: { value: string }) {
  if (!value || value === "-") return <span className="text-slate-500">-</span>;
  const isHigh = value.startsWith("D.H.B.");
  return (
    <span
      className={cn(
        "inline-flex items-center justify-center gap-1 rounded-[4px] px-2 py-1 text-[10.5px] font-semibold text-white whitespace-nowrap tabular-nums",
        isHigh ? "bg-[#22a03c]" : "bg-[#e53924]"
      )}
    >
      {value}
      {isHigh ? <ArrowUp className="h-3 w-3" strokeWidth={2.75} /> : <ArrowDown className="h-3 w-3" strokeWidth={2.75} />}
    </span>
  );
}

export function FuturesOIAnalysisView() {
  const { setMeta, refreshTick } = useMarket();
  const [mode, setMode] = useState<"live" | "historical">("historical");
  const [symbol, setSymbol] = useState("BANKNIFTY");
  const [expiryType, setExpiryType] = useState<"current" | "next">("current");
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [interval, setInterval] = useState("5m");

  const [query, setQuery] = useState({
    mode: "historical" as "live" | "historical",
    symbol: "BANKNIFTY",
    expiryType: "current" as "current" | "next",
    date: new Date().toISOString().slice(0, 10),
    interval: "5m",
    nonce: 0,
  });

  const [rowsPerPage, setRowsPerPage] = useState(25);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<FuturesAnalysisResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const qs = buildQuery({
      symbol: query.symbol,
      mode: query.mode,
      expiry_type: query.expiryType,
      date: query.mode === "historical" ? query.date : undefined,
      interval: query.interval,
    });
    apiFetch<FuturesAnalysisResponse>(`/futures-analysis${qs}`)
      .then((res) => {
        if (!active) return;
        setError(null);
        setData(res);
        setMeta(res.meta);
        setPage(1);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load Futures OI Analysis.");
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
    setQuery({ mode, symbol, expiryType, date: selectedDate, interval, nonce: Date.now() });
  };

  const rows = data?.rows ?? [];
  const totalRows = rows.length;
  const totalPages = Math.max(1, Math.ceil(totalRows / rowsPerPage));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * rowsPerPage;
  const endIdx = Math.min(totalRows, startIdx + rowsPerPage);
  const visibleRows = rows.slice(startIdx, endIdx);

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-sm">
        <h1 className="font-semibold text-white">Oi Analysis</h1>
        <span className="text-slate-600">|</span>
        <span className="text-xs text-slate-400">Futures Analysis</span>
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
                <input
                  type="radio"
                  name="fa-mode"
                  checked={mode === "live"}
                  onChange={() => setMode("live")}
                  className="accent-[#e53924]"
                />
                <span>Live data</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-200 whitespace-nowrap">
                <input
                  type="radio"
                  name="fa-mode"
                  checked={mode === "historical"}
                  onChange={() => setMode("historical")}
                  className="accent-[#e53924]"
                />
                <span>Historical</span>
              </label>
            </div>
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="fa-symbol" className="mb-1.5 block text-[11px] font-medium text-slate-400">Name</label>
            <Select id="fa-symbol" className="w-full" value={symbol} onChange={(e) => setSymbol(e.target.value)}>
              <option value="NIFTY" className="bg-[#0e1628]">NIFTY</option>
              <option value="BANKNIFTY" className="bg-[#0e1628]">BANKNIFTY</option>
              <option value="FINNIFTY" className="bg-[#0e1628]">FINNIFTY</option>
              <option value="MIDCPNIFTY" className="bg-[#0e1628]">MIDCPNIFTY</option>
            </Select>
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="fa-expiry" className="mb-1.5 block text-[11px] font-medium text-slate-400">Expiry</label>
            <Select
              id="fa-expiry"
              className="w-full"
              value={expiryType}
              onChange={(e) => setExpiryType(e.target.value as "current" | "next")}
            >
              <option value="current" className="bg-[#0e1628]">Current Month</option>
              <option value="next" className="bg-[#0e1628]">Next Month</option>
            </Select>
          </div>

          <div className="lg:col-span-3">
            <label htmlFor="fa-date" className="mb-1.5 block text-[11px] font-medium text-slate-400">Date</label>
            <Input
              id="fa-date"
              type="date"
              value={selectedDate}
              disabled={mode === "live"}
              onChange={(e) => setSelectedDate(e.target.value)}
            />
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="fa-interval" className="mb-1.5 block text-[11px] font-medium text-slate-400">Time Interval</label>
            <Select id="fa-interval" className="w-full" value={interval} onChange={(e) => setInterval(e.target.value)}>
              <option value="1m" className="bg-[#0e1628]">1 min</option>
              <option value="3m" className="bg-[#0e1628]">3 min</option>
              <option value="5m" className="bg-[#0e1628]">5 min</option>
              <option value="15m" className="bg-[#0e1628]">15 min</option>
              <option value="30m" className="bg-[#0e1628]">30 min</option>
            </Select>
          </div>

          <div className="lg:col-span-1">
            <div className="mb-1.5 text-[11px] font-medium text-slate-400">Actions</div>
            <button
              type="submit"
              className="h-8 w-full rounded-[4px] bg-[#c92a1d] px-3 text-xs font-semibold text-white hover:bg-[#b02216] cursor-pointer"
            >
              Go
            </button>
          </div>
        </div>
      </form>

      <div className="text-right text-[11px] text-slate-400">
        Data last Updated At: {data ? data.meta.market_session.exchange_time : "-"}
      </div>

      {loading ? (
        <LoadingSkeleton rows={10} />
      ) : error || !data ? (
        <ErrorState message={error || "No futures analysis data."} onRetry={() => setQuery((q) => ({ ...q, nonce: Date.now() }))} />
      ) : (
        <div className="overflow-hidden rounded-lg border border-[#1e2a45] bg-[#0e1628] shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs tabular-nums">
              <thead>
                <tr className="border-b border-[#1e2a45] bg-[#0a1222] text-[11px] font-semibold text-slate-300">
                  <th className="px-2.5 py-3 text-center w-9">#</th>
                  <th className="px-3 py-3 text-left whitespace-nowrap">Date Time</th>
                  <th className="px-3 py-3 text-right whitespace-nowrap">Total OI</th>
                  <th className="px-3 py-3 text-right whitespace-nowrap">Total Chng. In OI</th>
                  <th className="px-3 py-3 text-right whitespace-nowrap">Day High</th>
                  <th className="px-3 py-3 text-right whitespace-nowrap">Day Low</th>
                  <th className="px-3 py-3 text-center whitespace-nowrap">Level Break</th>
                  <th className="px-3 py-3 text-right whitespace-nowrap">Volume</th>
                  <th className="px-3 py-3 text-right whitespace-nowrap">LTP</th>
                  <th className="px-3 py-3 text-right whitespace-nowrap">LTP Change</th>
                  <th className="px-3 py-3 text-right whitespace-nowrap">OI Change</th>
                  <th className="px-3 py-3 text-center whitespace-nowrap">OI Interpretation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1e2a45]/60">
                {visibleRows.map((row) => (
                  <tr key={row.index} className="hover:bg-[#16223d]/80 transition-colors">
                    <td className="px-2.5 py-2 text-center text-slate-400 text-[11px]">{row.index}</td>
                    <td className="px-3 py-2 font-semibold text-slate-100 whitespace-nowrap text-[11px]">{row.date_time}</td>
                    <td className="px-3 py-2 text-right text-slate-200">{row.total_oi.toLocaleString("en-IN")}</td>
                    <td className="px-3 py-2 text-right text-slate-300">{row.total_chg_oi.toLocaleString("en-IN")}</td>
                    <td className="px-3 py-2 text-right text-slate-200">{formatNumber(row.day_high)}</td>
                    <td className="px-3 py-2 text-right text-slate-200">{formatNumber(row.day_low)}</td>
                    <td className="px-3 py-2 text-center"><LevelBreakBadge value={row.level_break} /></td>
                    <td className="px-3 py-2 text-right text-slate-200">{row.volume.toLocaleString("en-IN")}</td>
                    <td className="px-3 py-2 text-right font-bold text-white">{formatNumber(row.ltp)}</td>
                    <td className={cn("px-3 py-2 text-right font-medium", row.ltp_change >= 0 ? "text-emerald-400" : "text-rose-400")}>
                      {formatNumber(row.ltp_change)}
                    </td>
                    <td className={cn("px-3 py-2 text-right font-medium", row.oi_change >= 0 ? "text-emerald-400" : "text-rose-400")}>
                      {row.oi_change.toLocaleString("en-IN")}
                    </td>
                    <td className="px-3 py-2 text-center"><InterpBadge label={row.interpretation} /></td>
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
              <span className="tabular-nums text-slate-300">
                {totalRows === 0 ? "0 - 0 of 0" : `${startIdx + 1} - ${endIdx} of ${totalRows}`}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-slate-300 hover:bg-[#141f38] disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="h-3.5 w-3.5" /> Previous
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-slate-300 hover:bg-[#141f38] disabled:opacity-40 cursor-pointer"
                >
                  Next <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

