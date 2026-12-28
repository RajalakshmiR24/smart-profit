"use client";

import React, { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useMarket } from "@/context/MarketContext";
import { useTheme } from "@/context/ThemeContext";
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";
import { ErrorState } from "@/components/common/ErrorState";
import { cn } from "@/lib/utils";
import type { DataMeta } from "@/types/market";

interface WorldIndexPin {
  id: string;
  name: string;
  region: string;
  price: number;
  change: number;
  change_pct: number;
  x: number;
  y: number;
}

interface WorldIndicesResponse {
  last_updated: string;
  indices: WorldIndexPin[];
  meta: DataMeta;
}

export function WorldIndicesView() {
  const { setMeta, refreshTick } = useMarket();
  const { theme } = useTheme();
  const [data, setData] = useState<WorldIndicesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [manualTick, setManualTick] = useState(0);
  const [hovered, setHovered] = useState<WorldIndexPin | null>(null);

  useEffect(() => {
    let active = true;
    apiFetch<WorldIndicesResponse>("/world-indices")
      .then((res) => {
        if (!active) return;
        setError(null);
        setData(res);
        setMeta(res.meta);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load world indices.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refreshTick, manualTick, setMeta]);

  const isLight = theme === "light";
  const landFill = isLight ? "#b8bdc2" : "#24324d";
  const landStroke = isLight ? "#f8fafc" : "#0e1628";

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-sm">
        <h1 className="font-semibold text-white">World Indices</h1>
        <span className="text-slate-600">|</span>
        <span className="text-xs text-slate-400">Tool</span>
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
        <div className="rounded-lg border border-[#1e2a45] bg-[#0e1628] shadow-sm overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1e2a45] px-4 py-2.5 text-xs">
            <span className="font-semibold text-slate-200">World Map with Indices</span>
            <span className="text-[11px] text-slate-400 tabular-nums">
              Last Updated At: <strong className="text-slate-200">{data.last_updated}</strong>
            </span>
            <button
              type="button"
              onClick={() => setManualTick((n) => n + 1)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#e53924] hover:underline cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>
          </div>

          <div className="relative w-full aspect-[16/8.2] min-h-[420px] bg-[#0b1222]">
            {/* Offline stylized world continent SVG */}
            <svg
              viewBox="0 0 1000 500"
              className="h-full w-full"
              preserveAspectRatio="xMidYMid meet"
              aria-label="World map of major market indices"
            >
              {/* North America */}
              <path
                d="M110,95 L235,62 L320,82 L305,135 L335,162 L272,212 L245,258 L215,255 L195,222 L152,188 L125,138 Z"
                fill={landFill}
                stroke={landStroke}
                strokeWidth="2"
              />
              {/* Greenland */}
              <path d="M350,42 L430,38 L442,84 L380,104 L348,72 Z" fill={landFill} stroke={landStroke} strokeWidth="2" />
              {/* South America */}
              <path
                d="M250,275 L318,285 L368,342 L340,418 L295,468 L272,462 L266,385 L238,325 Z"
                fill={landFill}
                stroke={landStroke}
                strokeWidth="2"
              />
              {/* Europe */}
              <path
                d="M452,102 L515,78 L585,90 L578,158 L535,172 L475,168 L446,142 Z"
                fill={landFill}
                stroke={landStroke}
                strokeWidth="2"
              />
              {/* UK */}
              <path d="M448,112 L462,108 L466,130 L450,132 Z" fill={landFill} stroke={landStroke} strokeWidth="1.5" />
              {/* Africa */}
              <path
                d="M460,185 L555,180 L612,235 L605,305 L560,390 L515,392 L495,315 L446,245 Z"
                fill={landFill}
                stroke={landStroke}
                strokeWidth="2"
              />
              {/* Asia */}
              <path
                d="M578,90 L795,72 L910,122 L890,192 L838,242 L788,268 L728,288 L692,265 L665,245 L618,232 L582,165 Z"
                fill={landFill}
                stroke={landStroke}
                strokeWidth="2"
              />
              {/* Japan */}
              <path d="M878,162 L895,158 L898,198 L875,208 Z" fill={landFill} stroke={landStroke} strokeWidth="1.5" />
              {/* Southeast Asia & Indonesia */}
              <path d="M775,288 L855,295 L862,315 L778,308 Z" fill={landFill} stroke={landStroke} strokeWidth="1.5" />
              {/* Australia */}
              <path
                d="M785,342 L882,336 L908,392 L862,432 L782,415 Z"
                fill={landFill}
                stroke={landStroke}
                strokeWidth="2"
              />
            </svg>

            {/* Floating Bubble Pins */}
            {data.indices.map((pin) => {
              const isPos = pin.change_pct >= 0;
              return (
                <div
                  key={pin.id}
                  onMouseEnter={() => setHovered(pin)}
                  onMouseLeave={() => setHovered(null)}
                  style={{ left: `${pin.x}%`, top: `${pin.y}%` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-0.5 cursor-pointer group z-10 hover:z-30"
                >
                  <div
                    className={cn(
                      "flex h-12 w-12 sm:h-14 sm:w-14 flex-col items-center justify-center rounded-full shadow-lg text-white leading-tight transition-transform group-hover:scale-110 ring-2",
                      isPos
                        ? "bg-[#22a03c]/95 ring-emerald-300/60"
                        : "bg-[#e53924]/95 ring-rose-300/60"
                    )}
                  >
                    <span className="text-[9.5px] sm:text-[10.5px] font-bold tabular-nums">
                      {pin.price.toFixed(pin.price < 100 ? 2 : 0)}
                    </span>
                    <span className="text-[8.5px] sm:text-[9px] font-semibold tabular-nums">
                      {pin.change_pct >= 0 ? "+" : ""}
                      {pin.change_pct.toFixed(2)}%
                    </span>
                    <span className="text-[8px] opacity-90 tabular-nums">
                      {pin.change >= 0 ? "+" : ""}
                      {pin.change.toFixed(pin.price < 100 ? 2 : 0)}
                    </span>
                  </div>
                  <span className="rounded bg-[#0a1222]/85 px-1.5 py-0.5 text-[9px] sm:text-[10px] font-bold text-white whitespace-nowrap shadow">
                    {pin.name}
                  </span>
                </div>
              );
            })}

            {/* Hover Summary Strip */}
            {hovered && (
              <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-40 rounded-lg border border-[#243456] bg-[#0e1628]/95 px-4 py-2 text-xs shadow-xl flex items-center gap-4 tabular-nums">
                <span className="font-bold text-white">{hovered.name}</span>
                <span className="text-slate-300">Price: <strong className="text-white">{hovered.price}</strong></span>
                <span className={hovered.change_pct >= 0 ? "font-bold text-[#22a03c]" : "font-bold text-[#e53924]"}>
                  {hovered.change >= 0 ? "+" : ""}{hovered.change} ({hovered.change_pct >= 0 ? "+" : ""}{hovered.change_pct.toFixed(2)}%)
                </span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

