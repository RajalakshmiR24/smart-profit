"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch, buildQuery } from "@/lib/api";
import { useMarket } from "@/context/MarketContext";
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";
import { ErrorState } from "@/components/common/ErrorState";
import { Select } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { FuturesOIResponse, FuturesOIRow } from "@/types/market";
import { getDefaultMarketMode, getDefaultTradingDate } from "@/lib/marketMode";

interface TileSpec {
  symbol: string;
  baseLtp: number;
  mcap: number; // relative weight
}

interface SectorGroup {
  name: string;
  weight: number;
  col: number; // 0..4 column group for clean mosaic layout
  tiles: TileSpec[];
}

const HEATMAP_SECTORS: SectorGroup[] = [
  {
    name: "Financial Services",
    col: 0,
    weight: 100,
    tiles: [
      { symbol: "ICICIBANK", baseLtp: 1296.25, mcap: 92 },
      { symbol: "SBIN", baseLtp: 846.9, mcap: 76 },
      { symbol: "BAJFINANCE", baseLtp: 7215.0, mcap: 68 },
      { symbol: "AXISBANK", baseLtp: 1164.55, mcap: 50 },
      { symbol: "BAJAJFINSV", baseLtp: 1817.6, mcap: 42 },
      { symbol: "HDFCBANK", baseLtp: 1768.4, mcap: 98 },
      { symbol: "SBILIFE", baseLtp: 1725.4, mcap: 32 },
      { symbol: "SHRIRAMFIN", baseLtp: 859.7, mcap: 28 },
      { symbol: "JIOFIN", baseLtp: 202.65, mcap: 28 },
      { symbol: "BSE", baseLtp: 4217.2, mcap: 26 },
      { symbol: "HDFCLIFE", baseLtp: 587.7, mcap: 28 },
      { symbol: "KOTAKBANK", baseLtp: 513.1, mcap: 36 },
    ],
  },
  {
    name: "Oil Gas & Consumable Fuels",
    col: 1,
    weight: 56,
    tiles: [
      { symbol: "RELIANCE", baseLtp: 1324.8, mcap: 96 },
      { symbol: "ONGC", baseLtp: 214.21, mcap: 38 },
      { symbol: "COALINDIA", baseLtp: 381.3, mcap: 36 },
    ],
  },
  {
    name: "Information Technology",
    col: 1,
    weight: 44,
    tiles: [
      { symbol: "TCS", baseLtp: 4148.6, mcap: 88 },
      { symbol: "INFY", baseLtp: 1882.75, mcap: 72 },
      { symbol: "HCLTECH", baseLtp: 1396.2, mcap: 48 },
      { symbol: "TECHM", baseLtp: 895.9, mcap: 26 },
    ],
  },
  {
    name: "Automobile and Auto Components",
    col: 2,
    weight: 34,
    tiles: [
      { symbol: "M&M", baseLtp: 3435.6, mcap: 58 },
      { symbol: "BAJAJ-AUTO", baseLtp: 10344.0, mcap: 42 },
      { symbol: "MARUTI", baseLtp: 13207.0, mcap: 58 },
      { symbol: "EICHERMOT", baseLtp: 8372.5, mcap: 38 },
    ],
  },
  {
    name: "Telecommunication",
    col: 2,
    weight: 30,
    tiles: [{ symbol: "BHARTIARTL", baseLtp: 1644.2, mcap: 84 }],
  },
  {
    name: "Fast Moving Consumer Goods",
    col: 2,
    weight: 36,
    tiles: [
      { symbol: "HINDUNILVR", baseLtp: 2131.7, mcap: 68 },
      { symbol: "ITC", baseLtp: 476.3, mcap: 64 },
      { symbol: "NESTLEIND", baseLtp: 1282.3, mcap: 34 },
      { symbol: "TATACONSUM", baseLtp: 1115.6, mcap: 30 },
    ],
  },
  {
    name: "Healthcare",
    col: 3,
    weight: 42,
    tiles: [
      { symbol: "SUNPHARMA", baseLtp: 2153.8, mcap: 70 },
      { symbol: "APOLLOHOSP", baseLtp: 9489.5, mcap: 36 },
      { symbol: "CIPLA", baseLtp: 1543.4, mcap: 38 },
      { symbol: "DRREDDY", baseLtp: 1353.0, mcap: 34 },
      { symbol: "MAXHEALTH", baseLtp: 1111.3, mcap: 32 },
    ],
  },
  {
    name: "Consumer Durables",
    col: 3,
    weight: 30,
    tiles: [
      { symbol: "TITAN", baseLtp: 4768.0, mcap: 66 },
      { symbol: "ASIANPAINT", baseLtp: 2420.0, mcap: 44 },
    ],
  },
  {
    name: "Services",
    col: 3,
    weight: 28,
    tiles: [
      { symbol: "ADANIPORTS", baseLtp: 1824.9, mcap: 62 },
      { symbol: "INDIGO", baseLtp: 5258.5, mcap: 40 },
    ],
  },
  {
    name: "Metals & Mining",
    col: 4,
    weight: 36,
    tiles: [
      { symbol: "JSWSTEEL", baseLtp: 1303.3, mcap: 52 },
      { symbol: "HINDALCO", baseLtp: 913.75, mcap: 48 },
      { symbol: "ADANIENT", baseLtp: 2548.9, mcap: 56 },
      { symbol: "TATASTEEL", baseLtp: 157.04, mcap: 54 },
    ],
  },
  {
    name: "Construction",
    col: 4,
    weight: 24,
    tiles: [{ symbol: "LT", baseLtp: 3692.1, mcap: 78 }],
  },
  {
    name: "Power",
    col: 4,
    weight: 20,
    tiles: [
      { symbol: "NTPC", baseLtp: 317.2, mcap: 52 },
      { symbol: "POWERGRID", baseLtp: 267.95, mcap: 44 },
    ],
  },
  {
    name: "Capital Goods",
    col: 4,
    weight: 20,
    tiles: [{ symbol: "BEL", baseLtp: 413.1, mcap: 50 }],
  },
];

