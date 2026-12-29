"use client";

import React, { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { apiFetch, buildQuery } from "@/lib/api";
import { useMarket } from "@/context/MarketContext";
import { DashboardCard } from "@/components/common/DashboardCard";
import { DataTable } from "@/components/common/DataTable";
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";
import { ErrorState } from "@/components/common/ErrorState";
import { OIChart, OITrendChart, DiffAreaChart } from "@/components/charts/OIChart";
import { PriceChart } from "@/components/charts/PriceChart";
import { PayoffChart, StraddleIntradayChart } from "@/components/charts/StraddleChart";
import { Badge } from "@/components/ui/badge";
import {
  buildupBadgeClass,
  formatCompact,
  formatNumber,
  formatPercent,
  formatSigned,
  formatSignedCompact,
  trendColorClass,
} from "@/lib/format";
import { cn } from "@/lib/utils";
import type {
  AnalyticsSuiteResponse,
  BigOIMovementResponse,
  DashboardSummary,
  FuturesOIResponse,
  HistoricalDataResponse,
  OIChartsResponse,
  OIStatsResponse,
  TrendingOIResponse,
} from "@/types/market";

interface ModuleSpec {
  title: string;
  subtitle: string;
  kind:
    | "multiframe"
    | "futures-oi-chart"
    | "futures-oi-spurt"
    | "futures-oi-buzz"
    | "futures-pre-open"
    | "futures-movers"
    | "futures-banks"
    | "futures-eod"
    | "options-oi-analysis"
    | "options-oi-chart"
    | "options-chart"
    | "options-oi-spurt"
    | "options-trending-pa"
    | "options-active-oi"
    | "options-active-iv"
    | "options-interval-oi"
    | "options-multiple-oi"
    | "straddle"
    | "strangle"
    | "open-high-strategy"
    | "oi-expiry-strategy"
    | "calendar-spread"
    | "multi-leg-price"
    | "equity-pre-open"
    | "equity-ohl"
    | "equity-contribution"
    | "equity-sector-stats"
    | "equity-sector-heatmap"
    | "equity-returns"
    | "equity-delivery"
    | "equity-announcement"
    | "fii-capital"
    | "fii-derivative"
    | "fii-participant"
    | "fii-ls-ratio"
    | "world-indices"
    | "vix-index";
}

export const MODULE_SPECS: Record<string, ModuleSpec> = {
  "advance-chart/multiframe": { title: "Multiframe Chart", subtitle: "Compare 5m, 15m & 1h price action side by side", kind: "multiframe" },
  "futures/oi-chart": { title: "Futures SP Chart", subtitle: "Price vs Futures Open Interest divergence tracker", kind: "futures-oi-chart" },
  "futures/oi-spurt": { title: "Futures SP Spurt", subtitle: "Sudden futures SP buildup ranked by percentage jump", kind: "futures-oi-spurt" },
  "futures/oi-buzz": { title: "Futures SP Buzz", subtitle: "High-conviction futures contracts ranked by SP buzz score", kind: "futures-oi-buzz" },
  "futures/pre-open-market": { title: "Pre-open Market (Futures)", subtitle: "Indicative pre-market positioning & gap cues", kind: "futures-pre-open" },
  "futures/market-movers": { title: "Market Movers", subtitle: "Top gaining and losing F&O futures contracts", kind: "futures-movers" },
  "futures/banks-analysis": { title: "Banks Analysis", subtitle: "Deep-dive futures SP across banking constituents", kind: "futures-banks" },
  "futures/eod-oi-analyzer": { title: "EOD SP Analyzer", subtitle: "End-of-day institutional futures SP shifts", kind: "futures-eod" },
  "options/oi-analysis": { title: "Options SP Analysis", subtitle: "Strike-wise Call & Put SP concentration and walls", kind: "options-oi-analysis" },
  "options/oi-chart": { title: "Options SP Chart", subtitle: "Call vs Put open interest bar and intraday flow", kind: "options-oi-chart" },
  "options/options-chart": { title: "Options Chart", subtitle: "Spot candlestick synchronized with Call & Put SP", kind: "options-chart" },
  "options/oi-spurt": { title: "Options SP Spurt", subtitle: "Unusual option strike volume and SP spikes", kind: "options-oi-spurt" },
  "options/trending-oi-pa": { title: "Trending SP - PA", subtitle: "Price Action overlayed with PE − CE SP difference", kind: "options-trending-pa" },
  "options/active-strikes-oi": { title: "Active Strikes SP", subtitle: "Most actively traded strikes by combined SP", kind: "options-active-oi" },
  "options/active-strikes-iv": { title: "Active Strikes IV", subtitle: "Implied volatility smile and Call/Put IV skew", kind: "options-active-iv" },
  "options/interval-wise-oi": { title: "Interval wise SP", subtitle: "Time-sliced Call/Put SP changes across the session", kind: "options-interval-oi" },
  "options/multiple-oi-chart": { title: "Multiple SP Chart", subtitle: "Compare NIFTY, BANKNIFTY & FINNIFTY SP trends", kind: "options-multiple-oi" },
  "strategies/straddle-chart": { title: "Straddle Chart", subtitle: "ATM straddle combined premium decay & payoff", kind: "straddle" },
  "strategies/strangle-chart": { title: "Strangle Chart", subtitle: "OTM strangle premium tracking & breakevens", kind: "strangle" },
  "strategies/open-high-strategy": { title: "Open & High Strategy", subtitle: "Identify intraday momentum candidates (sample screen)", kind: "open-high-strategy" },
  "strategies/oi-expiry-strategy": { title: "SP Expiry Strategy", subtitle: "Max Pain pinning zones & expiry range estimation", kind: "oi-expiry-strategy" },
  "strategies/calendar-spread": { title: "Calendar Spread", subtitle: "Near vs next expiry futures basis & rollover spread", kind: "calendar-spread" },
  "strategies/multi-leg-price": { title: "Multi Leg Price", subtitle: "Combined ATM & OTM straddle/strangle leg pricing", kind: "multi-leg-price" },
  "equity/pre-open-market": { title: "Equity Pre-open Market", subtitle: "Indicative pre-open equilibrium across F&O equities", kind: "equity-pre-open" },
  "equity/open-high-low": { title: "Open & High-Low Scanner", subtitle: "Stocks showing Open=High or Open=Low structure", kind: "equity-ohl" },
  "equity/index-contribution": { title: "Index Contribution", subtitle: "Heavyweight movers driving benchmark direction", kind: "equity-contribution" },
  "equity/sector-stats": { title: "Sector Stats", subtitle: "Sector-wise advance/decline & momentum summary", kind: "equity-sector-stats" },
  "equity/sector-heatmap": { title: "Sector Heatmap", subtitle: "Visual performance map across NSE sectors", kind: "equity-sector-heatmap" },
  "equity/equity-returns": { title: "Equity Returns", subtitle: "Session return ranking across liquid F&O equities", kind: "equity-returns" },
  "equity/delivery-data": { title: "Delivery Data", subtitle: "Institutional volume & positioning metrics", kind: "equity-delivery" },
  "equity/announcement": { title: "Corporate Announcements", subtitle: "Sample market event & corporate feed placeholder", kind: "equity-announcement" },
  "fii-dii/capital-market": { title: "FII/DII Capital Market", subtitle: "Daily institutional cash segment inflows & outflows (₹ Cr)", kind: "fii-capital" },
  "fii-dii/derivative-stats": { title: "FII Derivative Stats", subtitle: "Foreign institutional F&O flow trend (₹ Cr)", kind: "fii-derivative" },
  "fii-dii/participant-wise-oi": { title: "Participant wise SP", subtitle: "FII, DII, Pro & Client net futures and options positioning", kind: "fii-participant" },
  "fii-dii/long-short-ratio": { title: "FII Long Short Ratio", subtitle: "Ratio of FII long vs short index futures contracts", kind: "fii-ls-ratio" },
  "world-indices": { title: "World Indices", subtitle: "Global equity benchmarks, crude oil & USD/INR cues", kind: "world-indices" },
  "vix-index": { title: "Vix & Index", subtitle: "India VIX volatility regime correlated with benchmark indices", kind: "vix-index" },
};

export function DynamicModuleView({ slug }: { slug: string }) {
  const spec = MODULE_SPECS[slug];
  const { instrument, expiry, interval, refreshTick, setMeta } = useMarket();
  const [payload, setPayload] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!spec) return;
    let active = true;
    const q = buildQuery({ symbol: instrument, expiry });
    const qi = buildQuery({ symbol: instrument, expiry, interval });

    const fetchers = async (): Promise<Record<string, unknown>> => {
      switch (spec.kind) {
        case "multiframe": {
          const [c5, c15, c60] = await Promise.all([
            apiFetch<HistoricalDataResponse>(`/historical-data${buildQuery({ symbol: instrument, interval: "5m" })}`),
            apiFetch<HistoricalDataResponse>(`/historical-data${buildQuery({ symbol: instrument, interval: "15m" })}`),
            apiFetch<HistoricalDataResponse>(`/historical-data${buildQuery({ symbol: instrument, interval: "1h" })}`),
          ]);
          setMeta(c5.meta);
          return { c5, c15, c60 };
        }
        case "futures-oi-chart": {
          const charts = await apiFetch<OIChartsResponse>(`/oi-charts${qi}`);
          setMeta(charts.meta);
          return { charts };
        }
        case "calendar-spread": {
          const [cur, nxt] = await Promise.all([
            apiFetch<FuturesOIResponse>("/futures-oi?segment=all&expiry_type=current"),
            apiFetch<FuturesOIResponse>("/futures-oi?segment=all&expiry_type=next"),
          ]);
          setMeta(cur.meta);
          return { cur, nxt };
        }
        case "futures-oi-spurt":
        case "futures-pre-open":
        case "futures-movers":
        case "futures-banks":
        case "open-high-strategy":
        case "equity-pre-open":
        case "equity-ohl":
        case "equity-contribution":
        case "equity-returns":
        case "equity-delivery":
        case "equity-announcement": {
          const fut = await apiFetch<FuturesOIResponse>("/futures-oi?segment=all&expiry_type=current");
          setMeta(fut.meta);
          return { fut };
        }
        case "futures-oi-buzz":
        case "futures-eod":
        case "options-active-oi":
        case "options-active-iv":
        case "straddle":
        case "strangle":
        case "multi-leg-price":
        case "equity-sector-stats":
        case "equity-sector-heatmap":
        case "fii-capital":
        case "fii-derivative":
        case "fii-participant":
        case "fii-ls-ratio": {
          const adv = await apiFetch<AnalyticsSuiteResponse>(`/analytics${q}`);
          setMeta(adv.meta);
          return { adv };
        }
        case "options-oi-analysis":
        case "oi-expiry-strategy": {
          const stats = await apiFetch<OIStatsResponse>(`/oi-statistics${q}`);
          setMeta(stats.meta);
          return { stats };
        }
        case "options-oi-chart":
        case "options-chart": {
          const charts = await apiFetch<OIChartsResponse>(`/oi-charts${qi}`);
          setMeta(charts.meta);
          return { charts };
        }
        case "options-oi-spurt": {
          const big = await apiFetch<BigOIMovementResponse>(`/big-oi-movement${q}&threshold_pct=10`);
          setMeta(big.meta);
          return { big };
        }
        case "options-trending-pa":
        case "options-interval-oi": {
          const trend = await apiFetch<TrendingOIResponse>(`/trending-oi${qi}`);
          setMeta(trend.meta);
          return { trend };
        }
        case "options-multiple-oi": {
          const [n, b, f] = await Promise.all([
            apiFetch<TrendingOIResponse>(`/trending-oi${buildQuery({ symbol: "NIFTY", expiry, interval })}`),
            apiFetch<TrendingOIResponse>(`/trending-oi${buildQuery({ symbol: "BANKNIFTY", expiry, interval })}`),
            apiFetch<TrendingOIResponse>(`/trending-oi${buildQuery({ symbol: "FINNIFTY", expiry, interval })}`),
          ]);
          setMeta(n.meta);
          return { n, b, f };
        }
        case "world-indices":
        case "vix-index": {
          const dash = await apiFetch<DashboardSummary>("/dashboard");
          setMeta(dash.meta);
          return { dash };
        }
      }
    };

    fetchers()
      .then((res) => {
        if (!active) return;
        setError(null);
        setPayload(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load module.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [spec, instrument, expiry, interval, refreshTick, setMeta]);

  if (!spec) {
    return <ErrorState title="Module not found" message={`Unknown Smart Profit module: ${slug}`} />;
  }

  return (
    <div className="space-y-2.5">
      <div>
        <h1 className="text-lg font-bold tracking-tight text-white">{spec.title}</h1>
        <p className="text-xs text-slate-400">{spec.subtitle}</p>
      </div>

      {loading ? (
        <LoadingSkeleton rows={7} />
      ) : error || !payload ? (
        <ErrorState message={error || "No data available."} />
      ) : (
        <ModuleBody kind={spec.kind} payload={payload} instrument={instrument} />
      )}
    </div>
  );
}

function ModuleBody({
  kind,
  payload,
  instrument,
}: {
  kind: ModuleSpec["kind"];
  payload: Record<string, unknown>;
  instrument: string;
}) {
  if (kind === "multiframe") {
    const c5 = payload.c5 as HistoricalDataResponse;
    const c15 = payload.c15 as HistoricalDataResponse;
    const c60 = payload.c60 as HistoricalDataResponse;
    return (
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-3">
        {[{ label: "5m", d: c5 }, { label: "15m", d: c15 }, { label: "1h", d: c60 }].map((tf) => (
          <DashboardCard key={tf.label} title={`${instrument} — ${tf.label}`}>
            <PriceChart
              data={tf.d.records.map((r) => ({ time: r.unix_time, open: r.open, high: r.high, low: r.low, close: r.close }))}
              height={290}
            />
          </DashboardCard>
        ))}
      </div>
    );
  }

  if (kind === "futures-oi-chart" || kind === "options-oi-chart" || kind === "options-chart") {
    const charts = payload.charts as OIChartsResponse;
    return (
      <div className="space-y-2.5">
        <DashboardCard title={`${charts.symbol} Spot Price Candles (${charts.interval})`}>
          <PriceChart data={charts.candles} height={290} />
        </DashboardCard>
        <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
          <DashboardCard title="Strike-wise Call vs Put SP">
            <OIChart data={charts.strike_oi} mode="total" height={270} />
          </DashboardCard>
          <DashboardCard title="Intraday SP Flow">
            <OITrendChart data={charts.call_vs_put_trend} height={270} />
          </DashboardCard>
        </div>
      </div>
    );
  }

  if (kind === "options-multiple-oi") {
    const n = payload.n as TrendingOIResponse;
    const b = payload.b as TrendingOIResponse;
    const f = payload.f as TrendingOIResponse;
    return (
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-3">
        {[n, b, f].map((res) => (
          <DashboardCard key={res.symbol} title={`${res.symbol} SP Trend`} subtitle={`PCR ${res.summary.current_pcr.toFixed(2)} • ${res.summary.current_sentiment}`}>
            <OITrendChart data={res.series} height={260} />
          </DashboardCard>
        ))}
      </div>
    );
  }

  if (kind === "options-trending-pa" || kind === "options-interval-oi") {
    const trend = payload.trend as TrendingOIResponse;
    return (
      <div className="space-y-2.5">
        <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
          <DashboardCard title="Spot Price vs Call/Put SP">
            <OITrendChart data={trend.series} height={280} />
          </DashboardCard>
          <DashboardCard title="PE − CE Difference Area">
            <DiffAreaChart data={trend.series} height={280} />
          </DashboardCard>
        </div>
        <DashboardCard title="Interval-wise SP Shifts">
          <DataTable
            data={[...trend.series].reverse()}
            rowKey={(r) => r.timestamp}
            pageSize={12}
            columns={[
              { key: "time", label: "Time", render: (r) => <span className="font-semibold text-white">{r.time}</span> },
              { key: "spot", label: "Spot", align: "right", render: (r) => formatNumber(r.spot_price) },
              { key: "ce", label: "Call SP Chg", align: "right", render: (r) => <span className="text-rose-300">{formatSignedCompact(r.call_oi_change)}</span> },
              { key: "pe", label: "Put SP Chg", align: "right", render: (r) => <span className="text-emerald-300">{formatSignedCompact(r.put_oi_change)}</span> },
              { key: "diff", label: "PE − CE", align: "right", render: (r) => <span className={cn("font-bold", trendColorClass(r.diff_oi))}>{formatSignedCompact(r.diff_oi)}</span> },
              { key: "sent", label: "Sentiment", align: "right", render: (r) => <Badge variant={r.sentiment.includes("Bull") ? "bull" : r.sentiment.includes("Bear") ? "bear" : "warn"}>{r.sentiment}</Badge> },
            ]}
          />
        </DashboardCard>
      </div>
    );
  }

  if (kind === "options-oi-analysis" || kind === "oi-expiry-strategy") {
    const stats = payload.stats as OIStatsResponse;
    return (
      <div className="space-y-2.5">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-lg border border-[#1e2a45] bg-[#0e1628] p-3">
            <div className="text-[10px] uppercase text-slate-400">Max Pain</div>
            <div className="mt-1 text-xl font-bold text-sky-400 tabular-nums">{stats.max_pain}</div>
          </div>
          <div className="rounded-lg border border-[#1e2a45] bg-[#0e1628] p-3">
            <div className="text-[10px] uppercase text-slate-400">PCR (SP)</div>
            <div className="mt-1 text-xl font-bold text-white tabular-nums">{stats.pcr_oi.toFixed(2)}</div>
          </div>
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3">
            <div className="text-[10px] uppercase text-emerald-300">Support Wall</div>
            <div className="mt-1 text-xl font-bold text-emerald-400 tabular-nums">{stats.highest_put_oi_strike}</div>
          </div>
          <div className="rounded-lg border border-rose-500/30 bg-rose-500/5 p-3">
            <div className="text-[10px] uppercase text-rose-300">Resistance Wall</div>
            <div className="mt-1 text-xl font-bold text-rose-400 tabular-nums">{stats.highest_call_oi_strike}</div>
          </div>
        </div>
        <DashboardCard title="Strike-wise SP Concentration">
          <OIChart data={stats.strike_distribution} mode="total" height={320} />
        </DashboardCard>
      </div>
    );
  }

  if (kind === "options-oi-spurt") {
    const big = payload.big as BigOIMovementResponse;
    return (
      <DashboardCard title={`Options SP Spurts — ${big.symbol}`} subtitle={`${big.summary.total_alerts} spikes ≥ ±${big.threshold_pct}%`}>
        <DataTable
          data={big.movements}
          rowKey={(r) => r.id}
          searchable
          searchPredicate={(r, q) => String(r.strike_price).includes(q) || r.interpretation.toLowerCase().includes(q)}
          columns={[
            { key: "k", label: "Strike", render: (r) => <span className="font-bold text-white">{r.strike_price} <Badge variant={r.option_type === "CE" ? "bear" : "bull"}>{r.option_type}</Badge></span> },
            { key: "ltp", label: "LTP", align: "right", render: (r) => `₹${formatNumber(r.ltp)}` },
            { key: "oi", label: "SP", align: "right", render: (r) => formatCompact(r.oi) },
            { key: "chg", label: "SP Chg %", align: "right", sortable: true, sortValue: (r) => Math.abs(r.oi_change_pct), render: (r) => <span className={cn("font-bold", trendColorClass(r.oi_change_pct))}>{formatPercent(r.oi_change_pct)}</span> },
            { key: "sig", label: "Severity", render: (r) => <Badge variant={r.significance === "EXTREME" ? "bear" : "warn"}>{r.significance}</Badge> },
            { key: "int", label: "Interpretation", align: "right", render: (r) => r.interpretation },
          ]}
        />
      </DashboardCard>
    );
  }

  if (kind === "calendar-spread") {
    const cur = payload.cur as FuturesOIResponse;
    const nxt = payload.nxt as FuturesOIResponse;
    const nextMap = new Map(nxt.rows.map((r) => [r.symbol, r]));
    const merged = cur.rows.map((r) => {
      const n = nextMap.get(r.symbol);
      const spread = n ? n.ltp - r.ltp : 0;
      return { symbol: r.symbol, curLtp: r.ltp, nxtLtp: n?.ltp ?? r.ltp, spread, rollover: r.rollover_pct, curOi: r.oi, nxtOi: n?.oi ?? 0 };
    });
    return (
      <DashboardCard title="Futures Calendar Spread (Near vs Next Expiry)">
        <DataTable
          data={merged}
          rowKey={(r) => r.symbol}
          searchable
          searchPredicate={(r, q) => r.symbol.toLowerCase().includes(q)}
          columns={[
            { key: "sym", label: "Symbol", render: (r) => <span className="font-bold text-white">{r.symbol}</span> },
            { key: "c", label: "Near LTP", align: "right", render: (r) => formatNumber(r.curLtp) },
            { key: "n", label: "Next LTP", align: "right", render: (r) => formatNumber(r.nxtLtp) },
            { key: "s", label: "Spread (₹)", align: "right", sortable: true, sortValue: (r) => r.spread, render: (r) => <span className={cn("font-semibold", trendColorClass(r.spread))}>{formatSigned(r.spread)}</span> },
            { key: "co", label: "Near SP", align: "right", render: (r) => formatCompact(r.curOi) },
            { key: "no", label: "Next SP", align: "right", render: (r) => formatCompact(r.nxtOi) },
            { key: "rol", label: "Rollover %", align: "right", render: (r) => `${r.rollover.toFixed(1)}%` },
          ]}
        />
      </DashboardCard>
    );
  }

  if (payload.fut) {
    const fut = payload.fut as FuturesOIResponse;
    let rows = fut.rows;
    if (kind === "futures-banks") rows = rows.filter((r) => r.sector === "Banking" || r.symbol === "BANKNIFTY" || r.symbol === "FINNIFTY");
    if (kind === "futures-oi-spurt") rows = [...rows].sort((a, b) => Math.abs(b.oi_change_pct) - Math.abs(a.oi_change_pct));
    if (kind === "futures-movers" || kind === "equity-returns") rows = [...rows].sort((a, b) => b.price_change_pct - a.price_change_pct);

    if (kind === "equity-announcement") {
      const notes = rows.slice(0, 8).map((r, i) => ({
        symbol: r.symbol,
        title: ["Quarterly Results Update", "Board Meeting Intimation", "Institutional Block Deal Disclosure", "Dividend Record Date Notice"][i % 4],
        category: ["Earnings", "Corporate", "Block Deal", "Action"][i % 4],
        time: `${9 + i}:15 IST`,
      }));
      return (
        <DashboardCard title="Sample Corporate Announcements Feed">
          <div className="divide-y divide-[#1e2a45]/60 text-xs">
            {notes.map((n) => (
              <div key={n.symbol + n.title} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div>
                  <span className="font-bold text-white mr-2">{n.symbol}</span>
                  <span className="text-slate-300">{n.title}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="default">{n.category}</Badge>
                  <span className="text-[10px] text-slate-500">{n.time}</span>
                </div>
              </div>
            ))}
          </div>
        </DashboardCard>
      );
    }

    return (
      <DashboardCard title={`Derivatives Table (${rows.length} contracts)`}>
        <DataTable
          data={rows}
          rowKey={(r) => `${r.symbol}-${r.expiry}`}
          searchable
          searchPredicate={(r, q) => r.symbol.toLowerCase().includes(q) || r.sector.toLowerCase().includes(q)}
          columns={[
            { key: "symbol", label: "Symbol", sortable: true, sortValue: (r) => r.symbol, render: (r) => <div><div className="font-bold text-white">{r.symbol}</div><div className="text-[10px] text-slate-400">{r.sector}</div></div> },
            { key: "ltp", label: "LTP", align: "right", sortable: true, sortValue: (r) => r.ltp, render: (r) => formatNumber(r.ltp) },
            { key: "pchg", label: "Price Chg %", align: "right", sortable: true, sortValue: (r) => r.price_change_pct, render: (r) => <span className={cn("font-semibold", trendColorClass(r.price_change_pct))}>{formatPercent(r.price_change_pct)}</span> },
            { key: "oi", label: "SP", align: "right", sortable: true, sortValue: (r) => r.oi, render: (r) => formatCompact(r.oi) },
            { key: "oichg", label: "SP Chg %", align: "right", sortable: true, sortValue: (r) => r.oi_change_pct, render: (r) => <span className={cn("font-bold", trendColorClass(r.oi_change_pct))}>{formatPercent(r.oi_change_pct)}</span> },
            { key: "vol", label: "Volume", align: "right", sortable: true, sortValue: (r) => r.volume, render: (r) => formatCompact(r.volume) },
            { key: "buildup", label: "Build-up", align: "right", render: (r) => <span className={cn("rounded border px-1.5 py-0.5 text-[10px] font-medium", buildupBadgeClass(r.buildup_type))}>{r.buildup_type}</span> },
          ]}
        />
      </DashboardCard>
    );
  }

  if (payload.adv) {
    const adv = payload.adv as AnalyticsSuiteResponse;
    if (kind === "straddle" || kind === "strangle" || kind === "multi-leg-price") {
      return (
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-lg border border-[#1e2a45] bg-[#0e1628] p-3">
              <div className="text-[10px] uppercase text-slate-400">ATM Straddle ({adv.straddle_strangle.atm_strike})</div>
              <div className="mt-1 text-xl font-bold text-sky-400 tabular-nums">₹{formatNumber(adv.straddle_strangle.straddle_premium)}</div>
            </div>
            <div className="rounded-lg border border-[#1e2a45] bg-[#0e1628] p-3">
              <div className="text-[10px] uppercase text-slate-400">OTM Strangle</div>
              <div className="mt-1 text-xl font-bold text-emerald-400 tabular-nums">₹{formatNumber(adv.straddle_strangle.strangle_premium)}</div>
            </div>
            <div className="rounded-lg border border-[#1e2a45] bg-[#0e1628] p-3">
              <div className="text-[10px] uppercase text-slate-400">Upper Breakeven</div>
              <div className="mt-1 text-xl font-bold text-white tabular-nums">{formatNumber(adv.straddle_strangle.upper_breakeven)}</div>
            </div>
            <div className="rounded-lg border border-[#1e2a45] bg-[#0e1628] p-3">
              <div className="text-[10px] uppercase text-slate-400">Lower Breakeven</div>
              <div className="mt-1 text-xl font-bold text-white tabular-nums">{formatNumber(adv.straddle_strangle.lower_breakeven)}</div>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
            <DashboardCard title="Intraday Premium Curve">
              <StraddleIntradayChart data={adv.straddle_strangle.intraday_curve} height={290} />
            </DashboardCard>
            <DashboardCard title="Short Strategy Payoff">
              <PayoffChart data={adv.straddle_strangle.payoff_curve} height={290} />
            </DashboardCard>
          </div>
        </div>
      );
    }

    if (kind === "options-active-iv") {
      return (
        <DashboardCard title="Active Strikes IV Smile & Skew">
          <div style={{ width: "100%", height: 320 }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={adv.active_strikes_iv}>
                <CartesianGrid stroke="#1b2640" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="strike_price" tick={{ fill: "#8b9bb8", fontSize: 10 }} />
                <YAxis tick={{ fill: "#8b9bb8", fontSize: 10 }} domain={["auto", "auto"]} />
                <Tooltip contentStyle={{ backgroundColor: "#0a1120", border: "1px solid #2a3b60", fontSize: "11px" }} />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
                <Line type="monotone" dataKey="ce_iv" name="Call IV (%)" stroke="#ef4444" strokeWidth={2} />
                <Line type="monotone" dataKey="pe_iv" name="Put IV (%)" stroke="#10b981" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </DashboardCard>
      );
    }

    if (kind === "options-active-oi") {
      return (
        <DashboardCard title="Active Strikes Combined SP">
          <DataTable
            data={[...adv.active_strikes_iv].sort((a, b) => b.total_oi - a.total_oi)}
            rowKey={(r) => String(r.strike_price)}
            columns={[
              { key: "k", label: "Strike", render: (r) => <span className="font-bold text-white">{r.strike_price} {r.is_atm && <Badge variant="default">ATM</Badge>}</span> },
              { key: "ce", label: "Call SP", align: "right", render: (r) => <span className="text-rose-300">{formatCompact(r.ce_oi)}</span> },
              { key: "pe", label: "Put SP", align: "right", render: (r) => <span className="text-emerald-300">{formatCompact(r.pe_oi)}</span> },
              { key: "tot", label: "Total SP", align: "right", render: (r) => <span className="font-semibold text-white">{formatCompact(r.total_oi)}</span> },
              { key: "sp", label: "IV Spread", align: "right", render: (r) => `${r.iv_spread.toFixed(2)}%` },
            ]}
          />
        </DashboardCard>
      );
    }

    if (kind === "equity-sector-heatmap" || kind === "equity-sector-stats") {
      return (
        <DashboardCard title="Sector Performance Heatmap">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {adv.market_breadth.sector_breadth.map((sec) => {
              const bull = sec.change_pct >= 0;
              return (
                <div
                  key={sec.sector}
                  className={cn(
                    "rounded-lg border p-4 transition-colors",
                    bull ? "border-emerald-500/40 bg-emerald-500/15" : "border-rose-500/40 bg-rose-500/15"
                  )}
                >
                  <div className="text-sm font-bold text-white">{sec.sector}</div>
                  <div className={cn("mt-1 text-xl font-extrabold tabular-nums", bull ? "text-emerald-300" : "text-rose-300")}>
                    {formatPercent(sec.change_pct)}
                  </div>
                  <div className="mt-2 flex justify-between text-[11px] text-slate-200 tabular-nums">
                    <span>Adv: {sec.advances}</span>
                    <span>Dec: {sec.declines}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </DashboardCard>
      );
    }

    if (kind === "fii-capital" || kind === "fii-derivative") {
      return (
        <DashboardCard title="Institutional Flow Trend (₹ Crores)">
          <div style={{ width: "100%", height: 320 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={adv.fii_dii_activity}>
                <CartesianGrid stroke="#1b2640" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="date" tick={{ fill: "#8b9bb8", fontSize: 10 }} />
                <YAxis tick={{ fill: "#8b9bb8", fontSize: 10 }} />
                <ReferenceLine y={0} stroke="#64748b" />
                <Tooltip contentStyle={{ backgroundColor: "#0a1120", border: "1px solid #2a3b60", fontSize: "11px" }} />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
                {kind === "fii-capital" ? (
                  <>
                    <Bar dataKey="fii_cash_cr" name="FII Cash (Cr)" fill="#38bdf8" />
                    <Bar dataKey="dii_cash_cr" name="DII Cash (Cr)" fill="#10b981" />
                  </>
                ) : (
                  <Bar dataKey="fii_fno_cr" name="FII Derivative Flow (Cr)" fill="#f59e0b" />
                )}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </DashboardCard>
      );
    }

    if (kind === "fii-participant" || kind === "fii-ls-ratio") {
      const fii = adv.participant_oi.find((p) => p.participant === "FII") ?? adv.participant_oi[0];
      const lsRatio = fii.fut_idx_short > 0 ? fii.fut_idx_long / fii.fut_idx_short : 1;
      return (
        <div className="space-y-2.5">
          {kind === "fii-ls-ratio" && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-sky-500/30 bg-sky-500/10 p-4">
                <div className="text-[10px] uppercase text-sky-300">FII Long / Short Ratio</div>
                <div className="mt-1 text-2xl font-extrabold text-white tabular-nums">{lsRatio.toFixed(2)}</div>
              </div>
              <div className="rounded-lg border border-[#1e2a45] bg-[#0e1628] p-4">
                <div className="text-[10px] uppercase text-emerald-300">FII Index Fut Longs</div>
                <div className="mt-1 text-2xl font-bold text-emerald-400 tabular-nums">{formatCompact(fii.fut_idx_long)}</div>
              </div>
              <div className="rounded-lg border border-[#1e2a45] bg-[#0e1628] p-4">
                <div className="text-[10px] uppercase text-rose-300">FII Index Fut Shorts</div>
                <div className="mt-1 text-2xl font-bold text-rose-400 tabular-nums">{formatCompact(fii.fut_idx_short)}</div>
              </div>
            </div>
          )}
          <DashboardCard title="Participant-wise Open Interest">
            <DataTable
              data={adv.participant_oi}
              rowKey={(r) => r.participant}
              columns={[
                { key: "p", label: "Participant", render: (r) => <span className="font-bold text-white">{r.participant}</span> },
                { key: "l", label: "Fut Long", align: "right", render: (r) => <span className="text-emerald-300">{formatCompact(r.fut_idx_long)}</span> },
                { key: "s", label: "Fut Short", align: "right", render: (r) => <span className="text-rose-300">{formatCompact(r.fut_idx_short)}</span> },
                { key: "n", label: "Fut Net", align: "right", render: (r) => <span className={cn("font-bold", trendColorClass(r.fut_idx_net))}>{formatCompact(r.fut_idx_net)}</span> },
                { key: "c", label: "Call Net", align: "right", render: (r) => formatCompact(r.opt_idx_call_net) },
                { key: "pt", label: "Put Net", align: "right", render: (r) => formatCompact(r.opt_idx_put_net) },
                { key: "b", label: "Bias", align: "right", render: (r) => <Badge variant={r.bias.includes("Bull") ? "bull" : r.bias.includes("Bear") ? "bear" : "warn"}>{r.bias}</Badge> },
              ]}
            />
          </DashboardCard>
        </div>
      );
    }

    // EOD / Buzz
    return (
      <DashboardCard title="EOD SP Analyzer & Buzz Ranking">
        <DataTable
          data={adv.eod_oi_analysis}
          rowKey={(r) => r.symbol}
          searchable
          searchPredicate={(r, q) => r.symbol.toLowerCase().includes(q)}
          columns={[
            { key: "s", label: "Symbol", render: (r) => <span className="font-bold text-white">{r.symbol}</span> },
            { key: "p", label: "Price Chg %", align: "right", render: (r) => <span className={trendColorClass(r.price_change_pct)}>{formatPercent(r.price_change_pct)}</span> },
            { key: "o", label: "SP Chg %", align: "right", render: (r) => <span className={cn("font-bold", trendColorClass(r.oi_change_pct))}>{formatPercent(r.oi_change_pct)}</span> },
            { key: "r", label: "Rollover %", align: "right", render: (r) => `${r.rollover_pct.toFixed(1)}%` },
            { key: "b", label: "Buzz Score", align: "right", render: (r) => <span className="font-bold text-amber-300">{r.buzz_score}</span> },
            { key: "t", label: "Build-up", align: "right", render: (r) => <span className={cn("rounded border px-1.5 py-0.5 text-[10px] font-medium", buildupBadgeClass(r.buildup_type))}>{r.buildup_type}</span> },
          ]}
        />
      </DashboardCard>
    );
  }

  if (payload.dash) {
    const dash = payload.dash as DashboardSummary;
    if (kind === "world-indices") {
      return (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {dash.global_markets.map((g) => (
            <div key={g.symbol} className="rounded-lg border border-[#1e2a45] bg-[#0e1628] p-4">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-white">{g.name}</span>
                <Badge variant={g.status === "OPEN" ? "bull" : "neutral"}>{g.status}</Badge>
              </div>
              <div className="mt-2 text-2xl font-bold text-white tabular-nums">{formatNumber(g.price)}</div>
              <div className={cn("mt-1 text-xs font-semibold tabular-nums", trendColorClass(g.change))}>
                {formatSigned(g.change)} ({formatPercent(g.change_pct)})
              </div>
              <div className="mt-1 text-[10px] uppercase text-slate-500">{g.region}</div>
            </div>
          ))}
        </div>
      );
    }
    return (
      <div className="space-y-2.5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-4">
            <div className="text-[10px] uppercase text-amber-300">India VIX</div>
            <div className="mt-1 text-2xl font-extrabold text-white tabular-nums">{dash.india_vix.value.toFixed(2)}</div>
            <div className={cn("text-xs font-semibold", trendColorClass(dash.india_vix.change))}>
              {formatPercent(dash.india_vix.change_pct)} • {dash.india_vix.regime}
            </div>
          </div>
          {dash.indices.slice(0, 3).map((idx) => (
            <div key={idx.symbol} className="rounded-lg border border-[#1e2a45] bg-[#0e1628] p-4">
              <div className="text-[10px] uppercase text-slate-400">{idx.symbol}</div>
              <div className="mt-1 text-2xl font-bold text-white tabular-nums">{formatNumber(idx.spot_price)}</div>
              <div className={cn("text-xs font-semibold", trendColorClass(idx.change))}>
                {formatPercent(idx.change_pct)} • PCR {idx.pcr.toFixed(2)}
              </div>
            </div>
          ))}
        </div>
        <DashboardCard title="Index vs Intraday SP Trend">
          <OITrendChart data={dash.intraday_chart} height={290} />
        </DashboardCard>
      </div>
    );
  }

  return null;
}

