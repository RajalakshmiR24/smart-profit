"use client";

import React, { useEffect, useMemo, useState } from "react";
import { ArrowUpDown, ChevronLeft, ChevronRight } from "lucide-react";
import { apiFetch, buildQuery } from "@/lib/api";
import { useMarket } from "@/context/MarketContext";
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";
import { ErrorState } from "@/components/common/ErrorState";
import { Select } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { DashboardSummary, DataMeta } from "@/types/market";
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

type SortKey = "name" | "today_open" | "prev_close" | "ltp_chng_pct" | "ltp_chng";

function cleanSym(raw: string): string {
  return raw.replace(/-I$/i, "");
}

function PreOpenCard({
  title,
  rows,
  isGain,
}: {
  title: string;
  rows: PreOpenRow[];
  isGain: boolean;
}) {
  const [sortKey, setSortKey] = useState<SortKey>("ltp_chng_pct");
  const [sortDir, setSortDir] = useState<"asc" | "desc">(isGain ? "desc" : "asc");
  const [rowsPerPage, setRowsPerPage] = useState(7);
  const [page, setPage] = useState(1);

  const sorted = useMemo(() => {
    const copy = [...rows];
    copy.sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      const cmp =
        typeof av === "string" && typeof bv === "string"
          ? av.localeCompare(bv)
          : Number(av) - Number(bv);
      return sortDir === "asc" ? cmp : -cmp;
    });
    return copy;
  }, [rows, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / rowsPerPage));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * rowsPerPage;
  const visible = sorted.slice(start, start + rowsPerPage);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortKey(key);
      setSortDir("desc");
    }
  };

  return (
    <div className="overflow-hidden rounded-lg border border-[#1e2a45] bg-[#0e1628] shadow-sm flex flex-col">
      <div className="border-b border-[#1e2a45] px-4 py-2.5 text-sm font-semibold text-slate-200">
        {title}
      </div>
      <div className="overflow-x-auto flex-1">
        <table className="w-full border-collapse text-xs tabular-nums">
          <thead>
            <tr className="border-b border-[#1e2a45] bg-[#0a1222] text-[10.5px] font-semibold text-slate-400">
              <th className="px-3 py-2 text-left">
                <button
                  type="button"
                  onClick={() => handleSort("name")}
                  className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                >
                  Name <ArrowUpDown className="h-3 w-3 opacity-60" />
                </button>
              </th>
              <th className="px-2.5 py-2 text-right whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => handleSort("today_open")}
                  className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                >
                  Today Open <ArrowUpDown className="h-3 w-3 opacity-60" />
                </button>
              </th>
              <th className="px-2.5 py-2 text-right whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => handleSort("prev_close")}
                  className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                >
                  Prev. day Close <ArrowUpDown className="h-3 w-3 opacity-60" />
                </button>
              </th>
              <th className="px-2.5 py-2 text-right whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => handleSort("ltp_chng_pct")}
                  className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                >
                  LTP Chng % <ArrowUpDown className="h-3 w-3 opacity-60" />
                </button>
              </th>
              <th className="px-2.5 py-2 text-right whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => handleSort("ltp_chng")}
                  className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                >
                  LTP Chng <ArrowUpDown className="h-3 w-3 opacity-60" />
                </button>
              </th>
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
              visible.map((row) => {
                const isHigh = row.prev_day_break.toLowerCase().includes("high");
                const isLow = row.prev_day_break.toLowerCase().includes("low");
                return (
                  <tr key={row.name} className="hover:bg-[#16223d]/70">
                    <td className="px-3 py-2 font-semibold text-slate-100 whitespace-nowrap">
                      {cleanSym(row.name)}
                    </td>
                    <td className="px-2.5 py-2 text-right text-slate-200">
                      {formatNumber(row.today_open)}
                    </td>
                    <td className="px-2.5 py-2 text-right text-slate-300">
                      {formatNumber(row.prev_close)}
                    </td>
                    <td
                      className={cn(
                        "px-2.5 py-2 text-right font-semibold",
                        isGain ? "text-[#22a03c]" : "text-[#e53924]"
                      )}
                    >
                      {row.ltp_chng_pct.toFixed(2)} %
                    </td>
                    <td
                      className={cn(
                        "px-2.5 py-2 text-right font-medium",
                        isGain ? "text-[#22a03c]" : "text-[#e53924]"
                      )}
                    >
                      {row.ltp_chng.toFixed(2)}
                    </td>
                    <td className="px-3 py-2 text-center whitespace-nowrap">
                      {isHigh ? (
                        <span className="inline-flex rounded-[4px] bg-[#22a03c] px-2 py-0.5 text-[10.5px] font-semibold text-white">
                          High Break
                        </span>
                      ) : isLow ? (
                        <span className="inline-flex rounded-[4px] bg-[#e53924] px-2 py-0.5 text-[10.5px] font-semibold text-white">
                          Low Break
                        </span>
                      ) : (
                        <span className="text-slate-500">-</span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#1e2a45] px-3 py-2 text-[11px] text-slate-400">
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
            <option value={7}>7</option>
            <option value={15}>15</option>
            <option value={25}>25</option>
          </select>
        </div>
        <div className="flex items-center gap-2 tabular-nums">
          <span>
            {sorted.length === 0 ? 0 : start + 1} - {Math.min(start + rowsPerPage, sorted.length)} of{" "}
            {sorted.length}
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
  );
}

export function EquityPreOpenView() {
  const { setMeta, refreshTick } = useMarket();
  const [mode, setMode] = useState<"live" | "historical">(getDefaultMarketMode);
  const [selectedDate, setSelectedDate] = useState(getDefaultTradingDate);
  const [indicesFilter, setIndicesFilter] = useState("all");
  const [searchInput, setSearchInput] = useState("");
  const [query, setQuery] = useState({
    mode: getDefaultMarketMode(),
    date: "",
    search: "",
    tick: 0,
  });

  const [data, setData] = useState<PreOpenResponse | null>(null);
  const [dash, setDash] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const qs = buildQuery({
      mode: query.mode,
      date: query.mode === "historical" ? query.date || undefined : undefined,
      search: query.search || undefined,
    });
    Promise.all([
      apiFetch<PreOpenResponse>(`/futures-pre-open${qs}`),
      apiFetch<DashboardSummary>(`/dashboard`),
    ])
      .then(([pre, d]) => {
        if (!active) return;
        setError(null);
        setData(pre);
        setDash(d);
        setMeta(pre.meta);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load pre-open market.");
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
      date: selectedDate,
      search: searchInput.trim(),
      tick: query.tick + 1,
    });
  };

  const niftyQuote = dash?.indices.find((i) => i.symbol === "NIFTY");
  const bankQuote = dash?.indices.find((i) => i.symbol === "BANKNIFTY");

  const filterRows = (rows: PreOpenRow[]) => {
    if (indicesFilter === "all") return rows;
    if (indicesFilter === "banks") {
      return rows.filter((r) => /BANK|SBIN|FIN|AXIS|ICICI|HDFC|KOTAK|BANDHAN/.test(r.name.toUpperCase()));
    }
    return rows.slice(0, 20);
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 text-sm">
        <h1 className="font-semibold text-white">Pre open market</h1>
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

          <div className="lg:col-span-2">
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Date</label>
            <Input
              type="date"
              value={selectedDate}
              disabled={mode === "live"}
              onChange={(e) => setSelectedDate(e.target.value)}
            />
          </div>

          <div className="lg:col-span-3">
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Indices</label>
            <Select
              className="w-full"
              value={indicesFilter}
              onChange={(e) => setIndicesFilter(e.target.value)}
            >
              <option value="all" className="bg-[#0e1628]">All F&amp;O Data</option>
              <option value="nifty50" className="bg-[#0e1628]">NIFTY 50</option>
              <option value="banks" className="bg-[#0e1628]">NIFTY BANK</option>
            </Select>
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

      {/* Ticker & Breadth Summary */}
      {data && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs tabular-nums">
          <div className="space-y-0.5">
            {niftyQuote && (
              <div>
                <span className="font-semibold text-slate-300">NIFTY 50: </span>
                <span className="font-bold text-white">{formatNumber(niftyQuote.spot_price)}</span>{" "}
                <span className={niftyQuote.change >= 0 ? "font-semibold text-[#22a03c]" : "font-semibold text-[#e53924]"}>
                  {niftyQuote.change >= 0 ? "↑ +" : "↓ "}
                  {niftyQuote.change.toFixed(2)} ({niftyQuote.change_pct.toFixed(2)}%)
                </span>
              </div>
            )}
            {bankQuote && (
              <div>
                <span className="font-semibold text-slate-300">NIFTY BANK: </span>
                <span className="font-bold text-white">{formatNumber(bankQuote.spot_price)}</span>{" "}
                <span className={bankQuote.change >= 0 ? "font-semibold text-[#22a03c]" : "font-semibold text-[#e53924]"}>
                  {bankQuote.change >= 0 ? "↑ +" : "↓ "}
                  {bankQuote.change.toFixed(2)} ({bankQuote.change_pct.toFixed(2)}%)
                </span>
              </div>
            )}
          </div>
          <div className="text-right space-y-0.5">
            <div className="text-[11px] text-slate-400">
              Data last Updated At: <strong className="text-slate-200">{data.meta.market_session.exchange_time}</strong>
            </div>
            <div className="font-semibold">
              <span className="text-[#22a03c]">Advances: {data.advances}</span>
              <span className="mx-1.5 text-slate-600">|</span>
              <span className="text-[#e53924]">Declines: {data.declines}</span>
              <span className="mx-1.5 text-slate-600">|</span>
              <span className="text-slate-300">Unchanged: {data.unchanged}</span>
            </div>
          </div>
        </div>
      )}

      {loading ? (
        <LoadingSkeleton rows={10} />
      ) : error || !data ? (
        <ErrorState message={error || "No data."} onRetry={() => setQuery((q) => ({ ...q, tick: q.tick + 1 }))} />
      ) : (
        <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
          <PreOpenCard
            title="Pre-open Market Advances"
            rows={filterRows(data.stock_advances)}
            isGain={true}
          />
          <PreOpenCard
            title="Pre-open Market Declines"
            rows={filterRows(data.stock_declines)}
            isGain={false}
          />
          <PreOpenCard
            title="Pre-open Indice Advances"
            rows={data.index_advances}
            isGain={true}
          />
          <PreOpenCard
            title="Pre-open Indice Declines"
            rows={data.index_declines}
            isGain={false}
          />
        </div>
      )}
    </div>
  );
}

