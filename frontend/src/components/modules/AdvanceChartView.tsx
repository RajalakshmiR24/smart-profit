"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  createChart,
  ColorType,
  CrosshairMode,
  LineStyle,
  PriceScaleMode,
  TickMarkType,
  type IChartApi,
  type ISeriesApi,
  type SeriesMarker,
  type SeriesType,
  type Time,
} from "lightweight-charts";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  Camera,
  CandlestickChart,
  Crosshair,
  Eye,
  EyeOff,
  FunctionSquare,
  GripVertical,
  Heart,
  LayoutGrid,
  Lock,
  Magnet,
  Maximize2,
  MousePointer2,
  Pencil,
  Redo2,
  Ruler,
  Save,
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
import { ChartDrawingOverlay, type DrawingItem } from "@/components/charts/ChartDrawingOverlay";
import { IndicatorsModal } from "@/components/charts/IndicatorsModal";
import { SymbolSearchModal, type SymbolSearchItem } from "@/components/charts/SymbolSearchModal";
import { computeExtraIndicator, type ComputedIndicator } from "@/lib/indicatorCatalog";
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
import { createIstChartLocalization, formatChartTickMark } from "@/lib/chartTime";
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

const INTERVALS = ["1m", "3m", "5m", "15m", "30m", "1h", "1d"];
const RANGES = ["5y", "1y", "6m", "3m", "1m", "5d", "1d"] as const;

const DRAWING_TOOLS = [
  { id: "crosshair", icon: Crosshair, label: "Crosshair" },
  { id: "trendline", icon: TrendingUp, label: "Trend Line (2 clicks)" },
  { id: "fib", icon: SlidersHorizontal, label: "Fib Retracement (2 clicks)" },
  { id: "brush", icon: Pencil, label: "Brush (drag)" },
  { id: "text", icon: Type, label: "Text Note (click)" },
  { id: "favorite", icon: Heart, label: "Highlight Marker (click)" },
  { id: "measure", icon: Ruler, label: "Measure Price Range (2 clicks)" },
  { id: "pointer", icon: MousePointer2, label: "Select / Pan" },
];

