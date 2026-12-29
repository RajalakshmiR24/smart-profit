"use client";

import React, { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Info } from "lucide-react";
import { apiFetch, buildQuery } from "@/lib/api";
import { useMarket } from "@/context/MarketContext";
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";
import { ErrorState } from "@/components/common/ErrorState";
import { Select } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { DataMeta } from "@/types/market";
import { getDefaultMarketMode, getDefaultTradingDate } from "@/lib/marketMode";

interface BankCell {
  price_pct: number;
  oi_pct: number;
  flag: "L.B." | "S.B." | "L.U." | "S.C.";
}

interface BankRow {
  index: number;
  time: string;
  timestamp: string;
  banks: Record<string, BankCell>;
}

interface BanksAnalysisResponse {
  mode: "live" | "historical";
  selected_date: string;
  interval: string;
  total_rows: number;
  rows: BankRow[];
  meta: DataMeta;
}

const BANK_COLUMNS = [
  { key: "hdfcbank", label: "Hdfc Bank" },
  { key: "icicibank", label: "Icici Bank" },
  { key: "axisbank", label: "Axis Bank" },
  { key: "sbin", label: "SBI" },
  { key: "kotakbank", label: "Kotak bank" },
  { key: "indusindbank", label: "Indusind bank" },
];

function FlagBox({ flag }: { flag: BankCell["flag"] }) {
  if (flag === "L.B.") {
    return <span className="inline-flex min-w-[34px] items-center justify-center rounded-[4px] bg-[#22a03c] px-1.5 py-0.5 text-[10px] font-bold text-white">L.B.</span>;
  }
  if (flag === "S.B.") {
    return <span className="inline-flex min-w-[34px] items-center justify-center rounded-[4px] bg-[#e53924] px-1.5 py-0.5 text-[10px] font-bold text-white">S.B.</span>;
  }
  if (flag === "S.C.") {
    return <span className="inline-flex min-w-[34px] items-center justify-center rounded-[4px] bg-[#0b3a75] px-1.5 py-0.5 text-[10px] font-bold text-white">S.C.</span>;
  }
  return <span className="inline-flex min-w-[34px] items-center justify-center rounded-[4px] bg-[#f59e0b] px-1.5 py-0.5 text-[10px] font-bold text-[#0b1222]">L.U.</span>;
}

