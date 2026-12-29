"use client";

import React, { useEffect, useState } from "react";
import { ArrowDown, ArrowLeftRight, ArrowUp, ChevronLeft, ChevronRight } from "lucide-react";
import { apiFetch, buildQuery } from "@/lib/api";
import { useMarket } from "@/context/MarketContext";
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";
import { ErrorState } from "@/components/common/ErrorState";
import { Select } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { FuturesNameSelect } from "@/components/market/FuturesNameSelect";
import { cn } from "@/lib/utils";
import type { ConnectingDotsResponse, ConnectingDotsRow, SignalDirection } from "@/types/market";
import { getDefaultMarketMode, getDefaultTradingDate } from "@/lib/marketMode";

const SIGNAL_COLUMNS: Array<{
  key: keyof Pick<
    ConnectingDotsRow,
    | "dow_jones"
    | "vix"
    | "volume"
    | "active_strike_iv"
    | "active_strike_oi"
    | "oi_inter"
    | "vwap"
    | "supertrend"
    | "rsi"
    | "price"
    | "daily_trend"
  >;
  label: string;
}> = [
  { key: "dow_jones", label: "Dow Jones" },
  { key: "vix", label: "Vix" },
  { key: "volume", label: "Volume" },
  { key: "active_strike_iv", label: "Active Strike IV" },
  { key: "active_strike_oi", label: "Active Strike SP" },
  { key: "oi_inter", label: "SP Inter." },
  { key: "vwap", label: "VWAP" },
  { key: "supertrend", label: "Supertrend" },
  { key: "rsi", label: "RSI" },
  { key: "price", label: "Price" },
  { key: "daily_trend", label: "Daily Trend" },
];

const INTERVAL_OPTIONS = [
  { value: "1m", label: "1 min" },
  { value: "3m", label: "3 min" },
  { value: "5m", label: "5 min" },
  { value: "15m", label: "15 min" },
  { value: "30m", label: "30 min" },
  { value: "1h", label: "1 hour" },
];

function SignalBox({ dir, title }: { dir: SignalDirection; title?: string }) {
  if (dir === "UP") {
    return (
      <span
        title={title || "Bullish"}
        className="inline-flex h-6 w-7 items-center justify-center rounded-[4px] bg-[#22a03c] text-white shadow-sm"
      >
        <ArrowUp className="h-3.5 w-3.5" strokeWidth={2.75} />
      </span>
    );
  }
  if (dir === "DOWN") {
    return (
      <span
        title={title || "Bearish"}
        className="inline-flex h-6 w-7 items-center justify-center rounded-[4px] bg-[#e53924] text-white shadow-sm"
      >
        <ArrowDown className="h-3.5 w-3.5" strokeWidth={2.75} />
      </span>
    );
  }
  return (
    <span
      title={title || "Neutral"}
      className="inline-flex h-6 w-7 items-center justify-center rounded-[4px] bg-[#0b3a75] text-white shadow-sm"
    >
      <ArrowLeftRight className="h-3.5 w-3.5" strokeWidth={2.5} />
    </span>
  );
}

function TrendPill({ trend }: { trend: ConnectingDotsRow["trend"] }) {
  if (trend === "Ext. Bullish") {
    return (
      <span className="inline-flex min-w-[92px] items-center justify-center gap-1 rounded-[4px] bg-[#22a03c] px-2.5 py-1 text-[11px] font-semibold text-white shadow-sm whitespace-nowrap">
        Ext. Bullish <ArrowUp className="h-3 w-3" strokeWidth={2.75} />
      </span>
    );
  }
  if (trend === "Bullish") {
    return (
      <span className="inline-flex min-w-[82px] items-center justify-center gap-1 rounded-[4px] bg-[#2fb344] px-2.5 py-1 text-[11px] font-semibold text-white shadow-sm whitespace-nowrap">
        Bullish <ArrowUp className="h-3 w-3" strokeWidth={2.75} />
      </span>
    );
  }
  if (trend === "Ext. Bearish") {
    return (
      <span className="inline-flex min-w-[92px] items-center justify-center gap-1 rounded-[4px] bg-[#d62828] px-2.5 py-1 text-[11px] font-semibold text-white shadow-sm whitespace-nowrap">
        Ext. Bearish <ArrowDown className="h-3 w-3" strokeWidth={2.75} />
      </span>
    );
  }
  if (trend === "Bearish") {
    return (
      <span className="inline-flex min-w-[82px] items-center justify-center gap-1 rounded-[4px] bg-[#e53924] px-2.5 py-1 text-[11px] font-semibold text-white shadow-sm whitespace-nowrap">
        Bearish <ArrowDown className="h-3 w-3" strokeWidth={2.75} />
      </span>
    );
  }
  return (
    <span className="inline-flex min-w-[82px] items-center justify-center gap-1 rounded-[4px] bg-[#0b3a75] px-2.5 py-1 text-[11px] font-semibold text-white shadow-sm whitespace-nowrap">
      Neutral <ArrowLeftRight className="h-3 w-3" strokeWidth={2.5} />
    </span>
  );
}

