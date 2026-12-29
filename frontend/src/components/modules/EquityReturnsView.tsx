"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp } from "lucide-react";
import { apiFetch, buildQuery } from "@/lib/api";
import { useMarket } from "@/context/MarketContext";
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";
import { ErrorState } from "@/components/common/ErrorState";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import type { FuturesOIResponse } from "@/types/market";

interface ReturnRow {
  symbol: string;
  industry: string;
  ltp: number;
  day1: number;
  week1: number;
  month1: number;
  month6: number;
  year1: number;
}

const EXTRA_STOCKS: Array<{ symbol: string; industry: string; baseLtp: number }> = [
  { symbol: "YESBANK", industry: "Financial Services", baseLtp: 20.89 },
  { symbol: "INOXWIND", industry: "Capital Goods", baseLtp: 54.89 },
  { symbol: "SUZLON", industry: "Capital Goods", baseLtp: 32.13 },
  { symbol: "UNOMINDA", industry: "Automobile and Auto Components", baseLtp: 1379.8 },
  { symbol: "INDHOTEL", industry: "Consumer Services", baseLtp: 899.7 },
  { symbol: "PNBHOUSING", industry: "Financial Services", baseLtp: 1109.6 },
  { symbol: "360ONE", industry: "Financial Services", baseLtp: 1259.2 },
  { symbol: "SONACOMS", industry: "Automobile and Auto Components", baseLtp: 994.05 },
  { symbol: "BIOCON", industry: "Healthcare", baseLtp: 427.25 },
  { symbol: "PHOENIXLTD", industry: "Realty", baseLtp: 2340.0 },
  { symbol: "BLUESTARCO", industry: "Consumer Durables", baseLtp: 1644.2 },
  { symbol: "CUMMINSIND", industry: "Capital Goods", baseLtp: 4295.8 },
  { symbol: "DRREDDY", industry: "Healthcare", baseLtp: 1353.3 },
  { symbol: "AMBUJACEM", industry: "Construction Materials", baseLtp: 333.55 },
  { symbol: "SRF", industry: "Chemicals", baseLtp: 2471.0 },
  { symbol: "ADANIPORTS", industry: "Services", baseLtp: 1826.7 },
  { symbol: "MAXHEALTH", industry: "Healthcare", baseLtp: 1112.1 },
  { symbol: "HAL", industry: "Capital Goods", baseLtp: 5658.5 },
  { symbol: "BEL", industry: "Capital Goods", baseLtp: 413.1 },
  { symbol: "MAZDOCK", industry: "Capital Goods", baseLtp: 1866.7 },
];

function hashSeed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

type SortKey = "symbol" | "industry" | "ltp" | "day1" | "week1" | "month1" | "month6" | "year1";

