"use client";

import React, { useEffect, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Download, RefreshCw } from "lucide-react";
import { apiFetch, buildQuery } from "@/lib/api";
import { useMarket } from "@/context/MarketContext";
import { useTheme } from "@/context/ThemeContext";
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";
import { ErrorState } from "@/components/common/ErrorState";
import { Input } from "@/components/ui/input";
import { formatNumber } from "@/lib/format";
import type { DataMeta } from "@/types/market";
import { getDefaultMarketMode, getDefaultTradingDate } from "@/lib/marketMode";

interface VixPoint {
  time: string;
  vix: number;
  nifty: number;
  banknifty: number;
}

interface VixResponse {
  mode: "live" | "historical";
  selected_date: string;
  series: VixPoint[];
  meta: DataMeta;
}

function DualAxisVixChart({
  title,
  data,
  priceKey,
  priceLabel,
  onRefresh,
  onDownload,
}: {
  title: string;
  data: VixPoint[];
  priceKey: "nifty" | "banknifty";
  priceLabel: string;
  onRefresh: () => void;
  onDownload: () => void;
}) {
  const { theme } = useTheme();
  const isLight = theme === "light";

  return (
    <div className="rounded-lg border border-[#1e2a45] bg-[#0e1628] p-4 shadow-sm space-y-2">
      <div className="flex items-center justify-between">
        <div className="w-16" />
        <h2 className="text-sm font-semibold text-[#c92a1d]">{title}</h2>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onRefresh}
            title="Refresh"
            className="rounded border border-[#243456] bg-[#0a1222] p-1.5 text-slate-300 hover:text-white cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onDownload}
            title="Download CSV"
            className="rounded border border-[#243456] bg-[#0a1222] p-1.5 text-slate-300 hover:text-white cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="relative h-[300px] w-full">
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-15 select-none">
          <div className="text-2xl font-extrabold text-slate-400">Smart Profit</div>
        </div>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 10, right: 10, left: 0, bottom: 5 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={isLight ? "#e2e8f0" : "#1a253d"} />
            <XAxis
              dataKey="time"
              minTickGap={28}
              tick={{ fill: isLight ? "#475569" : "#94a3b8", fontSize: 10 }}
            />
            <YAxis
              yAxisId="vix"
              orientation="left"
              domain={["auto", "auto"]}
              tick={{ fill: isLight ? "#475569" : "#94a3b8", fontSize: 10 }}
              width={46}
            />
            <YAxis
              yAxisId="price"
              orientation="right"
              domain={["auto", "auto"]}
              tickFormatter={(v) => formatNumber(Number(v), 0)}
              tick={{ fill: isLight ? "#475569" : "#94a3b8", fontSize: 10 }}
              width={56}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: isLight ? "#ffffff" : "#0b1222",
                borderColor: isLight ? "#cbd5e1" : "#1e2a45",
                fontSize: 11,
              }}
            />
            <Line
              yAxisId="vix"
              type="monotone"
              dataKey="vix"
              name="India VIX"
              stroke="#0ea5e9"
              strokeWidth={2}
              dot={false}
            />
            <Line
              yAxisId="price"
              type="monotone"
              dataKey={priceKey}
              name={priceLabel}
              stroke="#f59e0b"
              strokeWidth={2}
              dot={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <div className="flex items-center justify-center gap-6 text-xs text-slate-300">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full border-2 border-[#0ea5e9]" />
          Vix
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full border-2 border-[#f59e0b]" />
          Price
        </span>
      </div>
    </div>
  );
}

export function VixIndexView() {
  const { setMeta, refreshTick } = useMarket();
  const [mode, setMode] = useState<"live" | "historical">(getDefaultMarketMode);
  const [selectedDate, setSelectedDate] = useState(getDefaultTradingDate);
  const [query, setQuery] = useState({ mode: getDefaultMarketMode(), date: "", tick: 0 });
  const [data, setData] = useState<VixResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const qs = buildQuery({
      mode: query.mode,
      date: query.mode === "historical" ? query.date || undefined : undefined,
    });
    apiFetch<VixResponse>(`/vix-index${qs}`)
      .then((res) => {
        if (!active) return;
        setError(null);
        setData(res);
        setMeta(res.meta);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load VIX & Index data.");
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
    setQuery({ mode, date: selectedDate, tick: query.tick + 1 });
  };

  const exportCsv = () => {
    if (!data) return;
    const lines = ["Time,India VIX,NIFTY 50,BANKNIFTY"];
    for (const p of data.series) lines.push(`${p.time},${p.vix},${p.nifty},${p.banknifty}`);
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "smart-profit-vix-index.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 text-sm">
        <h1 className="font-semibold text-white">Vix &amp; Index</h1>
        <span className="text-slate-600">|</span>
        <span className="text-xs text-slate-400">Tool</span>
      </div>

      <form
        onSubmit={handleGo}
        className="rounded-lg border border-[#1e2a45] bg-[#0e1628] px-3 py-2 shadow-sm flex flex-wrap items-end justify-between gap-3"
      >
        <div className="flex flex-wrap items-end gap-5">
          <div>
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

          <div className="w-48">
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Select Date</label>
            <Input
              type="date"
              value={selectedDate}
              disabled={mode === "live"}
              onChange={(e) => setSelectedDate(e.target.value)}
            />
          </div>

          <div>
            <div className="mb-1.5 text-[11px] font-medium text-slate-400">Action</div>
            <button
              type="submit"
              className="h-8 rounded-[4px] bg-[#c92a1d] px-4 text-xs font-semibold text-white hover:bg-[#b02216] cursor-pointer"
            >
              Go
            </button>
          </div>
        </div>

        {data && (
          <div className="text-[11px] text-slate-400 tabular-nums">
            Data Auto-updated At: <strong className="text-slate-200">{data.meta.market_session.exchange_time}</strong>
          </div>
        )}
      </form>

      {loading ? (
        <LoadingSkeleton rows={12} />
      ) : error || !data ? (
        <ErrorState message={error || "No data available."} onRetry={() => setQuery((q) => ({ ...q, tick: q.tick + 1 }))} />
      ) : (
        <div className="space-y-2">
          <DualAxisVixChart
            title="India Vix Vs. Nifty"
            data={data.series}
            priceKey="nifty"
            priceLabel="NIFTY 50"
            onRefresh={() => setQuery((q) => ({ ...q, tick: q.tick + 1 }))}
            onDownload={exportCsv}
          />
          <DualAxisVixChart
            title="India Vix Vs. Banknifty"
            data={data.series}
            priceKey="banknifty"
            priceLabel="BANKNIFTY"
            onRefresh={() => setQuery((q) => ({ ...q, tick: q.tick + 1 }))}
            onDownload={exportCsv}
          />
        </div>
      )}
    </div>
  );
}

