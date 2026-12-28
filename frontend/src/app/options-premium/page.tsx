"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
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
import { formatNumber } from "@/lib/format";
import type { PremiumAnalysisResponse } from "@/types/market";

export default function OptionsPremiumPage() {
  const { instruments, setMeta, refreshTick } = useMarket();

  const [mode, setMode] = useState<"live" | "historical">("live");
  const [symbol, setSymbol] = useState("BANKNIFTY");
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expiry, setExpiry] = useState("");
  const [nearCount, setNearCount] = useState(10);
  const [showLtp, setShowLtp] = useState(false);

  const [query, setQuery] = useState({
    symbol: "BANKNIFTY",
    expiry: "",
    nearCount: 10,
    nonce: 0,
  });

  const [data, setData] = useState<PremiumAnalysisResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const qs = buildQuery({ symbol: query.symbol, expiry: query.expiry || undefined });
    apiFetch<PremiumAnalysisResponse>(`/options-premium${qs}`)
      .then((res) => {
        if (!active) return;
        setError(null);
        setData(res);
        setMeta(res.meta);
        setExpiry((prev) => prev || res.expiry);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load Options Premium.");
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
    setQuery({ symbol, expiry, nearCount, nonce: Date.now() });
  };

  const inst = instruments.find((i) => i.symbol === symbol);
  const expiries = inst?.expiries ?? (expiry ? [expiry] : []);

  const chartData = useMemo(() => {
    if (!data) return [];
    const atmIdx = Math.max(
      0,
      data.rows.findIndex((r) => r.is_atm)
    );
    const lo = Math.max(0, atmIdx - query.nearCount);
    const hi = Math.min(data.rows.length, atmIdx + query.nearCount + 1);
    return data.rows.slice(lo, hi).map((r) => {
      const ceIntrinsic = Math.max(0, data.spot_price - r.strike);
      const peIntrinsic = Math.max(0, r.strike - data.spot_price);
      const ceTimeVal = Math.max(0, Number((r.ce_ltp - ceIntrinsic).toFixed(2)));
      const peTimeVal = Math.max(0, Number((r.pe_ltp - peIntrinsic).toFixed(2)));
      return {
        strike: String(r.strike),
        callVal: showLtp ? r.ce_ltp : ceTimeVal,
        putVal: showLtp ? r.pe_ltp : peTimeVal,
        isAtm: r.is_atm,
      };
    });
  }, [data, query.nearCount, showLtp]);

  const atmLabel = data ? String(data.atm_strike) : undefined;

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-sm">
        <h1 className="font-semibold text-white">Options Premium</h1>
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
                  name="op-mode"
                  checked={mode === "live"}
                  onChange={() => setMode("live")}
                  className="accent-[#e53924]"
                />
                <span>Live data</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-200 whitespace-nowrap">
                <input
                  type="radio"
                  name="op-mode"
                  checked={mode === "historical"}
                  onChange={() => setMode("historical")}
                  className="accent-[#e53924]"
                />
                <span>Historical</span>
              </label>
            </div>
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="op-symbol" className="mb-1.5 block text-[11px] font-medium text-slate-400">
              Select Name
            </label>
            <Select id="op-symbol" className="w-full" value={symbol} onChange={(e) => setSymbol(e.target.value)}>
              <option value="NIFTY" className="bg-[#0e1628]">NIFTY</option>
              <option value="BANKNIFTY" className="bg-[#0e1628]">BANKNIFTY</option>
              <option value="FINNIFTY" className="bg-[#0e1628]">FINNIFTY</option>
              <option value="MIDCPNIFTY" className="bg-[#0e1628]">MIDCPNIFTY</option>
            </Select>
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="op-date" className="mb-1.5 block text-[11px] font-medium text-slate-400">
              Select Date
            </label>
            <Input
              id="op-date"
              type="date"
              value={selectedDate}
              disabled={mode === "live"}
              onChange={(e) => setSelectedDate(e.target.value)}
            />
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="op-expiry" className="mb-1.5 block text-[11px] font-medium text-slate-400">
              Select Expiry Date
            </label>
            <Select id="op-expiry" className="w-full" value={expiry} onChange={(e) => setExpiry(e.target.value)}>
              {expiries.map((exp) => (
                <option key={exp} value={exp} className="bg-[#0e1628]">
                  {exp}
                </option>
              ))}
            </Select>
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="op-strikes" className="mb-1.5 block text-[11px] font-medium text-slate-400">
              Show Strikes
            </label>
            <Select
              id="op-strikes"
              className="w-full"
              value={String(nearCount)}
              onChange={(e) => setNearCount(Number(e.target.value))}
            >
              <option value="5" className="bg-[#0e1628]">Near ATM 5 Strikes</option>
              <option value="8" className="bg-[#0e1628]">Near ATM 8 Strikes</option>
              <option value="10" className="bg-[#0e1628]">Near ATM 10 Strikes</option>
              <option value="12" className="bg-[#0e1628]">Near ATM 12 Strikes</option>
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
                checked={showLtp}
                onChange={(e) => setShowLtp(e.target.checked)}
                className="accent-[#e53924]"
              />
              <span>Show LTP</span>
            </label>
          </div>
        </div>
      </form>

      {data && (
        <div className="text-right text-[11px] text-slate-400 tabular-nums">
          Underlying: <strong className="text-white">{data.symbol}</strong> at{" "}
          <strong className="text-white">{formatNumber(data.spot_price)}</strong> • ATM Straddle:{" "}
          <strong className="text-sky-400">₹{formatNumber(data.atm_straddle_premium)}</strong> as on{" "}
          {data.meta.market_session.exchange_time}
        </div>
      )}

      {loading ? (
        <LoadingSkeleton rows={9} />
      ) : error || !data ? (
        <ErrorState
          message={error || "No Options Premium data."}
          onRetry={() => setQuery((q) => ({ ...q, nonce: Date.now() }))}
        />
      ) : (
        <div className="relative rounded-lg border border-[#1e2a45] bg-[#0e1628] p-4 shadow-sm">
          <h2 className="mb-3 text-center text-sm font-semibold text-rose-400">
            {showLtp ? "Individual Options LTP" : "Individual Options Premium Left"}
          </h2>

          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center opacity-15 select-none">
            <span className="text-2xl font-extrabold text-slate-400">Smart Profit</span>
            <span className="text-xs font-semibold text-slate-400">{data.symbol}</span>
          </div>

          <div style={{ width: "100%", height: 420 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 24, right: 16, left: 0, bottom: 8 }} barGap={2}>
                <CartesianGrid stroke="#1b2640" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="strike" tick={{ fill: "#8b9bb8", fontSize: 10 }} />
                <YAxis tick={{ fill: "#8b9bb8", fontSize: 10 }} width={48} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0a1120",
                    border: "1px solid #2a3b60",
                    borderRadius: "6px",
                    fontSize: "11px",
                  }}
                  formatter={(val: number, name: string) => [`₹${formatNumber(val)}`, name]}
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
                <Bar dataKey="callVal" name="Call Premium" fill="#4caf50" radius={[2, 2, 0, 0]} maxBarSize={24} />
                <Bar dataKey="putVal" name="Put Premium" fill="#d92b2b" radius={[2, 2, 0, 0]} maxBarSize={24} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  );
}
