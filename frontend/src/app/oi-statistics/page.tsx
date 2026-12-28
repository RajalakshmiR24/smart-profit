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
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";
import { ErrorState } from "@/components/common/ErrorState";
import { Select } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { formatCompact, formatNumber } from "@/lib/format";
import type { OIStatsResponse, TrendingOIResponse } from "@/types/market";

export default function OIStatisticsPage() {
  const { instruments, setMeta, refreshTick } = useMarket();

  const [mode, setMode] = useState<"live" | "historical">("live");
  const [symbol, setSymbol] = useState("BANKNIFTY");
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expiry, setExpiry] = useState("");
  const [period, setPeriod] = useState("Full day");
  const [showChgOi, setShowChgOi] = useState(false);

  const [query, setQuery] = useState({
    symbol: "BANKNIFTY",
    expiry: "",
    period: "Full day",
    nonce: 0,
  });

  const [stats, setStats] = useState<OIStatsResponse | null>(null);
  const [pcrSeries, setPcrSeries] = useState<TrendingOIResponse["series"]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const qs = buildQuery({ symbol: query.symbol, expiry: query.expiry || undefined });
    const qt = buildQuery({ symbol: query.symbol, expiry: query.expiry || undefined, interval: "5m" });

    Promise.all([
      apiFetch<OIStatsResponse>(`/oi-statistics${qs}`),
      apiFetch<TrendingOIResponse>(`/trending-oi${qt}`),
    ])
      .then(([s, t]) => {
        if (!active) return;
        setError(null);
        setStats(s);
        setPcrSeries(t.series);
        setMeta(s.meta);
        setExpiry((prev) => prev || s.expiry);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load OI Statistics.");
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
    setQuery({ symbol, expiry, period, nonce: Date.now() });
  };

  const inst = instruments.find((i) => i.symbol === symbol);
  const expiries = inst?.expiries ?? (expiry ? [expiry] : []);

  const cumulativeData = stats
    ? [
        {
          label: showChgOi ? "Chg. in OI" : "OI",
          call_oi: showChgOi ? stats.total_call_oi_change : stats.total_call_oi,
          put_oi: showChgOi ? stats.total_put_oi_change : stats.total_put_oi,
        },
      ]
    : [];

  const atmLabel = stats
    ? Number.isInteger(stats.atm_strike)
      ? String(stats.atm_strike)
      : stats.atm_strike.toFixed(0)
    : undefined;

  return (
    <div className="space-y-3">
      {/* Breadcrumb header matching "Oi Stats | Options Analysis" */}
      <div className="flex items-center gap-2 text-sm">
        <h1 className="font-semibold text-white">Oi Stats</h1>
        <span className="text-slate-600">|</span>
        <span className="text-xs text-slate-400">Options Analysis</span>
      </div>

      {/* Filter Bar */}
      <form
        onSubmit={handleGo}
        className="rounded-lg border border-[#1e2a45] bg-[#0e1628] px-4 py-3 shadow-sm"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-2">
            <div className="mb-1.5 text-[11px] font-medium text-slate-400">Mode</div>
            <div className="flex h-8 items-center gap-3 text-xs">
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-200 whitespace-nowrap">
                <input
                  type="radio"
                  name="ois-mode"
                  checked={mode === "live"}
                  onChange={() => setMode("live")}
                  className="accent-[#e53924]"
                />
                <span>Live data</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-200 whitespace-nowrap">
                <input
                  type="radio"
                  name="ois-mode"
                  checked={mode === "historical"}
                  onChange={() => setMode("historical")}
                  className="accent-[#e53924]"
                />
                <span>Historical</span>
              </label>
            </div>
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="ois-symbol" className="mb-1.5 block text-[11px] font-medium text-slate-400">
              Select Name
            </label>
            <Select id="ois-symbol" className="w-full" value={symbol} onChange={(e) => setSymbol(e.target.value)}>
              <option value="NIFTY" className="bg-[#0e1628]">NIFTY</option>
              <option value="BANKNIFTY" className="bg-[#0e1628]">BANKNIFTY</option>
              <option value="FINNIFTY" className="bg-[#0e1628]">FINNIFTY</option>
              <option value="MIDCPNIFTY" className="bg-[#0e1628]">MIDCPNIFTY</option>
            </Select>
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="ois-date" className="mb-1.5 block text-[11px] font-medium text-slate-400">
              Select Date
            </label>
            <Input
              id="ois-date"
              type="date"
              value={selectedDate}
              disabled={mode === "live"}
              onChange={(e) => setSelectedDate(e.target.value)}
            />
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="ois-expiry" className="mb-1.5 block text-[11px] font-medium text-slate-400">
              Select Expiry Date
            </label>
            <Select id="ois-expiry" className="w-full" value={expiry} onChange={(e) => setExpiry(e.target.value)}>
              {expiries.map((exp) => (
                <option key={exp} value={exp} className="bg-[#0e1628]">
                  {exp}
                </option>
              ))}
            </Select>
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="ois-period" className="mb-1.5 block text-[11px] font-medium text-slate-400">
              Select Period
            </label>
            <Select id="ois-period" className="w-full" value={period} onChange={(e) => setPeriod(e.target.value)}>
              <option value="Full day" className="bg-[#0e1628]">Full day</option>
              <option value="Last 15 min" className="bg-[#0e1628]">Last 15 min</option>
              <option value="Last 30 min" className="bg-[#0e1628]">Last 30 min</option>
              <option value="Last 1 hour" className="bg-[#0e1628]">Last 1 hour</option>
              <option value="Last 3 hours" className="bg-[#0e1628]">Last 3 hours</option>
            </Select>
          </div>

          <div className="lg:col-span-2 flex flex-wrap items-center gap-2.5">
            <button
              type="submit"
              className="h-8 rounded-[4px] bg-[#c92a1d] px-4 text-xs font-semibold text-white hover:bg-[#b02216] cursor-pointer"
            >
              Go
            </button>
            <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-300 whitespace-nowrap cursor-pointer">
              <input
                type="checkbox"
                checked={showChgOi}
                onChange={(e) => setShowChgOi(e.target.checked)}
                className="accent-[#e53924]"
              />
              <span>Show Chg. in OI</span>
            </label>
          </div>
        </div>
      </form>

      {/* Right-aligned underlying summary */}
      {stats && (
        <div className="text-right text-[11px] text-slate-400 tabular-nums">
          Underlying: <strong className="text-white">{stats.symbol}</strong> at{" "}
          <strong className="text-white">{formatNumber(stats.spot_price)}</strong> • PCR:{" "}
          <strong className="text-sky-400">{stats.pcr_oi.toFixed(2)}</strong> • Max Pain:{" "}
          <strong className="text-amber-300">{stats.max_pain}</strong> as on{" "}
          {stats.meta.market_session.exchange_time}
        </div>
      )}

      {loading ? (
        <LoadingSkeleton rows={10} />
      ) : error || !stats ? (
        <ErrorState
          message={error || "No OI Statistics available."}
          onRetry={() => setQuery((q) => ({ ...q, nonce: Date.now() }))}
        />
      ) : (
        <>
          {/* Top Row: Cumulative OI (left) + Individual OI (right) */}
          <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
            {/* Cumulative OI Card */}
            <div className="relative rounded-lg border border-[#1e2a45] bg-[#0e1628] p-4 shadow-sm xl:col-span-3">
              <h2 className="mb-3 text-center text-sm font-semibold text-rose-400">
                {showChgOi ? "Cumulative Chg. OI" : "Cumulative OI"}
              </h2>
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-10 select-none">
                <span className="text-xl font-extrabold text-slate-400">Smart Profit</span>
              </div>
              <div style={{ width: "100%", height: 320 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={cumulativeData} margin={{ top: 10, right: 12, left: 0, bottom: 4 }} barGap={2}>
                    <CartesianGrid stroke="#1b2640" strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="label" tick={{ fill: "#8b9bb8", fontSize: 11 }} />
                    <YAxis tickFormatter={(v) => formatCompact(Number(v))} tick={{ fill: "#8b9bb8", fontSize: 10 }} width={58} />
                    <Tooltip
                      contentStyle={{ backgroundColor: "#0a1120", border: "1px solid #2a3b60", fontSize: "11px" }}
                      formatter={(val: number, name: string) => [val.toLocaleString("en-IN"), name]}
                    />
                    <Legend wrapperStyle={{ fontSize: "11px" }} />
                    <Bar dataKey="call_oi" name="Call OI" fill="#4caf50" radius={[2, 2, 0, 0]} maxBarSize={72} />
                    <Bar dataKey="put_oi" name="Put OI" fill="#d92b2b" radius={[2, 2, 0, 0]} maxBarSize={72} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Individual OI Card */}
            <div className="relative rounded-lg border border-[#1e2a45] bg-[#0e1628] p-4 shadow-sm xl:col-span-9">
              <h2 className="mb-3 text-center text-sm font-semibold text-rose-400">
                {showChgOi ? "Individual Chg. in OI" : "Individual OI"}
              </h2>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center opacity-10 select-none">
                <span className="text-2xl font-extrabold text-slate-400">Smart Profit</span>
                <span className="text-xs font-semibold text-slate-400">{stats.symbol}</span>
              </div>
              <div style={{ width: "100%", height: 320 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats.strike_distribution} margin={{ top: 18, right: 12, left: 0, bottom: 4 }} barGap={1}>
                    <CartesianGrid stroke="#1b2640" strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="strike" tick={{ fill: "#8b9bb8", fontSize: 10 }} />
                    <YAxis tickFormatter={(v) => formatCompact(Number(v))} tick={{ fill: "#8b9bb8", fontSize: 10 }} width={60} />
                    <Tooltip
                      contentStyle={{ backgroundColor: "#0a1120", border: "1px solid #2a3b60", fontSize: "11px" }}
                      formatter={(val: number, name: string) => [val.toLocaleString("en-IN"), name]}
                    />
                    <Legend wrapperStyle={{ fontSize: "11px" }} />
                    {atmLabel && (
                      <ReferenceLine
                        x={atmLabel}
                        stroke="#16a34a"
                        strokeDasharray="4 3"
                        label={{ value: "ATM", position: "top", fill: "#16a34a", fontSize: 11, fontWeight: 700 }}
                      />
                    )}
                    <Bar
                      dataKey={showChgOi ? "call_oi_change" : "call_oi"}
                      name="Call OI"
                      fill="#4caf50"
                      radius={[2, 2, 0, 0]}
                      maxBarSize={14}
                    />
                    <Bar
                      dataKey={showChgOi ? "put_oi_change" : "put_oi"}
                      name="Put OI"
                      fill="#d92b2b"
                      radius={[2, 2, 0, 0]}
                      maxBarSize={14}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Bottom Full-Width PCR Chart */}
          <div className="relative rounded-lg border border-[#1e2a45] bg-[#0e1628] p-4 shadow-sm">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-200">PCR Chart</h2>
              <div className="text-sm font-semibold text-slate-300 tabular-nums">
                {stats.symbol} - {stats.expiry}
              </div>
              <button
                type="button"
                onClick={() => setQuery((q) => ({ ...q, nonce: Date.now() }))}
                className="h-7 rounded-[4px] bg-[#c92a1d] px-4 text-xs font-semibold text-white hover:bg-[#b02216] cursor-pointer"
              >
                Refresh
              </button>
            </div>

            <div className="pointer-events-none absolute inset-x-0 top-20 bottom-14 flex flex-col items-center justify-center opacity-15 select-none">
              <span className="text-2xl font-extrabold text-slate-400">Smart Profit</span>
              <span className="text-xs font-semibold text-slate-400">
                {stats.symbol} {stats.expiry}
              </span>
            </div>

            <div style={{ width: "100%", height: 300 }}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={pcrSeries} margin={{ top: 10, right: 14, left: 0, bottom: 4 }}>
                  <CartesianGrid stroke="#1b2640" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="time" tick={{ fill: "#8b9bb8", fontSize: 10 }} />
                  <YAxis
                    yAxisId="pcr"
                    domain={["auto", "auto"]}
                    tick={{ fill: "#0284c7", fontSize: 10 }}
                    width={46}
                  />
                  <YAxis
                    yAxisId="price"
                    orientation="right"
                    domain={["auto", "auto"]}
                    tickFormatter={(v) => formatNumber(Number(v), 0)}
                    tick={{ fill: "#f59e0b", fontSize: 10 }}
                    width={58}
                  />
                  <Tooltip
                    contentStyle={{ backgroundColor: "#0a1120", border: "1px solid #2a3b60", borderRadius: "6px", fontSize: "11px" }}
                    formatter={(val: number, name: string) =>
                      name === "PCR" ? [val.toFixed(2), "PCR"] : [formatNumber(val, 1), "Price"]
                    }
                  />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  <Line
                    yAxisId="pcr"
                    type="monotone"
                    dataKey="pcr"
                    name="PCR"
                    stroke="#0284c7"
                    strokeWidth={2}
                    dot={false}
                    activeDot={{ r: 4 }}
                  />
                  <Line
                    yAxisId="price"
                    type="monotone"
                    dataKey="spot_price"
                    name="Price"
                    stroke="#f59e0b"
                    strokeWidth={1.6}
                    dot={false}
                    activeDot={{ r: 4 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
