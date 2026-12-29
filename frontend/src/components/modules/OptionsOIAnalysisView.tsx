"use client";

import React, { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight } from "lucide-react";
import { apiFetch, buildQuery } from "@/lib/api";
import { useMarket } from "@/context/MarketContext";
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";
import { ErrorState } from "@/components/common/ErrorState";
import { Select } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { DataMeta } from "@/types/market";

export interface OptionStrikeAnalysisRow {
  index: number;
  time_range: string;
  time: string;
  unix_time: number;
  strike: number;
  call_oi: number;
  call_total_oi_chng: number;
  call_hl_break: string;
  call_open: number;
  call_high: number;
  call_low: number;
  call_ltp: number;
  call_ltp_chng: number;
  call_oi_chng: number;
  call_interp: string;
  call_vwap: number;
  call_iv: number;
  call_vol: number;
  put_oi: number;
  put_total_oi_chng: number;
  put_hl_break: string;
  put_open: number;
  put_high: number;
  put_low: number;
  put_ltp: number;
  put_ltp_chng: number;
  put_oi_chng: number;
  put_interp: string;
  put_vwap: number;
  put_iv: number;
  put_vol: number;
}

export interface OptionStrikeAnalysisResponse {
  mode: "live" | "historical";
  symbol: string;
  expiry: string;
  available_expiries: string[];
  strike_price: number;
  available_strikes: number[];
  spot_price: number;
  interval: string;
  selected_date: string;
  rows: OptionStrikeAnalysisRow[];
  chart_series: OptionStrikeAnalysisRow[];
  meta: DataMeta;
}

function InterpPill({ label, side }: { label: string; side: "CE" | "PE" }) {
  const low = label.toLowerCase();
  const isLB = low.includes("long build");
  const isSB = low.includes("short build");
  const isSC = low.includes("short");
  const arrow = isLB || isSC ? <ArrowUp className="h-3 w-3" strokeWidth={2.75} /> : <ArrowDown className="h-3 w-3" strokeWidth={2.75} />;
  const cls = isLB
    ? "bg-[#22a03c] text-white"
    : isSB
    ? "bg-[#e53924] text-white"
    : isSC
    ? "bg-[#0b3a75] text-white"
    : "bg-[#f59e0b] text-[#0b1222]";

  return (
    <span className={cn("inline-flex min-w-[114px] items-center justify-center gap-1 rounded-[4px] px-2 py-1 text-[10.5px] font-semibold whitespace-nowrap", cls)}>
      {side === "PE" && arrow}
      <span>{label}</span>
      {side === "CE" && arrow}
    </span>
  );
}

