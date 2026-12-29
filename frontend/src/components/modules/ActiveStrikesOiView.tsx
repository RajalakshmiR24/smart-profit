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
import { formatCompact } from "@/lib/format";
import type { TrendingOIResponse } from "@/types/market";
import { getDefaultMarketMode, getDefaultTradingDate } from "@/lib/marketMode";

export function ActiveStrikesOiView() {
  const { setMeta, refreshTick } = useMarket();
  const [mode, setMode] = useState<"live" | "historical">(getDefaultMarketMode);
  const [symbol, setSymbol] = useState("BANKNIFTY");
  const [selectedDate, setSelectedDate] = useState(getDefaultTradingDate);
  const [interval, setInterval] = useState("5m");
  const [query, setQuery] = useState({ symbol: "BANKNIFTY", interval: "5m", nonce: 0 });
  const [data, setData] = useState<TrendingOIResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiFetch<TrendingOIResponse>(`/trending-oi${buildQuery({ symbol: query.symbol, interval: query.interval })}`)
      .then((res) => {
        if (!active) return;
        setError(null);
        setData(res);
        setMeta(res.meta);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load Active Strike SP.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [query, refreshTick, setMeta]);

  const handleGo = (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setQuery({ symbol, interval, nonce: Date.now() });
  };

  const chartData = (data?.series ?? []).map((p) => {
    const sentPct = p.call_oi_change !== 0 ? Math.max(-60, Math.min(240, ((p.put_oi_change - p.call_oi_change) / Math.max(1, Math.abs(p.call_oi_change))) * 100)) : 0;
    return {
      time: p.time,
      call_chg: Math.max(0, p.call_oi_change),
      put_chg: Math.max(0, p.put_oi_change),
      sentiment_pct: Number(sentPct.toFixed(1)),
    };
  });

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 text-sm">
        <h1 className="font-semibold text-white">Active Strike Sp</h1>
        <span className="text-slate-600">|</span>
        <span className="text-xs text-slate-400">Options Analysis</span>
      </div>

      <form onSubmit={handleGo} className="rounded-lg border border-[#1e2a45] bg-[#0e1628] px-3 py-2 shadow-sm">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-2">
            <div className="mb-1.5 text-[11px] font-medium text-slate-400">Mode</div>
            <div className="flex h-8 items-center gap-3 text-xs">
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-200"><input type="radio" name="asoi-mode" checked={mode === "live"} onChange={() => setMode("live")} className="accent-[#e53924]" /> Live data</label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-200"><input type="radio" name="asoi-mode" checked={mode === "historical"} onChange={() => setMode("historical")} className="accent-[#e53924]" /> Historical</label>
            </div>
          </div>
          <div className="lg:col-span-3">
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Name</label>
            <Select className="w-full" value={symbol} onChange={(e) => setSymbol(e.target.value)}>
              <option value="NIFTY" className="bg-[#0e1628]">NIFTY</option>
              <option value="BANKNIFTY" className="bg-[#0e1628]">BANKNIFTY</option>
              <option value="FINNIFTY" className="bg-[#0e1628]">FINNIFTY</option>
            </Select>
          </div>
          <div className="lg:col-span-3">
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Date</label>
            <Input type="date" value={selectedDate} disabled={mode === "live"} onChange={(e) => setSelectedDate(e.target.value)} />
          </div>
          <div className="lg:col-span-3">
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Time Interval</label>
            <Select className="w-full" value={interval} onChange={(e) => setInterval(e.target.value)}>
              <option value="1m" className="bg-[#0e1628]">1 min</option>
              <option value="3m" className="bg-[#0e1628]">3 min</option>
              <option value="5m" className="bg-[#0e1628]">5 min</option>
              <option value="15m" className="bg-[#0e1628]">15 min</option>
            </Select>
          </div>
          <div className="lg:col-span-1">
            <div className="mb-1.5 text-[11px] font-medium text-slate-400">Action</div>
            <button type="submit" className="h-8 w-full rounded-[4px] bg-[#c92a1d] px-3 text-xs font-semibold text-white hover:bg-[#b02216] cursor-pointer">Go</button>
          </div>
        </div>
      </form>

      {loading ? <LoadingSkeleton rows={8} /> : error || !data ? <ErrorState message={error || "No data."} /> : (
        <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
          <div className="relative rounded-lg border border-[#1e2a45] bg-[#0e1628] p-4 shadow-sm">
            <h2 className="mb-3 text-center text-sm font-semibold text-rose-400">Active Strike Change in SP</h2>
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-15 select-none">
              <span className="text-xl font-extrabold text-slate-400">Smart Profit</span>
            </div>
            <div style={{ width: "100%", height: 340 }}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid stroke="#1b2640" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="time" tick={{ fill: "#8b9bb8", fontSize: 10 }} />
                  <YAxis tickFormatter={(v) => formatCompact(Number(v))} tick={{ fill: "#8b9bb8", fontSize: 10 }} width={58} />
                  <Tooltip contentStyle={{ backgroundColor: "#0a1120", border: "1px solid #2a3b60", fontSize: "11px" }} />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  <Line type="monotone" dataKey="call_chg" name="Call SP" stroke="#4caf50" strokeWidth={2} dot={{ r: 2 }} />
                  <Line type="monotone" dataKey="put_chg" name="Put SP" stroke="#c92a2a" strokeWidth={2} dot={{ r: 2 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="relative rounded-lg border border-[#1e2a45] bg-[#0e1628] p-4 shadow-sm">
            <h2 className="mb-3 text-center text-sm font-semibold text-rose-400">Active Strike Sentiment %</h2>
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-15 select-none">
              <span className="text-xl font-extrabold text-slate-400">Smart Profit</span>
            </div>
            <div style={{ width: "100%", height: 340 }}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid stroke="#1b2640" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="time" tick={{ fill: "#8b9bb8", fontSize: 10 }} />
                  <YAxis tickFormatter={(v) => `${v} %`} tick={{ fill: "#8b9bb8", fontSize: 10 }} width={52} />
                  <Tooltip contentStyle={{ backgroundColor: "#0a1120", border: "1px solid #2a3b60", fontSize: "11px" }} formatter={(v: number) => [`${v}%`, "Sentiment %"]} />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  <Line type="monotone" dataKey="sentiment_pct" name="Sentiment %" stroke="#0284c7" strokeWidth={2} dot={{ r: 2 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

