"use client";

import React, { useEffect, useState } from "react";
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
import { ChevronLeft, ChevronRight, Download, RefreshCw } from "lucide-react";
import { apiFetch, buildQuery } from "@/lib/api";
import { useMarket } from "@/context/MarketContext";
import { useTheme } from "@/context/ThemeContext";
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";
import { ErrorState } from "@/components/common/ErrorState";
import { Select } from "@/components/ui/select";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { DataMeta } from "@/types/market";

interface FlowRow {
  index?: number;
  date: string;
  iso_date: string;
  fii_buy: number;
  fii_sell: number;
  fii_net: number;
  dii_buy: number;
  dii_sell: number;
  dii_net: number;
  in_market: number;
  nifty_50: number;
}

interface CapitalMarketResponse {
  period: "day" | "week" | "month";
  page: number;
  limit: number;
  total: number;
  chart_series: FlowRow[];
  rows: FlowRow[];
  meta: DataMeta;
}

export function FiiDiiCapitalMarketView() {
  const { setMeta, refreshTick } = useMarket();
  const { theme } = useTheme();
  const [period, setPeriod] = useState<"day" | "week" | "month">("day");
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(15);
  const [manualTick, setManualTick] = useState(0);

  const [data, setData] = useState<CapitalMarketResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const qs = buildQuery({
      period,
      page,
      limit: rowsPerPage,
    });
    apiFetch<CapitalMarketResponse>(`/fii-dii-capital-market${qs}`)
      .then((res) => {
        if (!active) return;
        setError(null);
        setData(res);
        setMeta(res.meta);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load FII/DII capital market data.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [period, page, rowsPerPage, refreshTick, manualTick, setMeta]);

  const exportCsv = () => {
    if (!data) return;
    const lines = ["Date,FII Buy,FII Sell,FII Net,In Market,DII Net,DII Buy,DII Sell,Nifty 50"];
    for (const r of data.chart_series) {
      lines.push(
        `${r.date},${r.fii_buy},${r.fii_sell},${r.fii_net},${r.in_market},${r.dii_net},${r.dii_buy},${r.dii_sell},${r.nifty_50}`
      );
    }
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `smart-profit-fii-dii-${period}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const isLight = theme === "light";
  const total = data?.total ?? 0;
  const rows = data?.rows ?? [];
  const totalPages = Math.max(1, Math.ceil(total / rowsPerPage));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * rowsPerPage;

  return (
    <div className="space-y-2">
      {/* Page Header */}
      <div className="flex items-center gap-2 text-sm">
        <h1 className="font-semibold text-white">Capital Market</h1>
        <span className="text-slate-600">|</span>
        <span className="text-xs text-slate-400">FII &amp; DII Activity</span>
      </div>

      {loading ? (
        <LoadingSkeleton rows={12} />
      ) : error || !data ? (
        <ErrorState
          message={error || "No data available."}
          onRetry={() => {
            setLoading(true);
            setManualTick((n) => n + 1);
          }}
        />
      ) : (
        <div className="space-y-2">
          {/* Dual Bar Charts Card */}
          <div className="rounded-lg border border-[#1e2a45] bg-[#0e1628] p-4 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#c92a1d]">
                FII/DII Capital Market Activity (Values in Crores)
              </h2>
              <div className="flex items-center gap-2">
                <div className="w-36">
                  <Select
                    className="w-full"
                    value={period}
                    onChange={(e) => {
                      setPeriod(e.target.value as "day" | "week" | "month");
                      setPage(1);
                    }}
                  >
                    <option value="day" className="bg-[#0e1628]">Day</option>
                    <option value="week" className="bg-[#0e1628]">Week</option>
                    <option value="month" className="bg-[#0e1628]">Month</option>
                  </Select>
                </div>
                <button
                  type="button"
                  onClick={() => setManualTick((n) => n + 1)}
                  title="Refresh"
                  className="rounded border border-[#243456] bg-[#0a1222] p-1.5 text-slate-300 hover:text-white cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={exportCsv}
                  title="Download CSV"
                  className="rounded border border-[#243456] bg-[#0a1222] p-1.5 text-slate-300 hover:text-white cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* FII Net Value Chart */}
            <div>
              <div className="text-[10.5px] font-medium text-slate-400 mb-1">Crore</div>
              <div className="relative h-[240px] w-full">
                <div className="pointer-events-none absolute inset-x-0 top-3 z-10 flex flex-col items-center justify-center select-none">
                  <div className="text-sm font-bold text-slate-300/80">Smart Profit</div>
                  <div className="text-xs font-medium text-slate-400">FII Net Value</div>
                </div>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.chart_series} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={isLight ? "#e2e8f0" : "#1a253d"} />
                    <XAxis
                      dataKey="date"
                      minTickGap={42}
                      tick={{ fill: isLight ? "#475569" : "#94a3b8", fontSize: 10 }}
                    />
                    <YAxis
                      tickFormatter={(v) => formatNumber(Number(v), 0)}
                      tick={{ fill: isLight ? "#475569" : "#94a3b8", fontSize: 10 }}
                      width={62}
                    />
                    <Tooltip
                      formatter={(val: unknown) => [`₹ ${formatNumber(Number(val), 2)} Cr`, "FII Net"]}
                      contentStyle={{
                        backgroundColor: isLight ? "#ffffff" : "#0b1222",
                        borderColor: isLight ? "#cbd5e1" : "#1e2a45",
                        fontSize: 11,
                      }}
                    />
                    <ReferenceLine y={0} stroke="#64748b" />
                    <Bar dataKey="fii_net" maxBarSize={8}>
                      {data.chart_series.map((entry) => (
                        <Cell
                          key={`fii-${entry.iso_date}`}
                          fill={entry.fii_net >= 0 ? "#22a03c" : "#e53924"}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* DII Net Value Chart */}
            <div className="pt-2 border-t border-[#1e2a45]/60">
              <div className="text-[10.5px] font-medium text-slate-400 mb-1">Crore</div>
              <div className="relative h-[240px] w-full">
                <div className="pointer-events-none absolute inset-x-0 top-3 z-10 flex flex-col items-center justify-center select-none">
                  <div className="text-sm font-bold text-slate-300/80">Smart Profit</div>
                  <div className="text-xs font-medium text-slate-400">DII Net Value</div>
                </div>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.chart_series} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={isLight ? "#e2e8f0" : "#1a253d"} />
                    <XAxis
                      dataKey="date"
                      minTickGap={42}
                      tick={{ fill: isLight ? "#475569" : "#94a3b8", fontSize: 10 }}
                    />
                    <YAxis
                      tickFormatter={(v) => formatNumber(Number(v), 0)}
                      tick={{ fill: isLight ? "#475569" : "#94a3b8", fontSize: 10 }}
                      width={62}
                    />
                    <Tooltip
                      formatter={(val: unknown) => [`₹ ${formatNumber(Number(val), 2)} Cr`, "DII Net"]}
                      contentStyle={{
                        backgroundColor: isLight ? "#ffffff" : "#0b1222",
                        borderColor: isLight ? "#cbd5e1" : "#1e2a45",
                        fontSize: 11,
                      }}
                    />
                    <ReferenceLine y={0} stroke="#64748b" />
                    <Bar dataKey="dii_net" maxBarSize={8}>
                      {data.chart_series.map((entry) => (
                        <Cell
                          key={`dii-${entry.iso_date}`}
                          fill={entry.dii_net >= 0 ? "#22a03c" : "#e53924"}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Detailed Table Card */}
          <div className="overflow-hidden rounded-lg border border-[#1e2a45] bg-[#0e1628] shadow-sm">
            <div className="border-b border-[#1e2a45] px-4 py-3 text-center">
              <h3 className="text-sm font-semibold text-[#c92a1d]">
                Detailed FII/DII Capital Market Activity (Values in Crores)
              </h3>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs tabular-nums">
                <thead>
                  <tr className="border-b border-[#1e2a45] bg-[#0a1222] text-[11px] font-semibold text-slate-300">
                    <th className="px-3 py-2.5 text-center w-10">#</th>
                    <th className="px-3 py-2.5 text-left whitespace-nowrap">Date</th>
                    <th className="px-3 py-2.5 text-right whitespace-nowrap">FII Buy</th>
                    <th className="px-3 py-2.5 text-right whitespace-nowrap">FII Sell</th>
                    <th className="px-3 py-2.5 text-right whitespace-nowrap">FII Net</th>
                    <th className="px-3 py-2.5 text-center whitespace-nowrap">In Market</th>
                    <th className="px-3 py-2.5 text-right whitespace-nowrap">DII Net</th>
                    <th className="px-3 py-2.5 text-right whitespace-nowrap">DII Buy</th>
                    <th className="px-3 py-2.5 text-right whitespace-nowrap">DII Sell</th>
                    <th className="px-3 py-2.5 text-right whitespace-nowrap">Nifty 50</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1e2a45]/60">
                  {rows.map((row) => (
                    <tr key={row.iso_date} className="hover:bg-[#16223d]/60">
                      <td className="px-3 py-2.5 text-center font-semibold text-slate-400">
                        {row.index}
                      </td>
                      <td className="px-3 py-2.5 font-bold text-slate-100 whitespace-nowrap">
                        {row.date}
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold text-slate-200">
                        {formatNumber(row.fii_buy, 2)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold text-slate-200">
                        {formatNumber(row.fii_sell, 2)}
                      </td>
                      <td
                        className={cn(
                          "px-3 py-2.5 text-right font-semibold",
                          row.fii_net >= 0 ? "text-[#22a03c]" : "text-[#e53924]"
                        )}
                      >
                        {formatNumber(row.fii_net, 2)}
                      </td>
                      <td className="px-3 py-2.5 text-center whitespace-nowrap">
                        <span
                          className={cn(
                            "inline-flex min-w-[78px] justify-center rounded-[4px] px-2 py-0.5 text-[11px] font-bold text-white",
                            row.in_market >= 0 ? "bg-[#22a03c]" : "bg-[#e53924]"
                          )}
                        >
                          {formatNumber(row.in_market, 2)}
                        </span>
                      </td>
                      <td
                        className={cn(
                          "px-3 py-2.5 text-right font-semibold",
                          row.dii_net >= 0 ? "text-[#22a03c]" : "text-[#e53924]"
                        )}
                      >
                        {formatNumber(row.dii_net, 2)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold text-slate-200">
                        {formatNumber(row.dii_buy, 2)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold text-slate-200">
                        {formatNumber(row.dii_sell, 2)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold text-slate-200">
                        {formatNumber(row.nifty_50, 2)}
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
                  <option value={15}>15</option>
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                </select>
              </div>
              <div className="flex items-center gap-3 tabular-nums">
                <span>
                  {total === 0 ? 0 : startIdx + 1} - {Math.min(startIdx + rowsPerPage, total)} of{" "}
                  {total}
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
        </div>
      )}
    </div>
  );
}

