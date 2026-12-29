"use client";

import React, { useEffect, useState } from "react";
import { ResponsiveContainer, Tooltip, Treemap } from "recharts";
import { apiFetch, buildQuery } from "@/lib/api";
import { useMarket } from "@/context/MarketContext";
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";
import { ErrorState } from "@/components/common/ErrorState";
import { Select } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { formatCompact, formatNumber, formatPercent } from "@/lib/format";
import type { DataMeta } from "@/types/market";
import { getDefaultMarketMode, getDefaultTradingDate } from "@/lib/marketMode";

interface BuzzItem {
  symbol: string;
  change_pct: number;
  abs_size: number;
  oi_change_pct: number;
  ltp: number;
  volume: number;
  buildup_type: string;
}

interface FuturesBuzzResponse {
  mode: "live" | "historical";
  index: string;
  selected_date: string;
  advances: number;
  declines: number;
  items: BuzzItem[];
  meta: DataMeta;
}

interface CustomCellProps {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  symbol?: string;
  change_pct?: number;
}

function TreemapCell(props: CustomCellProps) {
  const { x = 0, y = 0, width = 0, height = 0, symbol = "", change_pct = 0 } = props;
  if (width <= 4 || height <= 4 || !symbol) return null;

  const isUp = change_pct >= 0;
  const fill = isUp ? (change_pct > 1.0 ? "#b7dfb1" : "#c6e5c0") : change_pct < -0.5 ? "#c92a2a" : "#b91c1c";
  const textColor = isUp ? "#122414" : "#fff5f5";
  const showText = width > 42 && height > 28;
  const showPct = width > 42 && height > 44;

  return (
    <g>
      <rect
        x={x}
        y={y}
        width={width}
        height={height}
        fill={fill}
        stroke="#0e1628"
        strokeWidth={2}
      />
      {showText && (
        <text
          x={x + width / 2}
          y={y + height / 2 - (showPct ? 5 : -4)}
          textAnchor="middle"
          fill={textColor}
          fontSize={Math.max(8, Math.min(11, Math.floor(width / 9)))}
          fontWeight={700}
        >
          {symbol}
        </text>
      )}
      {showPct && (
        <text
          x={x + width / 2}
          y={y + height / 2 + 10}
          textAnchor="middle"
          fill={textColor}
          fontSize={Math.max(8, Math.min(10, Math.floor(width / 10)))}
          fontWeight={600}
        >
          {change_pct}%
        </text>
      )}
    </g>
  );
}

