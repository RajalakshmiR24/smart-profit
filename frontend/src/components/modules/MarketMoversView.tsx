"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, BarChart2, ChevronLeft, ChevronRight } from "lucide-react";
import { apiFetch, buildQuery } from "@/lib/api";
import { useMarket } from "@/context/MarketContext";
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";
import { ErrorState } from "@/components/common/ErrorState";
import { Select } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { DataMeta } from "@/types/market";
import { getDefaultMarketMode, getDefaultTradingDate } from "@/lib/marketMode";

interface MoverRow {
  index: number;
  name: string;
  ltp: number;
  ltp_chng_pct: number;
  oi_chng_pct: number;
  min_bo_days: string;
  ohl: string;
  oi_int: "L.B." | "S.C." | "L.U." | "S.B.";
}

interface HighLowItem {
  time: string;
  name: string;
  min_bo: string;
  ltp: number;
  ltp_chng_pct: number;
  oi_tag: string;
  direction: "UP" | "DOWN";
}

interface MarketMoversResponse {
  mode: "live" | "historical";
  asset: string;
  expiry_type: string;
  selected_date: string;
  gainers: MoverRow[];
  losers: MoverRow[];
  new_high_low: HighLowItem[];
  meta: DataMeta;
}

function OiIntPill({ code }: { code: MoverRow["oi_int"] }) {
  if (code === "L.B.") {
    return (
      <span className="inline-flex min-w-[54px] items-center justify-center gap-0.5 rounded-[4px] bg-[#22a03c] px-2 py-0.5 text-[10.5px] font-bold text-white">
        <ArrowUp className="h-2.5 w-2.5" strokeWidth={2.75} /> L.B.
      </span>
    );
  }
  if (code === "S.C.") {
    return (
      <span className="inline-flex min-w-[54px] items-center justify-center gap-0.5 rounded-[4px] bg-[#0b3a75] px-2 py-0.5 text-[10.5px] font-bold text-white">
        <ArrowUp className="h-2.5 w-2.5" strokeWidth={2.75} /> S.C.
      </span>
    );
  }
  if (code === "S.B.") {
    return (
      <span className="inline-flex min-w-[54px] items-center justify-center gap-0.5 rounded-[4px] bg-[#e53924] px-2 py-0.5 text-[10.5px] font-bold text-white">
        <ArrowDown className="h-2.5 w-2.5" strokeWidth={2.75} /> S.B.
      </span>
    );
  }
  return (
    <span className="inline-flex min-w-[54px] items-center justify-center gap-0.5 rounded-[4px] bg-[#f59e0b] px-2 py-0.5 text-[10.5px] font-bold text-[#0b1222]">
      <ArrowDown className="h-2.5 w-2.5" strokeWidth={2.75} /> L.U.
    </span>
  );
}

