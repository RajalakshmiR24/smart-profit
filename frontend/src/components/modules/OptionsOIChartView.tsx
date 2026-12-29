"use client";

import React, { useEffect, useState } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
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
import type { OptionStrikeAnalysisResponse } from "@/components/modules/OptionsOIAnalysisView";

export function OptionsOIChartView() {
  const { setMeta, refreshTick } = useMarket();
  const [mode, setMode] = useState<"live" | "historical">("live");
  const [symbol, setSymbol] = useState("BANKNIFTY");
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expiry, setExpiry] = useState("");
  const [strikePrice, setStrikePrice] = useState<string>("");
  const [interval, setInterval] = useState("5m");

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
        if (active) setError(err instanceof Error ? err.message : "Failed to load Options OI Chart.");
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
        <h1 className="font-semibold text-white">Oi Chart</h1>
        <span className="text-slate-600">|</span>
        <span className="text-xs text-slate-400">Options Analysis</span>
      </div>

      <form onSubmit={handleGo} className="rounded-lg border border-[#1e2a45] bg-[#0e1628] px-3 py-2 shadow-sm">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-2">
            <div className="mb-1.5 text-[11px] font-medium text-slate-400">Mode</div>
            <div className="flex h-8 items-center gap-3 text-xs">
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-200 whitespace-nowrap">
                <input type="radio" name="ooc-mode" checked={mode === "live"} onChange={() => setMode("live")} className="accent-[#e53924]" />
                <span>Live data</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-200 whitespace-nowrap">
                <input type="radio" name="ooc-mode" checked={mode === "historical"} onChange={() => setMode("historical")} className="accent-[#e53924]" />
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

          <div className="lg:col-span-2">
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Time Interval</label>
            <Select className="w-full" value={interval} onChange={(e) => setInterval(e.target.value)}>
              <option value="1m" className="bg-[#0e1628]">1 min</option>
              <option value="3m" className="bg-[#0e1628]">3 min</option>
              <option value="5m" className="bg-[#0e1628]">5 min</option>
              <option value="15m" className="bg-[#0e1628]">15 min</option>
              <option value="30m" className="bg-[#0e1628]">30 min</option>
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

      {loading ? (
        <LoadingSkeleton rows={9} />
      ) : error || !data ? (
        <ErrorState message={error || "No Options OI Chart data."} onRetry={() => setQuery((q) => ({ ...q, nonce: Date.now() }))} />
      ) : (
        <div className="space-y-2">
          {/* Top Full-Width Call vs Put OI Analysis */}
          <div className="relative rounded-lg border border-[#1e2a45] bg-[#0e1628] p-4 shadow-sm">
            <h2 className="mb-3 text-center text-sm font-semibold text-rose-400">Call Vs. Put Oi Analysis</h2>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center opacity-15 select-none">
              <div className="text-2xl font-extrabold text-slate-400">Smart Profit</div>
              <div className="text-xs font-semibold text-slate-400">{data.symbol} {data.strike_price}</div>
            </div>
            <div style={{ width: "100%", height: 290 }}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.chart_series}>
                  <CartesianGrid stroke="#1b2640" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="time" tick={{ fill: "#8b9bb8", fontSize: 10 }} />
                  <YAxis tickFormatter={(v) => formatCompact(Number(v))} tick={{ fill: "#8b9bb8", fontSize: 10 }} width={60} />
                  <Tooltip contentStyle={{ backgroundColor: "#0a1120", border: "1px solid #2a3b60", fontSize: "11px" }} />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  <Line type="monotone" dataKey="call_oi" name="Call OI" stroke="#22a03c" strokeWidth={2} dot={{ r: 2 }} />
                  <Line type="monotone" dataKey="put_oi" name="Put OI" stroke="#c92a2a" strokeWidth={2} dot={{ r: 2 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Bottom 2 Dual-Axis Charts: Call Oi Analysis | Put Oi Analysis */}
          <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
            <div className="relative rounded-lg border border-[#1e2a45] bg-[#0e1628] p-4 shadow-sm">
              <h3 className="mb-3 text-center text-sm font-semibold text-rose-400">Call Oi Analysis</h3>
              <div style={{ width: "100%", height: 260 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data.chart_series}>
                    <CartesianGrid stroke="#1b2640" strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="time" tick={{ fill: "#8b9bb8", fontSize: 10 }} />
                    <YAxis yAxisId="oi" tickFormatter={(v) => formatCompact(Number(v))} tick={{ fill: "#8b9bb8", fontSize: 10 }} width={56} />
                    <YAxis yAxisId="ltp" orientation="right" tickFormatter={(v) => formatNumber(Number(v), 0)} tick={{ fill: "#f59e0b", fontSize: 10 }} width={46} />
                    <Tooltip contentStyle={{ backgroundColor: "#0a1120", border: "1px solid #2a3b60", fontSize: "11px" }} />
                    <Legend wrapperStyle={{ fontSize: "11px" }} />
                    <Line yAxisId="oi" type="monotone" dataKey="call_oi" name="Call OI" stroke="#22a03c" strokeWidth={2} dot={{ r: 1.5 }} />
                    <Line yAxisId="ltp" type="monotone" dataKey="call_ltp" name="Call LTP" stroke="#f59e0b" strokeWidth={2} dot={{ r: 1.5 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="relative rounded-lg border border-[#1e2a45] bg-[#0e1628] p-4 shadow-sm">
              <h3 className="mb-3 text-center text-sm font-semibold text-rose-400">Put Oi Analysis</h3>
              <div style={{ width: "100%", height: 260 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data.chart_series}>
                    <CartesianGrid stroke="#1b2640" strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="time" tick={{ fill: "#8b9bb8", fontSize: 10 }} />
                    <YAxis yAxisId="oi" tickFormatter={(v) => formatCompact(Number(v))} tick={{ fill: "#8b9bb8", fontSize: 10 }} width={56} />
                    <YAxis yAxisId="ltp" orientation="right" tickFormatter={(v) => formatNumber(Number(v), 0)} tick={{ fill: "#f59e0b", fontSize: 10 }} width={46} />
                    <Tooltip contentStyle={{ backgroundColor: "#0a1120", border: "1px solid #2a3b60", fontSize: "11px" }} />
                    <Legend wrapperStyle={{ fontSize: "11px" }} />
                    <Line yAxisId="oi" type="monotone" dataKey="put_oi" name="Put OI" stroke="#c92a2a" strokeWidth={2} dot={{ r: 1.5 }} />
                    <Line yAxisId="ltp" type="monotone" dataKey="put_ltp" name="Put LTP" stroke="#f59e0b" strokeWidth={2} dot={{ r: 1.5 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

