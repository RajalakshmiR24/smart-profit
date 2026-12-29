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
import type { DataMeta } from "@/types/market";
import { getDefaultMarketMode, getDefaultTradingDate } from "@/lib/marketMode";

interface PreOpenRow {
  name: string;
  today_open: number;
  prev_close: number;
  ltp_chng_pct: number;
  ltp_chng: number;
  prev_day_break: string;
}

interface PreOpenResponse {
  mode: "live" | "historical";
  expiry_type: string;
  selected_date: string;
  advances: number;
  declines: number;
  unchanged: number;
  stock_advances: PreOpenRow[];
  stock_declines: PreOpenRow[];
  index_advances: PreOpenRow[];
  index_declines: PreOpenRow[];
  meta: DataMeta;
}

function MiniPreOpenTable({
  title,
  rows,
  isGain,
}: {
  title: string;
  rows: PreOpenRow[];
  isGain: boolean;
}) {
  const [rowsPerPage, setRowsPerPage] = useState(7);
  const [page, setPage] = useState(1);

  const total = rows.length;
  const totalPages = Math.max(1, Math.ceil(total / rowsPerPage));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * rowsPerPage;
  const endIdx = Math.min(total, startIdx + rowsPerPage);
  const visible = rows.slice(startIdx, endIdx);

  return (
    <div className="overflow-hidden rounded-lg border border-[#1e2a45] bg-[#0e1628] shadow-sm flex flex-col">
      <div className="border-b border-[#1e2a45] px-4 py-2.5 text-sm font-semibold text-slate-200">
        {title}
      </div>
      <div className="overflow-x-auto flex-1">
        <table className="w-full border-collapse text-xs tabular-nums">
          <thead>
            <tr className="border-b border-[#1e2a45] bg-[#0a1222] text-[10.5px] font-semibold text-slate-400">
              <th className="px-3 py-2 text-left">Name</th>
              <th className="px-2.5 py-2 text-right whitespace-nowrap">Today Open</th>
              <th className="px-2.5 py-2 text-right whitespace-nowrap">Prev. day Close</th>
              <th className="px-2.5 py-2 text-right whitespace-nowrap">LTP Chng %</th>
              <th className="px-2.5 py-2 text-right whitespace-nowrap">LTP Chng</th>
              <th className="px-3 py-2 text-center whitespace-nowrap">Prev. Day Break</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1e2a45]/60">
            {visible.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-6 text-center text-xs text-slate-500">
                  No data for table
                </td>
              </tr>
            ) : (
              visible.map((row) => (
                <tr key={row.name} className="hover:bg-[#16223d]/70">
                  <td className="px-3 py-1.5 font-semibold text-slate-100 whitespace-nowrap">{row.name}</td>
                  <td className="px-2.5 py-1.5 text-right text-slate-200">{formatNumber(row.today_open)}</td>
                  <td className="px-2.5 py-1.5 text-right text-slate-300">{formatNumber(row.prev_close)}</td>
                  <td className={cn("px-2.5 py-1.5 text-right font-semibold", isGain ? "text-emerald-400" : "text-rose-400")}>
                    {row.ltp_chng_pct.toFixed(2)} %
                  </td>
                  <td className={cn("px-2.5 py-1.5 text-right font-medium", isGain ? "text-emerald-400" : "text-rose-400")}>
                    {row.ltp_chng.toFixed(2)}
                  </td>
                  <td className="px-3 py-1.5 text-center text-slate-400">{row.prev_day_break}</td>
                </tr>
              ))
            )}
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
            <option value="5" className="bg-[#0e1628]">5</option>
            <option value="7" className="bg-[#0e1628]">7</option>
            <option value="15" className="bg-[#0e1628]">15</option>
          </Select>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-slate-300 tabular-nums">
            {total === 0 ? "0 - 0 of 0" : `${startIdx + 1} - ${endIdx} of ${total}`}
          </span>
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="inline-flex items-center gap-0.5 hover:text-white disabled:opacity-40 cursor-pointer"
          >
            <ChevronLeft className="h-3 w-3" /> Previous
          </button>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="inline-flex items-center gap-0.5 hover:text-white disabled:opacity-40 cursor-pointer"
          >
            Next <ChevronRight className="h-3 w-3" />
          </button>
        </div>
      </div>
    </div>
  );
}

