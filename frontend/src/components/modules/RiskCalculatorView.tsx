"use client";

import React, { useEffect, useMemo, useState } from "react";
import { apiFetch, buildQuery } from "@/lib/api";
import { useMarket } from "@/context/MarketContext";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { formatNumber } from "@/lib/format";
import type { OptionChainResponse } from "@/types/market";

const LOT_SIZES: Record<string, number> = {
  NIFTY: 75,
  BANKNIFTY: 30,
  FINNIFTY: 65,
};

export function RiskCalculatorView() {
  const { setMeta } = useMarket();
  const [capital, setCapital] = useState("100000");
  const [capitalDeployed, setCapitalDeployed] = useState("");
  const [riskPct, setRiskPct] = useState("1");
  const [symbol, setSymbol] = useState("BANKNIFTY");
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expiry, setExpiry] = useState("");
  const [strike, setStrike] = useState("");
  const [optType, setOptType] = useState<"CE" | "PE">("CE");

  const [lots, setLots] = useState("1");
  const [avgEntry, setAvgEntry] = useState("");
  const [chain, setChain] = useState<OptionChainResponse | null>(null);

  useEffect(() => {
    if (!symbol) return;
    let active = true;
    apiFetch<OptionChainResponse>(`/option-chain${buildQuery({ symbol, strike_range: 8 })}`)
      .then((res) => {
        if (!active) return;
        setChain(res);
        setMeta(res.meta);
        setExpiry((prev) => prev || res.expiry);
        setStrike((prev) => (res.strikes.some((s) => String(s.strike_price) === prev) ? prev : String(res.atm_strike)));
        const atm = res.strikes.find((s) => s.is_atm) ?? res.strikes[0];
        if (atm) {
          const ltp = optType === "CE" ? atm.call.ltp : atm.put.ltp;
          setAvgEntry((prev) => prev || String(ltp));
        }
      })
      .catch(() => {});
    return () => { active = false; };
  }, [symbol, optType, setMeta]);

  const lotSize = LOT_SIZES[symbol] ?? 30;

  const calcs = useMemo(() => {
    const cap = Number(capital) || 0;
    const riskP = Number(riskPct) || 0;
    const numLots = Math.max(1, Number(lots) || 1);
    const entry = Number(avgEntry) || 0;
    const totalQty = numLots * lotSize;
    const maxRiskAmount = (cap * riskP) / 100;
    const perUnitMove = totalQty > 0 ? maxRiskAmount / totalQty : 0;
    const stopLossPrice = Math.max(0, Number((entry - perUnitMove).toFixed(2)));
    const targetPrice = Number((entry + perUnitMove).toFixed(2));
    const autoDeployed = Number((entry * totalQty).toFixed(2));
    return {
      totalQty,
      maxRiskAmount: Number(maxRiskAmount.toFixed(2)),
      perUnitMove: Number(perUnitMove.toFixed(2)),
      stopLossPrice,
      targetPrice,
      autoDeployed,
    };
  }, [capital, riskPct, lots, avgEntry, lotSize]);

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-sm">
        <h1 className="font-semibold text-white">Risk Calculator</h1>
        <span className="text-slate-600">|</span>
        <span className="text-xs text-slate-400">Tool</span>
      </div>

      {/* Risk Calculator Card */}
      <div className="rounded-lg border border-[#1e2a45] bg-[#0e1628] p-4 shadow-sm space-y-4">
        <h2 className="text-sm font-semibold text-[#c92a1d]">Risk calculator</h2>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Enter Capital</label>
            <Input
              type="number"
              placeholder="Capital Value"
              value={capital}
              onChange={(e) => setCapital(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Capital deployed</label>
            <Input
              type="number"
              placeholder={calcs.autoDeployed > 0 ? String(calcs.autoDeployed) : "Trade Value"}
              value={capitalDeployed}
              onChange={(e) => setCapitalDeployed(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Risk Percentage</label>
            <Select className="w-full" value={riskPct} onChange={(e) => setRiskPct(e.target.value)}>
              <option value="0.5" className="bg-[#0e1628]">0.5 %</option>
              <option value="1" className="bg-[#0e1628]">1 %</option>
              <option value="1.5" className="bg-[#0e1628]">1.5 %</option>
              <option value="2" className="bg-[#0e1628]">2 %</option>
              <option value="3" className="bg-[#0e1628]">3 %</option>
              <option value="5" className="bg-[#0e1628]">5 %</option>
            </Select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Select Name</label>
            <Select
              className="w-full"
              value={symbol}
              onChange={(e) => {
                setSymbol(e.target.value);
                setExpiry("");
                setStrike("");
                setAvgEntry("");
              }}
            >
              <option value="NIFTY" className="bg-[#0e1628]">NIFTY</option>
              <option value="BANKNIFTY" className="bg-[#0e1628]">BANKNIFTY</option>
              <option value="FINNIFTY" className="bg-[#0e1628]">FINNIFTY</option>
            </Select>
          </div>

          <div>
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Date</label>
            <Input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Expiry Date</label>
            <Select className="w-full" value={expiry} onChange={(e) => setExpiry(e.target.value)}>
              {chain?.expiry && (
                <option value={chain.expiry} className="bg-[#0e1628]">{chain.expiry}</option>
              )}
            </Select>
          </div>

          <div>
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Strike Price</label>
            <Select
              className="w-full"
              value={strike}
              onChange={(e) => {
                const k = e.target.value;
                setStrike(k);
                const row = chain?.strikes.find((s) => String(s.strike_price) === k);
                if (row) {
                  setAvgEntry(String(optType === "CE" ? row.call.ltp : row.put.ltp));
                }
              }}
            >
              {(chain?.strikes ?? []).map((s) => (
                <option key={s.strike_price} value={String(s.strike_price)} className="bg-[#0e1628]">
                  {s.strike_price}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Options type</label>
            <Select
              className="w-full"
              value={optType}
              onChange={(e) => {
                const t = e.target.value as "CE" | "PE";
                setOptType(t);
                const row = chain?.strikes.find((s) => String(s.strike_price) === strike);
                if (row) setAvgEntry(String(t === "CE" ? row.call.ltp : row.put.ltp));
              }}
            >
              <option value="CE" className="bg-[#0e1628]">CE (Call)</option>
              <option value="PE" className="bg-[#0e1628]">PE (Put)</option>
            </Select>
          </div>
        </div>
      </div>

      {/* Bottom Row: Stoploss Calculator + Target Card */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[1fr_280px]">
        <div className="rounded-lg border border-[#1e2a45] bg-[#0e1628] p-4 shadow-sm space-y-3">
          <h2 className="text-sm font-semibold text-[#c92a1d]">Stoploss calculator</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-[11px] font-medium text-slate-400">
                Enter Lots (Lot size: {lotSize})
              </label>
              <Input
                type="number"
                min={1}
                placeholder="Lots"
                value={lots}
                onChange={(e) => setLots(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Avg Entry Price</label>
              <Input
                type="number"
                step="0.05"
                placeholder="Avg Entry Price"
                value={avgEntry}
                onChange={(e) => setAvgEntry(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Stop Loss</label>
              <Input
                readOnly
                value={calcs.stopLossPrice > 0 ? calcs.stopLossPrice.toFixed(2) : "-"}
                className="font-bold text-[#e53924]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#1e2a45] pt-2.5 text-xs tabular-nums text-slate-400">
            <span>Total Qty: <strong className="text-white">{calcs.totalQty}</strong></span>
            <span>Max Risk Amount: <strong className="text-[#e53924]">₹ {formatNumber(calcs.maxRiskAmount, 2)}</strong></span>
            <span>SL Points: <strong className="text-slate-200">{calcs.perUnitMove.toFixed(2)} pts</strong></span>
            <span>Deployed: <strong className="text-white">₹ {formatNumber(Number(capitalDeployed) || calcs.autoDeployed, 2)}</strong></span>
          </div>
        </div>

        <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/15 p-4 shadow-sm flex flex-col justify-between space-y-3">
          <h2 className="text-sm font-semibold text-[#22a03c]">{riskPct}% target</h2>
          <div>
            <label className="mb-1.5 block text-[11px] font-medium text-emerald-300">Target</label>
            <div className="flex h-9 items-center rounded border border-emerald-500/40 bg-[#0b1222]/60 px-3 text-sm font-bold text-[#22a03c] tabular-nums">
              {Number(avgEntry) > 0 ? `₹ ${calcs.targetPrice.toFixed(2)}` : `${riskPct}% target`}
            </div>
          </div>
          <div className="text-[11px] text-slate-300 tabular-nums">
            Target P&amp;L: <strong className="text-[#22a03c]">+₹ {formatNumber(calcs.maxRiskAmount, 2)}</strong>
          </div>
        </div>
      </div>
    </div>
  );
}
