"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  createChart,
  ColorType,
  LineStyle,
  PriceScaleMode,
  type IChartApi,
  type SeriesMarker,
  type Time,
} from "lightweight-charts";
import {
  Camera,
  CandlestickChart,
  Crosshair,
  Eye,
  EyeOff,
  FunctionSquare,
  Heart,
  Lock,
  Magnet,
  Maximize2,
  Minus,
  MousePointer2,
  Pencil,
  RefreshCw,
  Redo2,
  Ruler,
  Save,
  Settings2,
  SlidersHorizontal,
  Trash2,
  TrendingUp,
  Type,
  Undo2,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { apiFetch, buildQuery } from "@/lib/api";
import { useMarket } from "@/context/MarketContext";
import { useTheme } from "@/context/ThemeContext";
import {
  calcRSI,
  calcSMA,
  calcSuperTrend,
  calcVWAP,
  calcVWMA,
  type OHLCVBar,
} from "@/lib/indicators";
import { Select } from "@/components/ui/select";
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";
import { ErrorState } from "@/components/common/ErrorState";
import { formatCompact, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { DataMeta } from "@/types/market";

interface OIProfileRow {
  strike: number;
  call_oi: number;
  put_oi: number;
}

interface AdvanceChartPayload {
  symbol: string;
  contract: string;
  exchange: string;
  interval: string;
  range_key: string;
  candles: OHLCVBar[];
  oi_profile: OIProfileRow[];
  meta: DataMeta;
}

interface IndicatorState {
  vwap: boolean;
  vwma: boolean;
  supertrend: boolean;
  volume: boolean;
  rsi: boolean;
}

const DEFAULT_INDICATORS: IndicatorState = {
  vwap: true,
  vwma: true,
  supertrend: true,
  volume: true,
  rsi: true,
};

const SYMBOLS = ["NIFTY", "BANKNIFTY", "FINNIFTY", "MIDCPNIFTY", "RELIANCE", "HDFCBANK", "ICICIBANK", "SBIN"];
const INTERVALS = ["1m", "3m", "5m", "15m", "30m", "1h", "1d"];
const RANGES = ["5y", "1y", "6m", "3m", "1m", "5d", "1d"] as const;

const DRAWING_TOOLS = [
  { id: "crosshair", icon: Crosshair, label: "Crosshair" },
  { id: "trendline", icon: TrendingUp, label: "Trend Line" },
  { id: "fib", icon: SlidersHorizontal, label: "Fib Retracement" },
  { id: "brush", icon: Pencil, label: "Brush" },
  { id: "text", icon: Type, label: "Text Note" },
  { id: "favorite", icon: Heart, label: "Highlight" },
  { id: "measure", icon: Ruler, label: "Measure" },
  { id: "pointer", icon: MousePointer2, label: "Select" },
  { id: "magnet", icon: Magnet, label: "Magnet Mode" },
  { id: "lock", icon: Lock, label: "Lock Drawings" },
];

export function AdvanceChartView({
  defaultSymbol = "NIFTY",
  defaultInterval = "3m",
  compact = false,
  hideBreadcrumb = false,
  storageKey = "sp_advance_chart_layout",
}: {
  defaultSymbol?: string;
  defaultInterval?: string;
  compact?: boolean;
  hideBreadcrumb?: boolean;
  storageKey?: string;
} = {}) {
  const { setMeta } = useMarket();
  const { theme } = useTheme();
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const priceRef = useRef<HTMLDivElement | null>(null);
  const volRef = useRef<HTMLDivElement | null>(null);
  const rsiRef = useRef<HTMLDivElement | null>(null);
  const mainChartRef = useRef<IChartApi | null>(null);

  const [symbol, setSymbol] = useState(defaultSymbol);
  const [interval, setInterval] = useState(defaultInterval);
  const [rangeKey, setRangeKey] = useState<string>("5d");
  const [chartType, setChartType] = useState<"candles" | "line">("candles");
  const [indicators, setIndicators] = useState<IndicatorState>(DEFAULT_INDICATORS);
  const [historyStack, setHistoryStack] = useState<IndicatorState[]>([DEFAULT_INDICATORS]);
  const [historyIdx, setHistoryIdx] = useState(0);
  const [showIndMenu, setShowIndMenu] = useState(false);
  const [showTrades, setShowTrades] = useState(false);
  const [audioAlerts, setAudioAlerts] = useState(false);
  const [showOiBar, setShowOiBar] = useState(false);
  const [hideDrawings, setHideDrawings] = useState(false);
  const [activeTool, setActiveTool] = useState("crosshair");
  const [scaleMode, setScaleMode] = useState<"normal" | "log" | "pct">("normal");
  const [autoScale, setAutoScale] = useState(true);
  const [saveToast, setSaveToast] = useState<string | null>(null);
  const [refreshNonce, setRefreshNonce] = useState(0);
  const [clockIst, setClockIst] = useState<string>("");

  const [data, setData] = useState<AdvanceChartPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hoverBar, setHoverBar] = useState<OHLCVBar | null>(null);

  // Restore saved layout from localStorage once on mount
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<{
          indicators: IndicatorState;
          chartType: "candles" | "line";
          showOiBar: boolean;
        }>;
        Promise.resolve().then(() => {
          if (parsed.indicators) setIndicators({ ...DEFAULT_INDICATORS, ...parsed.indicators });
          if (parsed.chartType) setChartType(parsed.chartType);
          if (typeof parsed.showOiBar === "boolean") setShowOiBar(parsed.showOiBar);
        });
      }
    } catch {
      // ignore storage errors
    }
  }, [storageKey]);

  // Live IST clock for bottom status bar
  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      const ist = now.toLocaleTimeString("en-IN", {
        timeZone: "Asia/Kolkata",
        hour12: false,
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
      setClockIst(`${ist} (UTC+5:30)`);
    };
    updateClock();
    const id = window.setInterval(updateClock, 1000);
    return () => window.clearInterval(id);
  }, []);

  // Fetch Advance Chart OHLCV + OI series
  useEffect(() => {
    let active = true;
    const qs = buildQuery({ symbol, interval, range_key: rangeKey });
    apiFetch<AdvanceChartPayload>(`/advance-chart${qs}`)
      .then((res) => {
        if (!active) return;
        setError(null);
        setData(res);
        setMeta(res.meta);
        setHoverBar(null);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load Advance Chart.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [symbol, interval, rangeKey, refreshNonce, setMeta]);

  const computed = useMemo(() => {
    const bars = data?.candles ?? [];
    if (bars.length === 0) return null;
    const vwap = calcVWAP(bars);
    const vwma = calcVWMA(bars, 20);
    const supertrend = calcSuperTrend(bars, 10, 2);
    const volBars = bars.map((b) => ({ time: b.time, value: b.volume }));
    const volSma = calcSMA(volBars, 20);
    const rsi = calcRSI(bars, 14);
    const rsiSma = calcSMA(rsi, 14);
    return { bars, vwap, vwma, supertrend, volSma, rsi, rsiSma };
  }, [data]);

  const applyIndicators = (next: IndicatorState) => {
    setIndicators(next);
    const sliced = historyStack.slice(0, historyIdx + 1);
    setHistoryStack([...sliced, next]);
    setHistoryIdx(sliced.length);
  };

  const toggleIndicator = (key: keyof IndicatorState) => {
    applyIndicators({ ...indicators, [key]: !indicators[key] });
  };

  const handleUndo = () => {
    if (historyIdx <= 0) return;
    const idx = historyIdx - 1;
    setHistoryIdx(idx);
    setIndicators(historyStack[idx]);
  };

  const handleRedo = () => {
    if (historyIdx >= historyStack.length - 1) return;
    const idx = historyIdx + 1;
    setHistoryIdx(idx);
    setIndicators(historyStack[idx]);
  };

  const handleSave = () => {
    try {
      window.localStorage.setItem(
        storageKey,
        JSON.stringify({ indicators, chartType, showOiBar })
      );
      setSaveToast("Saved");
      window.setTimeout(() => setSaveToast(null), 1800);
    } catch {
      // ignore
    }
  };

  const handleSnapshot = () => {
    const canvas = priceRef.current?.querySelector("canvas");
    if (!canvas) return;
    const link = document.createElement("a");
    link.download = `smart-profit-${symbol}-${interval}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  };

  const handleFullscreen = () => {
    if (!wrapperRef.current) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      wrapperRef.current.requestFullscreen().catch(() => {});
    }
  };

  const handleZoom = (direction: "in" | "out" | "reset") => {
    const chart = mainChartRef.current;
    if (!chart || !computed) return;
    const ts = chart.timeScale();
    if (direction === "reset") {
      ts.fitContent();
      return;
    }
    const range = ts.getVisibleLogicalRange();
    if (!range) return;
    const span = range.to - range.from;
    const delta = direction === "in" ? -span * 0.2 : span * 0.25;
    ts.setVisibleLogicalRange({
      from: range.from - delta / 2,
      to: range.to + delta / 2,
    });
  };

  // Mount & synchronize 3 Lightweight Charts panes
  useEffect(() => {
    if (!computed || !priceRef.current) return;

    const { bars, vwap, vwma, supertrend, volSma, rsi, rsiSma } = computed;
    const charts: IChartApi[] = [];

    const modeEnum =
      scaleMode === "log"
        ? PriceScaleMode.Logarithmic
        : scaleMode === "pct"
        ? PriceScaleMode.Percentage
        : PriceScaleMode.Normal;

    const isLight = theme === "light";
    const commonLayout = {
      background: { type: ColorType.Solid, color: isLight ? "#ffffff" : "#0b1222" },
      textColor: isLight ? "#475569" : "#8b9bb8",
      fontSize: 10,
    };
    const commonGrid = {
      vertLines: { color: isLight ? "#eef2f6" : "#151f36" },
      horzLines: { color: isLight ? "#eef2f6" : "#151f36" },
    };

    // --- 1. MAIN PRICE PANE ---
    const mainHeight = compact
      ? indicators.volume && indicators.rsi
        ? 330
        : indicators.volume || indicators.rsi
        ? 410
        : 500
      : indicators.volume && indicators.rsi
      ? 390
      : indicators.volume || indicators.rsi
      ? 470
      : 560;

    const priceChart = createChart(priceRef.current, {
      width: priceRef.current.clientWidth || (compact ? 460 : 800),
      height: mainHeight,
      layout: commonLayout,
      grid: commonGrid,
      crosshair: {
        vertLine: { color: "#38bdf8", style: LineStyle.Dashed, labelBackgroundColor: "#141f38" },
        horzLine: { color: "#38bdf8", style: LineStyle.Dashed, labelBackgroundColor: "#141f38" },
      },
      rightPriceScale: {
        borderColor: "#1e2a45",
        mode: modeEnum,
        autoScale,
      },
      timeScale: {
        borderColor: "#1e2a45",
        timeVisible: true,
        secondsVisible: false,
        visible: !indicators.volume && !indicators.rsi,
      },
    });
    mainChartRef.current = priceChart;
    charts.push(priceChart);

    const formattedCandles = bars.map((b) => ({
      time: b.time as Time,
      open: b.open,
      high: b.high,
      low: b.low,
      close: b.close,
    }));

    const mainSeries =
      chartType === "candles"
        ? priceChart.addCandlestickSeries({
            upColor: "#10b981",
            downColor: "#ef4444",
            borderUpColor: "#10b981",
            borderDownColor: "#ef4444",
            wickUpColor: "#10b981",
            wickDownColor: "#ef4444",
          })
        : priceChart.addLineSeries({ color: "#38bdf8", lineWidth: 2 });

    if (chartType === "candles") {
      (mainSeries as ReturnType<IChartApi["addCandlestickSeries"]>).setData(formattedCandles);
    } else {
      (mainSeries as ReturnType<IChartApi["addLineSeries"]>).setData(
        bars.map((b) => ({ time: b.time as Time, value: b.close }))
      );
    }

    // Trade History Markers
    if (showTrades && !hideDrawings && bars.length > 20) {
      const markers: SeriesMarker<Time>[] = [];
      for (let i = 15; i < bars.length - 5; i += 24) {
        const isBuy = i % 48 === 15;
        markers.push({
          time: bars[i].time as Time,
          position: isBuy ? "belowBar" : "aboveBar",
          color: isBuy ? "#10b981" : "#ef4444",
          shape: isBuy ? "arrowUp" : "arrowDown",
          text: isBuy ? "BUY" : "SELL",
        });
      }
      mainSeries.setMarkers(markers);
    }

    // VWAP (red line)
    if (indicators.vwap) {
      const vwapSeries = priceChart.addLineSeries({
        color: "#ef4444",
        lineWidth: 1,
        priceLineVisible: false,
        title: "VWAP",
      });
      vwapSeries.setData(vwap.map((p) => ({ time: p.time as Time, value: p.value })));
    }

    // VWMA 20 (blue line)
    if (indicators.vwma) {
      const vwmaSeries = priceChart.addLineSeries({
        color: "#2563eb",
        lineWidth: 1,
        priceLineVisible: false,
        title: "VWMA 20",
      });
      vwmaSeries.setData(vwma.map((p) => ({ time: p.time as Time, value: p.value })));
    }

    // SuperTrend 10,2 (green bullish / red bearish)
    if (indicators.supertrend) {
      const stUp = priceChart.addLineSeries({
        color: "#22c55e",
        lineWidth: 2,
        priceLineVisible: false,
        lastValueVisible: false,
      });
      const stDn = priceChart.addLineSeries({
        color: "#dc2626",
        lineWidth: 2,
        priceLineVisible: false,
        lastValueVisible: false,
      });
      stUp.setData(
        supertrend.map((p) =>
          p.direction === 1 ? { time: p.time as Time, value: p.value } : { time: p.time as Time }
        )
      );
      stDn.setData(
        supertrend.map((p) =>
          p.direction === -1 ? { time: p.time as Time, value: p.value } : { time: p.time as Time }
        )
      );
    }

    // Update live OHLC header on crosshair hover
    const barByTime = new Map(bars.map((b) => [b.time, b]));
    priceChart.subscribeCrosshairMove((param) => {
      if (param.time && typeof param.time === "number") {
        const hit = barByTime.get(param.time);
        setHoverBar(hit ?? null);
      } else {
        setHoverBar(null);
      }
    });

    // --- 2. VOLUME PANE ---
    if (indicators.volume && volRef.current) {
      const volChart = createChart(volRef.current, {
        width: volRef.current.clientWidth || (compact ? 460 : 800),
        height: compact ? 90 : 105,
        layout: commonLayout,
        grid: commonGrid,
        rightPriceScale: { borderColor: "#1e2a45" },
        timeScale: { borderColor: "#1e2a45", timeVisible: true, visible: !indicators.rsi },
      });
      charts.push(volChart);

      const hist = volChart.addHistogramSeries({
        priceFormat: { type: "volume" },
        priceScaleId: "right",
      });
      hist.setData(
        bars.map((b) => ({
          time: b.time as Time,
          value: b.volume,
          color: b.close >= b.open ? "rgba(16,185,129,0.72)" : "rgba(239,68,68,0.72)",
        }))
      );
      const smaLine = volChart.addLineSeries({
        color: "#cbd5e1",
        lineWidth: 1,
        priceLineVisible: false,
      });
      smaLine.setData(volSma.map((p) => ({ time: p.time as Time, value: p.value })));
    }

    // --- 3. RSI 14 PANE ---
    if (indicators.rsi && rsiRef.current) {
      const rsiChart = createChart(rsiRef.current, {
        width: rsiRef.current.clientWidth || (compact ? 460 : 800),
        height: compact ? 98 : 115,
        layout: commonLayout,
        grid: commonGrid,
        rightPriceScale: { borderColor: "#1e2a45" },
        timeScale: { borderColor: "#1e2a45", timeVisible: true, visible: true },
      });
      charts.push(rsiChart);

      const rsiSeries = rsiChart.addLineSeries({
        color: "#a78bfa",
        lineWidth: 1,
        priceLineVisible: false,
        title: "RSI",
      });
      rsiSeries.setData(rsi.map((p) => ({ time: p.time as Time, value: p.value })));
      rsiSeries.createPriceLine({ price: 70, color: "#475569", lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false, title: "" });
      rsiSeries.createPriceLine({ price: 30, color: "#475569", lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false, title: "" });

      const rsiSmaSeries = rsiChart.addLineSeries({
        color: "#f59e0b",
        lineWidth: 1,
        priceLineVisible: false,
        lastValueVisible: false,
      });
      rsiSmaSeries.setData(rsiSma.map((p) => ({ time: p.time as Time, value: p.value })));
    }

    // Synchronize visible logical range across all active panes
    let syncing = false;
    charts.forEach((src) => {
      src.timeScale().subscribeVisibleLogicalRangeChange((range) => {
        if (syncing || !range) return;
        syncing = true;
        charts.forEach((dst) => {
          if (dst !== src) dst.timeScale().setVisibleLogicalRange(range);
        });
        syncing = false;
      });
      src.timeScale().fitContent();
    });

    const onResize = () => {
      const w = priceRef.current?.clientWidth;
      if (!w) return;
      charts.forEach((c) => c.applyOptions({ width: w }));
    };
    window.addEventListener("resize", onResize);

    return () => {
      window.removeEventListener("resize", onResize);
      mainChartRef.current = null;
      charts.forEach((c) => c.remove());
    };
  }, [computed, indicators, chartType, showTrades, hideDrawings, scaleMode, autoScale, compact, theme]);

  const latestBar = hoverBar ?? computed?.bars[computed.bars.length - 1] ?? null;
  const barChange = latestBar ? latestBar.close - latestBar.open : 0;
  const barChangePct = latestBar && latestBar.open > 0 ? (barChange / latestBar.open) * 100 : 0;
  const lastVwap = computed?.vwap[computed.vwap.length - 1]?.value ?? 0;
  const lastVwma = computed?.vwma[computed.vwma.length - 1]?.value ?? 0;
  const lastSt = computed?.supertrend[computed.supertrend.length - 1];
  const lastRsi = computed?.rsi[computed.rsi.length - 1]?.value ?? 0;
  const lastVol = computed?.bars[computed.bars.length - 1]?.volume ?? 0;
  const lastVolSma = computed?.volSma[computed.volSma.length - 1]?.value ?? 0;
  const maxProfileOi = Math.max(
    ...(data?.oi_profile.map((r) => Math.max(r.call_oi, r.put_oi)) ?? [1]),
    1
  );

  return (
    <div ref={wrapperRef} className="space-y-2.5 bg-[#070c18]">
      {/* Breadcrumb matching screenshot */}
      {!hideBreadcrumb && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm">
            <h1 className="font-semibold text-white">TradingView Chart</h1>
            <span className="text-slate-600">|</span>
            <span className="text-xs text-slate-400">Advance Chart</span>
          </div>
          {saveToast && (
            <span className="rounded bg-emerald-500/20 border border-emerald-500/40 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
              Layout {saveToast}
            </span>
          )}
        </div>
      )}
      {hideBreadcrumb && saveToast && (
        <div className="flex justify-end">
          <span className="rounded bg-emerald-500/20 border border-emerald-500/40 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
            Layout {saveToast}
          </span>
        </div>
      )}

      {/* Main Chart Card */}
      <div className="overflow-hidden rounded-lg border border-[#1e2a45] bg-[#0b1222] shadow-sm">
        {/* Top TradingView-style Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1e2a45] bg-[#0e1628] px-2.5 py-1.5 text-[11px]">
          <div className="flex flex-wrap items-center gap-1.5">
            <Select
              value={symbol}
              onChange={(e) => setSymbol(e.target.value)}
              aria-label="Chart symbol"
              className="h-7 w-[112px] font-semibold"
            >
              {SYMBOLS.map((s) => (
                <option key={s} value={s} className="bg-[#0e1628]">
                  {s}-I
                </option>
              ))}
            </Select>

            <Select
              value={interval}
              onChange={(e) => setInterval(e.target.value)}
              aria-label="Chart interval"
              className="h-7 w-[64px]"
            >
              {INTERVALS.map((iv) => (
                <option key={iv} value={iv} className="bg-[#0e1628]">
                  {iv}
                </option>
              ))}
            </Select>

            <button
              type="button"
              onClick={() => setChartType((t) => (t === "candles" ? "line" : "candles"))}
              title="Toggle Candles / Line"
              className="inline-flex h-7 items-center gap-1 rounded border border-[#243456] bg-[#0a1222] px-2 text-slate-200 hover:bg-[#141f38] cursor-pointer"
            >
              <CandlestickChart className="h-3.5 w-3.5 text-sky-400" />
            </button>

            {/* Indicators popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowIndMenu((v) => !v)}
                className="inline-flex h-7 items-center gap-1 rounded border border-[#243456] bg-[#0a1222] px-2 text-slate-200 hover:bg-[#141f38] cursor-pointer"
              >
                <FunctionSquare className="h-3.5 w-3.5 text-amber-400" />
                <span>Indicators</span>
              </button>
              {showIndMenu && (
                <div className="absolute left-0 top-8 z-40 w-48 rounded-md border border-[#2a3b60] bg-[#0e1628] p-2 shadow-xl space-y-1">
                  {([
                    ["vwap", "VWAP"],
                    ["vwma", "VWMA 20"],
                    ["supertrend", "SuperTrend (10, 2)"],
                    ["volume", "Volume (20)"],
                    ["rsi", "RSI (14)"],
                  ] as const).map(([key, label]) => (
                    <label key={key} className="flex items-center justify-between rounded px-2 py-1 text-xs text-slate-200 hover:bg-[#141f38] cursor-pointer">
                      <span>{label}</span>
                      <input
                        type="checkbox"
                        checked={indicators[key]}
                        onChange={() => toggleIndicator(key)}
                        className="accent-sky-500"
                      />
                    </label>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowTrades((v) => !v)}
              className={cn(
                "inline-flex h-7 items-center rounded border px-2 font-medium cursor-pointer",
                showTrades
                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                  : "border-[#243456] bg-[#0a1222] text-slate-300 hover:bg-[#141f38]"
              )}
            >
              Show Trade history
            </button>

            <button
              type="button"
              onClick={() => setAudioAlerts((v) => !v)}
              className={cn(
                "inline-flex h-7 items-center gap-1 rounded border px-2 font-medium cursor-pointer",
                audioAlerts
                  ? "border-sky-500/40 bg-sky-500/15 text-sky-300"
                  : "border-[#243456] bg-[#0a1222] text-slate-300 hover:bg-[#141f38]"
              )}
            >
              {audioAlerts ? <Volume2 className="h-3 w-3" /> : <VolumeX className="h-3 w-3" />}
              <span>Audio Alerts: {audioAlerts ? "On" : "Off"}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowOiBar((v) => !v)}
              className={cn(
                "inline-flex h-7 items-center rounded border px-2 font-medium cursor-pointer",
                showOiBar
                  ? "border-rose-500/40 bg-rose-500/15 text-rose-300"
                  : "border-[#243456] bg-[#0a1222] text-slate-300 hover:bg-[#141f38]"
              )}
            >
              Show Oi Bar (Beta)
            </button>

            <button
              type="button"
              onClick={handleUndo}
              disabled={historyIdx <= 0}
              title="Undo"
              className="inline-flex h-7 w-7 items-center justify-center rounded border border-[#243456] bg-[#0a1222] text-slate-300 disabled:opacity-40 cursor-pointer"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={historyIdx >= historyStack.length - 1}
              title="Redo"
              className="inline-flex h-7 w-7 items-center justify-center rounded border border-[#243456] bg-[#0a1222] text-slate-300 disabled:opacity-40 cursor-pointer"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleSave}
              className="inline-flex h-7 items-center gap-1 rounded border border-[#243456] bg-[#0a1222] px-2 text-slate-200 hover:bg-[#141f38] cursor-pointer"
            >
              <Save className="h-3.5 w-3.5 text-sky-400" />
              <span>Save</span>
            </button>
            <button
              type="button"
              onClick={() => setShowIndMenu((v) => !v)}
              title="Indicator settings"
              className="inline-flex h-7 w-7 items-center justify-center rounded border border-[#243456] bg-[#0a1222] text-slate-300 hover:bg-[#141f38] cursor-pointer"
            >
              <Settings2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleFullscreen}
              title="Fullscreen"
              className="inline-flex h-7 w-7 items-center justify-center rounded border border-[#243456] bg-[#0a1222] text-slate-300 hover:bg-[#141f38] cursor-pointer"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleSnapshot}
              title="Download snapshot PNG"
              className="inline-flex h-7 w-7 items-center justify-center rounded border border-[#243456] bg-[#0a1222] text-slate-300 hover:bg-[#141f38] cursor-pointer"
            >
              <Camera className="h-3.5 w-3.5" />
            </button>
            {!compact && (
              <button
                type="button"
                onClick={() => setRefreshNonce((n) => n + 1)}
                className="inline-flex h-7 items-center gap-1 rounded border border-[#243456] bg-[#0a1222] px-2.5 text-slate-200 hover:bg-[#141f38] cursor-pointer"
              >
                <RefreshCw className="h-3 w-3" />
                <span>Refresh</span>
              </button>
            )}
          </div>
        </div>

        {/* Chart Body: Left Drawing Rail + Stacked Panes */}
        {loading ? (
          <div className="p-4">
            <LoadingSkeleton rows={9} />
          </div>
        ) : error || !data || !computed ? (
          <div className="p-4">
            <ErrorState message={error || "No chart data."} onRetry={() => setRefreshNonce((n) => n + 1)} />
          </div>
        ) : (
          <div className={cn("flex", compact ? "min-h-[520px]" : "min-h-[600px]")}>
            {/* Left Vertical Drawing Tool Rail */}
            <div className="hidden sm:flex w-10 shrink-0 flex-col items-center gap-1 border-r border-[#1e2a45] bg-[#0a1120] py-2">
              {DRAWING_TOOLS.map((tool) => {
                const Icon = tool.icon;
                const active = activeTool === tool.id;
                return (
                  <button
                    key={tool.id}
                    type="button"
                    title={tool.label}
                    onClick={() => setActiveTool(tool.id)}
                    className={cn(
                      "flex h-7 w-7 items-center justify-center rounded transition-colors cursor-pointer",
                      active
                        ? "bg-sky-500/20 text-sky-400"
                        : "text-slate-400 hover:bg-[#141f38] hover:text-white"
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </button>
                );
              })}
              <div className="my-1 h-px w-5 bg-[#1e2a45]" />
              <button
                type="button"
                title="Zoom In"
                onClick={() => handleZoom("in")}
                className="flex h-7 w-7 items-center justify-center rounded text-slate-400 hover:bg-[#141f38] hover:text-white cursor-pointer"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title="Zoom Out"
                onClick={() => handleZoom("out")}
                className="flex h-7 w-7 items-center justify-center rounded text-slate-400 hover:bg-[#141f38] hover:text-white cursor-pointer"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title={hideDrawings ? "Show Overlays" : "Hide Overlays"}
                onClick={() => setHideDrawings((v) => !v)}
                className="flex h-7 w-7 items-center justify-center rounded text-slate-400 hover:bg-[#141f38] hover:text-white cursor-pointer"
              >
                {hideDrawings ? <EyeOff className="h-3.5 w-3.5 text-amber-400" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                title="Clear markers & reset view"
                onClick={() => {
                  setShowTrades(false);
                  handleZoom("reset");
                }}
                className="flex h-7 w-7 items-center justify-center rounded text-slate-400 hover:bg-[#141f38] hover:text-rose-400 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Stacked Multi-Pane Charts */}
            <div className="relative flex-1 min-w-0 divide-y divide-[#1e2a45]">
              {/* Price Pane */}
              <div className="relative">
                {/* Live OHLC + Indicator Overlay Header */}
                <div className="pointer-events-none absolute left-3 top-2 z-10 space-y-0.5 text-[11px] tabular-nums">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-slate-100">
                      {data.contract} • {interval.replace("m", "")} • {data.exchange}
                    </span>
                    <span className="h-2 w-2 rounded-full bg-emerald-400" />
                    {latestBar && (
                      <span className="flex items-center gap-1.5 text-[10px]">
                        <span className="text-slate-400">O</span>
                        <span className="text-slate-200">{formatNumber(latestBar.open)}</span>
                        <span className="text-slate-400">H</span>
                        <span className="text-slate-200">{formatNumber(latestBar.high)}</span>
                        <span className="text-slate-400">L</span>
                        <span className="text-slate-200">{formatNumber(latestBar.low)}</span>
                        <span className="text-slate-400">C</span>
                        <span className={barChange >= 0 ? "text-emerald-400" : "text-rose-400"}>
                          {formatNumber(latestBar.close)} ({barChange >= 0 ? "+" : ""}
                          {barChange.toFixed(2)} {barChangePct >= 0 ? "+" : ""}
                          {barChangePct.toFixed(2)}%)
                        </span>
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-[10px]">
                    {indicators.vwap && (
                      <span className="text-rose-400">
                        VWAP <strong className="font-semibold">{formatNumber(lastVwap)}</strong>
                      </span>
                    )}
                    {indicators.vwma && (
                      <span className="text-sky-400">
                        VWMA 20 <strong className="font-semibold">{formatNumber(lastVwma)}</strong>
                      </span>
                    )}
                    {indicators.supertrend && lastSt && (
                      <span className={lastSt.direction === 1 ? "text-emerald-400" : "text-rose-400"}>
                        SuperTrend 10 2 <strong className="font-semibold">{formatNumber(lastSt.value)}</strong>
                      </span>
                    )}
                  </div>
                </div>

                {/* Optional OI Profile Bar Overlay ("Show Oi Bar (Beta)") */}
                {showOiBar && (
                  <div className="pointer-events-none absolute right-14 top-10 bottom-8 z-10 flex w-36 flex-col justify-between rounded border border-[#243456] bg-[#0a1222]/85 p-2 text-[9px] tabular-nums backdrop-blur-[1px]">
                    <div className="font-semibold uppercase text-slate-300 text-center">OI Profile (Beta)</div>
                    {data.oi_profile.map((row) => (
                      <div key={row.strike} className="space-y-0.5">
                        <div className="flex items-center justify-between text-slate-400">
                          <span className="text-rose-300">{formatCompact(row.call_oi)}</span>
                          <span className="font-semibold text-white">{row.strike}</span>
                          <span className="text-emerald-300">{formatCompact(row.put_oi)}</span>
                        </div>
                        <div className="flex h-1 w-full gap-0.5">
                          <div className="h-full bg-rose-500/80 ml-auto" style={{ width: `${(row.call_oi / maxProfileOi) * 50}%` }} />
                          <div className="h-full bg-emerald-500/80" style={{ width: `${(row.put_oi / maxProfileOi) * 50}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div ref={priceRef} className="w-full" />
              </div>

              {/* Volume 20 Pane */}
              {indicators.volume && (
                <div className="relative">
                  <div className="pointer-events-none absolute left-3 top-1.5 z-10 flex items-center gap-2 text-[10px] tabular-nums">
                    <span className="text-slate-300 font-medium">SmartProfit Volume 20</span>
                    <span className="text-rose-400">{formatCompact(lastVol)}</span>
                    <span className="text-slate-200">{formatCompact(lastVolSma)}</span>
                  </div>
                  <div ref={volRef} className="w-full" />
                </div>
              )}

              {/* RSI 14 Pane */}
              {indicators.rsi && (
                <div className="relative">
                  <div className="pointer-events-none absolute left-3 top-1.5 z-10 flex items-center gap-2 text-[10px] tabular-nums">
                    <span className="text-slate-300 font-medium">RSI 14 SMA 14</span>
                    <span className="text-violet-300 font-semibold">{lastRsi.toFixed(2)}</span>
                    <Minus className="h-3 w-3 text-slate-600" />
                    <span className="text-slate-500">Bands: 30 / 70</span>
                  </div>
                  <div ref={rsiRef} className="w-full" />
                </div>
              )}
            </div>
          </div>
        )}

        {/* Bottom Range Selector + IST Clock + Scale Mode */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#1e2a45] bg-[#0e1628] px-3 py-1.5 text-[11px]">
          <div className="flex items-center gap-1">
            {RANGES.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRangeKey(r)}
                className={cn(
                  "rounded px-2 py-0.5 font-medium transition-colors cursor-pointer",
                  rangeKey === r
                    ? "bg-sky-500/20 text-sky-300"
                    : "text-slate-400 hover:bg-[#141f38] hover:text-white"
                )}
              >
                {r}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3 tabular-nums">
            <span className="text-slate-400">{clockIst || "IST"}</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setScaleMode((m) => (m === "pct" ? "normal" : "pct"))}
                className={cn("rounded px-1.5 py-0.5 cursor-pointer", scaleMode === "pct" ? "bg-sky-500/20 text-sky-300" : "text-slate-400 hover:text-white")}
              >
                %
              </button>
              <button
                type="button"
                onClick={() => setScaleMode((m) => (m === "log" ? "normal" : "log"))}
                className={cn("rounded px-1.5 py-0.5 cursor-pointer", scaleMode === "log" ? "bg-sky-500/20 text-sky-300" : "text-slate-400 hover:text-white")}
              >
                log
              </button>
              <button
                type="button"
                onClick={() => setAutoScale((a) => !a)}
                className={cn("rounded px-1.5 py-0.5 cursor-pointer", autoScale ? "text-sky-400 font-semibold" : "text-slate-400")}
              >
                auto
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

