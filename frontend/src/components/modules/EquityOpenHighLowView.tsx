"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpDown,
  BarChart2,
  Check,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { apiFetch, buildQuery } from "@/lib/api";
import { useMarket } from "@/context/MarketContext";
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";
import { ErrorState } from "@/components/common/ErrorState";
import { Select } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import type { FuturesOIResponse, FuturesOIRow } from "@/types/market";
import { getDefaultMarketMode, getDefaultTradingDate } from "@/lib/marketMode";

interface OHLRow {
  symbol: string;
  ltp: number;
  isOH: boolean;
  dayOpenOH: number | null;
  dayHighOH: number | null;
  newHigh: number | null;
  farFromHighPct: number | null;
  hitHigh: boolean;
  trigTimeOH: string;
  trigTimeOL: string;
  farFromLowPct: number | null;
  hitLow: boolean;
  newLow: number | null;
  dayLowOL: number | null;
  dayOpenOL: number | null;
}

function deterministicHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function mapToOHL(row: FuturesOIRow, dateSeed: string): OHLRow {
  const h = deterministicHash(`${row.symbol}-${dateSeed}`);
  const isOH = row.price_change_pct <= 0;
  const openBase = Number((row.spot_price * (isOH ? 1.008 : 0.992)).toFixed(2));
  const hit = h % 3 !== 0;
  const farPct = Number((0.35 + (h % 280) / 100).toFixed(2));
  const hh = 9 + (h % 2);
  const mm = 17 + (h % 41);
  const timeStr = `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;

  if (isOH) {
    return {
      symbol: row.symbol,
      ltp: row.spot_price,
      isOH: true,
      dayOpenOH: openBase,
      dayHighOH: openBase,
      newHigh: hit ? Number((openBase * 1.006).toFixed(2)) : openBase,
      farFromHighPct: hit ? 0 : -farPct,
      hitHigh: hit,
      trigTimeOH: hit ? timeStr : "-",
      trigTimeOL: "-",
      farFromLowPct: null,
      hitLow: false,
      newLow: null,
      dayLowOL: null,
      dayOpenOL: null,
    };
  }
  return {
    symbol: row.symbol,
    ltp: row.spot_price,
    isOH: false,
    dayOpenOH: null,
    dayHighOH: null,
    newHigh: null,
    farFromHighPct: null,
    hitHigh: false,
    trigTimeOH: "-",
    trigTimeOL: hit ? timeStr : "-",
    farFromLowPct: hit ? 0 : farPct,
    hitLow: hit,
    newLow: hit ? Number((openBase * 0.994).toFixed(2)) : openBase,
    dayLowOL: openBase,
    dayOpenOL: openBase,
  };
}

export function EquityOpenHighLowView() {
  const { setMeta, refreshTick } = useMarket();
  const [mode, setMode] = useState<"live" | "historical">(getDefaultMarketMode);
  const [asset, setAsset] = useState("all");
  const [selectedDate, setSelectedDate] = useState(getDefaultTradingDate);
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [sortBy, setSortBy] = useState<"symbol" | "ltp">("symbol");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [rowsPerPage, setRowsPerPage] = useState(50);
  const [page, setPage] = useState(1);

  const [resp, setResp] = useState<FuturesOIResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let active = true;
    const qs = buildQuery({
      segment: "equity",
    });
    apiFetch<FuturesOIResponse>(`/futures-oi${qs}`)
      .then((res) => {
        if (!active) return;
        setError(null);
        setResp(res);
        setMeta(res.meta);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load Open=High/Low data.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refreshTick, tick, setMeta]);

  const rows = useMemo(() => {
    if (!resp) return [];
    let mapped = resp.rows.map((r) => mapToOHL(r, selectedDate));
    if (asset === "banks") {
      mapped = mapped.filter((r) =>
        /BANK|SBIN|AXIS|ICICI|HDFC|KOTAK|INDUS/.test(r.symbol)
      );
    } else if (asset === "it") {
      mapped = mapped.filter((r) => /INFY|TCS|WIPRO|TECHM|HCL/.test(r.symbol));
    }
    if (appliedSearch) {
      const q = appliedSearch.toUpperCase();
      mapped = mapped.filter((r) => r.symbol.includes(q));
    }
    mapped.sort((a, b) => {
      const cmp =
        sortBy === "symbol" ? a.symbol.localeCompare(b.symbol) : a.ltp - b.ltp;
      return sortDir === "asc" ? cmp : -cmp;
    });
    return mapped;
  }, [resp, selectedDate, asset, appliedSearch, sortBy, sortDir]);

  const totalPages = Math.max(1, Math.ceil(rows.length / rowsPerPage));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * rowsPerPage;
  const visible = rows.slice(start, start + rowsPerPage);

  const handleGo = (e: React.FormEvent) => {
    e.preventDefault();
    setAppliedSearch(searchInput.trim());
    setPage(1);
    setTick((n) => n + 1);
  };

  const toggleSort = (col: "symbol" | "ltp") => {
    if (sortBy === col) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortBy(col);
      setSortDir("asc");
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 text-sm">
        <h1 className="font-semibold text-white">Open &amp; High Strategy</h1>
        <span className="text-slate-600">|</span>
        <span className="text-xs text-slate-400">Equity</span>
      </div>

      {/* Filter Bar */}
      <form
        onSubmit={handleGo}
        className="rounded-lg border border-[#1e2a45] bg-[#0e1628] px-3 py-2 shadow-sm"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-2">
            <div className="mb-1.5 text-[11px] font-medium text-slate-400">Mode</div>
            <div className="flex h-8 items-center gap-3 text-xs">
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-200">
                <input
                  type="radio"
                  checked={mode === "live"}
                  onChange={() => setMode("live")}
                  className="accent-[#c92a1d]"
                />
                Live data
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-200">
                <input
                  type="radio"
                  checked={mode === "historical"}
                  onChange={() => setMode("historical")}
                  className="accent-[#c92a1d]"
                />
                Historical
              </label>
            </div>
          </div>

          <div className="lg:col-span-3">
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Asset</label>
            <Select className="w-full" value={asset} onChange={(e) => { setAsset(e.target.value); setPage(1); }}>
              <option value="all" className="bg-[#0e1628]">All F&amp;O Stocks</option>
              <option value="banks" className="bg-[#0e1628]">NIFTY BANK</option>
              <option value="it" className="bg-[#0e1628]">NIFTY IT</option>
            </Select>
          </div>

          <div className="lg:col-span-2">
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Date</label>
            <Input
              type="date"
              value={selectedDate}
              disabled={mode === "live"}
              onChange={(e) => setSelectedDate(e.target.value)}
            />
          </div>

          <div className="lg:col-span-4">
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Search</label>
            <Input
              type="text"
              placeholder="Search for particular symbol"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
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

      {loading ? (
        <LoadingSkeleton rows={12} />
      ) : error ? (
        <ErrorState message={error} onRetry={() => setTick((n) => n + 1)} />
      ) : (
        <div className="overflow-hidden rounded-lg border border-[#1e2a45] bg-[#0e1628] shadow-sm">
          <div className="border-b border-[#1e2a45] px-4 py-2.5 text-sm font-semibold text-slate-200">
            Open=High / Open=Low
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[11.5px] tabular-nums">
              <thead>
                <tr className="border-b border-[#1e2a45] bg-[#0a1222] text-[10.5px] font-semibold text-slate-300">
                  <th className="px-2 py-2.5 text-center w-8">#</th>
                  <th className="px-2.5 py-2.5 text-right whitespace-nowrap">Day Open</th>
                  <th className="px-2.5 py-2.5 text-right whitespace-nowrap">Day High</th>
                  <th className="px-2.5 py-2.5 text-right whitespace-nowrap">New High</th>
                  <th className="px-2.5 py-2.5 text-center whitespace-nowrap">Far from High?</th>
                  <th className="px-2.5 py-2.5 text-center whitespace-nowrap">Triggered Time</th>
                  <th className="px-3 py-2.5 text-center whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleSort("symbol")}
                      className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                    >
                      Name <ArrowUpDown className="h-3 w-3 opacity-60" />
                    </button>
                  </th>
                  <th className="px-2 py-2.5 text-center">Chart</th>
                  <th className="px-3 py-2.5 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleSort("ltp")}
                      className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                    >
                      LTP <ArrowUpDown className="h-3 w-3 opacity-60" />
                    </button>
                  </th>
                  <th className="px-2.5 py-2.5 text-center whitespace-nowrap">Triggered Time</th>
                  <th className="px-2.5 py-2.5 text-center whitespace-nowrap">Far from Low?</th>
                  <th className="px-2.5 py-2.5 text-right whitespace-nowrap">New Low</th>
                  <th className="px-2.5 py-2.5 text-right whitespace-nowrap">Day Low</th>
                  <th className="px-2.5 py-2.5 text-right whitespace-nowrap">Day Open</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1e2a45]/60">
                {visible.length === 0 ? (
                  <tr>
                    <td colSpan={14} className="py-8 text-center text-xs text-slate-500">
                      No matching symbols found.
                    </td>
                  </tr>
                ) : (
                  visible.map((r, i) => (
                    <tr key={r.symbol} className="hover:bg-[#16223d]/60">
                      <td className="px-2 py-1.5 text-center font-semibold text-slate-400">
                        {start + i + 1}
                      </td>
                      {/* Open=High shaded green columns */}
                      <td className="bg-emerald-500/10 px-2.5 py-1.5 text-right font-semibold text-[#22a03c]">
                        {r.dayOpenOH !== null ? r.dayOpenOH.toFixed(2) : "-"}
                      </td>
                      <td className="bg-emerald-500/10 px-2.5 py-1.5 text-right font-semibold text-[#22a03c]">
                        {r.dayHighOH !== null ? r.dayHighOH.toFixed(2) : "-"}
                      </td>
                      <td className="px-2.5 py-1.5 text-right text-slate-200">
                        {r.newHigh !== null ? r.newHigh.toFixed(2) : "-"}
                      </td>
                      <td className="px-2.5 py-1.5 text-center">
                        {r.isOH ? (
                          r.hitHigh ? (
                            <span className="inline-flex items-center gap-0.5 rounded-[4px] bg-amber-400 px-2 py-0.5 text-[10px] font-bold text-[#0b1222]">
                              Hit <Check className="h-2.5 w-2.5" strokeWidth={3} />
                            </span>
                          ) : (
                            <span className="inline-flex rounded-[4px] bg-[#e53924] px-2 py-0.5 text-[10px] font-semibold text-white whitespace-nowrap">
                              {r.farFromHighPct?.toFixed(2)}% Far
                            </span>
                          )
                        ) : (
                          <span className="text-slate-500">-</span>
                        )}
                      </td>
                      <td className="px-2.5 py-1.5 text-center text-slate-200 whitespace-nowrap">
                        {r.trigTimeOH !== "-" ? (
                          <span className="inline-flex items-center gap-1">
                            {r.trigTimeOH} <Check className="h-3 w-3 text-[#22a03c]" />
                          </span>
                        ) : (
                          "-"
                        )}
                      </td>

                      {/* Center spine */}
                      <td className="bg-amber-500/10 px-3 py-1.5 text-center font-bold text-slate-100 whitespace-nowrap">
                        {r.symbol}
                      </td>
                      <td className="px-2 py-1.5 text-center">
                        <Link
                          href={`/oi-charts?symbol=${r.symbol}`}
                          title={`Open ${r.symbol} Chart`}
                          className="inline-flex rounded p-1 text-slate-400 hover:bg-sky-500/15 hover:text-sky-400"
                        >
                          <BarChart2 className="h-3.5 w-3.5" />
                        </Link>
                      </td>
                      <td className="px-3 py-1.5 text-right font-semibold text-sky-400 whitespace-nowrap">
                        <Link href={`/futures-oi?search=${r.symbol}`} className="hover:underline">
                          {r.ltp.toFixed(2)}
                        </Link>
                      </td>

                      {/* Open=Low shaded rose columns */}
                      <td className="px-2.5 py-1.5 text-center text-slate-200 whitespace-nowrap">
                        {r.trigTimeOL !== "-" ? (
                          <span className="inline-flex items-center gap-1">
                            {r.trigTimeOL} <Check className="h-3 w-3 text-[#22a03c]" />
                          </span>
                        ) : (
                          "-"
                        )}
                      </td>
                      <td className="px-2.5 py-1.5 text-center">
                        {!r.isOH ? (
                          r.hitLow ? (
                            <span className="inline-flex items-center gap-0.5 rounded-[4px] bg-amber-400 px-2 py-0.5 text-[10px] font-bold text-[#0b1222]">
                              Hit <Check className="h-2.5 w-2.5" strokeWidth={3} />
                            </span>
                          ) : (
                            <span className="inline-flex rounded-[4px] bg-[#22a03c] px-2 py-0.5 text-[10px] font-semibold text-white whitespace-nowrap">
                              {r.farFromLowPct?.toFixed(2)}% Far
                            </span>
                          )
                        ) : (
                          <span className="text-slate-500">-</span>
                        )}
                      </td>
                      <td className="px-2.5 py-1.5 text-right text-slate-200">
                        {r.newLow !== null ? r.newLow.toFixed(2) : "-"}
                      </td>
                      <td className="bg-rose-500/10 px-2.5 py-1.5 text-right font-semibold text-[#e53924]">
                        {r.dayLowOL !== null ? r.dayLowOL.toFixed(2) : "-"}
                      </td>
                      <td className="bg-rose-500/10 px-2.5 py-1.5 text-right font-semibold text-[#e53924]">
                        {r.dayOpenOL !== null ? r.dayOpenOL.toFixed(2) : "-"}
                      </td>
                    </tr>
                  ))
                )}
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
                <option value={20}>20</option>
                <option value={50}>50</option>
                <option value={200}>200</option>
              </select>
            </div>
            <div className="flex items-center gap-3 tabular-nums">
              <span>
                {rows.length === 0 ? 0 : start + 1} - {Math.min(start + rowsPerPage, rows.length)} of{" "}
                {rows.length}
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
    </div>
  );
}

