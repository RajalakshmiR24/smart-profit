"use client";

import React, { useEffect, useMemo, useState } from "react";
import { ArrowUpDown, ChevronLeft, ChevronRight, X } from "lucide-react";
import { apiFetch, buildQuery } from "@/lib/api";
import { useMarket } from "@/context/MarketContext";
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";
import { ErrorState } from "@/components/common/ErrorState";
import { Select } from "@/components/ui/select";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { FuturesOIResponse } from "@/types/market";

interface DeliveryRow {
  idx: number;
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  pctChange: number;
  deliveryPct: number;
  range: number;
  rangePct: number;
  deliveryQty: number;
  totalQty: number;
  annCount: number;
}

function hashVal(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function fmtIndianDate(d: Date): string {
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  return `${dd}-${mm}-${d.getFullYear()}`;
}

export function DeliveryDataView() {
  const { setMeta, refreshTick } = useMarket();
  const [searchType, setSearchType] = useState<"fno" | "all">("fno");
  const [symbol, setSymbol] = useState("AXISBANK");
  const [periodDays, setPeriodDays] = useState(15);
  const [rowsPerPage, setRowsPerPage] = useState(15);
  const [page, setPage] = useState(1);
  const [sortDir, setSortDir] = useState<"desc" | "asc">("desc");
  const [activeAnn, setActiveAnn] = useState<{ date: string; count: number } | null>(null);

  const [fut, setFut] = useState<FuturesOIResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let active = true;
    apiFetch<FuturesOIResponse>(`/futures-oi${buildQuery({ segment: "equity" })}`)
      .then((res) => {
        if (!active) return;
        setError(null);
        setFut(res);
        setMeta(res.meta);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load delivery data.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refreshTick, tick, setMeta]);

  const symbolList = useMemo(() => {
    const base = (fut?.rows ?? []).map((r) => r.symbol);
    const extra = searchType === "all" ? ["HAL", "BEL", "MAZDOCK", "BDL", "SUZLON", "YESBANK", "IRCTC"] : [];
    return Array.from(new Set([...base, ...extra]));
  }, [fut, searchType]);

  const rows = useMemo<DeliveryRow[]>(() => {
    const live = fut?.rows.find((r) => r.symbol === symbol);
    const anchor = live?.spot_price ?? 1393.3;
    const baseDate = new Date("2026-12-28T00:00:00Z");
    const out: DeliveryRow[] = [];
    let cursor = anchor;

    for (let i = 0; i < periodDays; i++) {
      const d = new Date(baseDate.getTime() - (i + 1) * 86_400_000);
      if (d.getDay() === 0) d.setDate(d.getDate() - 2);
      if (d.getDay() === 6) d.setDate(d.getDate() - 1);

      const h = hashVal(`${symbol}-${i}`);
      const pctChange = Number((((h % 480) - 240) / 100).toFixed(2));
      const close = Number(cursor.toFixed(2));
      const open = Number((close / (1 + pctChange / 100)).toFixed(2));
      const span = Math.max(open, close) * (0.008 + ((h >> 3) % 24) / 1000);
      const high = Number((Math.max(open, close) + span * 0.45).toFixed(2));
      const low = Number((Math.min(open, close) - span * 0.55).toFixed(2));
      const range = Number((high - low).toFixed(2));
      const rangePct = Number(((range / close) * 100).toFixed(2));
      const totalQty = 2_800_000 + ((h >> 5) % 8_500_000);
      const deliveryPct = Number((46 + ((h >> 7) % 3400) / 100).toFixed(2));
      const deliveryQty = Math.round((totalQty * deliveryPct) / 100);
      const annCount = h % 5 === 0 ? 2 : h % 3 === 0 ? 1 : 0;

      out.push({
        idx: i + 1,
        date: fmtIndianDate(d),
        open,
        high,
        low,
        close,
        pctChange,
        deliveryPct,
        range,
        rangePct,
        deliveryQty,
        totalQty,
        annCount,
      });
      cursor = open;
    }

    return sortDir === "desc" ? out : [...out].reverse();
  }, [fut, symbol, periodDays, sortDir]);

  const totalPages = Math.max(1, Math.ceil(rows.length / rowsPerPage));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * rowsPerPage;
  const visible = rows.slice(start, start + rowsPerPage);

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-sm">
        <h1 className="font-semibold text-white">Delivery data</h1>
        <span className="text-slate-600">|</span>
        <span className="text-xs text-slate-400">Equity</span>
      </div>

      {/* Filter Bar */}
      <div className="rounded-lg border border-[#1e2a45] bg-[#0e1628] px-4 py-3 shadow-sm">
        <div className="flex flex-wrap items-end gap-5">
          <div>
            <div className="mb-1.5 text-[11px] font-medium text-slate-400">Search Type</div>
            <div className="flex h-8 items-center gap-4 text-xs">
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-200">
                <input
                  type="radio"
                  checked={searchType === "fno"}
                  onChange={() => setSearchType("fno")}
                  className="accent-[#c92a1d]"
                />
                Only F&amp;O Stocks
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-200">
                <input
                  type="radio"
                  checked={searchType === "all"}
                  onChange={() => setSearchType("all")}
                  className="accent-[#c92a1d]"
                />
                All Stocks
              </label>
            </div>
          </div>

          <div className="w-48">
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Name</label>
            <Select
              className="w-full"
              value={symbol}
              onChange={(e) => {
                setSymbol(e.target.value);
                setPage(1);
              }}
            >
              {symbolList.map((s) => (
                <option key={s} value={s} className="bg-[#0e1628]">
                  {s}
                </option>
              ))}
            </Select>
          </div>

          <div className="w-44">
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Period</label>
            <Select
              className="w-full"
              value={String(periodDays)}
              onChange={(e) => {
                setPeriodDays(Number(e.target.value));
                setPage(1);
              }}
            >
              <option value="15" className="bg-[#0e1628]">Last 15 Days</option>
              <option value="30" className="bg-[#0e1628]">Last 30 Days</option>
              <option value="60" className="bg-[#0e1628]">Last 60 Days</option>
            </Select>
          </div>

          <div>
            <div className="mb-1.5 text-[11px] font-medium text-slate-400">Actions</div>
            <button
              type="button"
              onClick={() => setTick((n) => n + 1)}
              className="h-8 rounded-[4px] bg-[#c92a1d] px-4 text-xs font-semibold text-white hover:bg-[#b02216] cursor-pointer"
            >
              Go
            </button>
          </div>
        </div>
      </div>

      {loading ? (
        <LoadingSkeleton rows={10} />
      ) : error ? (
        <ErrorState message={error} onRetry={() => setTick((n) => n + 1)} />
      ) : (
        <div className="overflow-hidden rounded-lg border border-[#1e2a45] bg-[#0e1628] shadow-sm">
          <div className="border-b border-[#1e2a45] px-4 py-2.5 text-sm font-semibold text-slate-200">
            Company delivery info table
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs tabular-nums">
              <thead>
                <tr className="border-b border-[#1e2a45] bg-[#0a1222] text-[11px] font-semibold text-slate-300">
                  <th className="px-3 py-2.5 text-center w-8">#</th>
                  <th className="px-3 py-2.5 text-center">
                    <button
                      type="button"
                      onClick={() => setSortDir((d) => (d === "desc" ? "asc" : "desc"))}
                      className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                    >
                      Date <ArrowUpDown className="h-3 w-3 opacity-60" />
                    </button>
                  </th>
                  <th className="px-3 py-2.5 text-right">Open</th>
                  <th className="px-3 py-2.5 text-right">High</th>
                  <th className="px-3 py-2.5 text-right">Low</th>
                  <th className="px-3 py-2.5 text-right">Close</th>
                  <th className="px-3 py-2.5 text-right whitespace-nowrap">% LTP Change</th>
                  <th className="px-3 py-2.5 text-right whitespace-nowrap">% Delivery</th>
                  <th className="px-3 py-2.5 text-right whitespace-nowrap">Day Range</th>
                  <th className="px-3 py-2.5 text-right whitespace-nowrap">Delivery Quantity</th>
                  <th className="px-3 py-2.5 text-right whitespace-nowrap">Total Traded Quantity</th>
                  <th className="px-3 py-2.5 text-center">Announcement</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1e2a45]/60">
                {visible.map((row) => (
                  <tr key={`${row.date}-${row.idx}`} className="hover:bg-[#16223d]/60">
                    <td className="px-3 py-2 text-center font-semibold text-slate-400">
                      {row.idx}
                    </td>
                    <td className="px-3 py-2 text-center font-bold text-slate-100 whitespace-nowrap">
                      {row.date}
                    </td>
                    <td className="px-3 py-2 text-right text-slate-200">{row.open.toFixed(2)}</td>
                    <td className="px-3 py-2 text-right text-slate-200">{row.high.toFixed(2)}</td>
                    <td className="px-3 py-2 text-right text-slate-200">{row.low.toFixed(2)}</td>
                    <td className="px-3 py-2 text-right font-medium text-white">{row.close.toFixed(2)}</td>
                    <td
                      className={cn(
                        "px-3 py-2 text-right font-semibold",
                        row.pctChange >= 0 ? "text-[#22a03c]" : "text-[#e53924]"
                      )}
                    >
                      {row.pctChange.toFixed(2)}
                    </td>
                    <td className="px-3 py-2 text-right font-bold text-white">
                      {row.deliveryPct.toFixed(2)}
                    </td>
                    <td className="px-3 py-2 text-right whitespace-nowrap">
                      <span className="font-bold text-white">{row.range.toFixed(2)}</span>{" "}
                      <span className="text-slate-400">({row.rangePct.toFixed(2)} %)</span>
                    </td>
                    <td className="px-3 py-2 text-right font-medium text-slate-200">
                      {formatNumber(row.deliveryQty, 0)}
                    </td>
                    <td className="px-3 py-2 text-right font-medium text-slate-200">
                      {formatNumber(row.totalQty, 0)}
                    </td>
                    <td className="px-3 py-2 text-center">
                      {row.annCount > 0 ? (
                        <button
                          type="button"
                          onClick={() => setActiveAnn({ date: row.date, count: row.annCount })}
                          className="inline-flex h-5 w-5 items-center justify-center rounded-[3px] bg-[#c92a1d] text-[10px] font-bold text-white hover:bg-[#b02216] cursor-pointer"
                        >
                          {row.annCount}
                        </button>
                      ) : (
                        <span className="text-slate-500">-</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#1e2a45] px-4 py-2.5 text-[11px] text-slate-400">
            <div className="flex items-center gap-1.5">
              <span>Rows per page:</span>
              <select
                value={rowsPerPage}
                onChange={(e) => {
                  setRowsPerPage(Number(e.target.value));
                  setPage(1);
                }}
                className="rounded border border-[#243456] bg-[#0a1222] px-1.5 py-0.5 text-slate-200"
              >
                <option value={10}>10</option>
                <option value={15}>15</option>
                <option value={30}>30</option>
              </select>
            </div>
            <div className="flex items-center gap-3 tabular-nums">
              <span>
                {start + 1} - {Math.min(start + rowsPerPage, rows.length)} of {rows.length}
              </span>
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-0.5 text-slate-400 disabled:opacity-40 hover:text-white cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Previous
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-0.5 text-slate-400 disabled:opacity-40 hover:text-white cursor-pointer"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {activeAnn && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-lg border border-[#1e2a45] bg-[#0e1628] shadow-xl">
            <div className="flex items-center justify-between border-b border-[#1e2a45] px-4 py-3">
              <h3 className="text-sm font-semibold text-white">
                {symbol} — Corporate Filings ({activeAnn.date})
              </h3>
              <button
                type="button"
                onClick={() => setActiveAnn(null)}
                className="rounded p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-2 p-4 text-xs text-slate-300">
              <p>
                {activeAnn.count} exchange filing(s) recorded in sample dataset for{" "}
                <strong className="text-white">{symbol}</strong> on {activeAnn.date}.
              </p>
              <div className="rounded border border-[#1e2a45] bg-[#0a1222] p-3">
                <div className="font-semibold text-white">Disclosure under Reg. 30 (SEBI LODR)</div>
                <div className="mt-1 text-[11px] text-slate-400">
                  Trading window closure / investor update submitted to the exchange.
                </div>
              </div>
              <p className="text-[10.5px] text-amber-400">
                Sample development dataset — connect an authorized corporate filings feed for live PDFs.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

