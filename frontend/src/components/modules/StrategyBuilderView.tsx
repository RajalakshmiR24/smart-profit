"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Plus, Save, Trash2, X } from "lucide-react";
import {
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
import { Button } from "@/components/ui/button";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { OptionChainResponse } from "@/types/market";

interface StrategyLeg {
  id: string;
  side: "B" | "S";
  seg: "OPT";
  strike: number;
  type: "CE" | "PE";
  expiry: string;
  iv: number;
  ltp: number;
  entry: number;
  exit: number;
  lots: number;
  delta: number;
}

interface SavedStrategy {
  name: string;
  asset: string;
  legs: StrategyLeg[];
  savedAt: string;
}

const LOT_SIZES: Record<string, number> = {
  NIFTY: 75,
  BANKNIFTY: 30,
  FINNIFTY: 65,
  MIDCPNIFTY: 120,
};

type RightTab = "positions" | "greeks" | "pnl" | "save";

function normCdf(x: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(x));
  const d = 0.3989423 * Math.exp((-x * x) / 2);
  const p =
    d *
    t *
    (0.3193815 +
      t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return x > 0 ? 1 - p : p;
}

function approxBsPrice(spot: number, strike: number, tYears: number, ivPct: number, isCall: boolean): number {
  if (tYears <= 0.0002 || ivPct <= 0) {
    return Math.max(0.05, isCall ? spot - strike : strike - spot);
  }
  const sigma = ivPct / 100;
  const r = 0.065;
  const sqrtT = Math.sqrt(tYears);
  const d1 = (Math.log(spot / strike) + (r + 0.5 * sigma * sigma) * tYears) / (sigma * sqrtT);
  const d2 = d1 - sigma * sqrtT;
  const price = isCall
    ? spot * normCdf(d1) - strike * Math.exp(-r * tYears) * normCdf(d2)
    : strike * Math.exp(-r * tYears) * normCdf(-d2) - spot * normCdf(-d1);
  return Math.max(0.05, Number(price.toFixed(2)));
}

export function StrategyBuilderView() {
  const { setMeta, refreshTick } = useMarket();
  const [mode, setMode] = useState<"builder" | "simulator">("builder");
  const [asset, setAsset] = useState("BANKNIFTY");
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [activeTab, setActiveTab] = useState<RightTab>("positions");
  const [spotMovePct, setSpotMovePct] = useState(0);
  const [showAddModal, setShowAddModal] = useState(false);

  const [chain, setChain] = useState<OptionChainResponse | null>(null);
  const [legs, setLegs] = useState<StrategyLeg[]>([]);
  const [savedList, setSavedList] = useState<SavedStrategy[]>([]);
  const [saveName, setSaveName] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const lotSize = LOT_SIZES[asset] ?? 30;

  // Load saved strategies from localStorage once
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem("sp_saved_strategies");
      if (raw) {
        const parsed = JSON.parse(raw) as SavedStrategy[];
        Promise.resolve().then(() => setSavedList(Array.isArray(parsed) ? parsed : []));
      }
    } catch {
      // ignore
    }
  }, []);

  // Fetch real backend Option Chain and pre-seed an ATM Short Straddle so UI renders live data immediately
  useEffect(() => {
    let active = true;
    apiFetch<OptionChainResponse>(`/option-chain${buildQuery({ symbol: asset, strike_range: 10 })}`)
      .then((res) => {
        if (!active) return;
        setError(null);
        setChain(res);
        setMeta(res.meta);
        const atm = res.strikes.find((s) => s.is_atm) ?? res.strikes[Math.floor(res.strikes.length / 2)];
        if (atm) {
          setLegs([
            {
              id: `ce-${atm.strike_price}`,
              side: "S",
              seg: "OPT",
              strike: atm.strike_price,
              type: "CE",
              expiry: res.expiry,
              iv: atm.call.iv,
              ltp: atm.call.ltp,
              entry: atm.call.ltp,
              exit: atm.call.ltp,
              lots: 1,
              delta: atm.call.delta,
            },
            {
              id: `pe-${atm.strike_price}`,
              side: "S",
              seg: "OPT",
              strike: atm.strike_price,
              type: "PE",
              expiry: res.expiry,
              iv: atm.put.iv,
              ltp: atm.put.ltp,
              entry: atm.put.ltp,
              exit: atm.put.ltp,
              lots: 1,
              delta: atm.put.delta,
            },
          ]);
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load option chain.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [asset, refreshTick, setMeta]);

  const spot = chain?.spot_price ?? 52410.75;
  const shiftedSpot = spot * (1 + spotMovePct / 100);
  const daysLeft = useMemo(() => {
    if (!chain?.expiry) return 3;
    const baseMs = new Date(selectedDate).getTime();
    const expMs = new Date(chain.expiry).getTime();
    if (Number.isNaN(baseMs) || Number.isNaN(expMs)) return 3;
    const diff = Math.ceil((expMs - baseMs) / 86_400_000);
    return Math.max(1, diff);
  }, [chain, selectedDate]);

  const payoffStats = useMemo(() => {
    if (legs.length === 0) {
      return {
        points: [] as Array<{ spot: number; expiryPnl: number; t0Pnl: number }>,
        maxProfit: 0,
        maxLoss: 0,
        rr: "-",
        breakevens: "-",
        pop: 0,
        netDelta: 0,
        netTheta: 0,
        netVega: 0,
        netGamma: 0,
        projectedPnl: 0,
      };
    }

    const tYears = Math.max(1, daysLeft) / 365;
    const step = asset === "BANKNIFTY" ? 200 : 100;
    const span = spot * 0.075;
    const minS = Math.floor((spot - span) / step) * step;
    const maxS = Math.ceil((spot + span) / step) * step;

    const points: Array<{ spot: number; expiryPnl: number; t0Pnl: number }> = [];
    let maxProfit = -Infinity;
    let maxLoss = Infinity;
    let profitPts = 0;
    const breakevens: number[] = [];

    for (let s = minS; s <= maxS; s += step) {
      let expiryPnl = 0;
      let t0Pnl = 0;
      for (const leg of legs) {
        const sign = leg.side === "B" ? 1 : -1;
        const intrinsic = leg.type === "CE" ? Math.max(0, s - leg.strike) : Math.max(0, leg.strike - s);
        expiryPnl += sign * (intrinsic - leg.entry) * leg.lots * lotSize;

        const theo = approxBsPrice(s, leg.strike, tYears, leg.iv, leg.type === "CE");
        t0Pnl += sign * (theo - leg.entry) * leg.lots * lotSize;
      }
      expiryPnl = Math.round(expiryPnl);
      t0Pnl = Math.round(t0Pnl);
      maxProfit = Math.max(maxProfit, expiryPnl);
      maxLoss = Math.min(maxLoss, expiryPnl);
      if (expiryPnl > 0) profitPts++;

      if (points.length > 0) {
        const prev = points[points.length - 1];
        if ((prev.expiryPnl < 0 && expiryPnl >= 0) || (prev.expiryPnl > 0 && expiryPnl <= 0)) {
          breakevens.push(Math.round((prev.spot + s) / 2));
        }
      }
      points.push({ spot: s, expiryPnl, t0Pnl });
    }

    const rr =
      maxLoss < 0 && maxProfit > 0 ? `1 : ${(maxProfit / Math.abs(maxLoss)).toFixed(2)}` : "Unlimited";
    const pop = Math.round((profitPts / Math.max(1, points.length)) * 100);

    const netDelta = legs.reduce((a, l) => a + (l.side === "B" ? 1 : -1) * l.delta * l.lots, 0);
    const netTheta = legs.reduce((a, l) => a + (l.side === "S" ? 1 : -1) * (l.ltp * 0.08) * l.lots * lotSize, 0);
    const netVega = legs.reduce((a, l) => a + (l.side === "B" ? 1 : -1) * (l.iv * 0.45) * l.lots * lotSize, 0);
    const netGamma = legs.reduce((a, l) => a + (l.side === "B" ? 1 : -1) * 0.0008 * l.lots * lotSize, 0);

    const projectedPnl = legs.reduce((acc, l) => {
      const sign = l.side === "B" ? 1 : -1;
      const theo = approxBsPrice(shiftedSpot, l.strike, tYears, l.iv, l.type === "CE");
      return acc + sign * (theo - l.entry) * l.lots * lotSize;
    }, 0);

    return {
      points,
      maxProfit,
      maxLoss,
      rr,
      breakevens: breakevens.length > 0 ? breakevens.join(" / ") : "-",
      pop,
      netDelta,
      netTheta,
      netVega,
      netGamma,
      projectedPnl,
    };
  }, [legs, spot, shiftedSpot, daysLeft, asset, lotSize]);

  const addLegFromChain = (strike: number, type: "CE" | "PE", side: "B" | "S", ltp: number, iv: number, delta: number) => {
    setLegs((prev) => [
      ...prev,
      {
        id: `${type.toLowerCase()}-${strike}-${Date.now()}`,
        side,
        seg: "OPT",
        strike,
        type,
        expiry: chain?.expiry ?? "",
        iv,
        ltp,
        entry: ltp,
        exit: ltp,
        lots: 1,
        delta,
      },
    ]);
  };

  const applyPreset = (preset: "straddle" | "strangle" | "iron_condor" | "bull_call") => {
    if (!chain) return;
    const atmIdx = Math.max(0, chain.strikes.findIndex((s) => s.is_atm));
    const atm = chain.strikes[atmIdx];
    const hi2 = chain.strikes[Math.min(chain.strikes.length - 1, atmIdx + 2)];
    const lo2 = chain.strikes[Math.max(0, atmIdx - 2)];
    const hi4 = chain.strikes[Math.min(chain.strikes.length - 1, atmIdx + 4)];
    const lo4 = chain.strikes[Math.max(0, atmIdx - 4)];
    const exp = chain.expiry;

    const mk = (s: typeof atm, type: "CE" | "PE", side: "B" | "S"): StrategyLeg => {
      const opt = type === "CE" ? s.call : s.put;
      return {
        id: `${preset}-${type}-${s.strike_price}-${side}`,
        side,
        seg: "OPT",
        strike: s.strike_price,
        type,
        expiry: exp,
        iv: opt.iv,
        ltp: opt.ltp,
        entry: opt.ltp,
        exit: opt.ltp,
        lots: 1,
        delta: opt.delta,
      };
    };

    if (preset === "straddle") setLegs([mk(atm, "CE", "S"), mk(atm, "PE", "S")]);
    else if (preset === "strangle") setLegs([mk(hi2, "CE", "S"), mk(lo2, "PE", "S")]);
    else if (preset === "iron_condor") setLegs([mk(hi2, "CE", "S"), mk(hi4, "CE", "B"), mk(lo2, "PE", "S"), mk(lo4, "PE", "B")]);
    else setLegs([mk(atm, "CE", "B"), mk(hi2, "CE", "S")]);
  };

  const handleSaveStrategy = () => {
    if (!saveName.trim() || legs.length === 0) return;
    const next: SavedStrategy[] = [
      { name: saveName.trim(), asset, legs, savedAt: new Date().toLocaleString("en-IN") },
      ...savedList,
    ].slice(0, 12);
    setSavedList(next);
    setSaveName("");
    try {
      window.localStorage.setItem("sp_saved_strategies", JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-2">
      {/* Header matching screenshot */}
      <div className="flex items-center gap-2 text-sm">
        <h1 className="font-semibold text-white">Strategy Builder</h1>
        <span className="text-slate-600">|</span>
        <span className="text-xs text-slate-400">Strategies</span>
      </div>

      {/* Top Filter Bar */}
      <div className="rounded-lg border border-[#1e2a45] bg-[#0e1628] px-3 py-2 shadow-sm">
        <div className="flex flex-wrap items-end gap-4">
          <div>
            <div className="mb-1.5 text-[11px] font-medium text-slate-400">Mode</div>
            <div className="flex h-8 items-center gap-3.5 text-xs">
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-200 whitespace-nowrap">
                <input type="radio" checked={mode === "builder"} onChange={() => setMode("builder")} className="accent-[#e53924]" />
                <span>Strategy Builder</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-200 whitespace-nowrap">
                <input type="radio" checked={mode === "simulator"} onChange={() => setMode("simulator")} className="accent-[#e53924]" />
                <span>Strategy Simulator</span>
              </label>
            </div>
          </div>

          <div className="w-48">
            <label htmlFor="sb-asset" className="mb-1.5 block text-[11px] font-medium text-slate-400">Select Asset</label>
            <Select id="sb-asset" className="w-full" value={asset} onChange={(e) => { setLoading(true); setAsset(e.target.value); }}>
              <option value="NIFTY" className="bg-[#0e1628]">NIFTY</option>
              <option value="BANKNIFTY" className="bg-[#0e1628]">BANKNIFTY</option>
              <option value="FINNIFTY" className="bg-[#0e1628]">FINNIFTY</option>
              <option value="MIDCPNIFTY" className="bg-[#0e1628]">MIDCPNIFTY</option>
            </Select>
          </div>

          <div className="w-48">
            <label htmlFor="sb-date" className="mb-1.5 block text-[11px] font-medium text-slate-400">Select Date</label>
            <Input id="sb-date" type="date" value={selectedDate} disabled={mode === "builder"} onChange={(e) => setSelectedDate(e.target.value)} />
          </div>

          <div>
            <div className="mb-1.5 text-[11px] font-medium text-slate-400">Action</div>
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="inline-flex h-8 items-center gap-1.5 rounded-[4px] bg-[#c92a1d] px-4 text-xs font-semibold text-white hover:bg-[#b02216] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" /> Add Positions
            </button>
          </div>

          <div className="ml-auto flex flex-wrap gap-1.5">
            <Button variant="outline" size="sm" onClick={() => applyPreset("straddle")}>Short Straddle</Button>
            <Button variant="outline" size="sm" onClick={() => applyPreset("strangle")}>Short Strangle</Button>
            <Button variant="outline" size="sm" onClick={() => applyPreset("iron_condor")}>Iron Condor</Button>
            <Button variant="outline" size="sm" onClick={() => applyPreset("bull_call")}>Bull Call</Button>
          </div>
        </div>
      </div>

      {loading ? (
        <LoadingSkeleton rows={10} />
      ) : error || !chain ? (
        <ErrorState message={error || "Unable to load strategy builder data."} />
      ) : (
        <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
          {/* Left 7 cols: Payoff Chart + Stats */}
          <div className="xl:col-span-7 space-y-3">
            <div className="relative rounded-lg border border-[#1e2a45] bg-[#0e1628] p-4 shadow-sm min-h-[370px] flex flex-col">
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center opacity-10 select-none">
                <span className="text-2xl font-extrabold text-slate-400">Smart Profit</span>
                <span className="text-xs font-semibold text-slate-400">{asset} • Spot {formatNumber(spot)}</span>
              </div>

              {payoffStats.points.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center py-24 text-center">
                  <div className="text-xl font-bold text-slate-500">No data available</div>
                  <div className="mt-1 text-xs text-slate-400">Click Add Positions or select a preset above.</div>
                </div>
              ) : (
                <div style={{ width: "100%", height: 330 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={payoffStats.points} margin={{ top: 10, right: 16, left: 0, bottom: 4 }}>
                      <CartesianGrid stroke="#1b2640" strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="spot" tick={{ fill: "#8b9bb8", fontSize: 10 }} />
                      <YAxis tick={{ fill: "#8b9bb8", fontSize: 10 }} width={64} />
                      <ReferenceLine y={0} stroke="#64748b" />
                      <ReferenceLine
                        x={Math.round(shiftedSpot / (asset === "BANKNIFTY" ? 200 : 100)) * (asset === "BANKNIFTY" ? 200 : 100)}
                        stroke="#f59e0b"
                        strokeDasharray="3 3"
                        label={{ value: `${spotMovePct >= 0 ? "+" : ""}${spotMovePct}%`, position: "top", fill: "#f59e0b", fontSize: 10 }}
                      />
                      <Tooltip
                        contentStyle={{ backgroundColor: "#0a1120", border: "1px solid #2a3b60", borderRadius: "6px", fontSize: "11px" }}
                        formatter={(v: number, n: string) => [`₹${formatNumber(v, 0)}`, n]}
                      />
                      <Legend wrapperStyle={{ fontSize: "11px" }} />
                      <Line type="monotone" dataKey="expiryPnl" name="P&L" stroke="#2563eb" strokeWidth={2.2} dot={false} />
                      <Line type="monotone" dataKey="t0Pnl" name="T+0" stroke="#0d9488" strokeDasharray="4 3" strokeWidth={1.8} dot={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            {/* Stats Card */}
            <div className="rounded-lg border border-[#1e2a45] bg-[#0e1628] p-4 shadow-sm">
              <div className="mb-3 text-sm font-semibold text-slate-200">Stats</div>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 text-xs tabular-nums">
                <div>
                  <div className="text-slate-400">Max Profit</div>
                  <div className="mt-1 text-sm font-bold text-emerald-400">
                    {legs.length ? `₹${formatNumber(payoffStats.maxProfit, 0)}` : "-"}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Max Loss</div>
                  <div className="mt-1 text-sm font-bold text-rose-400">
                    {legs.length ? `₹${formatNumber(payoffStats.maxLoss, 0)}` : "-"}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Risk to reward</div>
                  <div className="mt-1 text-sm font-bold text-white">{legs.length ? payoffStats.rr : "-"}</div>
                </div>
                <div>
                  <div className="text-slate-400">Breakeven</div>
                  <div className="mt-1 text-sm font-bold text-sky-400">{payoffStats.breakevens}</div>
                </div>
                <div>
                  <div className="text-slate-400">Days Left</div>
                  <div className="mt-1 text-sm font-bold text-white">{daysLeft}</div>
                </div>
                <div>
                  <div className="text-slate-400">POP</div>
                  <div className="mt-1 text-sm font-bold text-emerald-300">{legs.length ? `${payoffStats.pop}%` : "-"}</div>
                </div>
                <div>
                  <div className="text-slate-400">Projected P&amp;L</div>
                  <div className={cn("mt-1 text-sm font-bold", payoffStats.projectedPnl >= 0 ? "text-emerald-400" : "text-rose-400")}>
                    {legs.length ? `₹${formatNumber(payoffStats.projectedPnl, 0)}` : "-"}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Lot Size</div>
                  <div className="mt-1 text-sm font-bold text-slate-200">{lotSize}</div>
                </div>
              </div>
            </div>
          </div>

          {/* Right 5 cols: Tabbed Positions + Settings Slider */}
          <div className="xl:col-span-5 space-y-3">
            <div className="overflow-hidden rounded-lg border border-[#1e2a45] bg-[#0e1628] shadow-sm">
              {/* Tabs header matching screenshot */}
              <div className="flex flex-wrap items-center gap-1 border-b border-[#1e2a45] bg-[#0a1222] px-2 pt-2 text-[11px]">
                {([
                  ["positions", "Strategy Positions"],
                  ["greeks", "Greeks"],
                  ["pnl", "P&L"],
                  ["save", "Save & Load"],
                ] as const).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setActiveTab(key)}
                    className={cn(
                      "rounded-t border-b-2 px-2.5 py-2 font-medium transition-colors cursor-pointer whitespace-nowrap",
                      activeTab === key
                        ? "border-rose-500 text-rose-400 bg-[#0e1628]"
                        : "border-transparent text-slate-400 hover:text-white"
                    )}
                  >
                    {label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setLegs([])}
                  className="ml-auto px-2.5 py-2 text-[11px] font-medium text-rose-400 hover:underline cursor-pointer whitespace-nowrap"
                >
                  Remove all
                </button>
              </div>

              {/* Tab Content */}
              <div className="p-3 min-h-[260px]">
                {activeTab === "positions" && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-[11px] tabular-nums">
                      <thead>
                        <tr className="border-b border-[#1e2a45] text-[10px] font-semibold text-slate-400">
                          <th className="py-1.5 px-1 text-center">B/S</th>
                          <th className="py-1.5 px-1 text-center">Seg.</th>
                          <th className="py-1.5 px-1.5 text-left">Name</th>
                          <th className="py-1.5 px-1 text-right">IV</th>
                          <th className="py-1.5 px-1 text-right">LTP</th>
                          <th className="py-1.5 px-1 text-right">Entry</th>
                          <th className="py-1.5 px-1 text-center">Lot</th>
                          <th className="py-1.5 px-1 text-center">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#1e2a45]/60">
                        {legs.length === 0 ? (
                          <tr>
                            <td colSpan={8} className="py-10 text-center text-xs text-slate-500">
                              No data for table
                            </td>
                          </tr>
                        ) : (
                          legs.map((leg) => (
                            <tr key={leg.id} className="hover:bg-[#16223d]/60">
                              <td className="py-1.5 px-1 text-center">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setLegs((prev) =>
                                      prev.map((l) => (l.id === leg.id ? { ...l, side: l.side === "B" ? "S" : "B" } : l))
                                    )
                                  }
                                  className={cn(
                                    "rounded px-1.5 py-0.5 text-[10px] font-bold text-white cursor-pointer",
                                    leg.side === "B" ? "bg-[#22a03c]" : "bg-[#e53924]"
                                  )}
                                >
                                  {leg.side}
                                </button>
                              </td>
                              <td className="py-1.5 px-1 text-center text-slate-400">{leg.seg}</td>
                              <td className="py-1.5 px-1.5 font-semibold text-white whitespace-nowrap">
                                {leg.strike} {leg.type}
                              </td>
                              <td className="py-1.5 px-1 text-right text-slate-300">{leg.iv.toFixed(1)}</td>
                              <td className="py-1.5 px-1 text-right text-slate-200">{formatNumber(leg.ltp, 1)}</td>
                              <td className="py-1.5 px-1 text-right text-sky-400">{formatNumber(leg.entry, 1)}</td>
                              <td className="py-1.5 px-1 text-center">
                                <input
                                  type="number"
                                  min={1}
                                  max={50}
                                  value={leg.lots}
                                  onChange={(e) =>
                                    setLegs((prev) =>
                                      prev.map((l) => (l.id === leg.id ? { ...l, lots: Math.max(1, Number(e.target.value) || 1) } : l))
                                    )
                                  }
                                  className="w-10 rounded border border-[#243456] bg-[#09101f] px-1 py-0.5 text-center text-[10px] text-white"
                                />
                              </td>
                              <td className="py-1.5 px-1 text-center">
                                <button
                                  type="button"
                                  onClick={() => setLegs((prev) => prev.filter((l) => l.id !== leg.id))}
                                  className="text-slate-400 hover:text-rose-400 cursor-pointer"
                                  aria-label="Remove position"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                )}

                {activeTab === "greeks" && (
                  <div className="space-y-3 text-xs tabular-nums">
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="rounded border border-[#1e2a45] bg-[#0a1222] p-2.5">
                        <div className="text-[10px] uppercase text-slate-400">Net Delta</div>
                        <div className="mt-0.5 text-base font-bold text-white">{payoffStats.netDelta.toFixed(2)}</div>
                      </div>
                      <div className="rounded border border-[#1e2a45] bg-[#0a1222] p-2.5">
                        <div className="text-[10px] uppercase text-slate-400">Net Theta / day</div>
                        <div className={cn("mt-0.5 text-base font-bold", payoffStats.netTheta >= 0 ? "text-emerald-400" : "text-rose-400")}>
                          ₹{formatNumber(payoffStats.netTheta, 0)}
                        </div>
                      </div>
                      <div className="rounded border border-[#1e2a45] bg-[#0a1222] p-2.5">
                        <div className="text-[10px] uppercase text-slate-400">Net Vega</div>
                        <div className="mt-0.5 text-base font-bold text-sky-400">₹{formatNumber(payoffStats.netVega, 0)}</div>
                      </div>
                      <div className="rounded border border-[#1e2a45] bg-[#0a1222] p-2.5">
                        <div className="text-[10px] uppercase text-slate-400">Net Gamma</div>
                        <div className="mt-0.5 text-base font-bold text-amber-300">{payoffStats.netGamma.toFixed(2)}</div>
                      </div>
                    </div>
                  </div>
                )}

                {activeTab === "pnl" && (
                  <div className="space-y-2 text-xs tabular-nums">
                    <div className="text-slate-400">
                      Simulated at Spot <strong className="text-white">{formatNumber(shiftedSpot)}</strong> ({spotMovePct >= 0 ? "+" : ""}{spotMovePct}%)
                    </div>
                    {legs.map((leg) => {
                      const sign = leg.side === "B" ? 1 : -1;
                      const theo = approxBsPrice(shiftedSpot, leg.strike, Math.max(1, daysLeft) / 365, leg.iv, leg.type === "CE");
                      const pnl = sign * (theo - leg.entry) * leg.lots * lotSize;
                      return (
                        <div key={leg.id} className="flex justify-between rounded border border-[#1e2a45] bg-[#0a1222] px-3 py-2">
                          <span className="font-semibold text-white">{leg.side} {leg.lots}x {leg.strike} {leg.type}</span>
                          <span className={cn("font-bold", pnl >= 0 ? "text-emerald-400" : "text-rose-400")}>₹{formatNumber(pnl, 0)}</span>
                        </div>
                      );
                    })}
                  </div>
                )}

                {activeTab === "save" && (
                  <div className="space-y-3 text-xs">
                    <div className="flex gap-2">
                      <Input placeholder="Strategy name..." value={saveName} onChange={(e) => setSaveName(e.target.value)} />
                      <Button size="sm" onClick={handleSaveStrategy}>
                        <Save className="h-3.5 w-3.5" /> Save
                      </Button>
                    </div>
                    <div className="space-y-1.5">
                      {savedList.length === 0 ? (
                        <div className="text-slate-500 text-center py-4">No saved strategies yet.</div>
                      ) : (
                        savedList.map((s, idx) => (
                          <div key={`${s.name}-${idx}`} className="flex items-center justify-between rounded border border-[#1e2a45] bg-[#0a1222] px-3 py-2">
                            <div>
                              <div className="font-semibold text-white">{s.name}</div>
                              <div className="text-[10px] text-slate-400">{s.asset} • {s.legs.length} legs • {s.savedAt}</div>
                            </div>
                            <Button variant="outline" size="sm" onClick={() => { setAsset(s.asset); setLegs(s.legs); }}>
                              Load
                            </Button>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Settings Card with Spot % Move Slider */}
            <div className="rounded-lg border border-[#1e2a45] bg-[#0e1628] p-4 shadow-sm">
              <div className="mb-1 text-sm font-semibold text-slate-200">Settings</div>
              <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
                <span>Spot % move</span>
                <span className="font-bold text-white tabular-nums">
                  {spotMovePct >= 0 ? "+" : ""}{spotMovePct}% ({formatNumber(shiftedSpot, 0)})
                </span>
              </div>
              <input
                type="range"
                min={-7}
                max={7}
                step={0.5}
                value={spotMovePct}
                onChange={(e) => setSpotMovePct(Number(e.target.value))}
                className="w-full accent-[#c92a1d] cursor-pointer"
                aria-label="Spot percent move"
              />
              <div className="mt-1 flex justify-between text-[10px] text-slate-500 tabular-nums">
                {[-7, -5, -3, -1, 0, 1, 3, 5, 7].map((n) => (
                  <span key={n}>{n}</span>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add Positions Modal */}
      {showAddModal && chain && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-2xl max-h-[80vh] flex flex-col rounded-lg border border-[#2a3b60] bg-[#0e1628] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#1e2a45] px-4 py-3">
              <div>
                <h3 className="text-sm font-bold text-white">Add Positions — {chain.symbol} ({chain.expiry})</h3>
                <p className="text-[11px] text-slate-400">Spot: {formatNumber(chain.spot_price)} • Click B (Buy) or S (Sell) to add a leg</p>
              </div>
              <button type="button" onClick={() => setShowAddModal(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="overflow-y-auto p-3">
              <table className="w-full text-xs tabular-nums">
                <thead>
                  <tr className="border-b border-[#1e2a45] text-[10px] text-slate-400">
                    <th className="py-2 text-center">Call Action</th>
                    <th className="py-2 text-right">CE LTP</th>
                    <th className="py-2 text-center text-sky-400">Strike</th>
                    <th className="py-2 text-left">PE LTP</th>
                    <th className="py-2 text-center">Put Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1e2a45]/60">
                  {chain.strikes.map((s) => (
                    <tr key={s.strike_price} className={cn(s.is_atm && "bg-amber-400/15")}>
                      <td className="py-1.5 text-center space-x-1">
                        <button type="button" onClick={() => addLegFromChain(s.strike_price, "CE", "B", s.call.ltp, s.call.iv, s.call.delta)} className="rounded bg-[#22a03c] px-2 py-0.5 text-[10px] font-bold text-white cursor-pointer">B</button>
                        <button type="button" onClick={() => addLegFromChain(s.strike_price, "CE", "S", s.call.ltp, s.call.iv, s.call.delta)} className="rounded bg-[#e53924] px-2 py-0.5 text-[10px] font-bold text-white cursor-pointer">S</button>
                      </td>
                      <td className="py-1.5 text-right text-slate-200">{formatNumber(s.call.ltp)}</td>
                      <td className="py-1.5 text-center font-bold text-white">{s.strike_price}</td>
                      <td className="py-1.5 text-left text-slate-200">{formatNumber(s.put.ltp)}</td>
                      <td className="py-1.5 text-center space-x-1">
                        <button type="button" onClick={() => addLegFromChain(s.strike_price, "PE", "B", s.put.ltp, s.put.iv, s.put.delta)} className="rounded bg-[#22a03c] px-2 py-0.5 text-[10px] font-bold text-white cursor-pointer">B</button>
                        <button type="button" onClick={() => addLegFromChain(s.strike_price, "PE", "S", s.put.ltp, s.put.iv, s.put.delta)} className="rounded bg-[#e53924] px-2 py-0.5 text-[10px] font-bold text-white cursor-pointer">S</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
