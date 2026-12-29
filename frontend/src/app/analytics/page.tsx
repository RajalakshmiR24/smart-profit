"use client";

import React, { useCallback, useEffect, useState } from "react";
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
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";
import { ErrorState } from "@/components/common/ErrorState";
import { PayoffChart, StraddleIntradayChart } from "@/components/charts/StraddleChart";
import { Badge } from "@/components/ui/badge";
import { Tabs } from "@/components/ui/tabs";
import { buildupBadgeClass, formatCompact, formatNumber, formatPercent, trendColorClass } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AnalyticsSuiteResponse } from "@/types/market";

type AnalyticsTab = "straddle" | "participants" | "fii_dii" | "eod" | "iv" | "breadth";

export default function AdvancedAnalyticsPage() {
  const { instrument, expiry, refreshTick, setMeta } = useMarket();
  const [tab, setTab] = useState<AnalyticsTab>("straddle");
  const [data, setData] = useState<AnalyticsSuiteResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const q = buildQuery({ symbol: instrument, expiry });
      const res = await apiFetch<AnalyticsSuiteResponse>(`/analytics${q}`);
      setError(null);
      setData(res);
      setMeta(res.meta);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load analytics suite.");
    } finally {
      setLoading(false);
    }
  }, [instrument, expiry, setMeta]);

  useEffect(() => {
    let active = true;
    const q = buildQuery({ symbol: instrument, expiry });
    apiFetch<AnalyticsSuiteResponse>(`/analytics${q}`)
      .then((res) => {
        if (!active) return;
        setError(null);
        setData(res);
        setMeta(res.meta);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load analytics suite.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [instrument, expiry, setMeta, refreshTick]);

  if (loading) return <LoadingSkeleton rows={7} />;
  if (error || !data) return <ErrorState message={error || "No analytics data."} onRetry={load} />;

  const { straddle_strangle, participant_oi, fii_dii_activity, eod_oi_analysis, active_strikes_iv, market_breadth } = data;

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-white">Advanced Analytics — {data.symbol}</h1>
          <p className="text-xs text-slate-400">
            Straddle/Strangle charts, Participant-wise SP, FII/DII flows, EOD SP Analyzer, Active Strike IV & Market Breadth
          </p>
        </div>

        <Tabs
          value={tab}
          onChange={setTab}
          items={[
            { value: "straddle", label: "Straddle / Strangle" },
            { value: "participants", label: "Participant SP" },
            { value: "fii_dii", label: "FII / DII" },
            { value: "eod", label: "EOD SP Buzz" },
            { value: "iv", label: "Active Strike IV" },
            { value: "breadth", label: "Market Breadth" },
          ]}
        />
      </div>

      {tab === "straddle" && (
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-lg border border-[#1e2a45] bg-[#0e1628] p-3">
              <div className="text-[10px] uppercase text-slate-400">ATM Straddle ({straddle_strangle.atm_strike})</div>
              <div className="mt-1 text-xl font-bold text-sky-400 tabular-nums">₹{formatNumber(straddle_strangle.straddle_premium)}</div>
              <div className="text-[10px] text-slate-400">Expected move: ±{straddle_strangle.expected_move_pct}%</div>
            </div>
            <div className="rounded-lg border border-[#1e2a45] bg-[#0e1628] p-3">
              <div className="text-[10px] uppercase text-slate-400">Strangle ({straddle_strangle.strangle_strikes.join(" / ")})</div>
              <div className="mt-1 text-xl font-bold text-emerald-400 tabular-nums">₹{formatNumber(straddle_strangle.strangle_premium)}</div>
            </div>
            <div className="rounded-lg border border-[#1e2a45] bg-[#0e1628] p-3">
              <div className="text-[10px] uppercase text-slate-400">Upper Breakeven</div>
              <div className="mt-1 text-xl font-bold text-white tabular-nums">{formatNumber(straddle_strangle.upper_breakeven)}</div>
            </div>
            <div className="rounded-lg border border-[#1e2a45] bg-[#0e1628] p-3">
              <div className="text-[10px] uppercase text-slate-400">Lower Breakeven</div>
              <div className="mt-1 text-xl font-bold text-white tabular-nums">{formatNumber(straddle_strangle.lower_breakeven)}</div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
            <DashboardCard title="Intraday Straddle & Strangle Premium">
              <StraddleIntradayChart data={straddle_strangle.intraday_curve} height={290} />
            </DashboardCard>
            <DashboardCard title="Expiry Payoff Visualization (Short Strategies)">
              <PayoffChart data={straddle_strangle.payoff_curve} height={290} />
            </DashboardCard>
          </div>
        </div>
      )}

      {tab === "participants" && (
        <DashboardCard title="Participant-wise Open Interest" subtitle="Net index futures, options & stock futures positioning">
          <div className="overflow-x-auto">
            <table className="w-full text-xs tabular-nums">
              <thead className="bg-[#0a1222] text-[10px] uppercase text-slate-400">
                <tr>
                  <th className="px-3 py-2 text-left">Participant</th>
                  <th className="px-3 py-2 text-right">Fut Idx Long</th>
                  <th className="px-3 py-2 text-right">Fut Idx Short</th>
                  <th className="px-3 py-2 text-right">Fut Idx Net</th>
                  <th className="px-3 py-2 text-right">Call Opt Net</th>
                  <th className="px-3 py-2 text-right">Put Opt Net</th>
                  <th className="px-3 py-2 text-right">Fut Stock Net</th>
                  <th className="px-3 py-2 text-right">Bias</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1e2a45]/60">
                {participant_oi.map((p) => (
                  <tr key={p.participant} className="hover:bg-[#141f38]/70">
                    <td className="px-3 py-2.5 font-bold text-white">{p.participant}</td>
                    <td className="px-3 py-2.5 text-right text-emerald-300">{formatCompact(p.fut_idx_long)}</td>
                    <td className="px-3 py-2.5 text-right text-rose-300">{formatCompact(p.fut_idx_short)}</td>
                    <td className={cn("px-3 py-2.5 text-right font-bold", trendColorClass(p.fut_idx_net))}>{formatCompact(p.fut_idx_net)}</td>
                    <td className={cn("px-3 py-2.5 text-right", trendColorClass(p.opt_idx_call_net))}>{formatCompact(p.opt_idx_call_net)}</td>
                    <td className={cn("px-3 py-2.5 text-right", trendColorClass(p.opt_idx_put_net))}>{formatCompact(p.opt_idx_put_net)}</td>
                    <td className={cn("px-3 py-2.5 text-right", trendColorClass(p.fut_stk_net))}>{formatCompact(p.fut_stk_net)}</td>
                    <td className="px-3 py-2.5 text-right">
                      <Badge variant={p.bias.includes("Bull") ? "bull" : p.bias.includes("Bear") ? "bear" : "warn"}>{p.bias}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </DashboardCard>
      )}

      {tab === "fii_dii" && (
        <DashboardCard title="FII / DII Cash & F&O Activity (₹ Crores)">
          <div style={{ width: "100%", height: 320 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={fii_dii_activity} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                <CartesianGrid stroke="#1b2640" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="date" tick={{ fill: "#8b9bb8", fontSize: 10 }} axisLine={{ stroke: "#1e2a45" }} tickLine={false} />
                <YAxis tick={{ fill: "#8b9bb8", fontSize: 10 }} axisLine={false} tickLine={false} width={56} />
                <ReferenceLine y={0} stroke="#64748b" />
                <Tooltip contentStyle={{ backgroundColor: "#0a1120", border: "1px solid #2a3b60", borderRadius: "6px", fontSize: "11px" }} />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
                <Bar dataKey="fii_cash_cr" name="FII Cash (Cr)" fill="#38bdf8" radius={[2, 2, 0, 0]} />
                <Bar dataKey="dii_cash_cr" name="DII Cash (Cr)" fill="#10b981" radius={[2, 2, 0, 0]} />
                <Bar dataKey="fii_fno_cr" name="FII F&O (Cr)" fill="#f59e0b" radius={[2, 2, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </DashboardCard>
      )}

      {tab === "eod" && (
        <DashboardCard title="EOD SP Analyzer & Market Buzz" subtitle="Highest conviction end-of-day SP build-ups ranked by Buzz Score">
          <div className="overflow-x-auto">
            <table className="w-full text-xs tabular-nums">
              <thead className="bg-[#0a1222] text-[10px] uppercase text-slate-400">
                <tr>
                  <th className="px-3 py-2 text-left">Symbol</th>
                  <th className="px-3 py-2 text-right">Price Chg %</th>
                  <th className="px-3 py-2 text-right">SP Chg %</th>
                  <th className="px-3 py-2 text-right">Rollover %</th>
                  <th className="px-3 py-2 text-right">Volume</th>
                  <th className="px-3 py-2 text-right">Buzz Score</th>
                  <th className="px-3 py-2 text-right">Build-up</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1e2a45]/60">
                {eod_oi_analysis.map((row) => (
                  <tr key={row.symbol} className="hover:bg-[#141f38]/70">
                    <td className="px-3 py-2 font-bold text-white">{row.symbol}</td>
                    <td className={cn("px-3 py-2 text-right font-medium", trendColorClass(row.price_change_pct))}>{formatPercent(row.price_change_pct)}</td>
                    <td className={cn("px-3 py-2 text-right font-bold", trendColorClass(row.oi_change_pct))}>{formatPercent(row.oi_change_pct)}</td>
                    <td className="px-3 py-2 text-right text-sky-300">{row.rollover_pct.toFixed(1)}%</td>
                    <td className="px-3 py-2 text-right text-slate-300">{formatCompact(row.volume)}</td>
                    <td className="px-3 py-2 text-right font-bold text-amber-300">{row.buzz_score}</td>
                    <td className="px-3 py-2 text-right">
                      <span className={cn("rounded border px-1.5 py-0.5 text-[10px] font-medium", buildupBadgeClass(row.buildup_type))}>
                        {row.buildup_type}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </DashboardCard>
      )}

      {tab === "iv" && (
        <DashboardCard title="Active Strike IV Smile & Skew" subtitle="Compare Call IV vs Put IV across active strikes">
          <div style={{ width: "100%", height: 320 }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={active_strikes_iv} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                <CartesianGrid stroke="#1b2640" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="strike_price" tick={{ fill: "#8b9bb8", fontSize: 10 }} axisLine={{ stroke: "#1e2a45" }} tickLine={false} />
                <YAxis tick={{ fill: "#8b9bb8", fontSize: 10 }} axisLine={false} tickLine={false} width={48} domain={["auto", "auto"]} />
                <Tooltip contentStyle={{ backgroundColor: "#0a1120", border: "1px solid #2a3b60", borderRadius: "6px", fontSize: "11px" }} />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
                <Line type="monotone" dataKey="ce_iv" name="Call IV (%)" stroke="#ef4444" strokeWidth={2} dot={{ r: 2 }} />
                <Line type="monotone" dataKey="pe_iv" name="Put IV (%)" stroke="#10b981" strokeWidth={2} dot={{ r: 2 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </DashboardCard>
      )}

      {tab === "breadth" && (
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3">
              <div className="text-[10px] uppercase text-emerald-300">Advances / Declines</div>
              <div className="mt-1 text-xl font-bold text-white tabular-nums">{market_breadth.advances} / {market_breadth.declines}</div>
            </div>
            <div className="rounded-lg border border-[#1e2a45] bg-[#0e1628] p-3">
              <div className="text-[10px] uppercase text-slate-400">A/D Ratio</div>
              <div className="mt-1 text-xl font-bold text-emerald-400 tabular-nums">{market_breadth.ad_ratio.toFixed(2)}</div>
            </div>
            <div className="rounded-lg border border-[#1e2a45] bg-[#0e1628] p-3">
              <div className="text-[10px] uppercase text-slate-400">Above 20 DMA</div>
              <div className="mt-1 text-xl font-bold text-sky-400 tabular-nums">{market_breadth.above_20dma_pct}%</div>
            </div>
            <div className="rounded-lg border border-[#1e2a45] bg-[#0e1628] p-3">
              <div className="text-[10px] uppercase text-slate-400">Above 50 DMA</div>
              <div className="mt-1 text-xl font-bold text-sky-300 tabular-nums">{market_breadth.above_50dma_pct}%</div>
            </div>
          </div>

          <DashboardCard title="Sectoral Breadth">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              {market_breadth.sector_breadth.map((s) => (
                <div key={s.sector} className="rounded-md border border-[#1e2a45] bg-[#0a1222] p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white">{s.sector}</span>
                    <span className={cn("text-xs font-semibold tabular-nums", trendColorClass(s.change_pct))}>
                      {formatPercent(s.change_pct)}
                    </span>
                  </div>
                  <div className="mt-2 flex justify-between text-[11px] tabular-nums">
                    <span className="text-emerald-400">Adv: {s.advances}</span>
                    <span className="text-rose-400">Dec: {s.declines}</span>
                  </div>
                </div>
              ))}
            </div>
          </DashboardCard>
        </div>
      )}
    </div>
  );
}
