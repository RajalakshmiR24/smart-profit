"use client";

import React, { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { apiFetch, buildQuery } from "@/lib/api";
import { useMarket } from "@/context/MarketContext";
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";
import { ErrorState } from "@/components/common/ErrorState";
import { Select } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { DataMeta } from "@/types/market";

interface SpurtRow {
  strike: number;
  type: "CE" | "PE";
  ltp: number;
  prev_close: number;
  ltp_chng_pct: number;
  oi_chng_pct: number;
  new_oi: number;
  old_oi: number;
  oi_chng: number;
  volume: number;
}

interface OptionsSpurtResponse {
  mode: "live" | "historical";
  symbol: string;
  expiry: string;
  available_expiries: string[];
  spot_price: number;
  selected_date: string;
  long_build_up: SpurtRow[];
  short_build_up: SpurtRow[];
  short_unwinding: SpurtRow[];
  long_unwinding: SpurtRow[];
  meta: DataMeta;
}

function SpurtQuadrantTable({ title, rows }: { title: string; rows: SpurtRow[] }) {
  const [rowsPerPage, setRowsPerPage] = useState(7);
  const [page, setPage] = useState(1);

  const total = rows.length;
  const totalPages = Math.max(1, Math.ceil(total / rowsPerPage));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * rowsPerPage;
  const endIdx = Math.min(total, startIdx + rowsPerPage);
  const visible = rows.slice(startIdx, endIdx);

  return (
    <div className="overflow-hidden rounded-lg border border-[#1e2a45] bg-[#0e1628] shadow-sm flex flex-col">
      <div className="border-b border-[#1e2a45] px-4 py-2.5 text-sm font-semibold text-slate-200">
        {title}
      </div>
      <div className="overflow-x-auto flex-1">
        <table className="w-full border-collapse text-[11px] tabular-nums">
          <thead>
            <tr className="border-b border-[#1e2a45] bg-[#0a1222] text-[10px] font-semibold text-slate-400">
              <th className="px-2.5 py-2 text-left">Strike</th>
              <th className="px-2 py-2 text-center">Type</th>
              <th className="px-2 py-2 text-right">LTP</th>
              <th className="px-2 py-2 text-right whitespace-nowrap">Prev. Close</th>
              <th className="px-2 py-2 text-right whitespace-nowrap">% Chng. LTP</th>
              <th className="px-2 py-2 text-right whitespace-nowrap">% Chng. OI</th>
              <th className="px-2 py-2 text-right whitespace-nowrap">New OI</th>
              <th className="px-2 py-2 text-right whitespace-nowrap">Old OI</th>
              <th className="px-2 py-2 text-right whitespace-nowrap">OI Chng.</th>
              <th className="px-2.5 py-2 text-right">Volume</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1e2a45]/60">
            {visible.length === 0 ? (
              <tr>
                <td colSpan={10} className="py-6 text-center text-xs text-slate-500">No matching strikes</td>
              </tr>
            ) : (
              visible.map((r) => (
                <tr key={`${r.strike}-${r.type}`} className="hover:bg-[#16223d]/70">
                  <td className="px-2.5 py-1.5 font-bold text-white">{r.strike}</td>
                  <td className={cn("px-2 py-1.5 text-center font-bold", r.type === "CE" ? "text-emerald-400" : "text-rose-400")}>
                    {r.type}
                  </td>
                  <td className="px-2 py-1.5 text-right text-slate-200">{formatNumber(r.ltp)}</td>
                  <td className="px-2 py-1.5 text-right text-slate-400">{formatNumber(r.prev_close)}</td>
                  <td className={cn("px-2 py-1.5 text-right font-semibold", r.ltp_chng_pct >= 0 ? "text-emerald-400" : "text-rose-400")}>
                    {r.ltp_chng_pct.toFixed(2)} %
                  </td>
                  <td className={cn("px-2 py-1.5 text-right font-semibold", r.oi_chng_pct >= 0 ? "text-emerald-400" : "text-rose-400")}>
                    {r.oi_chng_pct.toFixed(2)} %
                  </td>
                  <td className="px-2 py-1.5 text-right text-slate-200">{r.new_oi.toLocaleString("en-IN")}</td>
                  <td className="px-2 py-1.5 text-right text-slate-400">{r.old_oi.toLocaleString("en-IN")}</td>
                  <td className={cn("px-2 py-1.5 text-right font-bold", r.oi_chng >= 0 ? "text-emerald-400" : "text-rose-400")}>
                    {r.oi_chng.toLocaleString("en-IN")}
                  </td>
                  <td className="px-2.5 py-1.5 text-right text-slate-300">{r.volume.toLocaleString("en-IN")}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#1e2a45] bg-[#0a1222] px-3 py-2 text-[11px] text-slate-400">
        <div className="flex items-center gap-1.5">
          <span>Rows per page:</span>
          <Select value={String(rowsPerPage)} onChange={(e) => { setRowsPerPage(Number(e.target.value)); setPage(1); }} className="h-6 w-14 text-[11px]">
            <option value="5" className="bg-[#0e1628]">5</option>
            <option value="7" className="bg-[#0e1628]">7</option>
            <option value="15" className="bg-[#0e1628]">15</option>
          </Select>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-slate-300 tabular-nums">{total === 0 ? "0 - 0 of 0" : `${startIdx + 1} - ${endIdx} of ${total}`}</span>
          <button type="button" disabled={safePage <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="inline-flex items-center gap-0.5 hover:text-white disabled:opacity-40 cursor-pointer">
            <ChevronLeft className="h-3 w-3" /> Previous
          </button>
          <button type="button" disabled={safePage >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} className="inline-flex items-center gap-0.5 hover:text-white disabled:opacity-40 cursor-pointer">
            Next <ChevronRight className="h-3 w-3" />
          </button>
        </div>
      </div>
    </div>
  );
}

export function OptionsOISpurtView() {
  const { setMeta, refreshTick } = useMarket();
  const [mode, setMode] = useState<"live" | "historical">("live");
  const [symbol, setSymbol] = useState("BANKNIFTY");
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expiry, setExpiry] = useState("");
  const [search, setSearch] = useState("");

  const [query, setQuery] = useState({
    mode: "live" as "live" | "historical",
    symbol: "BANKNIFTY",
    date: new Date().toISOString().slice(0, 10),
    expiry: "",
    search: "",
    nonce: 0,
  });

  const [data, setData] = useState<OptionsSpurtResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const qs = buildQuery({
      symbol: query.symbol,
      mode: query.mode,
      date: query.mode === "historical" ? query.date : undefined,
      expiry: query.expiry || undefined,
      search: query.search || undefined,
    });
    apiFetch<OptionsSpurtResponse>(`/options-oi-spurt${qs}`)
      .then((res) => {
        if (!active) return;
        setError(null);
        setData(res);
        setMeta(res.meta);
        setExpiry((prev) => prev || res.expiry);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load Options OI Spurt.");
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
    setQuery({ mode, symbol, date: selectedDate, expiry, search, nonce: Date.now() });
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 text-sm">
        <h1 className="font-semibold text-white">Oi Spurt</h1>
        <span className="text-slate-600">|</span>
        <span className="text-xs text-slate-400">Options Analysis</span>
      </div>

      <form onSubmit={handleGo} className="rounded-lg border border-[#1e2a45] bg-[#0e1628] px-3 py-2 shadow-sm">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-2">
            <div className="mb-1.5 text-[11px] font-medium text-slate-400">Mode</div>
            <div className="flex h-8 items-center gap-3 text-xs">
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-200 whitespace-nowrap">
                <input type="radio" name="osp-mode" checked={mode === "live"} onChange={() => setMode("live")} className="accent-[#e53924]" />
                <span>Live data</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-200 whitespace-nowrap">
                <input type="radio" name="osp-mode" checked={mode === "historical"} onChange={() => setMode("historical")} className="accent-[#e53924]" />
                <span>Historical</span>
              </label>
            </div>
          </div>

          <div className="lg:col-span-2">
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Select Name</label>
            <Select className="w-full" value={symbol} onChange={(e) => setSymbol(e.target.value)}>
              <option value="NIFTY" className="bg-[#0e1628]">NIFTY</option>
              <option value="BANKNIFTY" className="bg-[#0e1628]">BANKNIFTY</option>
              <option value="FINNIFTY" className="bg-[#0e1628]">FINNIFTY</option>
              <option value="MIDCPNIFTY" className="bg-[#0e1628]">MIDCPNIFTY</option>
            </Select>
          </div>

          <div className="lg:col-span-2">
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Select Date</label>
            <Input type="date" value={selectedDate} disabled={mode === "live"} onChange={(e) => setSelectedDate(e.target.value)} />
          </div>

          <div className="lg:col-span-2">
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Select Expiry Date</label>
            <Select className="w-full" value={expiry} onChange={(e) => setExpiry(e.target.value)}>
              {(data?.available_expiries ?? [expiry]).filter(Boolean).map((exp) => (
                <option key={exp} value={exp} className="bg-[#0e1628]">{exp}</option>
              ))}
            </Select>
          </div>

          <div className="lg:col-span-3">
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Search</label>
            <Input placeholder="Search for particular strike" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>

          <div className="lg:col-span-1">
            <div className="mb-1.5 text-[11px] font-medium text-slate-400">Action</div>
            <button type="submit" className="h-8 w-full rounded-[4px] bg-[#c92a1d] px-3 text-xs font-semibold text-white hover:bg-[#b02216] cursor-pointer">
              Go
            </button>
          </div>
        </div>
      </form>

      {data && (
        <div className="text-right text-[11px] text-slate-400 tabular-nums">
          Underlying: <strong className="text-white">{data.symbol}</strong> at <strong className="text-white">{formatNumber(data.spot_price)}</strong> as on {data.meta.market_session.exchange_time}
        </div>
      )}

      {loading ? (
        <LoadingSkeleton rows={10} />
      ) : error || !data ? (
        <ErrorState message={error || "No Options OI Spurt data."} onRetry={() => setQuery((q) => ({ ...q, nonce: Date.now() }))} />
      ) : (
        <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
          <SpurtQuadrantTable title="Long Build Up" rows={data.long_build_up} />
          <SpurtQuadrantTable title="Short Build Up" rows={data.short_build_up} />
          <SpurtQuadrantTable title="Short Unwinding" rows={data.short_unwinding} />
          <SpurtQuadrantTable title="Long Unwinding" rows={data.long_unwinding} />
        </div>
      )}
    </div>
  );
}

