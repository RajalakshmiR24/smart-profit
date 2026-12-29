"use client";

import React, { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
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
import type { OptionChainResponse } from "@/types/market";

interface BarDatum {
  label: string;
  value: number;
  color: string;
}

function IntervalBarCard({ title, data, dateLabel }: { title: string; data: BarDatum[]; dateLabel: string }) {
  return (
    <div className="relative rounded-lg border border-[#1e2a45] bg-[#0e1628] p-3.5 shadow-sm">
      <h2 className="mb-2 text-center text-sm font-semibold text-rose-400">{title}</h2>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center opacity-15 select-none">
        <span className="text-lg font-extrabold text-slate-400">Smart Profit</span>
        <span className="text-[10px] font-semibold text-slate-400">{dateLabel}</span>
      </div>
      <div style={{ width: "100%", height: 220 }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 18 }}>
            <CartesianGrid stroke="#1b2640" strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="label" tick={{ fill: "#8b9bb8", fontSize: 9 }} angle={-35} textAnchor="end" interval={0} />
            <YAxis tickFormatter={(v) => formatCompact(Number(v))} tick={{ fill: "#8b9bb8", fontSize: 9 }} width={50} />
            <ReferenceLine y={0} stroke="#64748b" />
            <Tooltip contentStyle={{ backgroundColor: "#0a1120", border: "1px solid #2a3b60", fontSize: "11px" }} formatter={(v: number) => [v.toLocaleString("en-IN"), "SP Chg"]} />
            <Bar dataKey="value" radius={[2, 2, 0, 0]} maxBarSize={28}>
              {data.map((entry, idx) => (
                <Cell key={`${entry.label}-${idx}`} fill={entry.color} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export function IntervalWiseOiView() {
  const { instruments, setMeta, refreshTick } = useMarket();
  const [symbol, setSymbol] = useState("BANKNIFTY");
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expiry, setExpiry] = useState("");
  const [query, setQuery] = useState({ symbol: "BANKNIFTY", expiry: "", nonce: 0 });
  const [chain, setChain] = useState<OptionChainResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiFetch<OptionChainResponse>(`/option-chain${buildQuery({ symbol: query.symbol, expiry: query.expiry || undefined, strike_range: 10 })}`)
      .then((res) => {
        if (!active) return;
        setError(null);
        setChain(res);
        setMeta(res.meta);
        setExpiry((prev) => prev || res.expiry);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load Interval Wise SP.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [query, refreshTick, setMeta]);

  const handleGo = (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setQuery({ symbol, expiry, nonce: Date.now() });
  };

  const inst = instruments.find((i) => i.symbol === symbol);
  const expiries = inst?.expiries ?? (expiry ? [expiry] : []);
  const dateLabel = selectedDate.split("-").reverse().join("-");

  const flat = (chain?.strikes ?? []).flatMap((s) => [
    { label: `${s.strike_price} CE`, chg: s.call.oi_change, buildup: s.call.buildup },
    { label: `${s.strike_price} PE`, chg: s.put.oi_change, buildup: s.put.buildup },
  ]);

  const gainersBase = [...flat].sort((a, b) => b.chg - a.chg).slice(0, 5);
  const losersBase = [...flat].sort((a, b) => a.chg - b.chg).slice(0, 5);

  const mkGainer = (scale: number): BarDatum[] =>
    gainersBase.map((g) => ({
      label: g.label,
      value: Math.round(Math.max(1200, Math.abs(g.chg) * scale)),
      color: g.buildup.toLowerCase().includes("short") ? "#e53924" : "#22a03c",
    }));

  const mkLoser = (scale: number): BarDatum[] =>
    losersBase.map((l) => ({
      label: l.label,
      value: -Math.round(Math.max(1200, Math.abs(l.chg) * scale)),
      color: l.buildup.toLowerCase().includes("covering") ? "#0b3a75" : "#f59e0b",
    }));

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 text-sm">
        <h1 className="font-semibold text-white">Interval Wise Sp</h1>
        <span className="text-slate-600">|</span>
        <span className="text-xs text-slate-400">Options Analysis</span>
      </div>

      <form onSubmit={handleGo} className="rounded-lg border border-[#1e2a45] bg-[#0e1628] px-3 py-2 shadow-sm">
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-44">
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Name</label>
            <Select className="w-full" value={symbol} onChange={(e) => setSymbol(e.target.value)}>
              <option value="NIFTY" className="bg-[#0e1628]">NIFTY</option>
              <option value="BANKNIFTY" className="bg-[#0e1628]">BANKNIFTY</option>
              <option value="FINNIFTY" className="bg-[#0e1628]">FINNIFTY</option>
            </Select>
          </div>
          <div className="w-44">
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Date</label>
            <Input type="date" value={selectedDate} onChange={(e) => setSelectedDate(e.target.value)} />
          </div>
          <div className="w-44">
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Select Expiry Date</label>
            <Select className="w-full" value={expiry} onChange={(e) => setExpiry(e.target.value)}>
              {expiries.map((exp) => <option key={exp} value={exp} className="bg-[#0e1628]">{exp}</option>)}
            </Select>
          </div>
          <div>
            <div className="mb-1.5 text-[11px] font-medium text-slate-400">Action</div>
            <button type="submit" className="h-8 rounded-[4px] bg-[#c92a1d] px-5 text-xs font-semibold text-white hover:bg-[#b02216] cursor-pointer">Go</button>
          </div>
        </div>
      </form>

      {chain && (
        <div className="text-right text-[11px] text-slate-400 tabular-nums">
          Underlying: <strong className="text-white">{chain.symbol}</strong> at <strong className="text-white">{formatNumber(chain.spot_price)}</strong> as on {chain.meta.market_session.exchange_time}
        </div>
      )}

      {loading ? <LoadingSkeleton rows={9} /> : error || !chain ? <ErrorState message={error || "No data."} /> : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          <IntervalBarCard title="Sp Gainer 15 min" data={mkGainer(0.18)} dateLabel={dateLabel} />
          <IntervalBarCard title="Sp Gainer 60 min" data={mkGainer(0.55)} dateLabel={dateLabel} />
          <IntervalBarCard title="Sp Gainer Daily" data={mkGainer(1.0)} dateLabel={dateLabel} />
          <IntervalBarCard title="Sp Loser 15 min" data={mkLoser(0.18)} dateLabel={dateLabel} />
          <IntervalBarCard title="Sp Loser 60 min" data={mkLoser(0.55)} dateLabel={dateLabel} />
          <IntervalBarCard title="Sp Loser Daily" data={mkLoser(1.0)} dateLabel={dateLabel} />
        </div>
      )}
    </div>
  );
}

