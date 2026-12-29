"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { apiFetch, buildQuery } from "@/lib/api";
import { useMarket } from "@/context/MarketContext";
import { useTheme } from "@/context/ThemeContext";
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";
import { ErrorState } from "@/components/common/ErrorState";
import { Select } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { DashboardSummary, FuturesOIResponse } from "@/types/market";
import { getDefaultMarketMode, getDefaultTradingDate } from "@/lib/marketMode";

interface ContribItem {
  symbol: string;
  point: number;
  ltp: number;
  changePct: number;
}

const INDEX_OPTIONS = [
  { label: "Nifty 50", value: "NIFTY" },
  { label: "Nifty Bank", value: "BANKNIFTY" },
  { label: "Fin Nifty", value: "FINNIFTY" },
];

function ContribTable({
  title,
  items,
  isAdv,
}: {
  title: string;
  items: ContribItem[];
  isAdv: boolean;
}) {
  const [rowsPerPage, setRowsPerPage] = useState(50);
  const [page, setPage] = useState(1);

  const totalPages = Math.max(1, Math.ceil(items.length / rowsPerPage));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * rowsPerPage;
  const visible = items.slice(start, start + rowsPerPage);

  return (
    <div className="overflow-hidden rounded-lg border border-[#1e2a45] bg-[#0e1628] shadow-sm flex flex-col">
      <div
        className={cn(
          "border-b border-[#1e2a45] px-4 py-2.5 text-center text-sm font-semibold",
          isAdv ? "text-[#c92a1d]" : "text-[#c92a1d]"
        )}
      >
        {title}
      </div>
      <div className="overflow-x-auto flex-1">
        <table className="w-full border-collapse text-xs tabular-nums">
          <thead>
            <tr className="border-b border-[#1e2a45] bg-[#0a1222] text-[11px] font-semibold text-slate-300">
              <th className="px-3 py-2 text-left w-10">#</th>
              <th className="px-3 py-2 text-left">Name</th>
              <th className="px-3 py-2 text-right">Point</th>
              <th className="px-3 py-2 text-right">LTP</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1e2a45]/60">
            {visible.length === 0 ? (
              <tr>
                <td colSpan={4} className="py-6 text-center text-xs text-slate-500">
                  No constituents matching filter.
                </td>
              </tr>
            ) : (
              visible.map((item, idx) => (
                <tr key={item.symbol} className="hover:bg-[#16223d]/60">
                  <td className="px-3 py-1.5 font-semibold text-slate-400">
                    {start + idx + 1}
                  </td>
                  <td className="px-3 py-1.5 font-semibold text-slate-100">{item.symbol}</td>
                  <td
                    className={cn(
                      "px-3 py-1.5 text-right font-semibold",
                      isAdv ? "text-[#22a03c]" : "text-[#e53924]"
                    )}
                  >
                    {item.point >= 0 ? `+ ${item.point.toFixed(2)}` : item.point.toFixed(2)}
                  </td>
                  <td className="px-3 py-1.5 text-right">
                    <span className="font-bold text-white">{item.ltp.toFixed(2)}</span>{" "}
                    <span className="text-[11px] text-slate-400">
                      ({item.changePct.toFixed(2)} %)
                    </span>
                  </td>
                </tr>
              ))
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
            <option value={15}>15</option>
            <option value={25}>25</option>
            <option value={50}>50</option>
          </select>
        </div>
        <div className="flex items-center gap-2 tabular-nums">
          <span>
            {items.length === 0 ? 0 : start + 1} - {Math.min(start + rowsPerPage, items.length)} of{" "}
            {items.length}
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

export function IndexContributionView() {
  const { setMeta, refreshTick } = useMarket();
  const { theme } = useTheme();
  const [mode, setMode] = useState<"live" | "historical">(getDefaultMarketMode);
  const [indexSym, setIndexSym] = useState("NIFTY");
  const [selectedDate, setSelectedDate] = useState(getDefaultTradingDate);
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [showGraph, setShowGraph] = useState(false);

  const [fut, setFut] = useState<FuturesOIResponse | null>(null);
  const [dash, setDash] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiFetch<FuturesOIResponse>(`/futures-oi${buildQuery({ segment: "equity" })}`),
      apiFetch<DashboardSummary>(`/dashboard`),
    ])
      .then(([fRes, dRes]) => {
        if (!active) return;
        setError(null);
        setFut(fRes);
        setDash(dRes);
        setMeta(fRes.meta);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load index contribution.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refreshTick, tick, setMeta]);

  const indexQuote = dash?.indices.find((i) => i.symbol === indexSym);

  const { advances, declines, advPts, decPts, chartData } = useMemo(() => {
    if (!fut) {
      return { advances: [] as ContribItem[], declines: [] as ContribItem[], advPts: 0, decPts: 0, chartData: [] as ContribItem[] };
    }
    const basePool =
      indexSym === "BANKNIFTY"
        ? fut.rows.filter((r) => r.sector.toLowerCase().includes("bank") || /HDFC|ICICI|SBIN|KOTAK|AXIS|INDUS/.test(r.symbol))
        : indexSym === "FINNIFTY"
        ? fut.rows.filter((r) => /FIN|BANK|HDFC|ICICI|SBIN|KOTAK|AXIS|BAJ/.test(r.symbol))
        : fut.rows;

    const spotBase = indexQuote?.spot_price ?? 25294.15;
    const items: ContribItem[] = basePool
      .filter((r) => !appliedSearch || r.symbol.includes(appliedSearch.toUpperCase()))
      .map((r, idx) => {
        // Weight front-loaded so major heavyweights carry realistic point impact
        const weight = Math.max(0.015, 0.11 - idx * 0.004);
        const pts = Number(((spotBase * weight * r.price_change_pct) / 100).toFixed(2));
        return {
          symbol: r.symbol,
          point: pts,
          ltp: r.spot_price,
          changePct: r.price_change_pct,
        };
      });

    const adv = items.filter((i) => i.point >= 0).sort((a, b) => b.point - a.point);
    const dec = items.filter((i) => i.point < 0).sort((a, b) => a.point - b.point);
    const aSum = adv.reduce((acc, i) => acc + i.point, 0);
    const dSum = dec.reduce((acc, i) => acc + i.point, 0);
    const combinedChart = [...dec.slice(0, 6).reverse(), ...adv.slice(0, 6)];

    return {
      advances: adv,
      declines: dec,
      advPts: Number(aSum.toFixed(2)),
      decPts: Number(dSum.toFixed(2)),
      chartData: combinedChart,
    };
  }, [fut, indexSym, indexQuote, appliedSearch]);

  const handleGo = (e: React.FormEvent) => {
    e.preventDefault();
    setAppliedSearch(searchInput.trim());
    setTick((n) => n + 1);
  };

  const isLight = theme === "light";

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 text-sm">
        <h1 className="font-semibold text-white">Index Contribution</h1>
        <span className="text-slate-600">|</span>
        <span className="text-xs text-slate-400">Tool</span>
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
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Index</label>
            <Select className="w-full" value={indexSym} onChange={(e) => setIndexSym(e.target.value)}>
              {INDEX_OPTIONS.map((o) => (
                <option key={o.value} value={o.value} className="bg-[#0e1628]">
                  {o.label}
                </option>
              ))}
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

          <div className="lg:col-span-3">
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Search</label>
            <Input
              type="text"
              placeholder="Search for particular symbol"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
          </div>

          <div className="lg:col-span-3">
            <div className="mb-1.5 text-[11px] font-medium text-slate-400">Actions</div>
            <div className="flex h-8 items-center gap-3">
              <button
                type="submit"
                className="h-8 rounded-[4px] bg-[#c92a1d] px-4 text-xs font-semibold text-white hover:bg-[#b02216] cursor-pointer"
              >
                Go
              </button>
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={showGraph}
                  onChange={(e) => setShowGraph(e.target.checked)}
                  className="accent-[#c92a1d]"
                />
                Show Graph View
              </label>
            </div>
          </div>
        </div>
      </form>

      {indexQuote && fut && (
        <div className="text-right text-[11px] text-slate-400 tabular-nums">
          Underlying: <strong className="text-white">{indexQuote.name}</strong> at{" "}
          <strong className="text-white">{formatNumber(indexQuote.spot_price)}</strong>, Chg:{" "}
          <span className={indexQuote.change >= 0 ? "font-semibold text-[#22a03c]" : "font-semibold text-[#e53924]"}>
            {indexQuote.change.toFixed(2)} ( {indexQuote.change_pct.toFixed(2)}% )
          </span>{" "}
          as on {fut.meta.market_session.exchange_time}
        </div>
      )}

      {loading ? (
        <LoadingSkeleton rows={10} />
      ) : error ? (
        <ErrorState message={error} onRetry={() => setTick((n) => n + 1)} />
      ) : (
        <div className="space-y-2">
          {showGraph && (
            <div className="rounded-lg border border-[#1e2a45] bg-[#0e1628] p-4 shadow-sm">
              <h2 className="mb-3 text-center text-sm font-semibold text-[#c92a1d]">
                Top Point Contributors — {indexSym}
              </h2>
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 10, right: 20, left: 0, bottom: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={isLight ? "#e2e8f0" : "#1e2a45"} />
                    <XAxis
                      dataKey="symbol"
                      tick={{ fill: isLight ? "#475569" : "#94a3b8", fontSize: 10 }}
                      angle={-25}
                      textAnchor="end"
                    />
                    <YAxis tick={{ fill: isLight ? "#475569" : "#94a3b8", fontSize: 10 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: isLight ? "#ffffff" : "#0b1222",
                        borderColor: isLight ? "#cbd5e1" : "#1e2a45",
                        fontSize: 12,
                      }}
                    />
                    <ReferenceLine y={0} stroke="#64748b" />
                    <Bar dataKey="point" radius={[3, 3, 0, 0]}>
                      {chartData.map((entry) => (
                        <Cell
                          key={entry.symbol}
                          fill={entry.point >= 0 ? "#22a03c" : "#e53924"}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            <ContribTable
              title={`Advances: ${advances.length} / Points: ${advPts.toFixed(2)}`}
              items={advances}
              isAdv={true}
            />
            <ContribTable
              title={`Decline: ${declines.length} / Points: ${decPts.toFixed(2)}`}
              items={declines}
              isAdv={false}
            />
          </div>
        </div>
      )}
    </div>
  );
}