export function EquityReturnsView() {
  const { setMeta, refreshTick } = useMarket();
  const [period, setPeriod] = useState("all");
  const [sortKey, setSortKey] = useState<SortKey>("day1");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [colFilters, setColFilters] = useState({
    symbol: "",
    industry: "",
    ltp: "",
    day1: "",
    week1: "",
    month1: "",
    month6: "",
    year1: "",
  });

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
        if (active) setError(err instanceof Error ? err.message : "Failed to load equity returns.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refreshTick, tick, setMeta]);

  const rows = useMemo<ReturnRow[]>(() => {
    const merged = new Map<string, ReturnRow>();
    for (const r of fut?.rows ?? []) {
      const h = hashSeed(r.symbol);
      merged.set(r.symbol, {
        symbol: r.symbol,
        industry: r.sector,
        ltp: r.spot_price,
        day1: r.price_change_pct,
        week1: Number((((h % 1400) - 600) / 100).toFixed(2)),
        month1: Number(((((h >> 3) % 2800) - 1300) / 100).toFixed(2)),
        month6: Number(((((h >> 6) % 6200) - 2400) / 100).toFixed(2)),
        year1: Number(((((h >> 9) % 11000) - 3500) / 100).toFixed(2)),
      });
    }
    for (const ex of EXTRA_STOCKS) {
      if (merged.has(ex.symbol)) continue;
      const h = hashSeed(ex.symbol);
      merged.set(ex.symbol, {
        symbol: ex.symbol,
        industry: ex.industry,
        ltp: ex.baseLtp,
        day1: Number((((h % 620) - 120) / 100).toFixed(2)),
        week1: Number(((((h >> 2) % 1600) - 700) / 100).toFixed(2)),
        month1: Number(((((h >> 5) % 3200) - 1500) / 100).toFixed(2)),
        month6: Number(((((h >> 8) % 8200) - 3800) / 100).toFixed(2)),
        year1: Number(((((h >> 11) % 14500) - 4200) / 100).toFixed(2)),
      });
    }

    let list = Array.from(merged.values());
    if (period === "gainers") list = list.filter((r) => r.day1 > 0);
    else if (period === "losers") list = list.filter((r) => r.day1 < 0);
    else if (period === "1w_pos") list = list.filter((r) => r.week1 > 0);
    else if (period === "1y_top") list = list.filter((r) => r.year1 > 10);

    if (colFilters.symbol) list = list.filter((r) => r.symbol.includes(colFilters.symbol.toUpperCase()));
    if (colFilters.industry) list = list.filter((r) => r.industry.toLowerCase().includes(colFilters.industry.toLowerCase()));
    if (colFilters.ltp) list = list.filter((r) => String(r.ltp).includes(colFilters.ltp));
    if (colFilters.day1) list = list.filter((r) => String(r.day1).includes(colFilters.day1));
    if (colFilters.week1) list = list.filter((r) => String(r.week1).includes(colFilters.week1));
    if (colFilters.month1) list = list.filter((r) => String(r.month1).includes(colFilters.month1));
    if (colFilters.month6) list = list.filter((r) => String(r.month6).includes(colFilters.month6));
    if (colFilters.year1) list = list.filter((r) => String(r.year1).includes(colFilters.year1));

    list.sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      const cmp =
        typeof av === "string" && typeof bv === "string"
          ? av.localeCompare(bv)
          : Number(av) - Number(bv);
      return sortDir === "asc" ? cmp : -cmp;
    });

    return list;
  }, [fut, period, colFilters, sortKey, sortDir]);

  const toggleSort = (k: SortKey) => {
    if (sortKey === k) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortKey(k);
      setSortDir("desc");
    }
  };

  const renderSortIcon = (k: SortKey) => {
    if (sortKey !== k) return null;
    return sortDir === "asc" ? (
      <ArrowUp className="h-3 w-3 inline ml-0.5" />
    ) : (
      <ArrowDown className="h-3 w-3 inline ml-0.5" />
    );
  };

  const pctCls = (v: number) =>
    v >= 0 ? "text-[#22a03c] font-semibold" : "text-[#e53924] font-semibold";

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 text-sm">
        <h1 className="font-semibold text-white">Equity returns</h1>
        <span className="text-slate-600">|</span>
        <span className="text-xs text-slate-400">Equity</span>
      </div>

      {/* Filter Bar */}
      <div className="rounded-lg border border-[#1e2a45] bg-[#0e1628] px-3 py-2 shadow-sm flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-48">
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Period</label>
            <Select className="w-full" value={period} onChange={(e) => setPeriod(e.target.value)}>
              <option value="all" className="bg-[#0e1628]">All data</option>
              <option value="gainers" className="bg-[#0e1628]">Current Day Gainers</option>
              <option value="losers" className="bg-[#0e1628]">Current Day Losers</option>
              <option value="1w_pos" className="bg-[#0e1628]">1 Week Positive</option>
              <option value="1y_top" className="bg-[#0e1628]">1 Year &gt; +10%</option>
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
        {fut && (
          <div className="text-right text-[11px] text-slate-400 tabular-nums">
            <div>Data as on</div>
            <div className="font-semibold text-slate-200">{fut.meta.market_session.exchange_time}</div>
          </div>
        )}
      </div>

      {loading ? (
        <LoadingSkeleton rows={12} />
      ) : error ? (
        <ErrorState message={error} onRetry={() => setTick((n) => n + 1)} />
      ) : (
        <div className="overflow-hidden rounded-lg border border-[#1e2a45] bg-[#0e1628] shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs tabular-nums">
              <thead>
                <tr className="border-b border-[#1e2a45] bg-[#0a1222] text-[11px] font-semibold text-slate-300">
                  <th className="px-3 py-2 text-center border-r border-[#1e2a45]/60">
                    <button type="button" onClick={() => toggleSort("symbol")} className="cursor-pointer hover:text-white">
                      Name{renderSortIcon("symbol")}
                    </button>
                  </th>
                  <th className="px-3 py-2 text-center border-r border-[#1e2a45]/60">
                    <button type="button" onClick={() => toggleSort("industry")} className="cursor-pointer hover:text-white">
                      Industry{renderSortIcon("industry")}
                    </button>
                  </th>
                  <th className="px-3 py-2 text-right border-r border-[#1e2a45]/60">
                    <button type="button" onClick={() => toggleSort("ltp")} className="cursor-pointer hover:text-white">
                      LTP{renderSortIcon("ltp")}
                    </button>
                  </th>
                  <th className="px-3 py-2 text-right border-r border-[#1e2a45]/60 whitespace-nowrap">
                    <button type="button" onClick={() => toggleSort("day1")} className="cursor-pointer hover:text-white">
                      Current Day{renderSortIcon("day1")}
                    </button>
                  </th>
                  <th className="px-3 py-2 text-right border-r border-[#1e2a45]/60 whitespace-nowrap">
                    <button type="button" onClick={() => toggleSort("week1")} className="cursor-pointer hover:text-white">
                      1 Week{renderSortIcon("week1")}
                    </button>
                  </th>
                  <th className="px-3 py-2 text-right border-r border-[#1e2a45]/60 whitespace-nowrap">
                    <button type="button" onClick={() => toggleSort("month1")} className="cursor-pointer hover:text-white">
                      1 Month{renderSortIcon("month1")}
                    </button>
                  </th>
                  <th className="px-3 py-2 text-right border-r border-[#1e2a45]/60 whitespace-nowrap">
                    <button type="button" onClick={() => toggleSort("month6")} className="cursor-pointer hover:text-white">
                      6 Months{renderSortIcon("month6")}
                    </button>
                  </th>
                  <th className="px-3 py-2 text-right whitespace-nowrap">
                    <button type="button" onClick={() => toggleSort("year1")} className="cursor-pointer hover:text-white">
                      1 Year{renderSortIcon("year1")}
                    </button>
                  </th>
                </tr>
                <tr className="border-b border-[#1e2a45] bg-[#0d1526]">
                  {(["symbol", "industry", "ltp", "day1", "week1", "month1", "month6", "year1"] as const).map((k) => (
                    <th key={k} className="px-2 py-1.5 border-r last:border-r-0 border-[#1e2a45]/60">
                      <input
                        type="text"
                        value={colFilters[k]}
                        onChange={(e) =>
                          setColFilters((prev) => ({ ...prev, [k]: e.target.value }))
                        }
                        placeholder="Filter..."
                        className="h-6 w-full rounded border border-[#243456] bg-[#0a1222] px-1.5 text-[10.5px] font-normal text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-sky-500"
                      />
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1e2a45]/60">
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-xs text-slate-500">
                      No equities match the active filters.
                    </td>
                  </tr>
                ) : (
                  rows.map((r) => (
                    <tr key={r.symbol} className="hover:bg-[#16223d]/60">
                      <td className="bg-amber-400/15 px-3 py-2 text-center font-bold text-slate-100 whitespace-nowrap border-r border-[#1e2a45]/50">
                        <Link href={`/oi-charts?symbol=${r.symbol}`} className="hover:underline">
                          {r.symbol}
                        </Link>
                      </td>
                      <td className="px-3 py-2 text-center text-slate-300 whitespace-nowrap border-r border-[#1e2a45]/50">
                        {r.industry}
                      </td>
                      <td className="px-3 py-2 text-right font-medium text-white border-r border-[#1e2a45]/50">
                        {r.ltp.toFixed(2)}
                      </td>
                      <td className={cn("px-3 py-2 text-right border-r border-[#1e2a45]/50", pctCls(r.day1))}>
                        {r.day1.toFixed(2)} %
                      </td>
                      <td className={cn("px-3 py-2 text-right border-r border-[#1e2a45]/50", pctCls(r.week1))}>
                        {r.week1.toFixed(2)} %
                      </td>
                      <td className={cn("px-3 py-2 text-right border-r border-[#1e2a45]/50", pctCls(r.month1))}>
                        {r.month1.toFixed(2)} %
                      </td>
                      <td className={cn("px-3 py-2 text-right border-r border-[#1e2a45]/50", pctCls(r.month6))}>
                        {r.month6.toFixed(2)} %
                      </td>
                      <td className={cn("px-3 py-2 text-right", pctCls(r.year1))}>
                        {r.year1.toFixed(2)} %
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <div className="border-t border-[#1e2a45] px-4 py-2 text-[11px] text-slate-400">
            Showing {rows.length} equity symbols
          </div>
        </div>
      )}
    </div>
  );
}