export function FuturesOIBuzzView() {
  const { setMeta, refreshTick } = useMarket();
  const [mode, setMode] = useState<"live" | "historical">(getDefaultMarketMode);
  const [indexName, setIndexName] = useState("NIFTY50");
  const [selectedDate, setSelectedDate] = useState(getDefaultTradingDate);
  const [search, setSearch] = useState("");

  const [query, setQuery] = useState({
    mode: getDefaultMarketMode(),
    index: "NIFTY50",
    date: getDefaultTradingDate(),
    search: "",
    nonce: 0,
  });

  const [data, setData] = useState<FuturesBuzzResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const qs = buildQuery({
      index: query.index,
      mode: query.mode,
      date: query.mode === "historical" ? query.date : undefined,
      search: query.search || undefined,
    });
    apiFetch<FuturesBuzzResponse>(`/futures-buzz${qs}`)
      .then((res) => {
        if (!active) return;
        setError(null);
        setData(res);
        setMeta(res.meta);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load Futures SP Buzz.");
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
    setQuery({ mode, index: indexName, date: selectedDate, search, nonce: Date.now() });
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 text-sm">
        <h1 className="font-semibold text-white">Sp Buzz</h1>
        <span className="text-slate-600">|</span>
        <span className="text-xs text-slate-400">Futures Analysis</span>
      </div>

      {/* Exact Filter Bar */}
      <form onSubmit={handleGo} className="rounded-lg border border-[#1e2a45] bg-[#0e1628] px-3 py-2 shadow-sm">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-2">
            <div className="mb-1.5 text-[11px] font-medium text-slate-400">Mode</div>
            <div className="flex h-8 items-center gap-3 text-xs">
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-200 whitespace-nowrap">
                <input type="radio" name="fb-mode" checked={mode === "live"} onChange={() => setMode("live")} className="accent-[#e53924]" />
                <span>Live data</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-200 whitespace-nowrap">
                <input type="radio" name="fb-mode" checked={mode === "historical"} onChange={() => setMode("historical")} className="accent-[#e53924]" />
                <span>Historical</span>
              </label>
            </div>
          </div>

          <div className="lg:col-span-3">
            <label htmlFor="fb-index" className="mb-1.5 block text-[11px] font-medium text-slate-400">Index</label>
            <Select id="fb-index" className="w-full" value={indexName} onChange={(e) => setIndexName(e.target.value)}>
              <option value="NIFTY50" className="bg-[#0e1628]">Nifty 50</option>
              <option value="BANKNIFTY" className="bg-[#0e1628]">Nifty Bank</option>
            </Select>
          </div>

          <div className="lg:col-span-3">
            <label htmlFor="fb-date" className="mb-1.5 block text-[11px] font-medium text-slate-400">Date</label>
            <Input id="fb-date" type="date" value={selectedDate} disabled={mode === "live"} onChange={(e) => setSelectedDate(e.target.value)} />
          </div>

          <div className="lg:col-span-3">
            <label htmlFor="fb-search" className="mb-1.5 block text-[11px] font-medium text-slate-400">Search</label>
            <Input
              id="fb-search"
              placeholder="Search for particular symbol"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="lg:col-span-1">
            <div className="mb-1.5 text-[11px] font-medium text-slate-400">Actions</div>
            <button type="submit" className="h-8 w-full rounded-[4px] bg-[#c92a1d] px-3 text-xs font-semibold text-white hover:bg-[#b02216] cursor-pointer">
              Go
            </button>
          </div>
        </div>
      </form>

      <div className="text-right text-[11px] text-slate-400">
        Data last Updated At: {data ? data.meta.market_session.exchange_time : "-"}
      </div>

      {loading ? (
        <LoadingSkeleton rows={8} />
      ) : error || !data ? (
        <ErrorState message={error || "No heatmap data."} onRetry={() => setQuery((q) => ({ ...q, nonce: Date.now() }))} />
      ) : (
        <div className="rounded-lg border border-[#1e2a45] bg-[#0e1628] p-4 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-100">Sp Buzz (Change in % wise)</h2>
            <div className="text-sm font-bold text-amber-300 tabular-nums">
              Advance: <span className="text-emerald-400">{data.advances}</span> / Decline:{" "}
              <span className="text-rose-400">{data.declines}</span>
            </div>
          </div>

          <div style={{ width: "100%", height: 470 }}>
            <ResponsiveContainer width="100%" height="100%">
              <Treemap
                data={data.items.map((item) => ({ ...item, name: item.symbol, size: item.abs_size }))}
                dataKey="size"
                nameKey="symbol"
                isAnimationActive={false}
                content={<TreemapCell />}
              >
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const item = payload[0].payload as BuzzItem;
                    return (
                      <div className="rounded-md border border-[#2a3b60] bg-[#0a1120] p-2.5 text-[11px] shadow-xl space-y-0.5 tabular-nums">
                        <div className="font-bold text-white">{item.symbol}</div>
                        <div className={item.change_pct >= 0 ? "text-emerald-400" : "text-rose-400"}>
                          Price Chg: {formatPercent(item.change_pct)}
                        </div>
                        <div className="text-slate-300">LTP: ₹{formatNumber(item.ltp)}</div>
                        <div className="text-slate-300">SP Chg: {formatPercent(item.oi_change_pct)}</div>
                        <div className="text-slate-400">Vol: {formatCompact(item.volume)}</div>
                        <div className="text-sky-300">{item.buildup_type}</div>
                      </div>
                    );
                  }}
                />
              </Treemap>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  );
}

