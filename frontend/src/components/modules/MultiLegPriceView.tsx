"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  createChart,
  ColorType,
  CrosshairMode,
  LineStyle,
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
  Minus,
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
import { calcEMA, calcRSI, calcVWAP, type OHLCVBar } from "@/lib/indicators";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { OptionStrikeAnalysisResponse } from "@/components/modules/OptionsOIAnalysisView";
import type { TrendingOIResponse } from "@/types/market";
import { getDefaultMarketMode, getDefaultTradingDate } from "@/lib/marketMode";

interface MultiLeg {
  id: string;
  symbol: string;
  expiry: string;
  strike: number;
  optionType: "CE" | "PE";
  side: "B" | "S";
  lots: number;
  entryPrice: number;
}

const SYMBOLS = ["BANKNIFTY", "NIFTY", "FINNIFTY"];
const LOT_SIZES: Record<string, number> = {
  BANKNIFTY: 30,
  NIFTY: 75,
  FINNIFTY: 65,
};
const INTERVALS = [
  { label: "1 min", value: "1m" },
  { label: "3 min", value: "3m" },
  { label: "5 min", value: "5m" },
  { label: "15 min", value: "15m" },
  { label: "30 min", value: "30m" },
];

export function MultiLegPriceView() {
  const { setMeta, refreshTick } = useMarket();
  const { theme } = useTheme();
  const mainChartRef = useRef<HTMLDivElement | null>(null);
  const rsiChartRef = useRef<HTMLDivElement | null>(null);
  const mainApiRef = useRef<IChartApi | null>(null);
  const nextLegIdRef = useRef(1);

  const [mode, setMode] = useState<"live" | "historical">(getDefaultMarketMode);
  const [symbol, setSymbol] = useState("BANKNIFTY");
  const [selectedDate, setSelectedDate] = useState(getDefaultTradingDate);
  const [interval, setInterval] = useState("5m");
  const [multiplyByLot, setMultiplyByLot] = useState(false);

  const [availableExpiries, setAvailableExpiries] = useState<string[]>([]);
  const [availableStrikes, setAvailableStrikes] = useState<number[]>([]);
  const [selectedExpiry, setSelectedExpiry] = useState("");
  const [selectedStrike, setSelectedStrike] = useState("");
  const [selectedType, setSelectedType] = useState<"CE" | "PE">("CE");
  const [selectedSide, setSelectedSide] = useState<"B" | "S">("B");
  const [lotsInput, setLotsInput] = useState(1);

  const [positions, setPositions] = useState<MultiLeg[]>([]);
  const [seededForSymbol, setSeededForSymbol] = useState("");
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(15);

  const [chartType, setChartType] = useState<"candles" | "line">("candles");
  const [showSpot, setShowSpot] = useState(true);
  const [showPriceLine, setShowPriceLine] = useState(false);
  const [showVWAP, setShowVWAP] = useState(true);
  const [showEMA, setShowEMA] = useState(true);
  const [showVolume, setShowVolume] = useState(true);
  const [showRSI, setShowRSI] = useState(true);
  const [crosshairOn, setCrosshairOn] = useState(true);

  const [spotPrice, setSpotPrice] = useState(0);
  const [spotChange, setSpotChange] = useState(0);
  const [exchangeTime, setExchangeTime] = useState("");
  const [legDataMap, setLegDataMap] = useState<Record<string, OptionStrikeAnalysisResponse>>({});
  const [trendingSpots, setTrendingSpots] = useState<number[]>([]);
  const [manualTick, setManualTick] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const lotSize = LOT_SIZES[symbol] ?? 30;
  const multiplier = multiplyByLot ? lotSize : 1;

  // Fetch initial strike metadata + trending spot series and auto-seed a default Bull Call Spread
  useEffect(() => {
    let active = true;
    const qs = buildQuery({
      symbol,
      mode,
      date: mode === "historical" ? selectedDate : undefined,
      interval,
    });
    Promise.all([
      apiFetch<OptionStrikeAnalysisResponse>(`/options-strike-analysis${qs}`),
      apiFetch<TrendingOIResponse>(`/trending-oi${buildQuery({ symbol, interval })}`),
    ])
      .then(([res, trend]) => {
        if (!active) return;
        setError(null);
        setMeta(res.meta);
        setAvailableExpiries(res.available_expiries);
        setAvailableStrikes(res.available_strikes);
        setSpotPrice(res.spot_price);
        setSpotChange(Number(((res.spot_price * 0.0018)).toFixed(2)));
        setExchangeTime(res.meta.market_session.exchange_time);
        setTrendingSpots(trend.series.map((p) => p.spot_price));
        setSelectedExpiry((prev) =>
          res.available_expiries.includes(prev) ? prev : res.available_expiries[0] ?? ""
        );
        setSelectedStrike((prev) =>
          res.available_strikes.includes(Number(prev)) ? prev : String(res.strike_price)
        );

        if (seededForSymbol !== symbol) {
          const strikes = res.available_strikes;
          const atmIdx = Math.max(0, strikes.indexOf(res.strike_price));
          const atm = strikes[atmIdx] ?? res.strike_price;
          const otm = strikes[Math.min(strikes.length - 1, atmIdx + 2)] ?? atm;
          const lastBar = res.chart_series[res.chart_series.length - 1];
          const atmEntry = lastBar?.call_ltp ?? 250;
          const otmEntry = Number((atmEntry * 0.62).toFixed(2));
          setPositions([
            {
              id: `${symbol}-${res.expiry}-${atm}-CE-B-seed1`,
              symbol,
              expiry: res.expiry,
              strike: atm,
              optionType: "CE",
              side: "B",
              lots: 1,
              entryPrice: atmEntry,
            },
            {
              id: `${symbol}-${res.expiry}-${otm}-CE-S-seed2`,
              symbol,
              expiry: res.expiry,
              strike: otm,
              optionType: "CE",
              side: "S",
              lots: 1,
              entryPrice: otmEntry,
            },
          ]);
          setSeededForSymbol(symbol);
          setPage(1);
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load multi-leg data.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [symbol, mode, selectedDate, interval, refreshTick, manualTick, seededForSymbol, setMeta]);

  // Fetch OHLCV series for each leg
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
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to fetch leg series.");
      });
    return () => {
      active = false;
    };
  }, [positions, mode, selectedDate, interval, refreshTick, manualTick]);

  // Combined OHLCV + Spot curve
  const combined = useMemo(() => {
    const loaded = positions
      .map((leg) => ({ leg, res: legDataMap[leg.id] }))
      .filter((item): item is { leg: MultiLeg; res: OptionStrikeAnalysisResponse } =>
        Boolean(item.res && item.res.chart_series.length > 0)
      );
    if (loaded.length === 0) return { bars: [] as OHLCVBar[], spots: [] as number[] };

    const baseLen = Math.min(...loaded.map((l) => l.res.chart_series.length));
    const bars: OHLCVBar[] = [];
    const spots: number[] = [];

    for (let i = 0; i < baseLen; i++) {
      let open = 0;
      let close = 0;
      let high = 0;
      let low = 0;
      let volume = 0;
      const t = loaded[0].res.chart_series[i].unix_time;

      loaded.forEach(({ leg, res }) => {
        const row = res.chart_series[i];
        const sign = leg.side === "B" ? 1 : -1;
        const weight = leg.lots * multiplier;
        const o = (leg.optionType === "CE" ? row.call_open : row.put_open) * weight;
        const h = (leg.optionType === "CE" ? row.call_high : row.put_high) * weight;
        const l = (leg.optionType === "CE" ? row.call_low : row.put_low) * weight;
        const c = (leg.optionType === "CE" ? row.call_ltp : row.put_ltp) * weight;
        const v = (leg.optionType === "CE" ? row.call_vol : row.put_vol) * leg.lots;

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

      if (trendingSpots.length > 0) {
        const mappedIdx = Math.min(
          trendingSpots.length - 1,
          Math.floor((i / Math.max(1, baseLen - 1)) * (trendingSpots.length - 1))
        );
        spots.push(trendingSpots[mappedIdx]);
      } else {
        spots.push(spotPrice);
      }
    }

    return { bars, spots };
  }, [positions, legDataMap, multiplier, trendingSpots, spotPrice]);

  const vwapData = useMemo(() => calcVWAP(combined.bars), [combined.bars]);
  const emaData = useMemo(
    () => calcEMA(combined.bars.map((b) => ({ time: b.time, value: b.close })), 20),
    [combined.bars]
  );
  const rsiData = useMemo(() => calcRSI(combined.bars, 14), [combined.bars]);

  // Render main chart + synchronized RSI(14) sub-chart
  useEffect(() => {
    if (!mainChartRef.current || combined.bars.length === 0) return;
    const isLight = theme === "light";

    const mainChart = createChart(mainChartRef.current, {
      width: mainChartRef.current.clientWidth || 820,
      height: showRSI ? 360 : 460,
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
      leftPriceScale: {
        visible: showSpot,
        borderColor: isLight ? "#cbd5e1" : "#1e2a45",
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
    mainApiRef.current = mainChart;

    if (chartType === "candles") {
      const candles = mainChart.addCandlestickSeries({
        upColor: "#22a03c",
        downColor: "#e53924",
        borderUpColor: "#22a03c",
        borderDownColor: "#e53924",
        wickUpColor: "#22a03c",
        wickDownColor: "#e53924",
      });
      candles.setData(
        combined.bars.map((b) => ({
          time: b.time as Time,
          open: b.open,
          high: b.high,
          low: b.low,
          close: b.close,
        }))
      );
    } else {
      const line = mainChart.addLineSeries({
        color: "#3b82f6",
        lineWidth: 2,
        title: "Price",
      });
      line.setData(combined.bars.map((b) => ({ time: b.time as Time, value: b.close })));
    }

    if (showPriceLine) {
      const pl = mainChart.addLineSeries({
        color: "#60a5fa",
        lineWidth: 1,
        priceLineVisible: false,
        title: "Price Line",
      });
      pl.setData(combined.bars.map((b) => ({ time: b.time as Time, value: b.close })));
    }

    if (showVWAP) {
      const vwap = mainChart.addLineSeries({
        color: "#e53924",
        lineWidth: 2,
        priceLineVisible: false,
        title: "VWAP",
      });
      vwap.setData(vwapData.map((p) => ({ time: p.time as Time, value: p.value })));
    }

    if (showEMA) {
      const ema = mainChart.addLineSeries({
        color: "#22a03c",
        lineWidth: 2,
        priceLineVisible: false,
        title: "20 EMA",
      });
      ema.setData(emaData.map((p) => ({ time: p.time as Time, value: p.value })));
    }

    if (showSpot && combined.spots.length === combined.bars.length) {
      const spotSeries = mainChart.addLineSeries({
        color: isLight ? "#64748b" : "#94a3b8",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        priceScaleId: "left",
        priceLineVisible: false,
        title: "Spot",
      });
      spotSeries.setData(
        combined.bars.map((b, i) => ({ time: b.time as Time, value: combined.spots[i] }))
      );
    }

    if (showVolume) {
      const vol = mainChart.addHistogramSeries({
        priceFormat: { type: "volume" },
        priceScaleId: "volume",
      });
      mainChart.priceScale("volume").applyOptions({
        scaleMargins: { top: 0.78, bottom: 0 },
      });
      vol.setData(
        combined.bars.map((b) => ({
          time: b.time as Time,
          value: b.volume,
          color: b.close >= b.open ? "rgba(245, 158, 11, 0.72)" : "rgba(245, 158, 11, 0.42)",
        }))
      );
    }

    let rsiChart: IChartApi | null = null;
    if (showRSI && rsiChartRef.current && rsiData.length > 0) {
      rsiChart = createChart(rsiChartRef.current, {
        width: rsiChartRef.current.clientWidth || 820,
        height: 115,
        layout: {
          background: { type: ColorType.Solid, color: isLight ? "#ffffff" : "#0b1222" },
          textColor: isLight ? "#475569" : "#8b9bb8",
          fontSize: 10,
          attributionLogo: false,
        },
        grid: {
          vertLines: { visible: false },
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
          scaleMargins: { top: 0.1, bottom: 0.1 },
        },
        timeScale: {
          borderColor: isLight ? "#cbd5e1" : "#1e2a45",
          timeVisible: true,
          secondsVisible: false,
          tickMarkFormatter: (time: Time, tickMarkType: TickMarkType) =>
            formatChartTickMark(time, tickMarkType, false),
        },
      });
      const rsiLine = rsiChart.addLineSeries({
        color: "#0ea5e9",
        lineWidth: 2,
        priceLineVisible: false,
        title: "RSI(14)",
        autoscaleInfoProvider: () => ({
          priceRange: { minValue: 0, maxValue: 100 },
        }),
      });
      rsiLine.setData(rsiData.map((p) => ({ time: p.time as Time, value: p.value })));
      rsiLine.createPriceLine({ price: 70, color: "#ef4444", lineWidth: 1, lineStyle: LineStyle.Dotted, axisLabelVisible: true, title: "" });
      rsiLine.createPriceLine({ price: 30, color: "#22c55e", lineWidth: 1, lineStyle: LineStyle.Dotted, axisLabelVisible: true, title: "" });

      mainChart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
        if (range && rsiChart) rsiChart.timeScale().setVisibleLogicalRange(range);
      });
      rsiChart.timeScale().fitContent();
    }

    mainChart.timeScale().fitContent();
    const onResize = () => {
      if (mainChartRef.current) {
        mainChart.applyOptions({ width: mainChartRef.current.clientWidth });
      }
      if (rsiChart && rsiChartRef.current) {
        rsiChart.applyOptions({ width: rsiChartRef.current.clientWidth });
      }
    };
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      mainApiRef.current = null;
      mainChart.remove();
      rsiChart?.remove();
    };
  }, [
    combined,
    vwapData,
    emaData,
    rsiData,
    chartType,
    showSpot,
    showPriceLine,
    showVWAP,
    showEMA,
    showVolume,
    showRSI,
    crosshairOn,
    theme,
  ]);

  const handleAdd = () => {
    if (!selectedExpiry || !selectedStrike) return;
    const strikeNum = Number(selectedStrike);
    const id = `${symbol}-${selectedExpiry}-${strikeNum}-${selectedType}-${selectedSide}-${nextLegIdRef.current++}`;
    const existingRes = Object.values(legDataMap)[0];
    const lastBar = existingRes?.chart_series[existingRes.chart_series.length - 1];
    const entry = lastBar
      ? selectedType === "CE"
        ? lastBar.call_ltp
        : lastBar.put_ltp
      : 185;
    setPositions((prev) => [
      ...prev,
      {
        id,
        symbol,
        expiry: selectedExpiry,
        strike: strikeNum,
        optionType: selectedType,
        side: selectedSide,
        lots: lotsInput,
        entryPrice: entry,
      },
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

  const handleRefresh = () => setManualTick((n) => n + 1);

  const handleDownload = () => {
    const canvas = mainChartRef.current?.querySelector("canvas");
    if (!canvas) return;
    const link = document.createElement("a");
    link.download = `smart-profit-multi-leg-${symbol}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  };

  const enrichedPositions = useMemo(() => {
    return positions.map((leg) => {
      const res = legDataMap[leg.id];
      const last = res?.chart_series[res.chart_series.length - 1];
      const ltp = last ? (leg.optionType === "CE" ? last.call_ltp : last.put_ltp) : leg.entryPrice;
      const sign = leg.side === "B" ? 1 : -1;
      const pnl = Number(((ltp - leg.entryPrice) * sign * leg.lots * multiplier).toFixed(2));
      return { ...leg, ltp, pnl };
    });
  }, [positions, legDataMap, multiplier]);

  const netPnl = enrichedPositions.reduce((acc, p) => acc + p.pnl, 0);
  const totalPages = Math.max(1, Math.ceil(enrichedPositions.length / rowsPerPage));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * rowsPerPage;
  const pageRows = enrichedPositions.slice(startIdx, startIdx + rowsPerPage);

  return (
    <div className="space-y-2">
      {/* Page Header */}
      <div className="flex items-center gap-2 text-sm">
        <h1 className="font-semibold text-white">Multi Leg Price</h1>
        <span className="text-slate-600">|</span>
        <span className="text-xs text-slate-400">Strategies</span>
      </div>

      {/* Filter Bar */}
      <div className="rounded-lg border border-[#1e2a45] bg-[#0e1628] px-3 py-2 shadow-sm space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-2">
            <div className="mb-1.5 text-[11px] font-medium text-slate-400">Mode</div>
            <div className="flex h-8 flex-wrap items-center gap-3 text-xs">
              <label className="inline-flex items-center gap-1 cursor-pointer text-slate-200">
                <input
                  type="radio"
                  checked={mode === "live"}
                  onChange={() => setMode("live")}
                  className="accent-[#c92a1d]"
                />
                Live data
              </label>
              <label className="inline-flex items-center gap-1 cursor-pointer text-slate-200">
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

          <div className="lg:col-span-2">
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

          <div className="lg:col-span-2">
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Date</label>
            <Input
              type="date"
              value={selectedDate}
              disabled={mode === "live"}
              onChange={(e) => setSelectedDate(e.target.value)}
            />
          </div>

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

          <div className="lg:col-span-1">
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Strike</label>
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

          <div className="lg:col-span-1">
            <div className="mb-1.5 text-[11px] font-medium text-slate-400">Type</div>
            <div className="flex flex-col gap-0.5 text-[11px] text-slate-200">
              <label className="inline-flex items-center gap-1 cursor-pointer">
                <input
                  type="radio"
                  checked={selectedType === "CE"}
                  onChange={() => setSelectedType("CE")}
                  className="accent-[#c92a1d]"
                />
                Call
              </label>
              <label className="inline-flex items-center gap-1 cursor-pointer">
                <input
                  type="radio"
                  checked={selectedType === "PE"}
                  onChange={() => setSelectedType("PE")}
                  className="accent-[#c92a1d]"
                />
                Put
              </label>
            </div>
          </div>

          <div className="lg:col-span-1">
            <div className="mb-1.5 text-[11px] font-medium text-slate-400">Side</div>
            <div className="flex flex-col gap-0.5 text-[11px] text-slate-200">
              <label className="inline-flex items-center gap-1 cursor-pointer">
                <input
                  type="radio"
                  checked={selectedSide === "B"}
                  onChange={() => setSelectedSide("B")}
                  className="accent-[#c92a1d]"
                />
                Buy
              </label>
              <label className="inline-flex items-center gap-1 cursor-pointer">
                <input
                  type="radio"
                  checked={selectedSide === "S"}
                  onChange={() => setSelectedSide("S")}
                  className="accent-[#c92a1d]"
                />
                Sell
              </label>
            </div>
          </div>

          <div className="lg:col-span-1">
            <div className="mb-1.5 text-[11px] font-medium text-slate-400">Lots</div>
            <div className="flex h-8 items-center justify-between rounded border border-[#243456] bg-[#0a1222]">
              <button
                type="button"
                onClick={() => setLotsInput((v) => Math.max(1, v - 1))}
                className="px-1.5 text-slate-400 hover:text-white cursor-pointer"
                aria-label="Decrease lots"
              >
                <Minus className="h-3 w-3" />
              </button>
              <span className="text-xs font-semibold text-white tabular-nums">{lotsInput}</span>
              <button
                type="button"
                onClick={() => setLotsInput((v) => Math.min(50, v + 1))}
                className="px-1.5 text-slate-400 hover:text-white cursor-pointer"
                aria-label="Increase lots"
              >
                <Plus className="h-3 w-3" />
              </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-2">
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Interval</label>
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

          <div className="lg:col-span-3">
            <div className="mb-1.5 text-[11px] font-medium text-slate-400">Actions</div>
            <label className="flex h-8 items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={multiplyByLot}
                onChange={(e) => setMultiplyByLot(e.target.checked)}
                className="accent-[#c92a1d]"
              />
              multiply by lot size: {lotSize}
            </label>
          </div>

          <div className="lg:col-span-7 flex flex-wrap items-end justify-between gap-2">
            <div>
              <div className="mb-1.5 text-[11px] font-medium text-slate-400">Actions</div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleAdd}
                  className="inline-flex h-8 items-center rounded-[4px] bg-[#c92a1d] px-4 text-xs font-semibold text-white hover:bg-[#b02216] cursor-pointer"
                >
                  Add
                </button>
                <button
                  type="button"
                  onClick={handleRefresh}
                  className="inline-flex h-8 items-center rounded-[4px] bg-[#c92a1d] px-4 text-xs font-semibold text-white hover:bg-[#b02216] cursor-pointer"
                >
                  Refresh
                </button>
              </div>
            </div>
            {spotPrice > 0 && (
              <div className="text-right text-[11px] text-slate-400 tabular-nums">
                Underlying: <strong className="text-white">{symbol}</strong> at{" "}
                <strong className="text-white">{formatNumber(spotPrice)}</strong>, Chg:{" "}
                <span className="font-semibold text-[#22a03c]">
                  {spotChange.toFixed(2)} ( 0.18% )
                </span>{" "}
                as on {exchangeTime}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Main Content */}
      {loading ? (
        <LoadingSkeleton rows={10} />
      ) : error ? (
        <ErrorState message={error} onRetry={handleRefresh} />
      ) : (
        <div className="grid grid-cols-1 gap-3 xl:grid-cols-[1fr_420px]">
          {/* Left Chart Card */}
          <div className="rounded-lg border border-[#1e2a45] bg-[#0e1628] p-4 shadow-sm space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="w-24 hidden sm:block" />
              <h2 className="text-sm font-semibold text-[#c92a1d]">Multi Leg Chart</h2>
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
                  onClick={() => mainApiRef.current?.timeScale().fitContent()}
                  title="Reset Zoom"
                  className="rounded border border-[#243456] bg-[#0a1222] p-1.5 text-slate-300 hover:text-white cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setChartType((t) => (t === "candles" ? "line" : "candles"))}
                  title="Toggle Candles / Line"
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

            <div className="flex items-center justify-between text-[10px] font-medium text-slate-500 px-1">
              <span>{showSpot ? "Spot" : ""}</span>
              <span>{multiplyByLot ? `Price (x${lotSize})` : "Price"}</span>
            </div>

            <div className="relative rounded border border-[#1e2a45] overflow-hidden">
              <div className="pointer-events-none absolute inset-x-0 top-1/3 z-10 flex flex-col items-center justify-center opacity-20 select-none">
                <div className="text-2xl font-extrabold text-slate-400">Smart Profit</div>
                {positions.length === 0 && (
                  <div className="mt-1 text-sm font-medium text-slate-400">No data available</div>
                )}
              </div>
              {positions.length === 0 ? (
                <div className="flex h-[460px] items-center justify-center text-xs text-slate-500">
                  Add legs above to display the Multi Leg Price chart.
                </div>
              ) : (
                <div>
                  <div ref={mainChartRef} className="w-full" />
                  {showRSI && (
                    <div className="border-t border-[#1e2a45] pt-1">
                      <div className="px-2 text-[10px] font-medium text-slate-500">RSI(14)</div>
                      <div ref={rsiChartRef} className="w-full" />
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Legend */}
            <div className="flex flex-wrap items-center justify-center gap-4 text-[11px] pt-1">
              <button
                type="button"
                onClick={() => setChartType((t) => (t === "candles" ? "line" : "candles"))}
                className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer"
              >
                <span className="h-2.5 w-3.5 rounded-[2px] bg-[#22a03c]" />
                Candles
              </button>
              <button
                type="button"
                onClick={() => setShowSpot((v) => !v)}
                className={cn(
                  "inline-flex items-center gap-1.5 cursor-pointer",
                  showSpot ? "text-slate-200 font-medium" : "text-slate-500 line-through"
                )}
              >
                <span className="h-0.5 w-4 bg-slate-400" />
                Spot Price
              </button>
              <button
                type="button"
                onClick={() => setShowPriceLine((v) => !v)}
                className={cn(
                  "inline-flex items-center gap-1.5 cursor-pointer",
                  showPriceLine ? "text-slate-200 font-medium" : "text-slate-500 line-through"
                )}
              >
                <span className="h-0.5 w-4 bg-[#60a5fa]" />
                Price Line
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
              <button
                type="button"
                onClick={() => setShowRSI((v) => !v)}
                className={cn(
                  "inline-flex items-center gap-1.5 cursor-pointer",
                  showRSI ? "text-slate-200 font-medium" : "text-slate-500 line-through"
                )}
              >
                <span className="h-0.5 w-4 bg-[#0ea5e9]" />
                RSI(14)
              </button>
            </div>
          </div>

          {/* Right Positions Table */}
          <div className="rounded-lg border border-[#1e2a45] bg-[#0e1628] shadow-sm flex flex-col self-start">
            <div className="border-b border-[#1e2a45] px-4 py-3 text-center">
              <h3 className="text-sm font-semibold text-[#c92a1d]">Positions</h3>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-[11px]">
                <thead>
                  <tr className="border-b border-[#1e2a45] text-slate-300">
                    <th className="px-2 py-2.5 text-left font-semibold">Expiry</th>
                    <th className="px-2 py-2.5 text-right font-semibold">Strike</th>
                    <th className="px-2 py-2.5 text-center font-semibold">Type</th>
                    <th className="px-2 py-2.5 text-right font-semibold">Entry Price</th>
                    <th className="px-2 py-2.5 text-right font-semibold">LTP</th>
                    <th className="px-2 py-2.5 text-center font-semibold">Lots</th>
                    <th className="px-2 py-2.5 text-center font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1a253d]">
                  {pageRows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-[11px] text-slate-500">
                        No signals generated for selected date and expiry
                      </td>
                    </tr>
                  ) : (
                    pageRows.map((leg) => (
                      <tr key={leg.id} className="hover:bg-[#131d33]/70">
                        <td className="px-2 py-2 font-medium text-slate-200 whitespace-nowrap">
                          {leg.expiry}
                        </td>
                        <td className="px-2 py-2 text-right font-semibold text-white tabular-nums">
                          {leg.strike}
                        </td>
                        <td className="px-2 py-2 text-center">
                          <span
                            className={cn(
                              "inline-flex rounded-[3px] px-1.5 py-0.5 text-[10px] font-bold text-white",
                              leg.optionType === "CE" ? "bg-[#22a03c]" : "bg-[#e53924]"
                            )}
                          >
                            {leg.optionType}
                          </span>
                        </td>
                        <td className="px-2 py-2 text-right text-slate-300 tabular-nums">
                          {leg.entryPrice.toFixed(2)}
                        </td>
                        <td className="px-2 py-2 text-right font-semibold text-white tabular-nums">
                          {leg.ltp.toFixed(2)}
                        </td>
                        <td className="px-2 py-2 text-center text-slate-200 tabular-nums">
                          {leg.lots}
                        </td>
                        <td className="px-2 py-2">
                          <div className="flex items-center justify-center gap-1">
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
                              title="Remove Leg"
                              className="rounded p-0.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-400 cursor-pointer"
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

            {enrichedPositions.length > 0 && (
              <div className="flex items-center justify-between border-t border-[#1e2a45] bg-[#0a1222]/60 px-3 py-2 text-xs tabular-nums">
                <span className="text-slate-400">
                  Net MTM P&amp;L {multiplyByLot ? `(x${lotSize})` : "(1 qty)"}
                </span>
                <span
                  className={cn(
                    "font-bold",
                    netPnl >= 0 ? "text-[#22a03c]" : "text-[#e53924]"
                  )}
                >
                  {netPnl >= 0 ? "+" : ""}
                  {netPnl.toFixed(2)}
                </span>
              </div>
            )}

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
                  {enrichedPositions.length === 0 ? 0 : startIdx + 1} -{" "}
                  {Math.min(startIdx + rowsPerPage, enrichedPositions.length)} of{" "}
                  {enrichedPositions.length}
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
