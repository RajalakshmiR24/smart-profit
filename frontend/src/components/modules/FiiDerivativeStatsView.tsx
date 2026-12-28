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
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { DataMeta } from "@/types/market";

interface DerivRow {
  index?: number;
  date: string;
  label: string;
  iso_date: string;
  index_futures: number;
  index_options: number;
  stock_futures: number;
  stock_options: number;
}

interface DerivResponse {
  page: number;
  limit: number;
  total: number;
  chart_series: DerivRow[];
  rows: DerivRow[];
  meta: DataMeta;
}

const PANELS: Array<{ key: keyof Pick<DerivRow, "index_futures" | "index_options" | "stock_futures" | "stock_options">; label: string }> = [
  { key: "index_futures", label: "Index Futures" },
  { key: "index_options", label: "Index Options" },
  { key: "stock_futures", label: "Stock Futures" },
  { key: "stock_options", label: "Stock Options" },
];

export function FiiDerivativeStatsView() {
  const { setMeta, refreshTick } = useMarket();
  const { theme } = useTheme();
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(15);
  const [manualTick, setManualTick] = useState(0);

  const [data, setData] = useState<DerivResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiFetch<DerivResponse>(`/fii-derivative-stats${buildQuery({ page, limit: rowsPerPage })}`)
      .then((res) => {
        if (!active) return;
        setError(null);
        setData(res);
        setMeta(res.meta);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load FII derivative stats.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [page, rowsPerPage, refreshTick, manualTick, setMeta]);

  const exportCsv = () => {
    if (!data) return;
    const lines = ["Date,Index Futures,Index Options,Stock Futures,Stock Options"];
    for (const r of data.chart_series) {
      lines.push(`${r.date},${r.index_futures},${r.index_options},${r.stock_futures},${r.stock_options}`);
    }
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "smart-profit-fii-derivative-stats.csv";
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
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-sm">
        <h1 className="font-semibold text-white">FII Derivative Stats</h1>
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
        <div className="space-y-3">
          {/* 4 Stacked Bar Charts */}
          <div className="rounded-lg border border-[#1e2a45] bg-[#0e1628] p-4 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <div className="w-16" />
              <h2 className="text-sm font-semibold text-[#c92a1d]">
                FII derivative stats (Values in Crores)
              </h2>
              <div className="flex items-center gap-1">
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

            {PANELS.map((panel, pIdx) => (
              <div key={panel.key} className={pIdx > 0 ? "border-t border-[#1e2a45]/60 pt-2" : ""}>
                {pIdx === 0 && (
                  <div className="text-[10.5px] font-medium text-slate-400 mb-0.5">Crore</div>
                )}
                <div className="relative h-[165px] w-full">
                  <div className="pointer-events-none absolute inset-x-0 top-1 z-10 flex flex-col items-center justify-center select-none">
                    {pIdx === 0 && (
                      <span className="text-xs font-bold text-slate-300/80">Smart Profit</span>
                    )}
                    <span className="text-xs font-medium text-slate-400">{panel.label}</span>
                  </div>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.chart_series} margin={{ top: 18, right: 10, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={isLight ? "#e2e8f0" : "#1a253d"} />
                      <XAxis
                        dataKey="label"
                        minTickGap={38}
                        tick={{ fill: isLight ? "#475569" : "#94a3b8", fontSize: 10 }}
                      />
                      <YAxis
                        tickFormatter={(v) => formatNumber(Number(v), 0)}
                        tick={{ fill: isLight ? "#475569" : "#94a3b8", fontSize: 10 }}
                        width={60}
                      />
                      <Tooltip
                        formatter={(val: unknown) => [`₹ ${formatNumber(Number(val), 2)} Cr`, panel.label]}
                        contentStyle={{
                          backgroundColor: isLight ? "#ffffff" : "#0b1222",
                          borderColor: isLight ? "#cbd5e1" : "#1e2a45",
                          fontSize: 11,
                        }}
                      />
                      <ReferenceLine y={0} stroke="#64748b" />
                      <Bar dataKey={panel.key} maxBarSize={6}>
                        {data.chart_series.map((entry) => (
                          <Cell
                            key={`${panel.key}-${entry.iso_date}`}
                            fill={entry[panel.key] >= 0 ? "#22a03c" : "#e53924"}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            ))}
          </div>

          {/* Detailed Table Card */}
          <div className="overflow-hidden rounded-lg border border-[#1e2a45] bg-[#0e1628] shadow-sm">
            <div className="border-b border-[#1e2a45] px-4 py-3 text-center">
              <h3 className="text-sm font-semibold text-[#c92a1d]">
                Detailed FII derivative stats (Values in Crores)
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs tabular-nums">
                <thead>
                  <tr className="border-b border-[#1e2a45] bg-[#0a1222] text-[11px] font-semibold text-slate-300">
                    <th className="px-3 py-2.5 text-center w-10">#</th>
                    <th className="px-3 py-2.5 text-left whitespace-nowrap">Date</th>
                    <th className="px-3 py-2.5 text-right whitespace-nowrap">Index Futures</th>
                    <th className="px-3 py-2.5 text-right whitespace-nowrap">Index Options</th>
                    <th className="px-3 py-2.5 text-right whitespace-nowrap">Stock Futures</th>
                    <th className="px-3 py-2.5 text-right whitespace-nowrap">Stock Options</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1e2a45]/60">
                  {rows.map((r) => (
                    <tr key={r.iso_date} className="hover:bg-[#16223d]/60">
                      <td className="px-3 py-2.5 text-center font-semibold text-slate-400">
                        {r.index}
                      </td>
                      <td className="px-3 py-2.5 font-bold text-slate-100 whitespace-nowrap">
                        {r.date}
                      </td>
                      <td className={cn("px-3 py-2.5 text-right font-semibold", r.index_futures >= 0 ? "text-[#22a03c]" : "text-[#e53924]")}>
                        {formatNumber(r.index_futures, 2)}
                      </td>
                      <td className={cn("px-3 py-2.5 text-right font-semibold", r.index_options >= 0 ? "text-[#22a03c]" : "text-[#e53924]")}>
                        {formatNumber(r.index_options, 2)}
                      </td>
                      <td className={cn("px-3 py-2.5 text-right font-semibold", r.stock_futures >= 0 ? "text-[#22a03c]" : "text-[#e53924]")}>
                        {formatNumber(r.stock_futures, 2)}
                      </td>
                      <td className={cn("px-3 py-2.5 text-right font-semibold", r.stock_options >= 0 ? "text-[#22a03c]" : "text-[#e53924]")}>
                        {formatNumber(r.stock_options, 2)}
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