function MoversTableCard({ title, rows, isGain }: { title: string; rows: MoverRow[]; isGain: boolean }) {
  const [rowsPerPage, setRowsPerPage] = useState(8);
  const [page, setPage] = useState(1);
  const [filterMode, setFilterMode] = useState<"ALL" | "L.B." | "S.C." | "S.B." | "L.U.">("ALL");

  const filtered = filterMode === "ALL" ? rows : rows.filter((r) => r.oi_int === filterMode);
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / rowsPerPage));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * rowsPerPage;
  const endIdx = Math.min(total, startIdx + rowsPerPage);
  const visible = filtered.slice(startIdx, endIdx);

  return (
    <div className="overflow-hidden rounded-lg border border-[#1e2a45] bg-[#0e1628] shadow-sm">
      <div className="flex items-center justify-between border-b border-[#1e2a45] px-4 py-2.5">
        <h2 className="text-sm font-semibold text-slate-100">{title}</h2>
        <Select
          value={filterMode}
          onChange={(e) => {
            setFilterMode(e.target.value as typeof filterMode);
            setPage(1);
          }}
          className="h-6 text-[11px]"
          aria-label={`Filter ${title}`}
        >
          <option value="ALL" className="bg-[#0e1628]">Filter: All</option>
          <option value="L.B." className="bg-[#0e1628]">L.B. Only</option>
          <option value="S.C." className="bg-[#0e1628]">S.C. Only</option>
          <option value="S.B." className="bg-[#0e1628]">S.B. Only</option>
          <option value="L.U." className="bg-[#0e1628]">L.U. Only</option>
        </Select>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-xs tabular-nums">
          <thead>
            <tr className="border-b border-[#1e2a45] bg-[#0a1222] text-[10.5px] font-semibold text-slate-400">
              <th className="px-2 py-2 text-center w-8">#</th>
              <th className="px-2.5 py-2 text-left">Name</th>
              <th className="px-2 py-2 text-center">Chart</th>
              <th className="px-2 py-2 text-right">LTP</th>
              <th className="px-2 py-2 text-right whitespace-nowrap">LTP Chng. %</th>
              <th className="px-2 py-2 text-right whitespace-nowrap">SP Chng. %</th>
              <th className="px-2 py-2 text-center whitespace-nowrap">Min. B.O. Days</th>
              <th className="px-2 py-2 text-center">O=H/L</th>
              <th className="px-2.5 py-2 text-center">Sp Int.</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1e2a45]/60">
            {visible.map((row) => (
              <tr key={row.name} className="hover:bg-[#16223d]/70">
                <td className="px-2 py-1.5 text-center text-slate-400 text-[11px]">{row.index}</td>
                <td className="px-2.5 py-1.5 font-semibold text-slate-100 whitespace-nowrap">{row.name}</td>
                <td className="px-2 py-1.5 text-center">
                  <Link href="/oi-charts" title={`Open ${row.name} chart`} className="inline-flex text-slate-400 hover:text-sky-400">
                    <BarChart2 className="h-3.5 w-3.5" />
                  </Link>
                </td>
                <td className="px-2 py-1.5 text-right text-slate-200">{formatNumber(row.ltp)}</td>
                <td className={cn("px-2 py-1.5 text-right font-semibold", isGain ? "text-emerald-400" : "text-rose-400")}>
                  {row.ltp_chng_pct.toFixed(2)} %
                </td>
                <td className={cn("px-2 py-1.5 text-right font-medium", row.oi_chng_pct >= 0 ? "text-emerald-400" : "text-rose-400")}>
                  {row.oi_chng_pct.toFixed(2)} %
                </td>
                <td className={cn("px-2 py-1.5 text-center text-[11px] whitespace-nowrap", isGain ? "text-emerald-300" : "text-rose-300")}>
                  {row.min_bo_days}
                </td>
                <td className="px-2 py-1.5 text-center text-slate-300 text-[11px]">{row.ohl}</td>
                <td className="px-2.5 py-1.5 text-center"><OiIntPill code={row.oi_int} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#1e2a45] bg-[#0a1222] px-3 py-2 text-[11px] text-slate-400">
        <div className="flex items-center gap-1.5">
          <span>Rows per page:</span>
          <Select
            value={String(rowsPerPage)}
            onChange={(e) => {
              setRowsPerPage(Number(e.target.value));
              setPage(1);
            }}
            className="h-6 w-14 text-[11px]"
          >
            <option value="8" className="bg-[#0e1628]">8</option>
            <option value="16" className="bg-[#0e1628]">16</option>
          </Select>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-slate-300 tabular-nums">
            {total === 0 ? "0 - 0 of 0" : `${startIdx + 1} - ${endIdx} of ${total}`}
          </span>
          <button type="button" disabled={safePage <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="inline-flex items-center gap-0.5 hover:text-white disabled:opacity-40 cursor-pointer">
            <ChevronLeft className="h-3 w-3" /> Previous
          </button>
          <button type="button" disabled={safePage >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} className="inline-flex items-center gap-0.5 hover:text-white disabled:opacity-40 cursor-pointer">
            Next <ChevronRight className="h-3 w-3" />
          </button>
        </div>
      </div>
    </div>
  );
}

export function MarketMoversView() {
  const { setMeta, refreshTick } = useMarket();
  const [mode, setMode] = useState<"live" | "historical">(getDefaultMarketMode);
  const [asset, setAsset] = useState("ALL");
  const [expiryType, setExpiryType] = useState<"current" | "next">("current");
  const [selectedDate, setSelectedDate] = useState(getDefaultTradingDate);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState({
    mode: getDefaultMarketMode(),
    asset: "ALL",
    expiryType: "current" as "current" | "next",
    date: getDefaultTradingDate(),
    search: "",
    nonce: 0,
  });

  const [data, setData] = useState<MarketMoversResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const qs = buildQuery({
      mode: query.mode,
      asset: query.asset,
      expiry_type: query.expiryType,
      date: query.mode === "historical" ? query.date : undefined,
      search: query.search || undefined,
    });
    apiFetch<MarketMoversResponse>(`/market-movers${qs}`)
      .then((res) => {
        if (!active) return;
        setError(null);
        setData(res);
        setMeta(res.meta);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load Market Movers.");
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
    setQuery({ mode, asset, expiryType, date: selectedDate, search, nonce: Date.now() });
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 text-sm">
        <h1 className="font-semibold text-white">Market Movers</h1>
        <span className="text-slate-600">|</span>
        <span className="text-xs text-slate-400">Futures Analysis</span>
      </div>

      {/* Filter Bar */}
      <form onSubmit={handleGo} className="rounded-lg border border-[#1e2a45] bg-[#0e1628] px-3 py-2 shadow-sm">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-2">
            <div className="mb-1.5 text-[11px] font-medium text-slate-400">Mode</div>
            <div className="flex h-8 items-center gap-3 text-xs">
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-200 whitespace-nowrap">
                <input type="radio" name="mm-mode" checked={mode === "live"} onChange={() => setMode("live")} className="accent-[#e53924]" />
                <span>Live data</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-200 whitespace-nowrap">
                <input type="radio" name="mm-mode" checked={mode === "historical"} onChange={() => setMode("historical")} className="accent-[#e53924]" />
                <span>Historical</span>
              </label>
            </div>
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="mm-asset" className="mb-1.5 block text-[11px] font-medium text-slate-400">Asset</label>
            <Select id="mm-asset" className="w-full" value={asset} onChange={(e) => setAsset(e.target.value)}>
              <option value="ALL" className="bg-[#0e1628]">All F&amp;O Stocks</option>
              <option value="NIFTY50" className="bg-[#0e1628]">Nifty 50</option>
              <option value="BANKNIFTY" className="bg-[#0e1628]">Nifty Bank</option>
            </Select>
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="mm-expiry" className="mb-1.5 block text-[11px] font-medium text-slate-400">Expiry</label>
            <Select id="mm-expiry" className="w-full" value={expiryType} onChange={(e) => setExpiryType(e.target.value as "current" | "next")}>
              <option value="current" className="bg-[#0e1628]">Current Month</option>
              <option value="next" className="bg-[#0e1628]">Next Month</option>
            </Select>
          </div>

          <div className="lg:col-span-3">
            <label htmlFor="mm-date" className="mb-1.5 block text-[11px] font-medium text-slate-400">Date</label>
            <Input id="mm-date" type="date" value={selectedDate} disabled={mode === "live"} onChange={(e) => setSelectedDate(e.target.value)} />
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="mm-search" className="mb-1.5 block text-[11px] font-medium text-slate-400">Search</label>
            <Input id="mm-search" placeholder="Search symbol" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>

          <div className="lg:col-span-1">
            <div className="mb-1.5 text-[11px] font-medium text-slate-400">Actions</div>
            <button type="submit" className="h-8 w-full rounded-[4px] bg-[#c92a1d] px-3 text-xs font-semibold text-white hover:bg-[#b02216] cursor-pointer">
              Go
            </button>
          </div>
        </div>
      </form>

      {loading ? (
        <LoadingSkeleton rows={10} />
      ) : error || !data ? (
        <ErrorState message={error || "No market movers data."} onRetry={() => setQuery((q) => ({ ...q, nonce: Date.now() }))} />
      ) : (
        <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
          {/* Left 7 cols: Top Gainers + Top Losers */}
          <div className="xl:col-span-7 space-y-3">
            <MoversTableCard title="Top Gainers" rows={data.gainers} isGain />
            <MoversTableCard title="Top Losers" rows={data.losers} isGain={false} />
          </div>

          {/* Right 5 cols: New High/Low Maker */}
          <div className="xl:col-span-5">
            <div className="overflow-hidden rounded-lg border border-[#1e2a45] bg-[#0e1628] shadow-sm">
              <div className="border-b border-[#1e2a45] px-4 py-2.5 text-sm font-semibold text-slate-100">
                New High/Low Maker
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-xs tabular-nums">
                  <thead>
                    <tr className="border-b border-[#1e2a45] bg-[#0a1222] text-[10.5px] font-semibold text-slate-400">
                      <th className="px-2.5 py-2 text-left">Time</th>
                      <th className="px-2.5 py-2 text-left">Name</th>
                      <th className="px-2 py-2 text-center">Chart</th>
                      <th className="px-2 py-2 text-center">Min. B.O.</th>
                      <th className="px-2 py-2 text-right">LTP</th>
                      <th className="px-2 py-2 text-right">% LTP Chg.</th>
                      <th className="px-2.5 py-2 text-center">SP</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1e2a45]/60">
                    {data.new_high_low.map((item) => (
                      <tr key={item.time + item.name} className="hover:bg-[#16223d]/70">
                        <td className="px-2.5 py-2 text-slate-400 text-[11px]">{item.time}</td>
                        <td className={cn("px-2.5 py-2 font-semibold whitespace-nowrap", item.direction === "UP" ? "text-emerald-400" : "text-rose-400")}>
                          {item.name}
                        </td>
                        <td className="px-2 py-2 text-center">
                          <Link href="/oi-charts" className="inline-flex text-slate-400 hover:text-sky-400">
                            <BarChart2 className="h-3.5 w-3.5" />
                          </Link>
                        </td>
                        <td className="px-2 py-2 text-center text-slate-300">{item.min_bo}</td>
                        <td className={cn("px-2 py-2 text-right font-semibold", item.direction === "UP" ? "text-emerald-400" : "text-rose-400")}>
                          {formatNumber(item.ltp)}
                        </td>
                        <td className={cn("px-2 py-2 text-right font-medium", item.direction === "UP" ? "text-emerald-400" : "text-rose-400")}>
                          {item.ltp_chng_pct.toFixed(2)}%
                        </td>
                        <td className="px-2.5 py-2 text-center">
                          {item.oi_tag === "-" ? (
                            <span className="text-slate-500">-</span>
                          ) : (
                            <span
                              className={cn(
                                "inline-flex items-center gap-0.5 rounded-[4px] px-2 py-0.5 text-[10px] font-bold text-white whitespace-nowrap",
                                item.direction === "UP" ? "bg-[#22a03c]" : "bg-[#e53924]"
                              )}
                            >
                              {item.direction === "UP" ? <ArrowUp className="h-2.5 w-2.5" /> : <ArrowDown className="h-2.5 w-2.5" />}
                              {item.oi_tag}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

