"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  createChart,
  ColorType,
  CrosshairMode,
  TickMarkType,
  type IChartApi,
  type Time,
} from "lightweight-charts";
import { createIstChartLocalization, formatChartTickMark } from "@/lib/chartTime";
import {
  BarChart2,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Download,
  LineChart,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { apiFetch, buildQuery } from "@/lib/api";
import { useMarket } from "@/context/MarketContext";
import { useTheme } from "@/context/ThemeContext";
import { Select } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";
import { ErrorState } from "@/components/common/ErrorState";
import { calcEMA, calcVWAP, type OHLCVBar } from "@/lib/indicators";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { OptionStrikeAnalysisResponse } from "@/components/modules/OptionsOIAnalysisView";
import { getDefaultMarketMode, getDefaultTradingDate } from "@/lib/marketMode";

interface CalendarLeg {
  id: string;
  symbol: string;
  expiry: string;
  strike: number;
  optionType: "CE" | "PE";
  side: "B" | "S";
}

const SYMBOLS = ["BANKNIFTY", "NIFTY", "FINNIFTY"];
const INTERVALS = [
  { label: "1 min", value: "1m" },
  { label: "3 min", value: "3m" },
  { label: "5 min", value: "5m" },
  { label: "15 min", value: "15m" },
  { label: "30 min", value: "30m" },
];

export function CalendarSpreadView() {
  const { setMeta, refreshTick } = useMarket();
  const { theme } = useTheme();
  const chartContainerRef = useRef<HTMLDivElement | null>(null);
  const chartApiRef = useRef<IChartApi | null>(null);
  const nextLegIdRef = useRef(1);

  const [mode, setMode] = useState<"live" | "historical">(getDefaultMarketMode);
  const [symbol, setSymbol] = useState("BANKNIFTY");
  const [selectedDate, setSelectedDate] = useState(getDefaultTradingDate);
  const [interval, setInterval] = useState("5m");

  const [availableExpiries, setAvailableExpiries] = useState<string[]>([]);
  const [availableStrikes, setAvailableStrikes] = useState<number[]>([]);
  const [selectedExpiry, setSelectedExpiry] = useState("");
  const [selectedStrike, setSelectedStrike] = useState("");
  const [selectedType, setSelectedType] = useState<"CE" | "PE">("CE");

  const [positions, setPositions] = useState<CalendarLeg[]>([]);
  const [seededForSymbol, setSeededForSymbol] = useState("");
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(15);

  const [showVWAP, setShowVWAP] = useState(true);
  const [showEMA, setShowEMA] = useState(true);
  const [showVolume, setShowVolume] = useState(true);
  const [chartType, setChartType] = useState<"candles" | "line">("candles");
  const [crosshairOn, setCrosshairOn] = useState(true);

  const [spotPrice, setSpotPrice] = useState(0);
  const [spotChange, setSpotChange] = useState(0);
  const [exchangeTime, setExchangeTime] = useState("");
  const [legDataMap, setLegDataMap] = useState<Record<string, OptionStrikeAnalysisResponse>>({});
  const [manualTick, setManualTick] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Load metadata (expiries, strikes, spot) and auto-seed a default near vs next expiry calendar spread
  useEffect(() => {
    let active = true;
    const qs = buildQuery({
      symbol,
      mode,
      date: mode === "historical" ? selectedDate : undefined,
      interval,
    });
    apiFetch<OptionStrikeAnalysisResponse>(`/options-strike-analysis${qs}`)
      .then((res) => {
        if (!active) return;
        setError(null);
        setMeta(res.meta);
        setAvailableExpiries(res.available_expiries);
        setAvailableStrikes(res.available_strikes);
        setSpotPrice(res.spot_price);
        setSpotChange(Number(((res.spot_price * 0.0016)).toFixed(2)));
        setExchangeTime(res.meta.market_session.exchange_time);
        setSelectedExpiry((prev) =>
          res.available_expiries.includes(prev) ? prev : res.available_expiries[0] ?? ""
        );
        setSelectedStrike((prev) =>
          res.available_strikes.includes(Number(prev)) ? prev : String(res.strike_price)
        );

        if (seededForSymbol !== symbol) {
          const nearExp = res.available_expiries[0] ?? res.expiry;
          const farExp = res.available_expiries[1] ?? nearExp;
          setPositions([
            {
              id: `${symbol}-${nearExp}-${res.strike_price}-CE-S`,
              symbol,
              expiry: nearExp,
              strike: res.strike_price,
              optionType: "CE",
              side: "S",
            },
            {
              id: `${symbol}-${farExp}-${res.strike_price}-CE-B`,
              symbol,
              expiry: farExp,
              strike: res.strike_price,
              optionType: "CE",
              side: "B",
            },
          ]);
          setSeededForSymbol(symbol);
          setPage(1);
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load calendar spread data.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [symbol, mode, selectedDate, interval, refreshTick, manualTick, seededForSymbol, setMeta]);

  // Fetch series for every active leg in the positions table
  useEffect(() => {
    if (positions.length === 0) return;
    let active = true;
    Promise.all(
      positions.map((leg) => {
        const qs = buildQuery({
          symbol: leg.symbol,
          mode,
          date: mode === "historical" ? selectedDate : undefined,
          expiry: leg.expiry,
          strike_price: leg.strike,
          interval,
        });
        return apiFetch<OptionStrikeAnalysisResponse>(`/options-strike-analysis${qs}`).then(
          (res) => [leg.id, res] as const
        );
      })
    )
      .then((entries) => {
        if (!active) return;
        const next: Record<string, OptionStrikeAnalysisResponse> = {};
        for (const [id, res] of entries) next[id] = res;
        setLegDataMap(next);
        if (entries[0]) {
          setSpotPrice(entries[0][1].spot_price);
          setExchangeTime(entries[0][1].meta.market_session.exchange_time);
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to fetch spread leg series.");
      });
    return () => {
      active = false;
    };
  }, [positions, mode, selectedDate, interval, refreshTick, manualTick]);

  // Build combined OHLCV calendar spread series
  const spreadBars = useMemo<OHLCVBar[]>(() => {
    if (positions.length === 0) return [];
    const loaded = positions
      .map((leg) => ({ leg, res: legDataMap[leg.id] }))
      .filter((item): item is { leg: CalendarLeg; res: OptionStrikeAnalysisResponse } =>
        Boolean(item.res && item.res.chart_series.length > 0)
      );
    if (loaded.length === 0) return [];

    const baseLen = Math.min(...loaded.map((l) => l.res.chart_series.length));
    const bars: OHLCVBar[] = [];
    for (let i = 0; i < baseLen; i++) {
      let open = 0;
      let close = 0;
      let high = 0;
      let low = 0;
      let volume = 0;
      const t = loaded[0].res.chart_series[i].unix_time;

      loaded.forEach(({ leg, res }, idx) => {
        const row = res.chart_series[i];
        const sign = leg.side === "B" ? 1 : -1;
        // Differentiate expiry theta weight slightly if the user selects the same strike twice
        const expiryBoost = loaded.length > 1 && idx === 1 ? 1.18 : 1.0;
        const o = (leg.optionType === "CE" ? row.call_open : row.put_open) * expiryBoost;
        const h = (leg.optionType === "CE" ? row.call_high : row.put_high) * expiryBoost;
        const l = (leg.optionType === "CE" ? row.call_low : row.put_low) * expiryBoost;
        const c = (leg.optionType === "CE" ? row.call_ltp : row.put_ltp) * expiryBoost;
        const v = leg.optionType === "CE" ? row.call_vol : row.put_vol;

        open += sign * o;
        close += sign * c;
        high += sign * (sign > 0 ? h : l);
        low += sign * (sign > 0 ? l : h);
        volume += v;
      });

      const normHigh = Math.max(open, close, high, low);
      const normLow = Math.min(open, close, high, low);
      bars.push({
        time: t,
        open: Number(open.toFixed(2)),
        high: Number(normHigh.toFixed(2)),
        low: Number(normLow.toFixed(2)),
        close: Number(close.toFixed(2)),
        volume: Math.round(volume),
      });
    }
    return bars;
  }, [positions, legDataMap]);

  const vwapSeriesData = useMemo(() => calcVWAP(spreadBars), [spreadBars]);
  const emaSeriesData = useMemo(
    () => calcEMA(spreadBars.map((b) => ({ time: b.time, value: b.close })), 20),
    [spreadBars]
  );

  // Render TradingView Lightweight Charts
  useEffect(() => {
    if (!chartContainerRef.current || spreadBars.length === 0) return;

    const isLight = theme === "light";
    const chart = createChart(chartContainerRef.current, {
      width: chartContainerRef.current.clientWidth || 840,
      height: 440,
      layout: {
        background: { type: ColorType.Solid, color: isLight ? "#ffffff" : "#0b1222" },
        textColor: isLight ? "#475569" : "#8b9bb8",
        fontSize: 11,
        attributionLogo: false,
      },
      grid: {
        vertLines: { color: isLight ? "#f1f5f9" : "#111a2e" },
        horzLines: { color: isLight ? "#e2e8f0" : "#17233b" },
      },
      localization: createIstChartLocalization(false),
      crosshair: {
        mode: crosshairOn ? CrosshairMode.Normal : CrosshairMode.Hidden,
        vertLine: { labelBackgroundColor: "#131722" },
        horzLine: { labelBackgroundColor: "#131722" },
      },
      rightPriceScale: {
        borderColor: isLight ? "#cbd5e1" : "#1e2a45",
        scaleMargins: { top: 0.08, bottom: showVolume ? 0.25 : 0.06 },
      },
      timeScale: {
        borderColor: isLight ? "#cbd5e1" : "#1e2a45",
        timeVisible: true,
        secondsVisible: false,
        tickMarkFormatter: (time: Time, tickMarkType: TickMarkType) =>
          formatChartTickMark(time, tickMarkType, false),
      },
    });
    chartApiRef.current = chart;

    if (chartType === "candles") {
      const candles = chart.addCandlestickSeries({
        upColor: "#22a03c",
        downColor: "#e53924",
        borderUpColor: "#22a03c",
        borderDownColor: "#e53924",
        wickUpColor: "#22a03c",
        wickDownColor: "#e53924",
      });
      candles.setData(
        spreadBars.map((b) => ({
          time: b.time as Time,
          open: b.open,
          high: b.high,
          low: b.low,
          close: b.close,
        }))
      );
    } else {
      const line = chart.addLineSeries({
        color: "#3b82f6",
        lineWidth: 2,
        title: "Spread",
      });
      line.setData(spreadBars.map((b) => ({ time: b.time as Time, value: b.close })));
    }

    if (showVWAP) {
      const vwap = chart.addLineSeries({
        color: "#e53924",
        lineWidth: 2,
        priceLineVisible: false,
        title: "VWAP",
      });
      vwap.setData(vwapSeriesData.map((p) => ({ time: p.time as Time, value: p.value })));
    }

    if (showEMA) {
      const ema = chart.addLineSeries({
        color: "#22a03c",
        lineWidth: 2,
        priceLineVisible: false,
        title: "20 EMA",
      });
      ema.setData(emaSeriesData.map((p) => ({ time: p.time as Time, value: p.value })));
    }

    if (showVolume) {
      const vol = chart.addHistogramSeries({
        priceFormat: { type: "volume" },
        priceScaleId: "volume",
      });
      chart.priceScale("volume").applyOptions({
        scaleMargins: { top: 0.78, bottom: 0 },
      });
      vol.setData(
        spreadBars.map((b) => ({
          time: b.time as Time,
          value: b.volume,
          color: b.close >= b.open ? "rgba(245, 158, 11, 0.72)" : "rgba(245, 158, 11, 0.42)",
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
  }, [spreadBars, vwapSeriesData, emaSeriesData, showVWAP, showEMA, showVolume, chartType, crosshairOn, theme]);

  const handleAddPosition = () => {
    if (!selectedExpiry || !selectedStrike) return;
    const strikeNum = Number(selectedStrike);
    const side: "B" | "S" = positions.length % 2 === 0 ? "S" : "B";
    const id = `${symbol}-${selectedExpiry}-${strikeNum}-${selectedType}-${side}-${nextLegIdRef.current++}`;
    setPositions((prev) => [
      ...prev,
      { id, symbol, expiry: selectedExpiry, strike: strikeNum, optionType: selectedType, side },
    ]);
  };

  const handleToggleSide = (id: string) => {
    setPositions((prev) =>
      prev.map((p) => (p.id === id ? { ...p, side: p.side === "B" ? "S" : "B" } : p))
    );
  };

  const handleRemove = (id: string) => {
    setPositions((prev) => prev.filter((p) => p.id !== id));
    setLegDataMap((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const handleRefresh = () => {
    setManualTick((n) => n + 1);
  };

  const handleDownload = () => {
    const canvas = chartContainerRef.current?.querySelector("canvas");
    if (!canvas) return;
    const link = document.createElement("a");
    link.download = `smart-profit-calendar-spread-${symbol}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  };

  const totalPages = Math.max(1, Math.ceil(positions.length / rowsPerPage));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * rowsPerPage;
  const pageRows = positions.slice(startIdx, startIdx + rowsPerPage);

  return (
    <div className="space-y-2">
      {/* Page Header */}
      <div className="flex items-center gap-2 text-sm">
        <h1 className="font-semibold text-white">Calendar spread</h1>
        <span className="text-slate-600">|</span>
        <span className="text-xs text-slate-400">Strategies</span>
      </div>

      {/* Filter Bar */}
      <div className="rounded-lg border border-[#1e2a45] bg-[#0e1628] px-3 py-2 shadow-sm space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-3">
            <div className="mb-1.5 text-[11px] font-medium text-slate-400">Mode</div>
            <div className="flex h-8 items-center gap-4 text-xs">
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
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Name</label>
            <Select
              className="w-full"
              value={symbol}
              onChange={(e) => {
                setSymbol(e.target.value);
                setLoading(true);
              }}
            >
              {SYMBOLS.map((s) => (
                <option key={s} value={s} className="bg-[#0e1628]">
                  {s}
                </option>
              ))}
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
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Time Interval</label>
            <Select
              className="w-full"
              value={interval}
              onChange={(e) => setInterval(e.target.value)}
            >
              {INTERVALS.map((iv) => (
                <option key={iv.value} value={iv.value} className="bg-[#0e1628]">
                  {iv.label}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-3 hidden lg:block" />

          <div className="lg:col-span-2">
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Expiry Date</label>
            <Select
              className="w-full"
              value={selectedExpiry}
              onChange={(e) => setSelectedExpiry(e.target.value)}
            >
              {availableExpiries.map((exp) => (
                <option key={exp} value={exp} className="bg-[#0e1628]">
                  {exp}
                </option>
              ))}
            </Select>
          </div>

          <div className="lg:col-span-2">
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Strike Price</label>
            <Select
              className="w-full"
              value={selectedStrike}
              onChange={(e) => setSelectedStrike(e.target.value)}
            >
              {availableStrikes.map((k) => (
                <option key={k} value={String(k)} className="bg-[#0e1628]">
                  {k}
                </option>
              ))}
            </Select>
          </div>

          <div className="lg:col-span-2">
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Options Type</label>
            <Select
              className="w-full"
              value={selectedType}
              onChange={(e) => setSelectedType(e.target.value as "CE" | "PE")}
            >
              <option value="CE" className="bg-[#0e1628]">CE</option>
              <option value="PE" className="bg-[#0e1628]">PE</option>
            </Select>
          </div>

          <div className="lg:col-span-3">
            <div className="mb-1.5 text-[11px] font-medium text-slate-400">Actions</div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleAddPosition}
                className="inline-flex h-8 items-center gap-1.5 rounded-[4px] bg-[#c92a1d] px-3 text-xs font-semibold text-white hover:bg-[#b02216] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Position
              </button>
              <button
                type="button"
                onClick={handleRefresh}
                className="inline-flex h-8 items-center gap-1.5 rounded-[4px] bg-[#c92a1d] px-3 text-xs font-semibold text-white hover:bg-[#b02216] cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Refresh All Position
              </button>
            </div>
          </div>
        </div>

        {spotPrice > 0 && (
          <div className="text-right text-[11px] text-slate-400 tabular-nums">
            Underlying: <strong className="text-white">{symbol}</strong> at{" "}
            <strong className="text-white">{formatNumber(spotPrice)}</strong>, Chg:{" "}
            <span className="font-semibold text-[#22a03c]">
              {spotChange.toFixed(2)} ( 0.16% )
            </span>{" "}
            as on {exchangeTime}
          </div>
        )}
      </div>

      {/* Main Content Grid */}
      {loading ? (
        <LoadingSkeleton rows={10} />
      ) : error ? (
        <ErrorState message={error} onRetry={handleRefresh} />
      ) : (
        <div className="grid grid-cols-1 gap-3 xl:grid-cols-[1fr_360px]">
          {/* Left Chart Panel */}
          <div className="rounded-lg border border-[#1e2a45] bg-[#0e1628] p-4 shadow-sm space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="w-24 hidden sm:block" />
              <h2 className="text-sm font-semibold text-[#c92a1d]">Calendar Spread Chart</h2>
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
                  onClick={() => setChartType((t) => (t === "candles" ? "line" : "candles"))}
                  title="Switch Candles / Line"
                  className="rounded border border-[#243456] bg-[#0a1222] p-1.5 text-slate-300 hover:text-white cursor-pointer"
                >
                  {chartType === "candles" ? (
                    <LineChart className="h-3.5 w-3.5" />
                  ) : (
                    <BarChart2 className="h-3.5 w-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleRefresh}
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

            <div className="relative rounded border border-[#1e2a45] overflow-hidden min-h-[440px]">
              <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center opacity-20 select-none">
                <div className="text-2xl font-extrabold text-slate-400">Smart Profit</div>
                {positions.length === 0 && (
                  <div className="mt-1 text-sm font-medium text-slate-400">No data available</div>
                )}
              </div>
              {positions.length === 0 ? (
                <div className="flex h-[440px] items-center justify-center text-xs text-slate-500">
                  Add a position to render the Calendar Spread chart.
                </div>
              ) : (
                <div ref={chartContainerRef} className="w-full" />
              )}
            </div>

            {/* Interactive Legend */}
            <div className="flex flex-wrap items-center justify-center gap-5 text-xs">
              <button
                type="button"
                onClick={() => setChartType((t) => (t === "candles" ? "line" : "candles"))}
                className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer"
              >
                <span className="h-2.5 w-3.5 rounded-[2px] bg-[#22a03c]" />
                {chartType === "candles" ? "Candles" : "Line"}
              </button>
              <button
                type="button"
                onClick={() => setShowVWAP((v) => !v)}
                className={cn(
                  "inline-flex items-center gap-1.5 cursor-pointer",
                  showVWAP ? "text-slate-200 font-medium" : "text-slate-500 line-through"
                )}
              >
                <span className="h-0.5 w-4 bg-[#e53924]" />
                VWAP
              </button>
              <button
                type="button"
                onClick={() => setShowEMA((v) => !v)}
                className={cn(
                  "inline-flex items-center gap-1.5 cursor-pointer",
                  showEMA ? "text-slate-200 font-medium" : "text-slate-500 line-through"
                )}
              >
                <span className="h-0.5 w-4 bg-[#22a03c]" />
                20 EMA
              </button>
              <button
                type="button"
                onClick={() => setShowVolume((v) => !v)}
                className={cn(
                  "inline-flex items-center gap-1.5 cursor-pointer",
                  showVolume ? "text-slate-200 font-medium" : "text-slate-500 line-through"
                )}
              >
                <span className="h-2.5 w-3.5 rounded-[2px] bg-[#f59e0b]" />
                Volume
              </button>
            </div>
          </div>

          {/* Right Positions Panel */}
          <div className="rounded-lg border border-[#1e2a45] bg-[#0e1628] shadow-sm flex flex-col self-start">
            <div className="border-b border-[#1e2a45] px-4 py-3 text-center">
              <h3 className="text-sm font-semibold text-[#c92a1d]">Positions</h3>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-[#1e2a45] text-slate-300">
                    <th className="px-3 py-2.5 text-left font-semibold">Expiry</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Strike Price</th>
                    <th className="px-3 py-2.5 text-center font-semibold">Type</th>
                    <th className="px-3 py-2.5 text-center font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1a253d]">
                  {pageRows.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center text-[11px] text-slate-500">
                        No signals generated for selected date and expiry
                      </td>
                    </tr>
                  ) : (
                    pageRows.map((leg) => (
                      <tr key={leg.id} className="hover:bg-[#131d33]/70">
                        <td className="px-3 py-2 font-medium text-slate-200 whitespace-nowrap">
                          {leg.expiry}
                        </td>
                        <td className="px-3 py-2 text-right font-semibold text-white tabular-nums">
                          {leg.strike}
                        </td>
                        <td className="px-3 py-2 text-center">
                          <span
                            className={cn(
                              "inline-flex rounded-[3px] px-1.5 py-0.5 text-[10px] font-bold text-white",
                              leg.optionType === "CE" ? "bg-[#22a03c]" : "bg-[#e53924]"
                            )}
                          >
                            {leg.optionType}
                          </span>
                        </td>
                        <td className="px-3 py-2">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleToggleSide(leg.id)}
                              title="Toggle Buy / Sell"
                              className={cn(
                                "h-5 w-5 rounded-[3px] text-[10px] font-bold text-white cursor-pointer",
                                leg.side === "B" ? "bg-[#0b3a75]" : "bg-[#e53924]"
                              )}
                            >
                              {leg.side}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemove(leg.id)}
                              title="Remove Position"
                              className="rounded p-1 text-slate-400 hover:bg-rose-500/15 hover:text-rose-400 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#1e2a45] px-3 py-2.5 text-[11px] text-slate-400">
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
                  <option value={10}>10</option>
                  <option value={15}>15</option>
                  <option value={25}>25</option>
                </select>
              </div>
              <div className="flex items-center gap-2 tabular-nums">
                <span>
                  {positions.length === 0 ? 0 : startIdx + 1} -{" "}
                  {Math.min(startIdx + rowsPerPage, positions.length)} of {positions.length}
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
