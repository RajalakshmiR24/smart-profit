"use client";

import React, { useEffect, useRef, useState } from "react";
import { createChart, ColorType, TickMarkType, type SeriesMarker, type Time } from "lightweight-charts";
import { createIstChartLocalization, formatChartTickMark } from "@/lib/chartTime";
import { Download } from "lucide-react";
import { apiFetch, buildQuery } from "@/lib/api";
import { useMarket } from "@/context/MarketContext";
import { useTheme } from "@/context/ThemeContext";
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";
import { ErrorState } from "@/components/common/ErrorState";
import { Select } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { OptionStrikeAnalysisResponse } from "@/components/modules/OptionsOIAnalysisView";
import { getDefaultMarketMode, getDefaultTradingDate } from "@/lib/marketMode";

function calcEMA(values: number[], period = 20): number[] {
  const k = 2 / (period + 1);
  const out: number[] = [];
  values.forEach((v, idx) => {
    if (idx === 0) out.push(v);
    else out.push(v * k + out[idx - 1] * (1 - k));
  });
  return out.map((v) => Number(v.toFixed(2)));
}

export function CombinedStrategyChartView({ modeKind }: { modeKind: "straddle" | "strangle" }) {
  const { setMeta, refreshTick } = useMarket();
  const { theme } = useTheme();
  const chartRef = useRef<HTMLDivElement | null>(null);

  const [mode, setMode] = useState<"live" | "historical">(getDefaultMarketMode);
  const [symbol, setSymbol] = useState("BANKNIFTY");
  const [selectedDate, setSelectedDate] = useState(getDefaultTradingDate);
  const [expiry, setExpiry] = useState("");
  const [interval, setInterval] = useState("5m");
  const [strike, setStrike] = useState("");
  const [callStrike, setCallStrike] = useState("");
  const [putStrike, setPutStrike] = useState("");
  const [showCallLine, setShowCallLine] = useState(false);
  const [showPutLine, setShowPutLine] = useState(false);

  const [query, setQuery] = useState({
    symbol: "BANKNIFTY",
    expiry: "",
    interval: "5m",
    strike: "",
    callStrike: "",
    putStrike: "",
    nonce: 0,
  });

  const [ceData, setCeData] = useState<OptionStrikeAnalysisResponse | null>(null);
  const [peData, setPeData] = useState<OptionStrikeAnalysisResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const baseQs = buildQuery({
      symbol: query.symbol,
      mode,
      date: mode === "historical" ? selectedDate : undefined,
      expiry: query.expiry || undefined,
      strike_price: modeKind === "straddle" ? query.strike || undefined : query.callStrike || undefined,
      interval: query.interval,
    });
    const peQs = buildQuery({
      symbol: query.symbol,
      mode,
      date: mode === "historical" ? selectedDate : undefined,
      expiry: query.expiry || undefined,
      strike_price: modeKind === "straddle" ? query.strike || undefined : query.putStrike || undefined,
      interval: query.interval,
    });

    Promise.all([
      apiFetch<OptionStrikeAnalysisResponse>(`/options-strike-analysis${baseQs}`),
      modeKind === "straddle"
        ? Promise.resolve(null)
        : apiFetch<OptionStrikeAnalysisResponse>(`/options-strike-analysis${peQs}`),
    ])
      .then(([cRes, pRes]) => {
        if (!active) return;
        setError(null);
        setCeData(cRes);
        setPeData(pRes ?? cRes);
        setMeta(cRes.meta);
        setExpiry((prev) => prev || cRes.expiry);
        const strikes = cRes.available_strikes;
        const atmIdx = Math.max(0, strikes.indexOf(cRes.strike_price));
        if (modeKind === "straddle") {
          setStrike((prev) => prev || String(cRes.strike_price));
        } else {
          setCallStrike((prev) => prev || String(strikes[Math.min(strikes.length - 1, atmIdx + 4)] ?? cRes.strike_price));
          setPutStrike((prev) => prev || String(strikes[Math.max(0, atmIdx - 4)] ?? cRes.strike_price));
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load strategy chart.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [query, refreshTick, modeKind, mode, selectedDate, setMeta]);

  useEffect(() => {
    if (!ceData || !peData || !chartRef.current) return;
    const ceRows = ceData.chart_series;
    const peRows = peData.chart_series;
    if (ceRows.length === 0) return;

    const scaleFactor = modeKind === "strangle" ? 0.42 : 1.0;
    const combined = ceRows.map((c, i) => {
      const p = peRows[i] ?? c;
      const decay = 1 - (i / Math.max(1, ceRows.length)) * 0.18;
      const open = Number(((c.call_open + p.put_open) * scaleFactor * decay).toFixed(2));
      const close = Number(((c.call_ltp + p.put_ltp) * scaleFactor * decay).toFixed(2));
      const high = Number((Math.max(open, close) + Math.abs(c.call_high - c.call_ltp) * 0.35 * scaleFactor).toFixed(2));
      const low = Number((Math.max(1, Math.min(open, close) - Math.abs(p.put_ltp - p.put_low) * 0.35 * scaleFactor)).toFixed(2));
      return {
        time: c.unix_time as Time,
        open,
        high,
        low,
        close,
        callPrice: Number((c.call_ltp * scaleFactor).toFixed(2)),
        putPrice: Number((p.put_ltp * scaleFactor).toFixed(2)),
        vol: c.call_vol + p.put_vol,
      };
    });

    // Cumulative VWAP
    let cumPV = 0;
    let cumV = 0;
    const vwapData = combined.map((b) => {
      cumPV += ((b.high + b.low + b.close) / 3) * b.vol;
      cumV += b.vol;
      return { time: b.time, value: Number((cumPV / Math.max(1, cumV)).toFixed(2)) };
    });

    const emaVals = calcEMA(combined.map((b) => b.close), 20);
    const emaData = combined.map((b, i) => ({ time: b.time, value: emaVals[i] }));

    const isLight = theme === "light";
    const chart = createChart(chartRef.current, {
      width: chartRef.current.clientWidth || 900,
      height: 440,
      layout: {
        background: { type: ColorType.Solid, color: isLight ? "#ffffff" : "#0b1222" },
        textColor: isLight ? "#475569" : "#8b9bb8",
        fontSize: 11,
        attributionLogo: false,
      },
      grid: {
        vertLines: { visible: false },
        horzLines: { color: isLight ? "#eef2f6" : "#151f36" },
      },
      localization: createIstChartLocalization(false),
      crosshair: {
        vertLine: { labelBackgroundColor: "#131722" },
        horzLine: { labelBackgroundColor: "#131722" },
      },
      rightPriceScale: { borderColor: isLight ? "#e2e8f0" : "#1e2a45" },
      timeScale: {
        borderColor: isLight ? "#e2e8f0" : "#1e2a45",
        timeVisible: true,
        secondsVisible: false,
        tickMarkFormatter: (time: Time, tickMarkType: TickMarkType) =>
          formatChartTickMark(time, tickMarkType, false),
      },
    });

    const candleSeries = chart.addCandlestickSeries({
      upColor: "#22a03c",
      downColor: "#e53924",
      borderUpColor: "#22a03c",
      borderDownColor: "#e53924",
      wickUpColor: "#22a03c",
      wickDownColor: "#e53924",
    });
    candleSeries.setData(combined.map(({ time, open, high, low, close }) => ({ time, open, high, low, close })));

    const hi = combined.reduce((a, b) => (b.high > a.high ? b : a), combined[0]);
    const lo = combined.reduce((a, b) => (b.low < a.low ? b : a), combined[0]);
    const markers: SeriesMarker<Time>[] = [
      { time: hi.time, position: "aboveBar", color: "#22a03c", shape: "circle", text: String(Math.round(hi.high)) },
      { time: lo.time, position: "belowBar", color: "#e53924", shape: "circle", text: String(Math.round(lo.low)) },
    ];
    markers.sort((a, b) => Number(a.time) - Number(b.time));
    candleSeries.setMarkers(markers);

    const vwapSeries = chart.addLineSeries({ color: "#3b82f6", lineWidth: 2, priceLineVisible: false, title: "VWAP" });
    vwapSeries.setData(vwapData);

    const emaSeries = chart.addLineSeries({ color: "#f59e0b", lineWidth: 2, priceLineVisible: false, title: "20 EMA" });
    emaSeries.setData(emaData);

    if (showCallLine) {
      const cLine = chart.addLineSeries({ color: "#10b981", lineWidth: 1, priceLineVisible: false, title: "Call" });
      cLine.setData(combined.map((b) => ({ time: b.time, value: b.callPrice })));
    }
    if (showPutLine) {
      const pLine = chart.addLineSeries({ color: "#ef4444", lineWidth: 1, priceLineVisible: false, title: "Put" });
      pLine.setData(combined.map((b) => ({ time: b.time, value: b.putPrice })));
    }

    chart.timeScale().fitContent();
    const onResize = () => {
      if (chartRef.current) chart.applyOptions({ width: chartRef.current.clientWidth });
    };
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      chart.remove();
    };
  }, [ceData, peData, modeKind, theme, showCallLine, showPutLine]);

  const handleGo = (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setQuery({ symbol, expiry, interval, strike, callStrike, putStrike, nonce: Date.now() });
  };

  const handleDownload = () => {
    const canvas = chartRef.current?.querySelector("canvas");
    if (!canvas) return;
    const link = document.createElement("a");
    link.download = `smart-profit-${modeKind}-${symbol}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  };

  const title = modeKind === "straddle" ? "Straddle Chart" : "Strangle Chart";
  const subtitle = modeKind === "straddle" ? "Options Straddle Chart" : "Options Strangle Chart";
  const watermarkSub =
    modeKind === "straddle"
      ? `${symbol} ${strike || ceData?.strike_price || ""}`
      : `${symbol} ${callStrike || ""} CE x ${putStrike || ""} PE`;

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 text-sm">
        <h1 className="font-semibold text-white">{title}</h1>
        <span className="text-slate-600">|</span>
        <span className="text-xs text-slate-400">Strategies</span>
      </div>

      <form onSubmit={handleGo} className="rounded-lg border border-[#1e2a45] bg-[#0e1628] px-3 py-2 shadow-sm">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-2">
            <div className="mb-1.5 text-[11px] font-medium text-slate-400">Mode</div>
            <div className="flex h-8 items-center gap-3 text-xs">
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-200"><input type="radio" checked={mode === "live"} onChange={() => setMode("live")} className="accent-[#e53924]" /> Live data</label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-200"><input type="radio" checked={mode === "historical"} onChange={() => setMode("historical")} className="accent-[#e53924]" /> Historical</label>
            </div>
          </div>

          <div className="lg:col-span-2">
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Select Name</label>
            <Select className="w-full" value={symbol} onChange={(e) => { setSymbol(e.target.value); setStrike(""); setCallStrike(""); setPutStrike(""); }}>
              <option value="NIFTY" className="bg-[#0e1628]">NIFTY</option>
              <option value="BANKNIFTY" className="bg-[#0e1628]">BANKNIFTY</option>
              <option value="FINNIFTY" className="bg-[#0e1628]">FINNIFTY</option>
            </Select>
          </div>

          <div className="lg:col-span-2">
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Select Date</label>
            <Input type="date" value={selectedDate} disabled={mode === "live"} onChange={(e) => setSelectedDate(e.target.value)} />
          </div>

          <div className="lg:col-span-2">
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Select Expiry Date</label>
            <Select className="w-full" value={expiry} onChange={(e) => setExpiry(e.target.value)}>
              {(ceData?.available_expiries ?? [expiry]).filter(Boolean).map((exp) => <option key={exp} value={exp} className="bg-[#0e1628]">{exp}</option>)}
            </Select>
          </div>

          <div className="lg:col-span-2">
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Select Time Interval</label>
            <Select className="w-full" value={interval} onChange={(e) => setInterval(e.target.value)}>
              <option value="1m" className="bg-[#0e1628]">1 min</option>
              <option value="3m" className="bg-[#0e1628]">3 min</option>
              <option value="5m" className="bg-[#0e1628]">5 min</option>
              <option value="15m" className="bg-[#0e1628]">15 min</option>
            </Select>
          </div>

          {modeKind === "straddle" ? (
            <div className="lg:col-span-1">
              <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Strike Price</label>
              <Select className="w-full" value={strike} onChange={(e) => setStrike(e.target.value)}>
                {(ceData?.available_strikes ?? []).map((k) => <option key={k} value={String(k)} className="bg-[#0e1628]">{k}</option>)}
              </Select>
            </div>
          ) : (
            <>
              <div className="lg:col-span-1">
                <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Call Strike</label>
                <Select className="w-full" value={callStrike} onChange={(e) => setCallStrike(e.target.value)}>
                  {(ceData?.available_strikes ?? []).map((k) => <option key={k} value={String(k)} className="bg-[#0e1628]">{k}</option>)}
                </Select>
              </div>
              <div className="lg:col-span-1">
                <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Put Strike</label>
                <Select className="w-full" value={putStrike} onChange={(e) => setPutStrike(e.target.value)}>
                  {(ceData?.available_strikes ?? []).map((k) => <option key={k} value={String(k)} className="bg-[#0e1628]">{k}</option>)}
                </Select>
              </div>
            </>
          )}

          <div className="lg:col-span-1">
            <div className="mb-1.5 text-[11px] font-medium text-slate-400">Actions</div>
            <button type="submit" className="h-8 w-full rounded-[4px] bg-[#c92a1d] px-3 text-xs font-semibold text-white hover:bg-[#b02216] cursor-pointer">Go</button>
          </div>
        </div>
      </form>

      {ceData && (
        <div className="text-right text-[11px] text-slate-400 tabular-nums">
          Underlying: <strong className="text-white">{ceData.symbol}</strong> at <strong className="text-white">{formatNumber(ceData.spot_price)}</strong> as on {ceData.meta.market_session.exchange_time}
        </div>
      )}

      {loading ? <LoadingSkeleton rows={10} /> : error || !ceData ? <ErrorState message={error || "No data."} /> : (
        <div className="rounded-lg border border-[#1e2a45] bg-[#0e1628] p-4 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <div className="w-8" />
            <h2 className="text-sm font-semibold text-rose-400">{subtitle}</h2>
            <button type="button" onClick={handleDownload} title="Download PNG" className="rounded border border-[#243456] bg-[#0a1222] p-1.5 text-slate-300 hover:text-white cursor-pointer">
              <Download className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="relative rounded border border-[#1e2a45] overflow-hidden">
            <div className="pointer-events-none absolute inset-x-0 top-10 z-10 flex flex-col items-center justify-center opacity-15 select-none">
              <div className="text-2xl font-extrabold text-slate-400">Smart Profit</div>
              <div className="text-sm font-semibold text-slate-400">{title}</div>
              <div className="text-xs font-semibold text-slate-400">{watermarkSub}</div>
            </div>
            <div ref={chartRef} className="w-full" />
          </div>

          <div className="flex flex-wrap items-center justify-center gap-5 text-xs text-slate-300">
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-3.5 rounded-[2px] bg-[#22a03c]" /> Candles</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-4 bg-[#3b82f6]" /> VWAP</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-4 bg-[#f59e0b]" /> 20 EMA</span>
            <button type="button" onClick={() => setShowCallLine((v) => !v)} className={cn("inline-flex items-center gap-1.5 cursor-pointer", showCallLine ? "text-emerald-400 font-semibold" : "text-slate-500")}>
              <span className="h-0.5 w-4 bg-emerald-500" /> Call Price
            </button>
            <button type="button" onClick={() => setShowPutLine((v) => !v)} className={cn("inline-flex items-center gap-1.5 cursor-pointer", showPutLine ? "text-rose-400 font-semibold" : "text-slate-500")}>
              <span className="h-0.5 w-4 bg-rose-500" /> Put Price
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

