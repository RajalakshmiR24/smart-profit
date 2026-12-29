"use client";

import React, { useEffect, useRef, useState } from "react";
import { createChart, ColorType, TickMarkType, type IChartApi, type SeriesMarker, type Time } from "lightweight-charts";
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
import type { OptionStrikeAnalysisResponse, OptionStrikeAnalysisRow } from "@/components/modules/OptionsOIAnalysisView";

function SingleOptionChartCard({
  title,
  contractCode,
  rows,
  side,
  theme,
}: {
  title: string;
  contractCode: string;
  rows: OptionStrikeAnalysisRow[];
  side: "CE" | "PE";
  theme: "dark" | "light";
}) {
  const mainRef = useRef<HTMLDivElement | null>(null);
  const ivRef = useRef<HTMLDivElement | null>(null);
  const volRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!mainRef.current || rows.length === 0) return;
    const isLight = theme === "light";
    const bg = isLight ? "#ffffff" : "#0b1222";
    const txt = isLight ? "#475569" : "#8b9bb8";
    const grid = isLight ? "#eef2f6" : "#151f36";
    const brd = isLight ? "#e2e8f0" : "#1e2a45";
    const charts: IChartApi[] = [];
    const istLocalization = createIstChartLocalization(false);
    const istTickFormatter = (time: Time, tickMarkType: TickMarkType) =>
      formatChartTickMark(time, tickMarkType, false);
    const istCrosshair = {
      vertLine: { labelBackgroundColor: "#131722" },
      horzLine: { labelBackgroundColor: "#131722" },
    };

    const mainChart = createChart(mainRef.current, {
      width: mainRef.current.clientWidth || 520,
      height: 290,
      layout: { background: { type: ColorType.Solid, color: bg }, textColor: txt, fontSize: 10, attributionLogo: false },
      grid: { vertLines: { visible: false }, horzLines: { color: grid } },
      localization: istLocalization,
      crosshair: istCrosshair,
      leftPriceScale: { visible: true, borderColor: brd },
      rightPriceScale: { visible: true, borderColor: brd },
      timeScale: { borderColor: brd, timeVisible: true, secondsVisible: false, visible: false, tickMarkFormatter: istTickFormatter },
    });
    charts.push(mainChart);

    const candleSeries = mainChart.addCandlestickSeries({
      priceScaleId: "right",
      upColor: "#22a03c",
      downColor: "#e53924",
      borderUpColor: "#22a03c",
      borderDownColor: "#e53924",
      wickUpColor: "#22a03c",
      wickDownColor: "#e53924",
    });
    const candleData = rows.map((r) => ({
      time: r.unix_time as Time,
      open: side === "CE" ? r.call_open : r.put_open,
      high: side === "CE" ? r.call_high : r.put_high,
      low: side === "CE" ? r.call_low : r.put_low,
      close: side === "CE" ? r.call_ltp : r.put_ltp,
    }));
    candleSeries.setData(candleData);

    const hiBar = candleData.reduce((b, c) => (c.high > b.high ? c : b), candleData[0]);
    const loBar = candleData.reduce((b, c) => (c.low < b.low ? c : b), candleData[0]);
    const markers: SeriesMarker<Time>[] = [
      { time: hiBar.time, position: "aboveBar", color: "#22a03c", shape: "circle", text: String(Math.round(hiBar.high)) },
      { time: loBar.time, position: "belowBar", color: "#e53924", shape: "circle", text: String(Math.round(loBar.low)) },
    ];
    markers.sort((a, b) => Number(a.time) - Number(b.time));
    candleSeries.setMarkers(markers);

    const oiSeries = mainChart.addLineSeries({ priceScaleId: "left", color: "#3b82f6", lineWidth: 2, priceLineVisible: false });
    oiSeries.setData(rows.map((r) => ({ time: r.unix_time as Time, value: side === "CE" ? r.call_oi : r.put_oi })));

    const vwapSeries = mainChart.addLineSeries({ priceScaleId: "right", color: "#ef4444", lineWidth: 2, priceLineVisible: false });
    vwapSeries.setData(rows.map((r) => ({ time: r.unix_time as Time, value: side === "CE" ? r.call_vwap : r.put_vwap })));

    if (ivRef.current) {
      const ivChart = createChart(ivRef.current, {
        width: ivRef.current.clientWidth || 520,
        height: 82,
        layout: { background: { type: ColorType.Solid, color: bg }, textColor: txt, fontSize: 10, attributionLogo: false },
        grid: { vertLines: { visible: false }, horzLines: { color: grid } },
        localization: istLocalization,
        crosshair: istCrosshair,
        leftPriceScale: { visible: true, borderColor: brd },
        rightPriceScale: { visible: false },
        timeScale: { borderColor: brd, visible: false, tickMarkFormatter: istTickFormatter },
      });
      charts.push(ivChart);
      const ivLine = ivChart.addLineSeries({ priceScaleId: "left", color: "#65a30d", lineWidth: 1, priceLineVisible: false });
      ivLine.setData(rows.map((r) => ({ time: r.unix_time as Time, value: side === "CE" ? r.call_iv : r.put_iv })));
    }

    if (volRef.current) {
      const volChart = createChart(volRef.current, {
        width: volRef.current.clientWidth || 520,
        height: 98,
        layout: { background: { type: ColorType.Solid, color: bg }, textColor: txt, fontSize: 10, attributionLogo: false },
        grid: { vertLines: { visible: false }, horzLines: { color: grid } },
        localization: istLocalization,
        crosshair: istCrosshair,
        leftPriceScale: { visible: true, borderColor: brd },
        rightPriceScale: { visible: false },
        timeScale: { borderColor: brd, timeVisible: true, secondsVisible: false, tickMarkFormatter: istTickFormatter },
      });
      charts.push(volChart);
      const hist = volChart.addHistogramSeries({ priceScaleId: "left", priceFormat: { type: "volume" } });
      hist.setData(
        rows.map((r) => {
          const op = side === "CE" ? r.call_open : r.put_open;
          const cl = side === "CE" ? r.call_ltp : r.put_ltp;
          return {
            time: r.unix_time as Time,
            value: side === "CE" ? r.call_vol : r.put_vol,
            color: cl >= op ? "#22a03c" : "#e53924",
          };
        })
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
      const w = mainRef.current?.clientWidth;
      if (!w) return;
      charts.forEach((c) => c.applyOptions({ width: w }));
    };
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      charts.forEach((c) => c.remove());
    };
  }, [rows, side, theme]);

  const handleDownload = () => {
    const canvas = mainRef.current?.querySelector("canvas");
    if (!canvas) return;
    const link = document.createElement("a");
    link.download = `smart-profit-${contractCode}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  };

  return (
    <div className="rounded-lg border border-[#1e2a45] bg-[#0e1628] p-3.5 shadow-sm space-y-2">
      <div className="flex items-center justify-between">
        <div className="w-8" />
        <h2 className="text-sm font-semibold text-rose-400">{title}</h2>
        <button
          type="button"
          onClick={handleDownload}
          title="Download PNG"
          className="rounded border border-[#243456] bg-[#0a1222] p-1 text-slate-300 hover:text-white cursor-pointer"
        >
          <Download className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="relative rounded border border-[#1e2a45] overflow-hidden">
        <div className="pointer-events-none absolute inset-x-0 bottom-4 z-10 flex flex-col items-center justify-center opacity-20 select-none">
          <div className="text-xl font-extrabold text-slate-400">Smart Profit</div>
          <div className="text-[10px] font-semibold text-slate-400">{contractCode}</div>
        </div>
        <div ref={mainRef} className="w-full" />
      </div>

      <div className="rounded border border-[#1e2a45] overflow-hidden">
        <div ref={ivRef} className="w-full" />
      </div>

      <div className="rounded border border-[#1e2a45] overflow-hidden">
        <div ref={volRef} className="w-full" />
      </div>

      <div className="flex flex-wrap items-center justify-center gap-4 pt-1 text-[11px] text-slate-300">
        <span className="inline-flex items-center gap-1"><span className="h-2.5 w-3 rounded-[2px] bg-[#22a03c]" /> Candles</span>
        <span className="inline-flex items-center gap-1"><span className="h-0.5 w-3 bg-[#3b82f6]" /> OI</span>
        <span className="inline-flex items-center gap-1"><span className="h-0.5 w-3 bg-[#ef4444]" /> VWAP</span>
        <span className="inline-flex items-center gap-1"><span className="h-0.5 w-3 bg-[#65a30d]" /> IV</span>
        <span className="inline-flex items-center gap-1"><span className="h-2.5 w-3 rounded-[2px] bg-[#f59e0b]" /> Volume</span>
      </div>
    </div>
  );
}

export function OptionsChartView() {
  const { setMeta, refreshTick } = useMarket();
  const { theme } = useTheme();
  const [mode, setMode] = useState<"live" | "historical">("live");
  const [symbol, setSymbol] = useState("BANKNIFTY");
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expiry, setExpiry] = useState("");
  const [strikePrice, setStrikePrice] = useState("");
  const [interval, setInterval] = useState("5m");
  const [showMode, setShowMode] = useState<"both" | "call" | "put">("both");

  const [query, setQuery] = useState({
    mode: "live" as "live" | "historical",
    symbol: "BANKNIFTY",
    date: new Date().toISOString().slice(0, 10),
    expiry: "",
    strike: "",
    interval: "5m",
    nonce: 0,
  });

  const [data, setData] = useState<OptionStrikeAnalysisResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const qs = buildQuery({
      symbol: query.symbol,
      mode: query.mode,
      date: query.mode === "historical" ? query.date : undefined,
      expiry: query.expiry || undefined,
      strike_price: query.strike || undefined,
      interval: query.interval,
    });
    apiFetch<OptionStrikeAnalysisResponse>(`/options-strike-analysis${qs}`)
      .then((res) => {
        if (!active) return;
        setError(null);
        setData(res);
        setMeta(res.meta);
        setExpiry((prev) => prev || res.expiry);
        setStrikePrice((prev) => prev || String(res.strike_price));
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load Options Chart.");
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
    setQuery({ mode, symbol, date: selectedDate, expiry, strike: strikePrice, interval, nonce: Date.now() });
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 text-sm">
        <h1 className="font-semibold text-white">Options Chart</h1>
        <span className="text-slate-600">|</span>
        <span className="text-xs text-slate-400">Options Analysis</span>
      </div>

      <form onSubmit={handleGo} className="rounded-lg border border-[#1e2a45] bg-[#0e1628] px-3 py-2 shadow-sm">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-2">
            <div className="mb-1.5 text-[11px] font-medium text-slate-400">Mode</div>
            <div className="flex h-8 items-center gap-3 text-xs">
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-200 whitespace-nowrap">
                <input type="radio" name="optc-mode" checked={mode === "live"} onChange={() => setMode("live")} className="accent-[#e53924]" />
                <span>Live data</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-200 whitespace-nowrap">
                <input type="radio" name="optc-mode" checked={mode === "historical"} onChange={() => setMode("historical")} className="accent-[#e53924]" />
                <span>Historical</span>
              </label>
            </div>
          </div>

          <div className="lg:col-span-2">
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Name</label>
            <Select className="w-full" value={symbol} onChange={(e) => { setSymbol(e.target.value); setStrikePrice(""); }}>
              <option value="NIFTY" className="bg-[#0e1628]">NIFTY</option>
              <option value="BANKNIFTY" className="bg-[#0e1628]">BANKNIFTY</option>
              <option value="FINNIFTY" className="bg-[#0e1628]">FINNIFTY</option>
              <option value="MIDCPNIFTY" className="bg-[#0e1628]">MIDCPNIFTY</option>
            </Select>
          </div>

          <div className="lg:col-span-2">
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Date</label>
            <Input type="date" value={selectedDate} disabled={mode === "live"} onChange={(e) => setSelectedDate(e.target.value)} />
          </div>

          <div className="lg:col-span-2">
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Expiry Date</label>
            <Select className="w-full" value={expiry} onChange={(e) => setExpiry(e.target.value)}>
              {(data?.available_expiries ?? [expiry]).filter(Boolean).map((exp) => (
                <option key={exp} value={exp} className="bg-[#0e1628]">{exp}</option>
              ))}
            </Select>
          </div>

          <div className="lg:col-span-1">
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Strike Price</label>
            <Select className="w-full" value={strikePrice} onChange={(e) => setStrikePrice(e.target.value)}>
              {(data?.available_strikes ?? []).map((k) => (
                <option key={k} value={String(k)} className="bg-[#0e1628]">{k}</option>
              ))}
            </Select>
          </div>

          <div className="lg:col-span-1">
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Interval</label>
            <Select className="w-full" value={interval} onChange={(e) => setInterval(e.target.value)}>
              <option value="1m" className="bg-[#0e1628]">1 min</option>
              <option value="3m" className="bg-[#0e1628]">3 min</option>
              <option value="5m" className="bg-[#0e1628]">5 min</option>
              <option value="15m" className="bg-[#0e1628]">15 min</option>
            </Select>
          </div>

          <div className="lg:col-span-1">
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Show</label>
            <Select className="w-full" value={showMode} onChange={(e) => setShowMode(e.target.value as "both" | "call" | "put")}>
              <option value="both" className="bg-[#0e1628]">Both (Side By Side)</option>
              <option value="call" className="bg-[#0e1628]">Call Only</option>
              <option value="put" className="bg-[#0e1628]">Put Only</option>
            </Select>
          </div>

          <div className="lg:col-span-1">
            <div className="mb-1.5 text-[11px] font-medium text-slate-400">Action</div>
            <button type="submit" className="h-8 w-full rounded-[4px] bg-[#c92a1d] px-3 text-xs font-semibold text-white hover:bg-[#b02216] cursor-pointer">
              Go
            </button>
          </div>
        </div>
      </form>

      {data && (
        <div className="text-right text-[11px] text-slate-400 tabular-nums">
          Underlying: <strong className="text-white">{data.symbol}</strong> at <strong className="text-white">{formatNumber(data.spot_price)}</strong> as on {data.meta.market_session.exchange_time}
        </div>
      )}

      {loading ? (
        <LoadingSkeleton rows={10} />
      ) : error || !data ? (
        <ErrorState message={error || "No Options Chart data."} onRetry={() => setQuery((q) => ({ ...q, nonce: Date.now() }))} />
      ) : (
        <div className={cn("grid grid-cols-1 gap-3", showMode === "both" && "xl:grid-cols-2")}>
          {showMode !== "put" && (
            <SingleOptionChartCard
              title="Call Option Chart"
              contractCode={`${data.symbol}-${data.expiry}-${data.strike_price}-CE`}
              rows={data.chart_series}
              side="CE"
              theme={theme}
            />
          )}
          {showMode !== "call" && (
            <SingleOptionChartCard
              title="Put Option Chart"
              contractCode={`${data.symbol}-${data.expiry}-${data.strike_price}-PE`}
              rows={data.chart_series}
              side="PE"
              theme={theme}
            />
          )}
        </div>
      )}
    </div>
  );
}