export function OptionsOIAnalysisView() {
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

  const [rowsPerPage, setRowsPerPage] = useState(25);
  const [page, setPage] = useState(1);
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
        setPage(1);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load Options OI Analysis.");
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

  const rows = data?.rows ?? [];
  const total = rows.length;
  const totalPages = Math.max(1, Math.ceil(total / rowsPerPage));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * rowsPerPage;
  const endIdx = Math.min(total, startIdx + rowsPerPage);
  const visible = rows.slice(startIdx, endIdx);

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 text-sm">
        <h1 className="font-semibold text-white">Oi Analysis</h1>
        <span className="text-slate-600">|</span>
        <span className="text-xs text-slate-400">Options Analysis</span>
      </div>

      <form onSubmit={handleGo} className="rounded-lg border border-[#1e2a45] bg-[#0e1628] px-3 py-2 shadow-sm">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-2">
            <div className="mb-1.5 text-[11px] font-medium text-slate-400">Mode</div>
            <div className="flex h-8 items-center gap-3 text-xs">
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-200 whitespace-nowrap">
                <input type="radio" name="ooa-mode" checked={mode === "live"} onChange={() => setMode("live")} className="accent-[#e53924]" />
                <span>Live data</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-200 whitespace-nowrap">
                <input type="radio" name="ooa-mode" checked={mode === "historical"} onChange={() => setMode("historical")} className="accent-[#e53924]" />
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
        <LoadingSkeleton rows={10} />
      ) : error || !data ? (
        <ErrorState message={error || "No Options OI Analysis data."} onRetry={() => setQuery((q) => ({ ...q, nonce: Date.now() }))} />
      ) : (
        <div className="overflow-hidden rounded-lg border border-[#1e2a45] bg-[#0e1628] shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[11px] tabular-nums">
              <thead>
                <tr className="border-b border-[#1e2a45] bg-[#0a1222] text-[10px] font-semibold text-slate-300">
                  <th className="px-2 py-2.5 text-center w-8">#</th>
                  <th className="px-2 py-2.5 text-left whitespace-nowrap">Time</th>
                  <th className="px-2 py-2.5 text-right whitespace-nowrap">Call OI</th>
                  <th className="px-2 py-2.5 text-right whitespace-nowrap">Total OI Chng</th>
                  <th className="px-2 py-2.5 text-center whitespace-nowrap">Call D. H/L Break</th>
                  <th className="px-2 py-2.5 text-right whitespace-nowrap">Call LTP</th>
                  <th className="px-2 py-2.5 text-right whitespace-nowrap">Call LTP Chng</th>
                  <th className="px-2 py-2.5 text-right whitespace-nowrap">Call Chng. in OI</th>
                  <th className="px-2 py-2.5 text-center whitespace-nowrap">Call OI Interpretation</th>
                  <th className="px-3 py-2.5 text-center whitespace-nowrap text-sky-400">Strike</th>
                  <th className="px-2 py-2.5 text-center whitespace-nowrap">Put Oi Interpretation</th>
                  <th className="px-2 py-2.5 text-right whitespace-nowrap">Put Chng. in OI</th>
                  <th className="px-2 py-2.5 text-right whitespace-nowrap">Put LTP Chng</th>
                  <th className="px-2 py-2.5 text-right whitespace-nowrap">Put LTP</th>
                  <th className="px-2 py-2.5 text-center whitespace-nowrap">Put D. H/L Break</th>
                  <th className="px-2 py-2.5 text-right whitespace-nowrap">Total OI Chng</th>
                  <th className="px-2 py-2.5 text-right whitespace-nowrap">Put OI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1e2a45]/60">
                {visible.map((r) => (
                  <tr key={r.index} className="hover:bg-[#16223d]/70">
                    <td className="px-2 py-1.5 text-center text-slate-400">{r.index}</td>
                    <td className="px-2 py-1.5 font-semibold text-white whitespace-nowrap">{r.time_range}</td>
                    <td className="px-2 py-1.5 text-right text-slate-200">{r.call_oi.toLocaleString("en-IN")}</td>
                    <td className="px-2 py-1.5 text-right text-slate-300">{r.call_total_oi_chng.toLocaleString("en-IN")}</td>
                    <td className="px-2 py-1.5 text-center text-slate-400">{r.call_hl_break}</td>
                    <td className="px-2 py-1.5 text-right text-slate-200">{formatNumber(r.call_ltp)}</td>
                    <td className={cn("px-2 py-1.5 text-right font-semibold", r.call_ltp_chng >= 0 ? "text-emerald-400" : "text-rose-400")}>
                      {formatNumber(r.call_ltp_chng)}
                    </td>
                    <td className={cn("px-2 py-1.5 text-right font-medium", r.call_oi_chng >= 0 ? "text-emerald-400" : "text-rose-400")}>
                      {r.call_oi_chng.toLocaleString("en-IN")}
                    </td>
                    <td className="px-2 py-1.5 text-center"><InterpPill label={r.call_interp} side="CE" /></td>
                    <td className="px-3 py-1.5 text-center font-bold text-white bg-[#0a1222]">{r.strike}</td>
                    <td className="px-2 py-1.5 text-center"><InterpPill label={r.put_interp} side="PE" /></td>
                    <td className={cn("px-2 py-1.5 text-right font-medium", r.put_oi_chng >= 0 ? "text-emerald-400" : "text-rose-400")}>
                      {r.put_oi_chng.toLocaleString("en-IN")}
                    </td>
                    <td className={cn("px-2 py-1.5 text-right font-semibold", r.put_ltp_chng >= 0 ? "text-emerald-400" : "text-rose-400")}>
                      {formatNumber(r.put_ltp_chng)}
                    </td>
                    <td className="px-2 py-1.5 text-right text-slate-200">{formatNumber(r.put_ltp)}</td>
                    <td className="px-2 py-1.5 text-center text-slate-400">{r.put_hl_break}</td>
                    <td className="px-2 py-1.5 text-right text-slate-300">{r.put_total_oi_chng.toLocaleString("en-IN")}</td>
                    <td className="px-2 py-1.5 text-right text-slate-200">{r.put_oi.toLocaleString("en-IN")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#1e2a45] bg-[#0a1222] px-4 py-2.5 text-xs text-slate-400">
            <div className="flex items-center gap-2">
              <span>Rows per page:</span>
              <Select value={String(rowsPerPage)} onChange={(e) => { setRowsPerPage(Number(e.target.value)); setPage(1); }} className="h-7 w-16">
                <option value="10" className="bg-[#0e1628]">10</option>
                <option value="25" className="bg-[#0e1628]">25</option>
                <option value="50" className="bg-[#0e1628]">50</option>
              </Select>
            </div>
            <div className="flex items-center gap-4">
              <span className="text-slate-300 tabular-nums">{total === 0 ? "0 - 0 of 0" : `${startIdx + 1} - ${endIdx} of ${total}`}</span>
              <button type="button" disabled={safePage <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="inline-flex items-center gap-1 hover:text-white disabled:opacity-40 cursor-pointer">
                <ChevronLeft className="h-3.5 w-3.5" /> Previous
              </button>
              <button type="button" disabled={safePage >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} className="inline-flex items-center gap-1 hover:text-white disabled:opacity-40 cursor-pointer">
                Next <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