export function AdvanceChartView({
  defaultSymbol = "NIFTY",
  defaultInterval = "5m",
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
  const { setMeta, refreshTick } = useMarket();
  const { theme } = useTheme();
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const priceRef = useRef<HTMLDivElement | null>(null);
  const volRef = useRef<HTMLDivElement | null>(null);
  const rsiRef = useRef<HTMLDivElement | null>(null);
  const extraPaneRefs = useRef<Array<HTMLDivElement | null>>([]);
  const mainChartRef = useRef<IChartApi | null>(null);
  const chartMapRef = useRef<Record<string, IChartApi>>({});
  const paneHeightsRef = useRef<Record<string, number>>({});
  const [paneHeights, setPaneHeights] = useState<Record<string, number>>({
    main: compact ? 330 : 390,
    volume: compact ? 90 : 105,
    rsi: compact ? 98 : 115,
  });
  const [paneOrder, setPaneOrder] = useState<string[]>(["volume", "rsi"]);
  const [draggingPane, setDraggingPane] = useState<string | null>(null);
  const [dragOverPane, setDragOverPane] = useState<string | null>(null);

  const [symbol, setSymbol] = useState(defaultSymbol);
  const [displaySymbol, setDisplaySymbol] = useState(`${defaultSymbol}-I`);
  const [showSymbolSearch, setShowSymbolSearch] = useState(false);
  const [symbolSearchSeed, setSymbolSearchSeed] = useState(`${defaultSymbol}-I`);
  const [interval, setInterval] = useState(defaultInterval);
  const [rangeKey, setRangeKey] = useState<string>("1d");
  const [chartType, setChartType] = useState<"candles" | "line">("candles");
  const [indicators, setIndicators] = useState<IndicatorState>(DEFAULT_INDICATORS);
  const [activeExtras, setActiveExtras] = useState<string[]>([]);
  const [historyStack, setHistoryStack] = useState<IndicatorState[]>([DEFAULT_INDICATORS]);
  const [historyIdx, setHistoryIdx] = useState(0);
  const [showIndMenu, setShowIndMenu] = useState(false);
  const [showTrades, setShowTrades] = useState(false);
  const [audioAlerts, setAudioAlerts] = useState(false);
  const [showOiBar, setShowOiBar] = useState(false);
  const [hideDrawings, setHideDrawings] = useState(false);
  const [magnetOn, setMagnetOn] = useState(false);
  const [drawLocked, setDrawLocked] = useState(false);
  const [activeTool, setActiveTool] = useState("crosshair");
  const [drawings, setDrawings] = useState<DrawingItem[]>([]);
  const [drawHistory, setDrawHistory] = useState<DrawingItem[][]>([[]]);
  const [drawHistIdx, setDrawHistIdx] = useState(0);
  const [scaleMode, setScaleMode] = useState<"normal" | "log" | "pct">("normal");
  const [autoScale, setAutoScale] = useState(true);
  const [saveToast, setSaveToast] = useState<string | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);
  const [clockIst, setClockIst] = useState<string>("");
  const [barCountdown, setBarCountdown] = useState<string>("");
  const [lastPriceY, setLastPriceY] = useState<number | null>(null);
  const [rsiBandRect, setRsiBandRect] = useState<{ top: number; height: number } | null>(null);
  const rsiBandUpdaterRef = useRef<(() => void) | null>(null);
  const priceYUpdaterRef = useRef<(() => void) | null>(null);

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
          activeExtras: string[];
          paneHeights: Record<string, number>;
          paneOrder: string[];
          chartType: "candles" | "line";
          showOiBar: boolean;
          drawings: DrawingItem[];
        }>;
        Promise.resolve().then(() => {
          if (parsed.indicators) setIndicators({ ...DEFAULT_INDICATORS, ...parsed.indicators });
          if (Array.isArray(parsed.activeExtras)) setActiveExtras(parsed.activeExtras);
          if (parsed.paneHeights && typeof parsed.paneHeights === "object") {
            setPaneHeights((prev) => ({ ...prev, ...parsed.paneHeights }));
            paneHeightsRef.current = { ...paneHeightsRef.current, ...parsed.paneHeights };
          }
          if (Array.isArray(parsed.paneOrder) && parsed.paneOrder.length > 0) {
            setPaneOrder(parsed.paneOrder);
          }
          if (parsed.chartType) setChartType(parsed.chartType);
          if (typeof parsed.showOiBar === "boolean") setShowOiBar(parsed.showOiBar);
          if (Array.isArray(parsed.drawings)) {
            setDrawings(parsed.drawings);
            setDrawHistory([parsed.drawings]);
            setDrawHistIdx(0);
          }
        });
      } else {
        Promise.resolve().then(() => {
          setIndicators(DEFAULT_INDICATORS);
          setPaneOrder(["volume", "rsi"]);
        });
      }
    } catch {
      // ignore storage errors
    }
  }, [storageKey]);

  // Live IST clock + active candle countdown timer for bottom status bar & price axis
  useEffect(() => {
    const intervalSecondsMap: Record<string, number> = {
      "1m": 60,
      "3m": 180,
      "5m": 300,
      "15m": 900,
      "30m": 1800,
      "1h": 3600,
    };
    const updateClock = () => {
      const now = new Date();
      const ist = now.toLocaleTimeString("en-IN", {
        timeZone: "Asia/Kolkata",
        hour12: false,
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
      const normalizedIst = ist.startsWith("24:") ? `00:${ist.slice(3)}` : ist;
      setClockIst(`${normalizedIst} (UTC+5:30)`);

      const barSec = intervalSecondsMap[interval];
      if (!barSec) {
        setBarCountdown("");
        return;
      }
      const [h, m, s] = normalizedIst.split(":").map(Number);
      const secOfDay = h * 3600 + m * 60 + s;
      const marketOpenSec = 9 * 3600 + 15 * 60;
      const elapsed = secOfDay >= marketOpenSec ? (secOfDay - marketOpenSec) % barSec : secOfDay % barSec;
      const remaining = barSec - elapsed;
      const mm = String(Math.floor(remaining / 60)).padStart(2, "0");
      const ss = String(remaining % 60).padStart(2, "0");
      setBarCountdown(`${mm}:${ss}`);
    };
    updateClock();
    const id = window.setInterval(updateClock, 1000);
    return () => window.clearInterval(id);
  }, [interval]);

  const handleRangeClick = (nextRange: string) => {
    const curIntraday = rangeKey === "1d" || rangeKey === "5d";
    const nextIntraday = nextRange === "1d" || nextRange === "5d";
    // Switching between 1d and 5d zooms immediately over the loaded history without a loading flicker
    if (!(curIntraday && nextIntraday)) {
      setLoading(true);
    }
    setRangeKey(nextRange);
  };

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
  }, [symbol, interval, rangeKey, refreshTick, retryNonce, setMeta]);

  const computed = useMemo(() => {
    const bars = data?.candles ?? [];
    if (bars.length === 0) return null;
    const vwap = calcVWAP(bars, data?.interval !== "1d");
    const vwma = calcVWMA(bars, 20);
    const supertrend = calcSuperTrend(bars, 10, 2);
    const volBars = bars.map((b) => ({ time: b.time, value: b.volume }));
    const volSma = calcSMA(volBars, 20);
    const rsi = calcRSI(bars, 14);
    const rsiSma = calcSMA(rsi, 14);
    const extraComputed = activeExtras
      .map((id) => computeExtraIndicator(id, bars))
      .filter((x): x is ComputedIndicator => x !== null);
    const extraOverlays = extraComputed.filter((x) => x.kind === "overlay");
    const extraOscillators = extraComputed.filter((x) => x.kind === "oscillator");
    return { bars, vwap, vwma, supertrend, volSma, rsi, rsiSma, extraOverlays, extraOscillators };
  }, [data, activeExtras]);

  const toggleExtra = (id: string) => {
    setActiveExtras((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  // Sync mutable height ref for 60fps splitter drags without rebuilding charts
  useEffect(() => {
    paneHeightsRef.current = { ...paneHeightsRef.current, ...paneHeights };
  }, [paneHeights]);

  // Visible lower pane keys in user-chosen drag-and-drop order
  const orderedLowerPanes = useMemo(() => {
    const visible: string[] = [];
    if (indicators.volume) visible.push("volume");
    if (indicators.rsi) visible.push("rsi");
    (computed?.extraOscillators ?? []).forEach((osc) => visible.push(osc.id));
    const ordered = paneOrder.filter((k) => visible.includes(k));
    visible.forEach((k) => {
      if (!ordered.includes(k)) ordered.push(k);
    });
    return ordered;
  }, [indicators.volume, indicators.rsi, computed?.extraOscillators, paneOrder]);

  const moveLowerPane = (paneKey: string, dir: -1 | 1) => {
    const idx = orderedLowerPanes.indexOf(paneKey);
    const targetIdx = idx + dir;
    if (idx < 0 || targetIdx < 0 || targetIdx >= orderedLowerPanes.length) return;
    const next = [...orderedLowerPanes];
    [next[idx], next[targetIdx]] = [next[targetIdx], next[idx]];
    setPaneOrder(next);
  };

  const dropLowerPane = (srcKey: string, dstKey: string) => {
    if (!srcKey || srcKey === dstKey) return;
    const next = [...orderedLowerPanes];
    const from = next.indexOf(srcKey);
    const to = next.indexOf(dstKey);
    if (from < 0 || to < 0) return;
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    setPaneOrder(next);
  };

  const startPaneResize = (topKey: string, bottomKey: string, e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const startY = e.clientY;
    const defaultH = (k: string) =>
      k === "main" ? (compact ? 330 : 390) : k === "rsi" ? (compact ? 98 : 115) : compact ? 92 : 108;
    const startTop = paneHeightsRef.current[topKey] ?? defaultH(topKey);
    const startBot = paneHeightsRef.current[bottomKey] ?? defaultH(bottomKey);
    const minTop = topKey === "main" ? 180 : 56;
    const minBot = bottomKey === "main" ? 180 : 56;
    let lastTop = startTop;
    let lastBot = startBot;

    const onMove = (ev: PointerEvent) => {
      const dy = ev.clientY - startY;
      const clampedDy = Math.max(minTop - startTop, Math.min(startBot - minBot, dy));
      lastTop = Math.round(startTop + clampedDy);
      lastBot = Math.round(startBot - clampedDy);
      paneHeightsRef.current[topKey] = lastTop;
      paneHeightsRef.current[bottomKey] = lastBot;
      chartMapRef.current[topKey]?.applyOptions({ height: lastTop });
      chartMapRef.current[bottomKey]?.applyOptions({ height: lastBot });
      window.requestAnimationFrame(() => {
        rsiBandUpdaterRef.current?.();
        priceYUpdaterRef.current?.();
      });
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      const next = { ...paneHeightsRef.current, [topKey]: lastTop, [bottomKey]: lastBot };
      setPaneHeights(next);
      try {
        window.localStorage.setItem(
          storageKey,
          JSON.stringify({ indicators, activeExtras, paneHeights: next, paneOrder, chartType, showOiBar, drawings })
        );
      } catch {
        // ignore
      }
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const applyIndicators = (next: IndicatorState) => {
    setIndicators(next);
    const sliced = historyStack.slice(0, historyIdx + 1);
    setHistoryStack([...sliced, next]);
    setHistoryIdx(sliced.length);
  };

  const toggleIndicator = (key: keyof IndicatorState) => {
    applyIndicators({ ...indicators, [key]: !indicators[key] });
  };

  const commitDrawings = (next: DrawingItem[]) => {
    setDrawings(next);
    const sliced = drawHistory.slice(0, drawHistIdx + 1);
    setDrawHistory([...sliced, next]);
    setDrawHistIdx(sliced.length);
    try {
      window.localStorage.setItem(
        storageKey,
        JSON.stringify({ indicators, chartType, showOiBar, drawings: next })
      );
    } catch {
      // ignore
    }
  };

  const handleAddDrawing = (item: DrawingItem) => {
    commitDrawings([...drawings, item]);
  };

  const handleRemoveDrawing = (id: string) => {
    commitDrawings(drawings.filter((d) => d.id !== id));
  };

  const handleToggleAudio = () => {
    setAudioAlerts((prev) => {
      const next = !prev;
      if (next && typeof window !== "undefined") {
        try {
          const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          const ctx = new AudioCtx();
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.frequency.value = 660;
          gain.gain.value = 0.08;
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start();
          osc.stop(ctx.currentTime + 0.14);
        } catch {
          // audio blocked
        }
      }
      return next;
    });
  };

  const handleUndo = () => {
    if (drawHistIdx > 0) {
      const idx = drawHistIdx - 1;
      setDrawHistIdx(idx);
      setDrawings(drawHistory[idx]);
      return;
    }
    if (historyIdx <= 0) return;
    const idx = historyIdx - 1;
    setHistoryIdx(idx);
    setIndicators(historyStack[idx]);
  };

  const handleRedo = () => {
    if (drawHistIdx < drawHistory.length - 1) {
      const idx = drawHistIdx + 1;
      setDrawHistIdx(idx);
      setDrawings(drawHistory[idx]);
      return;
    }
    if (historyIdx >= historyStack.length - 1) return;
    const idx = historyIdx + 1;
    setHistoryIdx(idx);
    setIndicators(historyStack[idx]);
  };

  const handleSave = () => {
    try {
      window.localStorage.setItem(
        storageKey,
        JSON.stringify({ indicators, activeExtras, paneHeights, paneOrder, chartType, showOiBar, drawings })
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

    const { bars, vwap, vwma, supertrend, volSma, rsi, rsiSma, extraOverlays, extraOscillators } = computed;
    const charts: IChartApi[] = [];

    const modeEnum =
      scaleMode === "log"
        ? PriceScaleMode.Logarithmic
        : scaleMode === "pct"
        ? PriceScaleMode.Percentage
        : PriceScaleMode.Normal;

    const isLight = theme === "light";
    const canvasBg = isLight ? "#ffffff" : "#0b1222";
    const commonLayout = {
      background: { type: ColorType.Solid, color: canvasBg },
      textColor: isLight ? "#131722" : "#94a3b8",
      fontSize: 10,
      fontFamily: "Inter, ui-sans-serif, system-ui, -apple-system, sans-serif",
      attributionLogo: false,
    };
    const commonGrid = {
      vertLines: { color: isLight ? "#f0f3fa" : "#151f36" },
      horzLines: { color: isLight ? "#f0f3fa" : "#151f36" },
    };

    // --- 1. MAIN PRICE PANE ---
    const mainHeight = paneHeightsRef.current.main ?? (
      compact
        ? indicators.volume && indicators.rsi
          ? 330
          : indicators.volume || indicators.rsi
          ? 410
          : 500
        : indicators.volume && indicators.rsi
        ? 410
        : indicators.volume || indicators.rsi
        ? 485
        : 575
    );

    const isDaily = data?.interval === "1d";
    const gridBorderColor = isLight ? "#e0e3eb" : "#1e2a45";
    const commonTimeScale = {
      borderColor: gridBorderColor,
      timeVisible: !isDaily,
      secondsVisible: false,
      fixLeftEdge: false,
      fixRightEdge: false,
      rightOffset: 4,
      lockVisibleTimeRangeOnResize: true,
      tickMarkFormatter: (time: Time, tickMarkType: TickMarkType) =>
        formatChartTickMark(time, tickMarkType, isDaily),
    };
    const commonLocalization = createIstChartLocalization(isDaily);
    const commonCrosshair = {
      mode: magnetOn ? CrosshairMode.Magnet : CrosshairMode.Normal,
      vertLine: {
        color: isLight ? "#94a3b8" : "#475569",
        style: LineStyle.Dashed,
        labelBackgroundColor: "#131722",
      },
      horzLine: {
        color: isLight ? "#94a3b8" : "#475569",
        style: LineStyle.Dashed,
        labelBackgroundColor: "#131722",
      },
    };
    const commonInteraction = {
      handleScroll: {
        mouseWheel: true,
        pressedMouseMove: true,
        horzTouchDrag: true,
        vertTouchDrag: true,
      },
      handleScale: {
        axisPressedMouseMove: { time: true, price: true },
        mouseWheel: true,
        pinch: true,
      },
    };

    const syncedPanes: Array<{
      chart: IChartApi;
      series: ISeriesApi<SeriesType>;
      valueByTime: Map<number, number>;
    }> = [];

    const priceChart = createChart(priceRef.current, {
      width: priceRef.current.clientWidth || (compact ? 460 : 800),
      height: mainHeight,
      layout: commonLayout,
      grid: commonGrid,
      localization: commonLocalization,
      ...commonInteraction,
      crosshair: commonCrosshair,
      rightPriceScale: {
        borderColor: gridBorderColor,
        minimumWidth: 74,
        mode: modeEnum,
        autoScale,
        scaleMargins: { top: 0.08, bottom: 0.1 },
      },
      timeScale: {
        ...commonTimeScale,
        visible: !indicators.volume && !indicators.rsi && extraOscillators.length === 0,
      },
    });
    mainChartRef.current = priceChart;
    chartMapRef.current = { main: priceChart };
    charts.push(priceChart);

    const formattedCandles = bars.map((b) => ({
      time: b.time as Time,
      open: b.open,
      high: b.high,
      low: b.low,
      close: b.close,
    }));

    const lastBarRef = bars[bars.length - 1];
    const lastBarBull = lastBarRef ? lastBarRef.close >= lastBarRef.open : true;

    const mainSeries =
      chartType === "candles"
        ? priceChart.addCandlestickSeries({
            upColor: "#089981",
            downColor: "#f23645",
            borderUpColor: "#089981",
            borderDownColor: "#f23645",
            wickUpColor: "#089981",
            wickDownColor: "#f23645",
            priceLineVisible: true,
            priceLineColor: lastBarBull ? "#089981" : "#f23645",
            priceLineStyle: LineStyle.Dotted,
            priceLineWidth: 1,
            lastValueVisible: true,
          })
        : priceChart.addLineSeries({
            color: "#2962ff",
            lineWidth: 2,
            priceLineVisible: true,
            priceLineStyle: LineStyle.Dotted,
            priceLineWidth: 1,
            lastValueVisible: true,
          });

    if (chartType === "candles") {
      (mainSeries as ReturnType<IChartApi["addCandlestickSeries"]>).setData(formattedCandles);
    } else {
      (mainSeries as ReturnType<IChartApi["addLineSeries"]>).setData(
        bars.map((b) => ({ time: b.time as Time, value: b.close }))
      );
    }

    const updatePriceY = () => {
      if (!lastBarRef) {
        setLastPriceY(null);
        return;
      }
      const y = mainSeries.priceToCoordinate(lastBarRef.close);
      setLastPriceY(y === null ? null : Math.round(y));
    };
    priceYUpdaterRef.current = updatePriceY;

    // Trade History Markers
    if (showTrades && !hideDrawings && bars.length > 20) {
      const markers: SeriesMarker<Time>[] = [];
      for (let i = 15; i < bars.length - 5; i += 24) {
        const isBuy = i % 48 === 15;
        markers.push({
          time: bars[i].time as Time,
          position: isBuy ? "belowBar" : "aboveBar",
          color: isBuy ? "#089981" : "#f23645",
          shape: isBuy ? "arrowUp" : "arrowDown",
          text: isBuy ? "BUY" : "SELL",
        });
      }
      mainSeries.setMarkers(markers);
    }

    // VWAP (crisp red line, clean value pill only on axis)
    if (indicators.vwap) {
      const vwapSeries = priceChart.addLineSeries({
        color: "#ef4444",
        lineWidth: 2,
        priceLineVisible: false,
        lastValueVisible: true,
        crosshairMarkerVisible: false,
        title: "",
      });
      vwapSeries.setData(vwap.map((p) => ({ time: p.time as Time, value: p.value })));
    }

    // VWMA 20 (TradingView blue line, clean value pill only on axis)
    if (indicators.vwma) {
      const vwmaSeries = priceChart.addLineSeries({
        color: "#2962ff",
        lineWidth: 1,
        priceLineVisible: false,
        lastValueVisible: true,
        crosshairMarkerVisible: false,
        title: "",
      });
      vwmaSeries.setData(vwma.map((p) => ({ time: p.time as Time, value: p.value })));
    }

    // SuperTrend 10,2 — TradingView two-tone forest green (bullish) / brown-maroon (bearish)
    if (indicators.supertrend && supertrend.length > 0) {
      const lastDir = supertrend[supertrend.length - 1].direction;
      const stSeries = priceChart.addLineSeries({
        color: lastDir === 1 ? "#2e7d32" : "#8d4e32",
        lineWidth: 2,
        priceLineVisible: false,
        lastValueVisible: true,
        crosshairMarkerVisible: false,
        title: "",
      });
      stSeries.setData(
        supertrend.map((p) => ({
          time: p.time as Time,
          value: p.value,
          color: p.direction === 1 ? "#2e7d32" : "#8d4e32",
        }))
      );
    }

    // Dynamic extra overlay indicators (Bollinger Bands, EMA, SMA, Ichimoku, Keltner, etc.)
    for (const ov of extraOverlays) {
      for (const ln of ov.lines) {
        const s = priceChart.addLineSeries({
          color: ln.color,
          lineWidth: ln.lineWidth ?? 1,
          lineStyle: ln.dashed ? LineStyle.Dashed : LineStyle.Solid,
          priceLineVisible: false,
          lastValueVisible: true,
          title: ln.label,
        });
        s.setData(ln.data.map((p) => ({ time: p.time as Time, value: p.value })));
      }
    }

    // Update live OHLC header on crosshair hover & register main pane for sync
    const barByTime = new Map(bars.map((b) => [b.time, b]));
    syncedPanes.push({
      chart: priceChart,
      series: mainSeries,
      valueByTime: new Map(bars.map((b) => [b.time, b.close])),
    });

    // --- 2. VOLUME PANE ---
    const lastLowerKey = orderedLowerPanes[orderedLowerPanes.length - 1];
    if (indicators.volume && volRef.current) {
      const volChart = createChart(volRef.current, {
        width: volRef.current.clientWidth || (compact ? 460 : 800),
        height: paneHeightsRef.current.volume ?? (compact ? 90 : 105),
        layout: commonLayout,
        grid: commonGrid,
        localization: commonLocalization,
        crosshair: commonCrosshair,
        ...commonInteraction,
        rightPriceScale: {
          borderColor: gridBorderColor,
          minimumWidth: 74,
          scaleMargins: { top: 0.16, bottom: 0 },
        },
        timeScale: { ...commonTimeScale, visible: lastLowerKey === "volume" },
      });
      chartMapRef.current.volume = volChart;
      charts.push(volChart);

      const smaByTime = new Map(volSma.map((p) => [p.time, p.value]));
      const hist = volChart.addHistogramSeries({
        priceFormat: { type: "volume" },
        priceScaleId: "right",
        lastValueVisible: true,
        priceLineVisible: false,
      });
      hist.setData(
        bars.map((b) => {
          const avg = smaByTime.get(b.time) ?? 0;
          const isSpike = avg > 0 && b.volume >= avg * 1.8;
          const up = b.close >= b.open;
          const color = up
            ? isSpike
              ? "#089981"
              : "rgba(8, 153, 129, 0.42)"
            : isSpike
            ? "#f23645"
            : "rgba(242, 54, 69, 0.42)";
          return {
            time: b.time as Time,
            value: b.volume,
            color,
          };
        })
      );
      const smaLine = volChart.addLineSeries({
        color: isLight ? "#131722" : "#e2e8f0",
        lineWidth: 1,
        priceLineVisible: false,
        lastValueVisible: true,
        crosshairMarkerVisible: false,
      });
      smaLine.setData(volSma.map((p) => ({ time: p.time as Time, value: p.value })));
      syncedPanes.push({
        chart: volChart,
        series: hist,
        valueByTime: new Map(bars.map((b) => [b.time, b.volume])),
      });
    }

    // --- 3. RSI 14 PANE (with soft lavender 30-70 shaded band behind transparent canvas) ---
    if (indicators.rsi && rsiRef.current) {
      const rsiChart = createChart(rsiRef.current, {
        width: rsiRef.current.clientWidth || (compact ? 460 : 800),
        height: paneHeightsRef.current.rsi ?? (compact ? 98 : 115),
        layout: {
          ...commonLayout,
          background: { type: ColorType.Solid, color: "transparent" },
        },
        grid: commonGrid,
        localization: commonLocalization,
        crosshair: commonCrosshair,
        ...commonInteraction,
        rightPriceScale: {
          borderColor: gridBorderColor,
          minimumWidth: 74,
          scaleMargins: { top: 0.16, bottom: 0.08 },
        },
        timeScale: { ...commonTimeScale, visible: lastLowerKey === "rsi" },
      });
      chartMapRef.current.rsi = rsiChart;
      charts.push(rsiChart);

      const rsiSeries = rsiChart.addLineSeries({
        color: "#7e57c2",
        lineWidth: 1,
        priceLineVisible: false,
        lastValueVisible: true,
        title: "",
        autoscaleInfoProvider: (original: () => { priceRange: { minValue: number; maxValue: number } } | null) => {
          const res = original();
          const min = res ? Math.min(20, res.priceRange.minValue) : 20;
          const max = res ? Math.max(80, res.priceRange.maxValue) : 80;
          return { priceRange: { minValue: min, maxValue: max } };
        },
      });
      // Pad bars[0] as whitespace so RSI logical indices match price & volume 1:1
      rsiSeries.setData([
        { time: bars[0].time as Time },
        ...rsi.map((p) => ({ time: p.time as Time, value: p.value })),
      ]);
      const bandLineColor = isLight ? "#94a3b8" : "#475569";
      rsiSeries.createPriceLine({ price: 70, color: bandLineColor, lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false, title: "" });
      rsiSeries.createPriceLine({ price: 50, color: isLight ? "#cbd5e1" : "#334155", lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false, title: "" });
      rsiSeries.createPriceLine({ price: 30, color: bandLineColor, lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false, title: "" });

      const updateRsiBand = () => {
        const y70 = rsiSeries.priceToCoordinate(70);
        const y30 = rsiSeries.priceToCoordinate(30);
        if (y70 === null || y30 === null) {
          setRsiBandRect(null);
          return;
        }
        const top = Math.max(0, Math.min(y70, y30));
        const height = Math.max(0, Math.abs(y30 - y70));
        setRsiBandRect({ top, height });
      };
      rsiBandUpdaterRef.current = updateRsiBand;

      // Show RSI SMA 14 (amber line) alongside RSI 14 (purple line)
      const rsiSmaSeries = rsiChart.addLineSeries({
        color: "#f59e0b",
        lineWidth: 1,
        priceLineVisible: false,
        lastValueVisible: true,
        visible: true,
      });
      rsiSmaSeries.setData([
        { time: bars[0].time as Time },
        ...rsiSma.map((p) => ({ time: p.time as Time, value: p.value })),
      ]);
      syncedPanes.push({
        chart: rsiChart,
        series: rsiSeries,
        valueByTime: new Map(rsi.map((p) => [p.time, p.value])),
      });
    } else {
      rsiBandUpdaterRef.current = null;
      setRsiBandRect(null);
    }

    // --- 4. DYNAMIC EXTRA OSCILLATOR PANES (MACD, Stochastic, ADX, CCI, OBV, etc.) ---
    extraOscillators.forEach((osc, idx) => {
      const el = extraPaneRefs.current[idx];
      if (!el) return;
      const isLast = lastLowerKey === osc.id;
      const oscChart = createChart(el, {
        width: el.clientWidth || (compact ? 460 : 800),
        height: paneHeightsRef.current[osc.id] ?? (compact ? 96 : 110),
        layout: commonLayout,
        grid: commonGrid,
        localization: commonLocalization,
        crosshair: commonCrosshair,
        ...commonInteraction,
        rightPriceScale: { borderColor: gridBorderColor, minimumWidth: 74 },
        timeScale: { ...commonTimeScale, visible: isLast },
      });
      chartMapRef.current[osc.id] = oscChart;
      charts.push(oscChart);

      let syncSeries: ISeriesApi<SeriesType> | null = null;
      let syncValues = new Map<number, number>();
      osc.lines.forEach((ln) => {
        if (ln.histogram) {
          const hist = oscChart.addHistogramSeries({ priceLineVisible: false });
          hist.setData(
            ln.data.map((p) => ({
              time: p.time as Time,
              value: p.value,
              color: p.value >= 0 ? "rgba(16,185,129,0.75)" : "rgba(239,68,68,0.75)",
            }))
          );
          if (!syncSeries) {
            syncSeries = hist;
            syncValues = new Map(ln.data.map((p) => [p.time, p.value]));
          }
        } else {
          const s = oscChart.addLineSeries({
            color: ln.color,
            lineWidth: ln.lineWidth ?? 1,
            lineStyle: ln.dashed ? LineStyle.Dashed : LineStyle.Solid,
            priceLineVisible: false,
            title: ln.label,
          });
          s.setData(ln.data.map((p) => ({ time: p.time as Time, value: p.value })));
          if (!syncSeries) {
            syncSeries = s;
            syncValues = new Map(ln.data.map((p) => [p.time, p.value]));
          }
          if (osc.refLines) {
            osc.refLines.forEach((level) => {
              s.createPriceLine({
                price: level,
                color: "#475569",
                lineWidth: 1,
                lineStyle: LineStyle.Dashed,
                axisLabelVisible: false,
                title: "",
              });
            });
          }
        }
      });
      if (syncSeries) {
        syncedPanes.push({ chart: oscChart, series: syncSeries, valueByTime: syncValues });
      }
    });

    // Synchronize crosshair across all panes so the bottom X-axis displays date + time pill on hover anywhere
    let syncingCrosshair = false;
    syncedPanes.forEach((src) => {
      src.chart.subscribeCrosshairMove((param) => {
        if (syncingCrosshair) return;
        syncingCrosshair = true;
        try {
          if (!param.point || !param.time || typeof param.time !== "number") {
            setHoverBar(null);
            syncedPanes.forEach((dst) => {
              if (dst.chart !== src.chart) dst.chart.clearCrosshairPosition();
            });
          } else {
            const hit = barByTime.get(param.time);
            setHoverBar(hit ?? null);
            const t = param.time;
            syncedPanes.forEach((dst) => {
              if (dst.chart === src.chart) return;
              const v = dst.valueByTime.get(t);
              if (v !== undefined) {
                dst.chart.setCrosshairPosition(v, t as Time, dst.series);
              } else {
                dst.chart.clearCrosshairPosition();
              }
            });
          }
        } finally {
          syncingCrosshair = false;
        }
      });
    });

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
        window.requestAnimationFrame(() => {
          rsiBandUpdaterRef.current?.();
          priceYUpdaterRef.current?.();
        });
      });
    });

    const fitAll = () => {
      syncing = true;
      if (!isDaily && (rangeKey === "1d" || rangeKey === "5d") && bars.length > 0) {
        const keepSessions = rangeKey === "1d" ? 1 : 5;
        const dateOf = (ts: number) =>
          new Date(ts * 1000).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
        const seen = new Set<string>();
        let startIdx = 0;
        for (let i = bars.length - 1; i >= 0; i--) {
          seen.add(dateOf(bars[i].time));
          if (seen.size > keepSessions) {
            startIdx = i + 1;
            break;
          }
        }
        const targetRange = { from: Math.max(0, startIdx - 1), to: bars.length + 2 };
        charts.forEach((c) => c.timeScale().setVisibleLogicalRange(targetRange));
      } else {
        charts.forEach((c) => c.timeScale().fitContent());
      }
      syncing = false;
      window.requestAnimationFrame(() => {
        rsiBandUpdaterRef.current?.();
        priceYUpdaterRef.current?.();
      });
    };

    const rafId = window.requestAnimationFrame(() => {
      const w = priceRef.current?.clientWidth;
      if (w && w > 0) charts.forEach((c) => c.applyOptions({ width: w }));
      fitAll();
    });

    const ro = new ResizeObserver((entries) => {
      const w = Math.floor(entries[0]?.contentRect.width ?? 0);
      if (w > 0) {
        charts.forEach((c) => c.applyOptions({ width: w }));
        window.requestAnimationFrame(() => {
          rsiBandUpdaterRef.current?.();
          priceYUpdaterRef.current?.();
        });
      }
    });
    const priceEl = priceRef.current;
    if (priceEl) ro.observe(priceEl);

    // Enable smooth vertical UP/DOWN dragging on the price canvas via scaleMargins (zero React re-renders)
    let vDragActive = false;
    let vStartY = 0;
    let curTop = 0.1;
    let curBottom = 0.1;
    let startTop = 0.1;
    let startBottom = 0.1;

    const onDown = (e: PointerEvent) => {
      if (e.button !== 0 || !priceEl) return;
      const rect = priceEl.getBoundingClientRect();
      // Ignore drags on the right price axis so native Y-axis zoom still works
      if (e.clientX > rect.right - 68) return;
      vDragActive = true;
      vStartY = e.clientY;
      startTop = curTop;
      startBottom = curBottom;
    };
    const onMove = (e: PointerEvent) => {
      if (!vDragActive) return;
      const dy = e.clientY - vStartY;
      if (Math.abs(dy) < 4) return;
      const deltaPct = dy / Math.max(120, mainHeight);
      const nextTop = Math.max(0.02, Math.min(0.75, startTop + deltaPct));
      const nextBottom = Math.max(0.02, Math.min(0.75, startBottom - deltaPct));
      curTop = nextTop;
      curBottom = nextBottom;
      priceChart.priceScale("right").applyOptions({
        scaleMargins: { top: nextTop, bottom: nextBottom },
      });
      priceYUpdaterRef.current?.();
    };
    const onUp = () => {
      vDragActive = false;
    };
    const onDblClick = () => {
      curTop = 0.1;
      curBottom = 0.1;
      priceChart.priceScale("right").applyOptions({
        autoScale: true,
        scaleMargins: { top: 0.1, bottom: 0.1 },
      });
      fitAll();
    };

    priceEl?.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    priceEl?.addEventListener("dblclick", onDblClick);

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
      priceEl?.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      priceEl?.removeEventListener("dblclick", onDblClick);
      mainChartRef.current = null;
      chartMapRef.current = {};
      charts.forEach((c) => c.remove());
    };
  }, [computed, data?.interval, rangeKey, indicators, orderedLowerPanes, chartType, showTrades, hideDrawings, scaleMode, autoScale, magnetOn, compact, theme]);

  const latestBar = hoverBar ?? computed?.bars[computed.bars.length - 1] ?? null;
  const barChange = latestBar ? latestBar.close - latestBar.open : 0;
  const barChangePct = latestBar && latestBar.open > 0 ? (barChange / latestBar.open) * 100 : 0;
  const lastVwap = computed?.vwap[computed.vwap.length - 1]?.value ?? 0;
  const lastVwma = computed?.vwma[computed.vwma.length - 1]?.value ?? 0;
  const lastSt = computed?.supertrend[computed.supertrend.length - 1];
  const lastRsi = computed?.rsi[computed.rsi.length - 1]?.value ?? 0;
  const lastRsiSma = computed?.rsiSma[computed.rsiSma.length - 1]?.value ?? 0;
  const lastVol = computed?.bars[computed.bars.length - 1]?.volume ?? 0;
  const lastVolSma = computed?.volSma[computed.volSma.length - 1]?.value ?? 0;
  const maxProfileOi = Math.max(
    ...(data?.oi_profile.map((r) => Math.max(r.call_oi, r.put_oi)) ?? [1]),
    1
  );

  const handleSelectSymbol = (item: SymbolSearchItem) => {
    setDisplaySymbol(item.displaySymbol);
    setSymbol(item.apiSymbol);
    setLoading(true);
  };

  return (
    <div
      ref={wrapperRef}
      tabIndex={0}
      onKeyDown={(e) => {
        const target = e.target as HTMLElement;
        if (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT") return;
        if (showSymbolSearch) return;
        if (e.key.length === 1 && /^[A-Za-z0-9]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
          e.preventDefault();
          setSymbolSearchSeed(e.key.toUpperCase());
          setShowSymbolSearch(true);
        }
      }}
      className="space-y-1.5 bg-[#070c18] outline-none"
    >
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
        {/* Top TradingView-style Flat Single-Line Toolbar */}
        <div
          className={cn(
            "flex flex-nowrap items-center justify-between gap-1 overflow-x-auto whitespace-nowrap border-b border-[#1e2a45] bg-[#0e1628] py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
            compact ? "px-1.5 text-[10.5px]" : "px-2.5 text-[11px]"
          )}
        >
          <div className="flex shrink-0 flex-nowrap items-center gap-0.5">
            <button
              type="button"
              onClick={() => {
                setSymbolSearchSeed(displaySymbol);
                setShowSymbolSearch(true);
              }}
              aria-label="Open symbol search"
              title="Search symbol (or just start typing)"
              className={cn(
                "inline-flex h-7 shrink-0 items-center gap-1 rounded font-bold text-slate-100 hover:bg-[#141f38] cursor-pointer whitespace-nowrap",
                compact ? "px-1.5 text-[10.5px]" : "px-2 text-[11px]"
              )}
            >
              {displaySymbol}
            </button>

            <span className={cn("h-4 w-px shrink-0 bg-[#1e2a45]", compact ? "mx-0.5" : "mx-1")} aria-hidden="true" />

            <Select
              value={interval}
              onChange={(e) => {
                setInterval(e.target.value);
                setLoading(true);
              }}
              aria-label="Chart interval"
              className={cn(
                "h-7 shrink-0 border-transparent bg-transparent font-medium hover:bg-[#141f38]",
                compact ? "w-[54px] px-1 text-[10.5px]" : "w-[66px]"
              )}
            >
              {INTERVALS.map((iv) => (
                <option key={iv} value={iv} className="bg-[#0e1628]">
                  {iv}
                </option>
              ))}
            </Select>

            <span className={cn("h-4 w-px shrink-0 bg-[#1e2a45]", compact ? "mx-0.5" : "mx-1")} aria-hidden="true" />

            <button
              type="button"
              onClick={() => setChartType((t) => (t === "candles" ? "line" : "candles"))}
              title="Toggle Candles / Line"
              className={cn(
                "inline-flex h-7 shrink-0 items-center justify-center rounded text-slate-200 hover:bg-[#141f38] cursor-pointer",
                compact ? "w-6" : "px-2"
              )}
            >
              <CandlestickChart className="h-3.5 w-3.5 text-slate-300" />
            </button>

            <span className={cn("h-4 w-px shrink-0 bg-[#1e2a45]", compact ? "mx-0.5" : "mx-1")} aria-hidden="true" />

            {/* Indicators button -> full searchable Indicators Modal */}
            <button
              type="button"
              onClick={() => setShowIndMenu(true)}
              title="Indicators"
              className={cn(
                "inline-flex h-7 shrink-0 items-center gap-1 rounded font-medium text-slate-200 hover:bg-[#141f38] cursor-pointer",
                compact ? "px-1.5" : "px-2"
              )}
            >
              <FunctionSquare className="h-3.5 w-3.5 text-slate-300" />
              <span>{compact ? "Ind" : "Indicators"}</span>
              {activeExtras.length > 0 && (
                <span className="ml-0.5 rounded bg-sky-500/20 px-1 text-[9px] font-bold text-sky-400">
                  +{activeExtras.length}
                </span>
              )}
            </button>

            <Link
              href={compact ? "/oi-charts" : "/advance-chart/multiframe"}
              title={compact ? "Switch to Single Advance Chart" : "Open Dual Multiframe Chart"}
              className={cn(
                "inline-flex h-7 shrink-0 items-center justify-center rounded text-slate-300 hover:bg-[#141f38] hover:text-white",
                compact ? "w-6" : "w-7"
              )}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
            </Link>

            <span className={cn("h-4 w-px shrink-0 bg-[#1e2a45]", compact ? "mx-0.5" : "mx-1")} aria-hidden="true" />

            <button
              type="button"
              onClick={() => setShowTrades((v) => !v)}
              title="Show Trade history"
              className={cn(
                "inline-flex h-7 shrink-0 items-center rounded font-medium cursor-pointer transition-colors",
                compact ? "px-1.5" : "px-2",
                showTrades
                  ? "bg-emerald-500/15 text-emerald-300"
                  : "text-slate-200 hover:bg-[#141f38]"
              )}
            >
              {compact ? "Trades" : "Show Trade history"}
            </button>

            <span className={cn("h-4 w-px shrink-0 bg-[#1e2a45]", compact ? "mx-0.5" : "mx-1")} aria-hidden="true" />

            <button
              type="button"
              onClick={handleToggleAudio}
              title={`Audio Alerts: ${audioAlerts ? "On" : "Off"}`}
              aria-label={`Audio Alerts: ${audioAlerts ? "On" : "Off"}`}
              className={cn(
                "inline-flex h-7 shrink-0 items-center gap-1 rounded font-medium cursor-pointer transition-colors",
                compact ? "w-6 justify-center" : "px-2",
                audioAlerts
                  ? "bg-sky-500/15 text-sky-300"
                  : "text-slate-200 hover:bg-[#141f38]"
              )}
            >
              {audioAlerts ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5 text-slate-400" />}
              {!compact && <span>Audio Alerts: {audioAlerts ? "On" : "Off"}</span>}
            </button>

            <span className={cn("h-4 w-px shrink-0 bg-[#1e2a45]", compact ? "mx-0.5" : "mx-1")} aria-hidden="true" />

            <button
              type="button"
              onClick={() => setShowOiBar((v) => !v)}
              title="Show Oi Bar (Beta)"
              className={cn(
                "inline-flex h-7 shrink-0 items-center rounded font-medium cursor-pointer transition-colors",
                compact ? "px-1.5" : "px-2",
                showOiBar
                  ? "bg-rose-500/15 text-rose-300"
                  : "text-slate-200 hover:bg-[#141f38]"
              )}
            >
              {compact ? "OI Bar" : "Show Oi Bar (Beta)"}
            </button>

            <span className={cn("h-4 w-px shrink-0 bg-[#1e2a45]", compact ? "mx-0.5" : "mx-1")} aria-hidden="true" />

            <button
              type="button"
              onClick={handleUndo}
              disabled={historyIdx <= 0 && drawHistIdx <= 0}
              title="Undo"
              className={cn(
                "inline-flex h-7 shrink-0 items-center justify-center rounded text-slate-300 hover:bg-[#141f38] disabled:opacity-35 cursor-pointer",
                compact ? "w-6" : "w-7"
              )}
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={historyIdx >= historyStack.length - 1 && drawHistIdx >= drawHistory.length - 1}
              title="Redo"
              className={cn(
                "inline-flex h-7 shrink-0 items-center justify-center rounded text-slate-300 hover:bg-[#141f38] disabled:opacity-35 cursor-pointer",
                compact ? "w-6" : "w-7"
              )}
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex shrink-0 flex-nowrap items-center gap-0.5">
            <button
              type="button"
              onClick={handleSave}
              title="Save chart layout"
              aria-label="Save chart layout"
              className={cn(
                "inline-flex h-7 shrink-0 items-center gap-1 rounded font-medium text-slate-200 hover:bg-[#141f38] cursor-pointer",
                compact ? "w-6 justify-center" : "px-2"
              )}
            >
              <Save className="h-3.5 w-3.5 text-sky-400" />
              {!compact && <span>Save</span>}
            </button>

            <span className={cn("h-4 w-px shrink-0 bg-[#1e2a45]", compact ? "mx-0.5" : "mx-1")} aria-hidden="true" />

            <button
              type="button"
              onClick={handleFullscreen}
              title="Fullscreen"
              className={cn(
                "inline-flex h-7 shrink-0 items-center justify-center rounded text-slate-300 hover:bg-[#141f38] cursor-pointer",
                compact ? "w-6" : "w-7"
              )}
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleSnapshot}
              title="Download snapshot PNG"
              className={cn(
                "inline-flex h-7 shrink-0 items-center justify-center rounded text-slate-300 hover:bg-[#141f38] cursor-pointer",
                compact ? "w-6" : "w-7"
              )}
            >
              <Camera className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Chart Body: Left Drawing Rail + Stacked Panes */}
        {loading ? (
          <div className="p-4">
            <LoadingSkeleton rows={9} />
          </div>
        ) : error || !data || !computed ? (
          <div className="p-4">
            <ErrorState message={error || "No chart data."} onRetry={() => setRetryNonce((n) => n + 1)} />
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
                title="Magnet Mode (Snap crosshair to OHLC)"
                onClick={() => setMagnetOn((v) => !v)}
                className={cn(
                  "flex h-7 w-7 items-center justify-center rounded transition-colors cursor-pointer",
                  magnetOn ? "bg-sky-500/20 text-sky-400" : "text-slate-400 hover:bg-[#141f38] hover:text-white"
                )}
              >
                <Magnet className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title={drawLocked ? "Unlock Drawings" : "Lock Drawings"}
                onClick={() => setDrawLocked((v) => !v)}
                className={cn(
                  "flex h-7 w-7 items-center justify-center rounded transition-colors cursor-pointer",
                  drawLocked ? "bg-amber-500/20 text-amber-400" : "text-slate-400 hover:bg-[#141f38] hover:text-white"
                )}
              >
                <Lock className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title={hideDrawings ? "Show Drawings & Overlays" : "Hide Drawings & Overlays"}
                onClick={() => setHideDrawings((v) => !v)}
                className="flex h-7 w-7 items-center justify-center rounded text-slate-400 hover:bg-[#141f38] hover:text-white cursor-pointer"
              >
                {hideDrawings ? <EyeOff className="h-3.5 w-3.5 text-amber-400" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                title="Clear all drawings & reset view"
                onClick={() => {
                  commitDrawings([]);
                  setShowTrades(false);
                  handleZoom("reset");
                }}
                className="flex h-7 w-7 items-center justify-center rounded text-slate-400 hover:bg-[#141f38] hover:text-rose-400 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Stacked Multi-Pane Charts (with drag-resize splitters & drag-reorderable sub-panes) */}
            <div className="relative flex flex-1 min-w-0 flex-col">
              {/* Price Pane */}
              <div className="relative bg-[#0b1222]">
                {/* Live OHLC + Stacked Indicator Overlay Header (TradingView default look) */}
                <div className="pointer-events-none absolute left-2.5 top-2 z-10 flex flex-col gap-0.5 text-[11px] tabular-nums leading-snug">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-slate-100">
                      {data.contract} · {data.interval === "1d" ? "D" : data.interval.replace("m", "")} · {data.exchange}
                    </span>
                    <span className="h-2 w-2 rounded-full bg-[#089981]" />
                    {latestBar && (
                      <span
                        className="flex items-center gap-1.5 text-[10px] font-medium"
                        style={{ color: barChange >= 0 ? "#089981" : "#f23645" }}
                      >
                        <span>
                          <span className="text-slate-400">O</span>
                          {formatNumber(latestBar.open, 2).replaceAll(",", "")}
                        </span>
                        <span>
                          <span className="text-slate-400">H</span>
                          {formatNumber(latestBar.high, 2).replaceAll(",", "")}
                        </span>
                        <span>
                          <span className="text-slate-400">L</span>
                          {formatNumber(latestBar.low, 2).replaceAll(",", "")}
                        </span>
                        <span>
                          <span className="text-slate-400">C</span>
                          {formatNumber(latestBar.close, 2).replaceAll(",", "")}
                        </span>
                        <span>
                          {barChange >= 0 ? "+" : ""}
                          {barChange.toFixed(2)} ({barChangePct >= 0 ? "+" : ""}
                          {barChangePct.toFixed(2)}%)
                        </span>
                      </span>
                    )}
                  </div>
                  {indicators.vwap && (
                    <div className="text-[10px]">
                      <span className="text-slate-400">VWAP</span>{" "}
                      <span className="font-medium" style={{ color: "#ef4444" }}>
                        {formatNumber(lastVwap, 2).replaceAll(",", "")}
                      </span>
                    </div>
                  )}
                  {indicators.vwma && (
                    <div className="text-[10px]">
                      <span className="text-slate-400">VWMA 20</span>{" "}
                      <span className="font-medium" style={{ color: "#2962ff" }}>
                        {formatNumber(lastVwma, 2).replaceAll(",", "")}
                      </span>
                    </div>
                  )}
                  {indicators.supertrend && lastSt && (
                    <div className="text-[10px]">
                      <span className="text-slate-400">SuperTrend 10 2</span>{" "}
                      <span
                        className="font-medium"
                        style={{ color: lastSt.direction === 1 ? "#2e7d32" : "#8d4e32" }}
                      >
                        {formatNumber(lastSt.value, 2).replaceAll(",", "")}
                      </span>
                    </div>
                  )}
                  {computed.extraOverlays.map((ov) => {
                    const mainLine = ov.lines[0];
                    const lastVal = mainLine?.data[mainLine.data.length - 1]?.value;
                    return (
                      <div key={ov.id} className="text-[10px]">
                        <span className="text-slate-400">{ov.shortLabel}</span>{" "}
                        <span className="font-medium" style={{ color: mainLine?.color }}>
                          {lastVal !== undefined ? formatNumber(lastVal, 2).replaceAll(",", "") : "-"}
                        </span>
                      </div>
                    );
                  })}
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
                {/* Live candle bar countdown timer hugging bottom of right-axis LTP pill */}
                {barCountdown && lastPriceY !== null && data.interval !== "1d" && (
                  <div
                    className="pointer-events-none absolute right-[2px] z-20 min-w-[54px] rounded-b-[2px] px-1.5 py-[1px] text-center font-mono text-[9px] font-semibold leading-tight tabular-nums shadow-sm"
                    style={{
                      top: lastPriceY + 9,
                      backgroundColor:
                        (computed.bars[computed.bars.length - 1]?.close ?? 0) >=
                        (computed.bars[computed.bars.length - 1]?.open ?? 0)
                          ? "#089981"
                          : "#f23645",
                      color: "#ffffff",
                    }}
                  >
                    {barCountdown}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => mainChartRef.current?.timeScale().scrollToRealTime()}
                  title="Jump to latest candle"
                  aria-label="Jump to latest candle"
                  className="absolute bottom-3 right-[82px] z-20 flex h-6 w-6 items-center justify-center rounded-full border border-[#2a3b60] bg-[#0e1628] text-xs font-bold text-slate-200 shadow hover:bg-[#141f38] hover:text-white cursor-pointer"
                >
                  »
                </button>
                <ChartDrawingOverlay
                  activeTool={activeTool}
                  locked={drawLocked}
                  hidden={hideDrawings}
                  drawings={drawings}
                  priceMin={Math.min(...computed.bars.map((b) => b.low))}
                  priceMax={Math.max(...computed.bars.map((b) => b.high))}
                  onAddDrawing={handleAddDrawing}
                  onRemoveDrawing={handleRemoveDrawing}
                />
              </div>

              {/* Reorderable Lower Panes with Drag-and-Drop & Resize Splitters */}
              {orderedLowerPanes.map((paneKey, paneIdx) => {
                const prevKey = paneIdx === 0 ? "main" : orderedLowerPanes[paneIdx - 1];
                const isVol = paneKey === "volume";
                const isRsi = paneKey === "rsi";
                const oscIdx = computed.extraOscillators.findIndex((o) => o.id === paneKey);
                const osc = oscIdx >= 0 ? computed.extraOscillators[oscIdx] : null;
                const canMoveUp = paneIdx > 0;
                const canMoveDown = paneIdx < orderedLowerPanes.length - 1;
                const isDropTarget = dragOverPane === paneKey && draggingPane !== paneKey;

                return (
                  <React.Fragment key={paneKey}>
                    {/* Sleek 1px Draggable Horizontal Resize Splitter */}
                    <div
                      role="separator"
                      aria-orientation="horizontal"
                      aria-label={`Resize between ${prevKey} and ${paneKey}`}
                      title="Drag up/down to resize pane height"
                      onPointerDown={(e) => startPaneResize(prevKey, paneKey, e)}
                      className="group relative z-20 flex h-px w-full cursor-row-resize items-center justify-center bg-[#1e2a45] transition-colors select-none touch-none"
                    >
                      <span className="absolute inset-x-0 -top-1 -bottom-1 group-hover:bg-sky-500/25 group-active:bg-sky-500/45 transition-colors" />
                    </div>

                    <div
                      onDragOver={(e) => {
                        e.preventDefault();
                        if (dragOverPane !== paneKey) setDragOverPane(paneKey);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (draggingPane) dropLowerPane(draggingPane, paneKey);
                        setDraggingPane(null);
                        setDragOverPane(null);
                      }}
                      className={cn(
                        "group/pane relative bg-[#0b1222] transition-opacity",
                        draggingPane === paneKey && "opacity-60",
                        isDropTarget && "ring-2 ring-inset ring-sky-400"
                      )}
                    >
                      {/* Clean TradingView-style Pane Header (drag/arrow/close appear only on hover) */}
                      <div
                        draggable
                        onDragStart={() => setDraggingPane(paneKey)}
                        onDragEnd={() => {
                          setDraggingPane(null);
                          setDragOverPane(null);
                        }}
                        className="absolute left-2.5 top-1 z-20 flex items-center gap-1.5 text-[10px] tabular-nums"
                      >
                        {isVol && (
                          <>
                            <span className="text-slate-400">OSPL Volume 20</span>
                            <span
                              className="font-medium"
                              style={{
                                color:
                                  (computed.bars[computed.bars.length - 1]?.close ?? 0) >=
                                  (computed.bars[computed.bars.length - 1]?.open ?? 0)
                                    ? "#089981"
                                    : "#f23645",
                              }}
                            >
                              {formatCompact(lastVol).replace(" ", "")}
                            </span>
                            <span className="font-medium text-slate-200">
                              {formatCompact(lastVolSma).replace(" ", "")}
                            </span>
                          </>
                        )}
                        {isRsi && (
                          <>
                            <span className="text-slate-400">RSI 14</span>
                            <span className="font-medium" style={{ color: "#7e57c2" }}>
                              {lastRsi.toFixed(2)}
                            </span>
                            <span className="text-slate-400">SMA 14</span>
                            <span className="font-medium" style={{ color: "#f59e0b" }}>
                              {lastRsiSma.toFixed(2)}
                            </span>
                          </>
                        )}
                        {osc && (
                          <>
                            <span className="text-slate-400">{osc.shortLabel}</span>
                            {osc.lines.map((ln) => {
                              const val = ln.data[ln.data.length - 1]?.value;
                              return (
                                <span key={ln.label} className="font-medium" style={{ color: ln.color }}>
                                  {ln.label}: {val !== undefined ? val.toFixed(2) : "-"}
                                </span>
                              );
                            })}
                          </>
                        )}
                        <div className="ml-1 flex items-center gap-0.5 rounded bg-[#0e1628]/90 px-1 py-0.5 opacity-0 group-hover/pane:opacity-100 transition-opacity border border-[#1e2a45]">
                          <span
                            className="cursor-grab text-slate-400 hover:text-sky-400 active:cursor-grabbing"
                            title="Drag to reorder pane"
                          >
                            <GripVertical className="h-2.5 w-2.5" />
                          </span>
                          <button
                            type="button"
                            disabled={!canMoveUp}
                            onClick={() => moveLowerPane(paneKey, -1)}
                            title="Move pane up"
                            className="rounded p-0.5 text-slate-400 hover:bg-[#141f38] hover:text-white disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowUp className="h-2.5 w-2.5" />
                          </button>
                          <button
                            type="button"
                            disabled={!canMoveDown}
                            onClick={() => moveLowerPane(paneKey, 1)}
                            title="Move pane down"
                            className="rounded p-0.5 text-slate-400 hover:bg-[#141f38] hover:text-white disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowDown className="h-2.5 w-2.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (isVol) toggleIndicator("volume");
                              else if (isRsi) toggleIndicator("rsi");
                              else if (osc) toggleExtra(osc.id);
                            }}
                            title="Hide / remove pane"
                            className="rounded px-1 text-[10px] text-slate-400 hover:bg-[#141f38] hover:text-rose-400 cursor-pointer"
                          >
                            ×
                          </button>
                        </div>
                      </div>

                      {isVol && <div ref={volRef} className="w-full" />}
                      {isRsi && (
                        <div className="relative w-full">
                          {rsiBandRect && (
                            <div
                              className="pointer-events-none absolute left-0 right-[74px] z-0"
                              style={{
                                top: rsiBandRect.top,
                                height: rsiBandRect.height,
                                backgroundColor:
                                  theme === "light"
                                    ? "rgba(126, 87, 194, 0.08)"
                                    : "rgba(167, 139, 250, 0.10)",
                              }}
                            />
                          )}
                          <div ref={rsiRef} className="relative z-10 w-full" />
                        </div>
                      )}
                      {osc && (
                        <div
                          ref={(el) => {
                            extraPaneRefs.current[oscIdx] = el;
                          }}
                          className="w-full"
                        />
                      )}
                    </div>
                  </React.Fragment>
                );
              })}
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
                onClick={() => handleRangeClick(r)}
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

      <IndicatorsModal
        open={showIndMenu}
        onClose={() => setShowIndMenu(false)}
        coreState={indicators}
        activeExtras={activeExtras}
        onToggleCore={toggleIndicator}
        onToggleExtra={toggleExtra}
        onClearExtras={() => setActiveExtras([])}
      />

      <SymbolSearchModal
        open={showSymbolSearch}
        initialQuery={symbolSearchSeed}
        onClose={() => setShowSymbolSearch(false)}
        onSelect={handleSelectSymbol}
      />
    </div>
  );
}