export function FuturesPreOpenView() {
  const { setMeta, refreshTick } = useMarket();
  const [mode, setMode] = useState<"live" | "historical">(getDefaultMarketMode);
  const [expiryType, setExpiryType] = useState<"current" | "next">("current");
  const [selectedDate, setSelectedDate] = useState(getDefaultTradingDate);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState({
    mode: getDefaultMarketMode(),
    expiryType: "current" as "current" | "next",
    date: getDefaultTradingDate(),
    search: "",
    nonce: 0,
  });

  const [data, setData] = useState<PreOpenResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const qs = buildQuery({
      mode: query.mode,
      expiry_type: query.expiryType,
      date: query.mode === "historical" ? query.date : undefined,
      search: query.search || undefined,
    });
    apiFetch<PreOpenResponse>(`/futures-pre-open${qs}`)
      .then((res) => {
        if (!active) return;
        setError(null);
        setData(res);
        setMeta(res.meta);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load Pre-open market.");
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
    setQuery({ mode, expiryType, date: selectedDate, search, nonce: Date.now() });
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 text-sm">
        <h1 className="font-semibold text-white">Pre Open Market</h1>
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
                <input type="radio" name="po-mode" checked={mode === "live"} onChange={() => setMode("live")} className="accent-[#e53924]" />
                <span>Live data</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-200 whitespace-nowrap">
                <input type="radio" name="po-mode" checked={mode === "historical"} onChange={() => setMode("historical")} className="accent-[#e53924]" />
                <span>Historical</span>
              </label>
            </div>
          </div>

          <div className="lg:col-span-3">
            <label htmlFor="po-date" className="mb-1.5 block text-[11px] font-medium text-slate-400">Date</label>
            <Input id="po-date" type="date" value={selectedDate} disabled={mode === "live"} onChange={(e) => setSelectedDate(e.target.value)} />
          </div>

          <div className="lg:col-span-3">
            <label htmlFor="po-expiry" className="mb-1.5 block text-[11px] font-medium text-slate-400">Expiry</label>
            <Select id="po-expiry" className="w-full" value={expiryType} onChange={(e) => setExpiryType(e.target.value as "current" | "next")}>
              <option value="current" className="bg-[#0e1628]">Current Month</option>
              <option value="next" className="bg-[#0e1628]">Next Month</option>
            </Select>
          </div>

          <div className="lg:col-span-3">
            <label htmlFor="po-search" className="mb-1.5 block text-[11px] font-medium text-slate-400">Search</label>
            <Input id="po-search" placeholder="Search for particular symbol" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>

          <div className="lg:col-span-1">
            <div className="mb-1.5 text-[11px] font-medium text-slate-400">Actions</div>
            <button type="submit" className="h-8 w-full rounded-[4px] bg-[#c92a1d] px-3 text-xs font-semibold text-white hover:bg-[#b02216] cursor-pointer">
              Go
            </button>
          </div>
        </div>
      </form>

      {data && (
        <div className="text-right text-xs font-semibold tabular-nums">
          <span className="text-emerald-400">Advances: {data.advances}</span>
          <span className="mx-2 text-slate-600">|</span>
          <span className="text-rose-400">Declines: {data.declines}</span>
          <span className="mx-2 text-slate-600">|</span>
          <span className="text-slate-300">Unchanged: {data.unchanged}</span>
        </div>
      )}

      {loading ? (
        <LoadingSkeleton rows={8} />
      ) : error || !data ? (
        <ErrorState message={error || "No pre-open market data."} onRetry={() => setQuery((q) => ({ ...q, nonce: Date.now() }))} />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
            <MiniPreOpenTable title="Pre-open Market Advances" rows={data.stock_advances} isGain />
            <MiniPreOpenTable title="Pre-open Market Declines" rows={data.stock_declines} isGain={false} />
            <MiniPreOpenTable title="Pre-open Indice Advances" rows={data.index_advances} isGain />
            <MiniPreOpenTable title="Pre-open Indice Declines" rows={data.index_declines} isGain={false} />
          </div>

          <div className="rounded-lg border border-[#1e2a45] bg-[#0e1628] px-4 py-3 text-xs text-slate-400">
            <div className="font-semibold text-slate-200 mb-1">Note</div>
            <p>- For Live trading day, Pre open market data will be updated here on or after 09:09:30 AM.</p>
          </div>
        </>
      )}
    </div>
  );
}

