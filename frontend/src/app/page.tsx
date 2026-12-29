"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, TrendingDown, TrendingUp, Activity, Gauge, Globe } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useMarket } from "@/context/MarketContext";
import { DashboardCard } from "@/components/common/DashboardCard";
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";
import { ErrorState } from "@/components/common/ErrorState";
import { Sparkline } from "@/components/common/Sparkline";
import { OITrendChart } from "@/components/charts/OIChart";
import { Badge } from "@/components/ui/badge";
import {
  buildupBadgeClass,
  formatCompact,
  formatNumber,
  formatPercent,
  formatSigned,
  sentimentColorClass,
  trendColorClass,
} from "@/lib/format";
import { cn } from "@/lib/utils";
import type { DashboardSummary } from "@/types/market";

export default function DashboardPage() {
  const { refreshTick, setMeta, setInstrument } = useMarket();
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<DashboardSummary>("/dashboard");
      setError(null);
      setData(res);
      setMeta(res.meta);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load dashboard.");
    } finally {
      setLoading(false);
    }
  }, [setMeta]);

  useEffect(() => {
    let active = true;
    apiFetch<DashboardSummary>("/dashboard")
      .then((res) => {
        if (!active) return;
        setError(null);
        setData(res);
        setMeta(res.meta);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load dashboard.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [setMeta, refreshTick]);

  if (loading) return <LoadingSkeleton rows={7} />;
  if (error || !data) return <ErrorState message={error || "No dashboard data."} onRetry={load} />;

  const { indices, global_markets, india_vix, market_sentiment, top_gainers, top_losers, activity_summary, intraday_chart } = data;
  const totalBuildup =
    activity_summary.long_buildup_count +
    activity_summary.short_buildup_count +
    activity_summary.short_covering_count +
    activity_summary.long_unwinding_count;

  return (
    <div className="space-y-2.5">
      {/* Header strip */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-white">Market Command Dashboard</h1>
          <p className="text-xs text-slate-400">
            Institutional derivatives overview across NIFTY, BANKNIFTY, FINNIFTY & global cues
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/trending-oi"
            className="inline-flex items-center gap-1 rounded-md border border-sky-500/30 bg-sky-500/10 px-2.5 py-1.5 text-[11px] font-medium text-sky-300 hover:bg-sky-500/20"
          >
            Open Trending OI <ArrowRight className="h-3 w-3" />
          </Link>
          <Link
            href="/option-chain"
            className="inline-flex items-center gap-1 rounded-md border border-[#243456] bg-[#10192e] px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-[#172340]"
          >
            Option Chain <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
      </div>

      {/* Primary Indices Overview */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
        {indices.map((idx) => {
          const isUp = idx.change >= 0;
          return (
            <button
              key={idx.symbol}
              type="button"
              onClick={() => setInstrument(idx.symbol)}
              className="group rounded-lg border border-[#1e2a45] bg-[#0e1628] p-2.5 text-left transition-colors hover:border-sky-500/40 cursor-pointer"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-white">{idx.symbol}</span>
                    <Badge variant={idx.sentiment === "Bullish" ? "bull" : idx.sentiment === "Bearish" ? "bear" : "neutral"}>
                      {idx.sentiment}
                    </Badge>
                  </div>
                  <div className="mt-0.5 text-[10px] text-slate-400">{idx.name}</div>
                </div>
                <Sparkline data={idx.sparkline} positive={isUp} />
              </div>

              <div className="mt-2.5 flex items-baseline justify-between">
                <div className="text-lg font-bold text-white tabular-nums">
                  {formatNumber(idx.spot_price)}
                </div>
                <div className={cn("text-xs font-semibold tabular-nums", trendColorClass(idx.change))}>
                  {formatSigned(idx.change)} ({formatPercent(idx.change_pct)})
                </div>
              </div>

              <div className="mt-2.5 grid grid-cols-3 gap-1 border-t border-[#1e2a45]/80 pt-2 text-[10px]">
                <div>
                  <div className="text-slate-500">PCR</div>
                  <div className="font-semibold text-slate-200 tabular-nums">{idx.pcr.toFixed(2)}</div>
                </div>
                <div>
                  <div className="text-slate-500">Call OI</div>
                  <div className="font-semibold text-rose-300 tabular-nums">{formatCompact(idx.total_call_oi)}</div>
                </div>
                <div className="text-right">
                  <div className="text-slate-500">Put OI</div>
                  <div className="font-semibold text-emerald-300 tabular-nums">{formatCompact(idx.total_put_oi)}</div>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Main Chart + Sentiment & VIX */}
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-3">
        <DashboardCard
          title="NIFTY Intraday Call vs Put OI & Spot"
          subtitle="Tracks simultaneous spot movement against Call/Put open interest shifts"
          className="xl:col-span-2"
        >
          <OITrendChart data={intraday_chart} height={290} />
        </DashboardCard>

        <div className="space-y-2">
          <DashboardCard
            title="Market Sentiment"
            subtitle="Composite score from PCR, breadth & India VIX"
            action={<Gauge className="h-4 w-4 text-sky-400" />}
          >
            <div className="flex items-center justify-between">
              <div>
                <div className={cn("text-2xl font-bold", sentimentColorClass(market_sentiment.label))}>
                  {market_sentiment.label}
                </div>
                <div className="text-[11px] text-slate-400">
                  A/D Ratio: <span className="text-slate-200 font-semibold tabular-nums">{market_sentiment.ad_ratio.toFixed(2)}</span>
                </div>
              </div>
              <div className="text-right">
                <div className="text-3xl font-bold text-white tabular-nums">{market_sentiment.score}</div>
                <div className="text-[10px] uppercase text-slate-500">/ 100 Score</div>
              </div>
            </div>

            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#162038]">
              <div
                className={cn(
                  "h-full transition-all",
                  market_sentiment.score >= 55 ? "bg-emerald-500" : market_sentiment.score <= 45 ? "bg-rose-500" : "bg-amber-400"
                )}
                style={{ width: `${Math.min(100, Math.max(4, market_sentiment.score))}%` }}
              />
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2 text-center text-[11px]">
              <div className="rounded bg-emerald-500/10 border border-emerald-500/20 py-1.5">
                <div className="text-[10px] text-emerald-300/80">Advances</div>
                <div className="font-bold text-emerald-400 tabular-nums">{market_sentiment.advances}</div>
              </div>
              <div className="rounded bg-rose-500/10 border border-rose-500/20 py-1.5">
                <div className="text-[10px] text-rose-300/80">Declines</div>
                <div className="font-bold text-rose-400 tabular-nums">{market_sentiment.declines}</div>
              </div>
              <div className="rounded bg-slate-500/10 border border-slate-500/20 py-1.5">
                <div className="text-[10px] text-slate-400">Unchanged</div>
                <div className="font-bold text-slate-200 tabular-nums">{market_sentiment.unchanged}</div>
              </div>
            </div>
          </DashboardCard>

          <DashboardCard
            title="India VIX & Activity Summary"
            action={<Activity className="h-4 w-4 text-amber-400" />}
          >
            <div className="flex items-center justify-between border-b border-[#1e2a45] pb-2.5">
              <div>
                <div className="text-[10px] uppercase text-slate-400">India VIX</div>
                <div className="text-xl font-bold text-white tabular-nums">{india_vix.value.toFixed(2)}</div>
              </div>
              <div className="text-right">
                <div className={cn("text-xs font-semibold tabular-nums", trendColorClass(india_vix.change))}>
                  {formatSigned(india_vix.change)} ({formatPercent(india_vix.change_pct)})
                </div>
                <Badge variant="neutral" className="mt-1">{india_vix.regime}</Badge>
              </div>
            </div>

            <div className="mt-2.5 grid grid-cols-2 gap-2 text-[11px]">
              <div className="rounded bg-[#0a1222] border border-[#1e2a45] p-2">
                <div className="text-[10px] text-slate-400">Long Build-up</div>
                <div className="text-sm font-bold text-emerald-400 tabular-nums">
                  {activity_summary.long_buildup_count} / {totalBuildup}
                </div>
              </div>
              <div className="rounded bg-[#0a1222] border border-[#1e2a45] p-2">
                <div className="text-[10px] text-slate-400">Short Build-up</div>
                <div className="text-sm font-bold text-rose-400 tabular-nums">
                  {activity_summary.short_buildup_count} / {totalBuildup}
                </div>
              </div>
              <div className="rounded bg-[#0a1222] border border-[#1e2a45] p-2">
                <div className="text-[10px] text-slate-400">Short Covering</div>
                <div className="text-sm font-bold text-sky-400 tabular-nums">
                  {activity_summary.short_covering_count}
                </div>
              </div>
              <div className="rounded bg-[#0a1222] border border-[#1e2a45] p-2">
                <div className="text-[10px] text-slate-400">Long Unwinding</div>
                <div className="text-sm font-bold text-amber-400 tabular-nums">
                  {activity_summary.long_unwinding_count}
                </div>
              </div>
            </div>
          </DashboardCard>
        </div>
      </div>

      {/* Top Gainers / Losers */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <DashboardCard
          title="Top Futures Gainers"
          action={<TrendingUp className="h-4 w-4 text-emerald-400" />}
          bodyClassName="p-0"
        >
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[#0a1222] text-[10px] uppercase text-slate-400">
                <tr>
                  <th className="px-3 py-2 text-left">Symbol</th>
                  <th className="px-3 py-2 text-right">LTP</th>
                  <th className="px-3 py-2 text-right">Chg %</th>
                  <th className="px-3 py-2 text-right">OI Chg %</th>
                  <th className="px-3 py-2 text-right">Build-up</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1e2a45]/60">
                {top_gainers.map((item) => (
                  <tr key={item.symbol} className="hover:bg-[#141f38]/70">
                    <td className="px-3 py-2 font-semibold text-white">{item.symbol}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-slate-200">{formatNumber(item.ltp)}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-emerald-400 font-medium">{formatPercent(item.change_pct)}</td>
                    <td className={cn("px-3 py-2 text-right tabular-nums", trendColorClass(item.oi_change_pct))}>{formatPercent(item.oi_change_pct)}</td>
                    <td className="px-3 py-2 text-right">
                      <span className={cn("rounded border px-1.5 py-0.5 text-[10px] font-medium", buildupBadgeClass(item.buildup_type))}>
                        {item.buildup_type}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </DashboardCard>

        <DashboardCard
          title="Top Futures Losers"
          action={<TrendingDown className="h-4 w-4 text-rose-400" />}
          bodyClassName="p-0"
        >
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[#0a1222] text-[10px] uppercase text-slate-400">
                <tr>
                  <th className="px-3 py-2 text-left">Symbol</th>
                  <th className="px-3 py-2 text-right">LTP</th>
                  <th className="px-3 py-2 text-right">Chg %</th>
                  <th className="px-3 py-2 text-right">OI Chg %</th>
                  <th className="px-3 py-2 text-right">Build-up</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1e2a45]/60">
                {top_losers.map((item) => (
                  <tr key={item.symbol} className="hover:bg-[#141f38]/70">
                    <td className="px-3 py-2 font-semibold text-white">{item.symbol}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-slate-200">{formatNumber(item.ltp)}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-rose-400 font-medium">{formatPercent(item.change_pct)}</td>
                    <td className={cn("px-3 py-2 text-right tabular-nums", trendColorClass(item.oi_change_pct))}>{formatPercent(item.oi_change_pct)}</td>
                    <td className="px-3 py-2 text-right">
                      <span className={cn("rounded border px-1.5 py-0.5 text-[10px] font-medium", buildupBadgeClass(item.buildup_type))}>
                        {item.buildup_type}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </DashboardCard>
      </div>

      {/* Global Market Indicators */}
      <DashboardCard
        title="Global Market Indicators"
        subtitle="International indices, commodities & FX cues"
        action={<Globe className="h-4 w-4 text-sky-400" />}
      >
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 xl:grid-cols-8">
          {global_markets.map((g) => (
            <div key={g.symbol} className="rounded-md border border-[#1e2a45] bg-[#0a1222] p-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-200 truncate">{g.name}</span>
              </div>
              <div className="mt-1 text-xs font-bold text-white tabular-nums">{formatNumber(g.price)}</div>
              <div className={cn("mt-0.5 text-[10px] font-medium tabular-nums", trendColorClass(g.change))}>
                {formatPercent(g.change_pct)}
              </div>
              <div className="mt-1 text-[9px] uppercase text-slate-500">{g.region} • {g.status}</div>
            </div>
          ))}
        </div>
      </DashboardCard>
    </div>
  );
}
