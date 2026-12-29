"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  createChart,
  ColorType,
  CrosshairMode,
  TickMarkType,
  type IChartApi,
  type Time,
} from "lightweight-charts";
import { createIstChartLocalization, formatChartTickMark } from "@/lib/chartTime";
import { Crosshair, Download, RefreshCw, RotateCcw } from "lucide-react";
import { apiFetch, buildQuery } from "@/lib/api";
import { useMarket } from "@/context/MarketContext";
import { useTheme } from "@/context/ThemeContext";
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";
import { ErrorState } from "@/components/common/ErrorState";
import { cn } from "@/lib/utils";
import type { DataMeta } from "@/types/market";

interface LsrPoint {
  date: string;
  display_date: string;
  unix_time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  lsr: number;
}

interface LsrResponse {
  as_on: string;
  latest_lsr: number;
  series: LsrPoint[];
  meta: DataMeta;
}

export function FiiLongShortRatioView() {
  const { setMeta, refreshTick } = useMarket();
  const { theme } = useTheme();
  const chartContainerRef = useRef<HTMLDivElement | null>(null);
  const chartApiRef = useRef<IChartApi | null>(null);

  const [days, setDays] = useState(240);
  const [showCandles, setShowCandles] = useState(true);
  const [showLsr, setShowLsr] = useState(true);
  const [crosshairOn, setCrosshairOn] = useState(true);
  const [manualTick, setManualTick] = useState(0);

  const [data, setData] = useState<LsrResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiFetch<LsrResponse>(`/fii-long-short-ratio${buildQuery({ days })}`)
      .then((res) => {
        if (!active) return;
        setError(null);
        setData(res);
        setMeta(res.meta);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load FII Long Short Ratio.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [days, refreshTick, manualTick, setMeta]);

  useEffect(() => {
    if (!chartContainerRef.current || !data || data.series.length === 0) return;
    const isLight = theme === "light";

    const chart = createChart(chartContainerRef.current, {
      width: chartContainerRef.current.clientWidth || 960,
      height: 480,
      layout: {
        background: { type: ColorType.Solid, color: isLight ? "#ffffff" : "#0b1222" },
        textColor: isLight ? "#475569" : "#8b9bb8",
        fontSize: 11,
        attributionLogo: false,
      },
      grid: {
        vertLines: { visible: false },
        horzLines: { color: isLight ? "#e2e8f0" : "#17233b" },
      },
      localization: createIstChartLocalization(true),
      crosshair: {
        mode: crosshairOn ? CrosshairMode.Normal : CrosshairMode.Hidden,
        vertLine: { labelBackgroundColor: "#131722" },
        horzLine: { labelBackgroundColor: "#131722" },
      },
      leftPriceScale: {
        visible: true,
        borderColor: isLight ? "#cbd5e1" : "#1e2a45",
      },
      rightPriceScale: {
        visible: true,
        borderColor: isLight ? "#cbd5e1" : "#1e2a45",
      },
      timeScale: {
        borderColor: isLight ? "#cbd5e1" : "#1e2a45",
        tickMarkFormatter: (time: Time, tickMarkType: TickMarkType) =>
          formatChartTickMark(time, tickMarkType, true),
      },
    });
    chartApiRef.current = chart;

    if (showCandles) {
      const candles = chart.addCandlestickSeries({
        priceScaleId: "left",
        upColor: "#22a03c",
        downColor: "#e53924",
        borderUpColor: "#22a03c",
        borderDownColor: "#e53924",
        wickUpColor: "#22a03c",
        wickDownColor: "#e53924",
      });
      candles.setData(
        data.series.map((p) => ({
          time: p.unix_time as Time,
          open: p.open,
          high: p.high,
          low: p.low,
          close: p.close,
        }))
      );
    }

    if (showLsr) {
      const line = chart.addLineSeries({
        priceScaleId: "right",
        color: "#e53924",
        lineWidth: 2,
        title: "FII L.S.R %",
        priceFormat: { type: "custom", formatter: (v: number) => `${v.toFixed(0)} %` },
      });
      line.setData(
        data.series.map((p) => ({
          time: p.unix_time as Time,
          value: p.lsr,
        }))
      );
    }

    chart.timeScale().fitContent();
    const onResize = () => {
      if (chartContainerRef.current) {
        chart.applyOptions({ width: chartContainerRef.current.clientWidth });
      }
    };
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      chartApiRef.current = null;
      chart.remove();
    };
  }, [data, showCandles, showLsr, crosshairOn, theme]);

  const handleDownload = () => {
    const canvas = chartContainerRef.current?.querySelector("canvas");
    if (!canvas) return;
    const link = document.createElement("a");
    link.download = "smart-profit-fii-lsr.png";
    link.href = canvas.toDataURL("image/png");
    link.click();
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 text-sm">
        <h1 className="font-semibold text-white">FII Long Short Ratio</h1>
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
        <div className="rounded-lg border border-[#1e2a45] bg-[#0e1628] p-4 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs">
              {[90, 180, 240, 365].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDays(d)}
                  className={cn(
                    "rounded px-2 py-1 text-[11px] font-semibold cursor-pointer",
                    days === d
                      ? "bg-[#c92a1d] text-white"
                      : "bg-[#0a1222] text-slate-400 hover:text-white border border-[#243456]"
                  )}
                >
                  {d}D
                </button>
              ))}
            </div>

            <h2 className="text-sm font-semibold text-[#c92a1d]">
              FII Long Short Ratio - As on {data.as_on}, FII are long for {data.latest_lsr.toFixed(2)}%
            </h2>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setCrosshairOn((v) => !v)}
                title="Toggle Crosshair"
                className={cn(
                  "rounded border border-[#243456] bg-[#0a1222] p-1.5 hover:text-white cursor-pointer",
                  crosshairOn ? "text-sky-400" : "text-slate-400"
                )}
              >
                <Crosshair className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => chartApiRef.current?.timeScale().fitContent()}
                title="Reset Zoom"
                className="rounded border border-[#243456] bg-[#0a1222] p-1.5 text-slate-300 hover:text-white cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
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
                onClick={handleDownload}
                title="Download PNG"
                className="rounded border border-[#243456] bg-[#0a1222] p-1.5 text-slate-300 hover:text-white cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between text-[10.5px] font-medium text-slate-400 px-1">
            <span>Price (NIFTY 50)</span>
            <span>FII L.S.R %</span>
          </div>

          <div className="relative rounded border border-[#1e2a45] overflow-hidden">
            <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center opacity-15 select-none">
              <div className="text-3xl font-extrabold text-slate-400">Smart Profit</div>
            </div>
            <div ref={chartContainerRef} className="w-full" />
          </div>

          <div className="flex flex-wrap items-center justify-center gap-6 text-xs">
            <button
              type="button"
              onClick={() => setShowLsr((v) => !v)}
              className={cn(
                "inline-flex items-center gap-2 cursor-pointer",
                showLsr ? "text-slate-200 font-medium" : "text-slate-500 line-through"
              )}
            >
              <span className="h-0.5 w-5 bg-[#e53924]" />
              FII IDX Long Short Ratio
            </button>
            <button
              type="button"
              onClick={() => setShowCandles((v) => !v)}
              className={cn(
                "inline-flex items-center gap-2 cursor-pointer",
                showCandles ? "text-slate-200 font-medium" : "text-slate-500 line-through"
              )}
            >
              <span className="h-2.5 w-4 rounded-[2px] bg-[#22a03c]" />
              Nifty Candles
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