export function BanksAnalysisView() {
  const { setMeta, refreshTick } = useMarket();
  const [mode, setMode] = useState<"live" | "historical">(getDefaultMarketMode);
  const [selectedDate, setSelectedDate] = useState(getDefaultTradingDate);
  const [interval, setInterval] = useState("5m");
  const [query, setQuery] = useState({
    mode: getDefaultMarketMode(),
    date: getDefaultTradingDate(),
    interval: "5m",
    nonce: 0,
  });

  const [rowsPerPage, setRowsPerPage] = useState(25);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<BanksAnalysisResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const qs = buildQuery({
      mode: query.mode,
      date: query.mode === "historical" ? query.date : undefined,
      interval: query.interval,
    });
    apiFetch<BanksAnalysisResponse>(`/banks-analysis${qs}`)
      .then((res) => {
        if (!active) return;
        setError(null);
        setData(res);
        setMeta(res.meta);
        setPage(1);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load Banks Analysis.");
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
    setQuery({ mode, date: selectedDate, interval, nonce: Date.now() });
  };

  const rows = data?.rows ?? [];
  const total = rows.length;
  const totalPages = Math.max(1, Math.ceil(total / rowsPerPage));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * rowsPerPage;
  const endIdx = Math.min(total, startIdx + rowsPerPage);
  const visible = rows.slice(startIdx, endIdx);

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 text-sm">
        <h1 className="font-semibold text-white">Banks Analysis</h1>
        <span className="text-slate-600">|</span>
        <span className="text-xs text-slate-400">Futures Analysis</span>
      </div>

      {/* Filter Bar */}
      <form onSubmit={handleGo} className="rounded-lg border border-[#1e2a45] bg-[#0e1628] px-3 py-2 shadow-sm">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-3">
            <div className="mb-1.5 text-[11px] font-medium text-slate-400">Mode</div>
            <div className="flex h-8 items-center gap-3.5 text-xs">
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-200 whitespace-nowrap">
                <input type="radio" name="ba-mode" checked={mode === "live"} onChange={() => setMode("live")} className="accent-[#e53924]" />
                <span>Live data</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-200 whitespace-nowrap">
                <input type="radio" name="ba-mode" checked={mode === "historical"} onChange={() => setMode("historical")} className="accent-[#e53924]" />
                <span>Historical</span>
              </label>
            </div>
          </div>

          <div className="lg:col-span-4">
            <label htmlFor="ba-date" className="mb-1.5 block text-[11px] font-medium text-slate-400">Date</label>
            <Input id="ba-date" type="date" value={selectedDate} disabled={mode === "live"} onChange={(e) => setSelectedDate(e.target.value)} />
          </div>

          <div className="lg:col-span-4">
            <label htmlFor="ba-interval" className="mb-1.5 block text-[11px] font-medium text-slate-400">Time Interval</label>
            <Select id="ba-interval" className="w-full" value={interval} onChange={(e) => setInterval(e.target.value)}>
              <option value="1m" className="bg-[#0e1628]">1 min</option>
              <option value="3m" className="bg-[#0e1628]">3 min</option>
              <option value="5m" className="bg-[#0e1628]">5 min</option>
              <option value="15m" className="bg-[#0e1628]">15 min</option>
              <option value="30m" className="bg-[#0e1628]">30 min</option>
            </Select>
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
        <ErrorState message={error || "No banks analysis data."} onRetry={() => setQuery((q) => ({ ...q, nonce: Date.now() }))} />
      ) : (
        <div className="overflow-hidden rounded-lg border border-[#1e2a45] bg-[#0e1628] shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-center text-xs tabular-nums">
              <thead>
                <tr className="border-b border-[#1e2a45] bg-[#0a1222] text-[11px] font-semibold text-slate-300">
                  <th className="px-2.5 py-3 w-9">#</th>
                  <th className="px-3 py-3 text-left whitespace-nowrap">Time</th>
                  {BANK_COLUMNS.map((bank) => (
                    <th key={bank.key} className="px-2.5 py-3 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1">
                        {bank.label}
                        <span title="Format: (Price Chg % / SP Chg %) Build-up Flag">
                          <Info className="h-3 w-3 text-slate-500" />
                        </span>
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1e2a45]/60">
                {visible.map((row) => (
                  <tr key={row.index} className="hover:bg-[#16223d]/70">
                    <td className="px-2.5 py-2 text-slate-400 text-[11px]">{row.index}</td>
                    <td className="px-3 py-2 text-left font-medium text-slate-200 whitespace-nowrap text-[11px]">{row.time}</td>
                    {BANK_COLUMNS.map((bank) => {
                      const cell = row.banks[bank.key];
                      if (!cell) return <td key={bank.key} className="px-2 py-2">-</td>;
                      return (
                        <td key={bank.key} className="px-2 py-2 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5 text-[11px]">
                            <span className="text-slate-500">(</span>
                            <span className={cn("font-semibold", cell.price_pct >= 0 ? "text-emerald-400" : "text-rose-400")}>
                              {cell.price_pct.toFixed(2)}%
                            </span>
                            <span className="text-slate-600">/</span>
                            <span className={cn("font-semibold", cell.oi_pct >= 0 ? "text-emerald-400" : "text-rose-400")}>
                              {cell.oi_pct.toFixed(2)}%
                            </span>
                            <span className="text-slate-500">)</span>
                            <FlagBox flag={cell.flag} />
                          </span>
                        </td>
                      );
                    })}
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
      )}

      {/* Flags Legend Card */}
      <div className="rounded-lg border border-[#1e2a45] bg-[#0e1628] px-3 py-2 shadow-sm">
        <div className="mb-2.5 text-xs font-semibold text-slate-200">Flags</div>
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
          <span className="rounded-[4px] bg-[#22a03c] px-2.5 py-1 text-white">L.B. = Long Build Up</span>
          <span className="rounded-[4px] bg-[#e53924] px-2.5 py-1 text-white">S.B. = Short Build Up</span>
          <span className="rounded-[4px] bg-[#f59e0b] px-2.5 py-1 text-[#0b1222]">L.U. = Long Unwinding</span>
          <span className="rounded-[4px] bg-[#0b3a75] px-2.5 py-1 text-white">S.C. = Short Covering</span>
        </div>
      </div>
    </div>
  );
}

