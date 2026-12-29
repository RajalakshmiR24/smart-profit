"use client";

import React, { useEffect, useRef, useState } from "react";
import { createChart, ColorType, TickMarkType, type IChartApi, type SeriesMarker, type Time } from "lightweight-charts";
import { createIstChartLocalization, formatChartTickMark } from "@/lib/chartTime";
import { Download, RefreshCw } from "lucide-react";
import { apiFetch, buildQuery } from "@/lib/api";
import { useMarket } from "@/context/MarketContext";
import { useTheme } from "@/context/ThemeContext";
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";
import { ErrorState } from "@/components/common/ErrorState";
import { Select } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { FuturesNameSelect } from "@/components/market/FuturesNameSelect";
import type { FuturesAnalysisResponse } from "@/components/modules/FuturesOIAnalysisView";
import { getDefaultMarketMode, getDefaultTradingDate } from "@/lib/marketMode";

export function FuturesOIChartView() {
  const { setMeta, refreshTick } = useMarket();
  const { theme } = useTheme();
  const chartContainerRef = useRef<HTMLDivElement | null>(null);
  const volContainerRef = useRef<HTMLDivElement | null>(null);

  const [mode, setMode] = useState<"live" | "historical">(getDefaultMarketMode);
  const [symbol, setSymbol] = useState("BANKNIFTY");
  const [expiryType, setExpiryType] = useState<"current" | "next">("current");
  const [selectedDate, setSelectedDate] = useState(getDefaultTradingDate);
  const [interval, setInterval] = useState("5m");

  const [query, setQuery] = useState({
    mode: getDefaultMarketMode(),
    symbol: "BANKNIFTY",
    expiryType: "current" as "current" | "next",
    date: getDefaultTradingDate(),
    interval: "5m",
    nonce: 0,
  });

  const [data, setData] = useState<FuturesAnalysisResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const qs = buildQuery({
      symbol: query.symbol,
      mode: query.mode,
      expiry_type: query.expiryType,
      date: query.mode === "historical" ? query.date : undefined,
      interval: query.interval,
    });
    apiFetch<FuturesAnalysisResponse>(`/futures-analysis${qs}`)
      .then((res) => {
        if (!active) return;
        setError(null);
        setData(res);
        setMeta(res.meta);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load Futures SP Chart.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [query, refreshTick, setMeta]);

  useEffect(() => {
    if (!data || !chartContainerRef.current) return;
    const rows = data.chart_series;
    if (rows.length === 0) return;

    const isLight = theme === "light";
    const charts: IChartApi[] = [];
    const istLocalization = createIstChartLocalization(false);
    const istTickFormatter = (time: Time, tickMarkType: TickMarkType) =>
      formatChartTickMark(time, tickMarkType, false);
    const istCrosshair = {
      vertLine: { labelBackgroundColor: "#131722" },
      horzLine: { labelBackgroundColor: "#131722" },
    };
    const mainChart = createChart(chartContainerRef.current, {
      width: chartContainerRef.current.clientWidth || 900,
      height: 390,
      layout: {
        background: { type: ColorType.Solid, color: isLight ? "#ffffff" : "#0b1222" },
        textColor: isLight ? "#475569" : "#8b9bb8",
        fontSize: 11,
        attributionLogo: false,
      },
      grid: {
        vertLines: { visible: false },
        horzLines: { color: isLight ? "#eef2f6" : "#19243d" },
      },
      localization: istLocalization,
      crosshair: istCrosshair,
      leftPriceScale: {
        visible: true,
        borderColor: isLight ? "#e2e8f0" : "#1e2a45",
      },
      rightPriceScale: {
        visible: true,
        borderColor: isLight ? "#e2e8f0" : "#1e2a45",
      },
      timeScale: {
        borderColor: isLight ? "#e2e8f0" : "#1e2a45",
        timeVisible: true,
        secondsVisible: false,
        tickMarkFormatter: istTickFormatter,
      },
    });
    charts.push(mainChart);

    // Candlesticks on RIGHT axis
    const candles = mainChart.addCandlestickSeries({
      priceScaleId: "right",
      upColor: "#22a03c",
      downColor: "#e53924",
      borderUpColor: "#22a03c",
      borderDownColor: "#e53924",
      wickUpColor: "#22a03c",
      wickDownColor: "#e53924",
    });
    candles.setData(
      rows.map((r) => ({
        time: r.unix_time as Time,
        open: r.open,
        high: r.high,
        low: r.low,
        close: r.close,
      }))
    );

    // Mark Day High & Day Low pins matching the screenshot
    const highBar = rows.reduce((best, cur) => (cur.high > best.high ? cur : best), rows[0]);
    const lowBar = rows.reduce((best, cur) => (cur.low < best.low ? cur : best), rows[0]);
    const markers: SeriesMarker<Time>[] = [
      {
        time: highBar.unix_time as Time,
        position: "aboveBar",
        color: "#22a03c",
        shape: "circle",
        text: String(Math.round(highBar.high)),
      },
      {
        time: lowBar.unix_time as Time,
        position: "belowBar",
        color: "#e53924",
        shape: "circle",
        text: String(Math.round(lowBar.low)),
      },
    ];
    markers.sort((a, b) => Number(a.time) - Number(b.time));
    candles.setMarkers(markers);

    // Blue OI line on LEFT axis
    const oiLine = mainChart.addLineSeries({
      priceScaleId: "left",
      color: "#3b82f6",
      lineWidth: 2,
      priceLineVisible: false,
      title: "SP",
    });
    oiLine.setData(rows.map((r) => ({ time: r.unix_time as Time, value: r.total_oi })));

    // Lower Volume pane
    if (volContainerRef.current) {
      const volChart = createChart(volContainerRef.current, {
        width: volContainerRef.current.clientWidth || 900,
        height: 120,
        layout: {
          background: { type: ColorType.Solid, color: isLight ? "#ffffff" : "#0b1222" },
          textColor: isLight ? "#475569" : "#8b9bb8",
          fontSize: 10,
          attributionLogo: false,
        },
        grid: {
          vertLines: { visible: false },
          horzLines: { color: isLight ? "#eef2f6" : "#19243d" },
        },
        localization: istLocalization,
        crosshair: istCrosshair,
        leftPriceScale: { visible: true, borderColor: isLight ? "#e2e8f0" : "#1e2a45" },
        rightPriceScale: { visible: false },
        timeScale: { borderColor: isLight ? "#e2e8f0" : "#1e2a45", timeVisible: true, secondsVisible: false, tickMarkFormatter: istTickFormatter },
      });
      charts.push(volChart);

      const volHist = volChart.addHistogramSeries({
        priceScaleId: "left",
        priceFormat: { type: "volume" },
      });
      volHist.setData(
        rows.map((r) => ({
          time: r.unix_time as Time,
          value: r.volume,
          color: r.close >= r.open ? "#22a03c" : "#e53924",
        }))
      );
    }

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
      const w = chartContainerRef.current?.clientWidth;
      if (!w) return;
      charts.forEach((c) => c.applyOptions({ width: w }));
    };
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      charts.forEach((c) => c.remove());
    };
  }, [data, theme]);

  const handleGo = (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setQuery({ mode, symbol, expiryType, date: selectedDate, interval, nonce: Date.now() });
  };

  const handleDownload = () => {
    const canvas = chartContainerRef.current?.querySelector("canvas");
    if (!canvas) return;
    const link = document.createElement("a");
    link.download = `smart-profit-futures-oi-${symbol}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 text-sm">
        <h1 className="font-semibold text-white">Sp Chart</h1>
        <span className="text-slate-600">|</span>
        <span className="text-xs text-slate-400">Futures Analysis</span>
      </div>

      {/* Matching Filter Bar */}
      <form onSubmit={handleGo} className="rounded-lg border border-[#1e2a45] bg-[#0e1628] px-3 py-2 shadow-sm">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-2">
            <div className="mb-1.5 text-[11px] font-medium text-slate-400">Mode</div>
            <div className="flex h-8 items-center gap-3 text-xs">
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-200 whitespace-nowrap">
                <input type="radio" name="fc-mode" checked={mode === "live"} onChange={() => setMode("live")} className="accent-[#e53924]" />
                <span>Live data</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-200 whitespace-nowrap">
                <input type="radio" name="fc-mode" checked={mode === "historical"} onChange={() => setMode("historical")} className="accent-[#e53924]" />
                <span>Historical</span>
              </label>
            </div>
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="fc-symbol" className="mb-1.5 block text-[11px] font-medium text-slate-400">Name</label>
            <FuturesNameSelect id="fc-symbol" value={symbol} onChange={setSymbol} />
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="fc-expiry" className="mb-1.5 block text-[11px] font-medium text-slate-400">Expiry</label>
            <Select id="fc-expiry" className="w-full" value={expiryType} onChange={(e) => setExpiryType(e.target.value as "current" | "next")}>
              <option value="current" className="bg-[#0e1628]">Current Month</option>
              <option value="next" className="bg-[#0e1628]">Next Month</option>
            </Select>
          </div>

          <div className="lg:col-span-3">
            <label htmlFor="fc-date" className="mb-1.5 block text-[11px] font-medium text-slate-400">Date</label>
            <Input id="fc-date" type="date" value={selectedDate} disabled={mode === "live"} onChange={(e) => setSelectedDate(e.target.value)} />
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="fc-interval" className="mb-1.5 block text-[11px] font-medium text-slate-400">Time Interval</label>
            <Select id="fc-interval" className="w-full" value={interval} onChange={(e) => setInterval(e.target.value)}>
              <option value="1m" className="bg-[#0e1628]">1 min</option>
              <option value="3m" className="bg-[#0e1628]">3 min</option>
              <option value="5m" className="bg-[#0e1628]">5 min</option>
              <option value="15m" className="bg-[#0e1628]">15 min</option>
              <option value="30m" className="bg-[#0e1628]">30 min</option>
            </Select>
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
        <ErrorState message={error || "No futures SP chart data."} onRetry={() => setQuery((q) => ({ ...q, nonce: Date.now() }))} />
      ) : (
        <div className="rounded-lg border border-[#1e2a45] bg-[#0e1628] p-4 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <div className="w-16" />
            <h2 className="text-sm font-semibold text-rose-300">Futures Sp Vs. Price Analysis</h2>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setQuery((q) => ({ ...q, nonce: Date.now() }))}
                title="Refresh chart"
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

          <div className="relative rounded border border-[#1e2a45] overflow-hidden">
            {/* Subtle Smart Profit Watermark */}
            <div className="pointer-events-none absolute inset-x-0 bottom-12 z-10 flex flex-col items-center justify-center opacity-20 select-none">
              <div className="text-2xl font-extrabold tracking-tight text-slate-300">Smart Profit</div>
              <div className="text-xs font-semibold text-slate-400">{data.symbol}-I</div>
            </div>
            <div ref={chartContainerRef} className="w-full" />
          </div>

          <div className="rounded border border-[#1e2a45] overflow-hidden">
            <div ref={volContainerRef} className="w-full" />
          </div>

          <div className="flex items-center justify-center gap-6 pt-1 text-xs text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-3.5 rounded-[2px] bg-[#22a03c]" />
              Candles
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-4 bg-[#3b82f6]" />
              SP
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