function hashNum(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function tileBg(pct: number): { bg: string; text: string } {
  if (pct >= 1.5) return { bg: "#19a957", text: "#042211" };
  if (pct >= 0.75) return { bg: "#3ec17c", text: "#052a16" };
  if (pct >= 0.25) return { bg: "#7cc9a0", text: "#0b2e1b" };
  if (pct > 0) return { bg: "#a7c4b5", text: "#14221c" };
  if (pct <= -1.5) return { bg: "#e52d36", text: "#ffffff" };
  if (pct <= -0.75) return { bg: "#ef5e66", text: "#2c0608" };
  if (pct <= -0.25) return { bg: "#df9ea2", text: "#2e1416" };
  return { bg: "#cbc1c2", text: "#262223" };
}

export function SectorHeatmapView() {
  const router = useRouter();
  const { setMeta, refreshTick } = useMarket();
  const [mode, setMode] = useState<"live" | "historical">(getDefaultMarketMode);
  const [indexFilter, setIndexFilter] = useState("nifty50");
  const [selectedDate, setSelectedDate] = useState(getDefaultTradingDate);
  const [sizeBy, setSizeBy] = useState<"mcap" | "equal" | "chg">("mcap");
  const [hovered, setHovered] = useState<{
    symbol: string;
    sector: string;
    ltp: number;
    pct: number;
    mcap: number;
  } | null>(null);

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
        if (active) setError(err instanceof Error ? err.message : "Failed to load heatmap.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refreshTick, tick, setMeta]);

  const enrichedColumns = useMemo(() => {
    const liveMap = new Map<string, FuturesOIRow>();
    for (const r of fut?.rows ?? []) liveMap.set(r.symbol.toUpperCase(), r);

    const activeSectors =
      indexFilter === "bank"
        ? HEATMAP_SECTORS.filter((s) => s.name === "Financial Services")
        : indexFilter === "it"
        ? HEATMAP_SECTORS.filter((s) => s.name === "Information Technology" || s.name === "Telecommunication")
        : HEATMAP_SECTORS;

    const cols: Array<Array<{
      name: string;
      weight: number;
      tiles: Array<{ symbol: string; ltp: number; pct: number; mcap: number; spanWeight: number }>;
    }>> = indexFilter === "nifty50" ? [[], [], [], [], []] : [[]];

    activeSectors.forEach((sec) => {
      const tiles = sec.tiles.map((t) => {
        const live = liveMap.get(t.symbol.toUpperCase());
        const h = hashNum(`${t.symbol}-${selectedDate}`);
        const pct = live ? live.price_change_pct : Number((((h % 360) - 180) / 100).toFixed(2));
        const ltp = live ? live.spot_price : t.baseLtp;
        const spanWeight =
          sizeBy === "equal" ? 1 : sizeBy === "chg" ? Math.max(0.4, Math.abs(pct) + 0.5) : t.mcap;
        return { symbol: t.symbol, ltp, pct, mcap: t.mcap, spanWeight };
      });
      const colIdx = indexFilter === "nifty50" ? sec.col : 0;
      cols[colIdx].push({ name: sec.name, weight: sec.weight, tiles });
    });

    return cols;
  }, [fut, indexFilter, selectedDate, sizeBy]);

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 text-sm">
        <h1 className="font-semibold text-white">Sector-wise heatmap</h1>
        <span className="text-slate-600">|</span>
        <span className="text-xs text-slate-400">Equity</span>
      </div>

      {/* Filter Bar */}
      <div className="rounded-lg border border-[#1e2a45] bg-[#0e1628] px-3 py-2 shadow-sm">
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
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Index</label>
            <Select className="w-full" value={indexFilter} onChange={(e) => setIndexFilter(e.target.value)}>
              <option value="nifty50" className="bg-[#0e1628]">Nifty 50</option>
              <option value="bank" className="bg-[#0e1628]">Nifty Bank</option>
              <option value="it" className="bg-[#0e1628]">Nifty IT &amp; Telecom</option>
            </Select>
          </div>

          <div className="lg:col-span-3">
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Date</label>
            <Input
              type="date"
              value={selectedDate}
              disabled={mode === "live"}
              onChange={(e) => setSelectedDate(e.target.value)}
            />
          </div>

          <div className="lg:col-span-3">
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Size</label>
            <Select className="w-full" value={sizeBy} onChange={(e) => setSizeBy(e.target.value as "mcap" | "equal" | "chg")}>
              <option value="mcap" className="bg-[#0e1628]">Market Cap</option>
              <option value="equal" className="bg-[#0e1628]">Equal Weight</option>
              <option value="chg" className="bg-[#0e1628]">% Change Magnitude</option>
            </Select>
          </div>

          <div className="lg:col-span-1">
            <div className="mb-1.5 text-[11px] font-medium text-slate-400">Actions</div>
            <button
              type="button"
              onClick={() => setTick((n) => n + 1)}
              className="h-8 w-full rounded-[4px] bg-[#c92a1d] px-3 text-xs font-semibold text-white hover:bg-[#b02216] cursor-pointer"
            >
              Go
            </button>
          </div>
        </div>
      </div>

      {/* Heatmap Canvas */}
      {loading ? (
        <LoadingSkeleton rows={12} />
      ) : error ? (
        <ErrorState message={error} onRetry={() => setTick((n) => n + 1)} />
      ) : (
        <div className="rounded-lg border border-[#1e2a45] bg-[#0e1628] p-3 shadow-sm space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded bg-[#334155] px-3 py-1 text-xs font-bold text-white">
            <span>All</span>
            {hovered ? (
              <span className="font-medium tabular-nums text-[11px]">
                {hovered.sector} • <strong>{hovered.symbol}</strong> • LTP: {hovered.ltp.toFixed(2)} •{" "}
                <span className={hovered.pct >= 0 ? "text-emerald-300" : "text-rose-300"}>
                  {hovered.pct >= 0 ? "+" : ""}
                  {hovered.pct.toFixed(2)}%
                </span>
              </span>
            ) : (
              <span className="font-normal text-[11px] text-slate-300">
                Hover a stock for details · Click to open chart
              </span>
            )}
          </div>

          <div
            className={cn(
              "grid gap-1.5 min-h-[540px]",
              indexFilter === "nifty50"
                ? "grid-cols-1 md:grid-cols-2 xl:grid-cols-[1.25fr_1.05fr_1fr_0.95fr_0.95fr]"
                : "grid-cols-1"
            )}
          >
            {enrichedColumns.map((colSectors, cIdx) => (
              <div key={cIdx} className="flex flex-col gap-1.5">
                {colSectors.map((sec) => (
                  <div
                    key={sec.name}
                    className="flex flex-col rounded-[3px] border border-[#475569]/70 bg-[#1e293b] p-0.5 overflow-hidden"
                    style={{ flexGrow: sec.weight, minHeight: 110 }}
                  >
                    <div className="truncate bg-[#334155] px-2 py-0.5 text-center text-[10.5px] font-bold text-white">
                      {sec.name}
                    </div>
                    <div className="flex flex-wrap flex-1 gap-0.5 p-0.5">
                      {sec.tiles.map((t) => {
                        const style = tileBg(t.pct);
                        return (
                          <button
                            key={t.symbol}
                            type="button"
                            onMouseEnter={() =>
                              setHovered({
                                symbol: t.symbol,
                                sector: sec.name,
                                ltp: t.ltp,
                                pct: t.pct,
                                mcap: t.mcap,
                              })
                            }
                            onMouseLeave={() => setHovered(null)}
                            onClick={() => router.push(`/oi-charts?symbol=${t.symbol}`)}
                            style={{
                              backgroundColor: style.bg,
                              color: style.text,
                              flexGrow: t.spanWeight,
                              minWidth: t.spanWeight > 60 ? "44%" : "30%",
                              minHeight: t.spanWeight > 60 ? 78 : 54,
                            }}
                            className="flex flex-col items-center justify-center rounded-[2px] px-1.5 py-2 text-center transition-opacity hover:opacity-90 cursor-pointer"
                          >
                            <span className="text-[11px] font-bold leading-tight truncate max-w-full">
                              {t.symbol}
                            </span>
                            <span className="text-[10.5px] font-semibold tabular-nums leading-tight">
                              {t.pct.toFixed(2)}%
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