export function ConnectingDotsView() {
  const { setMeta, refreshTick } = useMarket();

  // Draft controls (applied on "Go" click, matching the reference workflow)
  const [mode, setMode] = useState<"live" | "historical">(getDefaultMarketMode);
  const [symbol, setSymbol] = useState<string>("BANKNIFTY");
  const [selectedDate, setSelectedDate] = useState<string>(getDefaultTradingDate);
  const [interval, setInterval] = useState<string>("5m");

  // Active committed query
  const [query, setQuery] = useState({
    mode: getDefaultMarketMode(),
    symbol: "BANKNIFTY",
    date: getDefaultTradingDate(),
    interval: "5m",
    nonce: 0,
  });

  const [rowsPerPage, setRowsPerPage] = useState<number>(25);
  const [page, setPage] = useState<number>(1);
  const [data, setData] = useState<ConnectingDotsResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const qs = buildQuery({
      symbol: query.symbol,
      mode: query.mode,
      date: query.mode === "historical" ? query.date : undefined,
      interval: query.interval,
    });
    apiFetch<ConnectingDotsResponse>(`/connecting-dots${qs}`)
      .then((res) => {
        if (!active) return;
        setError(null);
        setData(res);
        setMeta(res.meta);
        if (res.selected_date && res.selected_date !== query.date && query.mode === "historical") {
          setSelectedDate(res.selected_date);
        }
        setPage(1);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load Connecting Dots.");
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
    setQuery({
      mode,
      symbol,
      date: selectedDate,
      interval,
      nonce: Date.now(),
    });
  };

  const applyFilter = (next: Partial<{ mode: "live" | "historical"; symbol: string; date: string; interval: string }>) => {
    const updatedMode = next.mode ?? mode;
    const updatedSymbol = next.symbol ?? symbol;
    const updatedDate = next.date ?? selectedDate;
    const updatedInterval = next.interval ?? interval;
    setMode(updatedMode);
    setSymbol(updatedSymbol);
    setSelectedDate(updatedDate);
    setInterval(updatedInterval);
    setLoading(true);
    setQuery({
      mode: updatedMode,
      symbol: updatedSymbol,
      date: updatedDate,
      interval: updatedInterval,
      nonce: Date.now(),
    });
  };

  const rows = data?.rows ?? [];
  const totalRows = rows.length;
  const totalPages = Math.max(1, Math.ceil(totalRows / rowsPerPage));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * rowsPerPage;
  const endIdx = Math.min(totalRows, startIdx + rowsPerPage);
  const visibleRows = rows.slice(startIdx, endIdx);

  return (
    <div className="space-y-2">
      {/* Breadcrumb header matching "Connecting Dots | Tool" */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm">
          <h1 className="font-semibold text-white">Connecting Dots</h1>
          <span className="text-slate-600">|</span>
          <span className="text-xs text-slate-400">Tool</span>
        </div>
        {data && (
          <div className="flex flex-wrap items-center gap-2 text-[11px] tabular-nums">
            <span className="rounded border border-[#1e2a45] bg-[#0a1222] px-1.5 py-0.5 text-[10.5px] font-medium text-slate-300">
              {data.selected_date.split("-").reverse().join("-")}
            </span>
            <span className="text-slate-400">
              Latest: <strong className="text-white">{data.summary.latest_trend}</strong>
            </span>
            <span className="text-slate-600">•</span>
            <span className="text-emerald-400">{data.summary.ext_bullish + data.summary.bullish} Bull</span>
            <span className="text-rose-400">{data.summary.ext_bearish + data.summary.bearish} Bear</span>
            <span className="text-sky-400">{data.summary.neutral} Neutral</span>
          </div>
        )}
      </div>

      {/* Filter Bar Card */}
      <form
        onSubmit={handleGo}
        className="rounded-lg border border-[#1e2a45] bg-[#0e1628] px-3 py-2 shadow-sm"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12 lg:items-end">
          {/* Mode radio buttons */}
          <div className="lg:col-span-2">
            <div className="mb-1.5 text-[11px] font-medium text-slate-400">Mode</div>
            <div className="flex h-8 items-center gap-3.5 text-xs">
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-200 whitespace-nowrap">
                <input
                  type="radio"
                  name="cd-mode"
                  value="live"
                  checked={mode === "live"}
                  onChange={() => applyFilter({ mode: "live" })}
                  className="accent-[#e53924]"
                />
                <span>Live data</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-200 whitespace-nowrap">
                <input
                  type="radio"
                  name="cd-mode"
                  value="historical"
                  checked={mode === "historical"}
                  onChange={() => applyFilter({ mode: "historical" })}
                  className="accent-[#e53924]"
                />
                <span>Historical</span>
              </label>
            </div>
          </div>

          {/* Name selector */}
          <div className="lg:col-span-3">
            <label htmlFor="cd-symbol" className="mb-1.5 block text-[11px] font-medium text-slate-400">
              Name
            </label>
            <FuturesNameSelect id="cd-symbol" value={symbol} onChange={(val) => applyFilter({ symbol: val })} />
          </div>

          {/* Date picker */}
          <div className="lg:col-span-3">
            <label htmlFor="cd-date" className="mb-1.5 block text-[11px] font-medium text-slate-400">
              Date
            </label>
            <Input
              id="cd-date"
              type="date"
              value={selectedDate}
              min={data?.min_date || undefined}
              max={data?.max_date || getDefaultTradingDate()}
              disabled={mode === "live"}
              onChange={(e) => {
                const nextDate = e.target.value;
                if (!nextDate) return;
                const minD = data?.min_date;
                const maxD = data?.max_date || getDefaultTradingDate();
                if ((minD && nextDate < minD) || nextDate > maxD) return;
                setSelectedDate(nextDate);
                if (/^\d{4}-\d{2}-\d{2}$/.test(nextDate)) {
                  applyFilter({ mode: "historical", date: nextDate });
                }
              }}
              className="w-full"
            />
          </div>

          {/* Time Interval selector */}
          <div className="lg:col-span-3">
            <label htmlFor="cd-interval" className="mb-1.5 block text-[11px] font-medium text-slate-400">
              Time Interval
            </label>
            <Select
              id="cd-interval"
              className="w-full"
              value={interval}
              onChange={(e) => applyFilter({ interval: e.target.value })}
            >
              {INTERVAL_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value} className="bg-[#0e1628]">
                  {opt.label}
                </option>
              ))}
            </Select>
          </div>

          {/* Actions -> Go button */}
          <div className="lg:col-span-1">
            <div className="mb-1.5 text-[11px] font-medium text-slate-400">Actions</div>
            <button
              type="submit"
              className="h-8 w-full rounded-[4px] bg-[#c92a1d] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#b02216] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-rose-400 cursor-pointer"
            >
              Go
            </button>
          </div>
        </div>
      </form>

      {/* Matrix Table Card */}
      {loading ? (
        <LoadingSkeleton rows={10} />
      ) : error || !data ? (
        <ErrorState
          message={error || "No Connecting Dots data available."}
          onRetry={() => setQuery((q) => ({ ...q, nonce: Date.now() }))}
        />
      ) : (
        <div className="flex flex-col overflow-hidden rounded-lg border border-[#1e2a45] bg-[#0e1628] shadow-sm">
          {/* Fixed-height independent scroll container (header stays sticky, pagination stays pinned below) */}
          <div className="h-[calc(100vh-260px)] min-h-[340px] max-h-[680px] overflow-auto overscroll-contain">
            <table className="w-full border-separate border-spacing-0 text-center text-xs tabular-nums">
              <thead className="sticky top-0 z-10">
                <tr className="text-[11px] font-semibold text-slate-300">
                  <th className="sticky top-0 z-10 w-10 border-b border-[#1e2a45] bg-[#0a1222] px-2.5 py-3 text-center">
                    #
                  </th>
                  <th className="sticky top-0 z-10 border-b border-[#1e2a45] bg-[#0a1222] px-3 py-3 text-left whitespace-nowrap">
                    Date Time
                  </th>
                  <th className="sticky top-0 z-10 border-b border-[#1e2a45] bg-[#0a1222] px-3 py-3 text-center whitespace-nowrap">
                    Trend
                  </th>
                  {SIGNAL_COLUMNS.map((col) => (
                    <th
                      key={col.key}
                      className="sticky top-0 z-10 border-b border-[#1e2a45] bg-[#0a1222] px-2.5 py-3 text-center whitespace-nowrap"
                    >
                      {col.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visibleRows.map((row) => {
                  const isExtBull = row.trend === "Ext. Bullish";
                  const isExtBear = row.trend === "Ext. Bearish";
                  return (
                    <tr
                      key={`${row.index}-${row.date_time}`}
                      className={cn(
                        "transition-colors hover:bg-[#172340]/80",
                        isExtBull && "bg-emerald-500/12",
                        isExtBear && "bg-rose-500/12"
                      )}
                    >
                      <td className="border-b border-[#1e2a45]/60 px-2.5 py-2 text-[11px] text-slate-400">
                        {row.index}
                      </td>
                      <td className="border-b border-[#1e2a45]/60 px-3 py-2 text-left text-[11px] font-medium text-slate-200 whitespace-nowrap">
                        {row.date_time}
                      </td>
                      <td className="border-b border-[#1e2a45]/60 px-3 py-2 text-center">
                        <TrendPill trend={row.trend} />
                      </td>
                      {SIGNAL_COLUMNS.map((col) => {
                        const note =
                          col.key === "rsi"
                            ? row.notes.rsi
                            : col.key === "price"
                            ? row.notes.price
                            : row.notes.summary;
                        return (
                          <td key={col.key} className="border-b border-[#1e2a45]/60 px-2.5 py-2 text-center">
                            <SignalBox dir={row[col.key]} title={`${col.label}: ${row[col.key]} (${note})`} />
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pinned Pagination Footer */}
          <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 border-t border-[#1e2a45] bg-[#0a1222] px-4 py-2.5 text-xs text-slate-400">
            <div className="flex items-center gap-2">
              <span>Rows per page:</span>
              <Select
                value={String(rowsPerPage)}
                onChange={(e) => {
                  setRowsPerPage(Number(e.target.value));
                  setPage(1);
                }}
                aria-label="Rows per page"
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
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Previous
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-slate-300 hover:bg-[#141f38] disabled:opacity-40 cursor-pointer"
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Signals Legend Card */}
      <div className="rounded-lg border border-[#1e2a45] bg-[#0e1628] px-3 py-2 shadow-sm">
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-white">
          <span className="text-xs font-semibold text-slate-200 mr-1">Signals:</span>
          <span className="inline-flex items-center gap-1 rounded-[4px] bg-[#22a03c] px-2 py-0.5">
            Ext. Bullish <ArrowUp className="h-3 w-3" strokeWidth={2.75} />
          </span>
          <span className="inline-flex items-center gap-1 rounded-[4px] bg-[#e53924] px-2 py-0.5">
            Ext. Bearish <ArrowDown className="h-3 w-3" strokeWidth={2.75} />
          </span>
          <span className="inline-flex items-center gap-1 rounded-[4px] bg-[#2fb344] px-2 py-0.5">
            <ArrowUp className="h-3 w-3" strokeWidth={2.75} /> Bullish
          </span>
          <span className="inline-flex items-center gap-1 rounded-[4px] bg-[#e53924] px-2 py-0.5">
            <ArrowDown className="h-3 w-3" strokeWidth={2.75} /> Bearish
          </span>
          <span className="inline-flex items-center gap-1 rounded-[4px] bg-[#0b3a75] px-2 py-0.5">
            <ArrowLeftRight className="h-3 w-3" strokeWidth={2.5} /> Neutral
          </span>
        </div>
      </div>
    </div>
  );
}
