"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ChevronDown } from "lucide-react";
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
import type { OptionChainResponse } from "@/types/market";

const COLORS = ["#22a03c", "#e53924", "#0284c7", "#f59e0b", "#a855f7", "#14b8a6"];

export function MultipleOiChartView() {
  const { instruments, setMeta, refreshTick } = useMarket();
  const [mode, setMode] = useState<"live" | "historical">("live");
  const [symbol, setSymbol] = useState("BANKNIFTY");
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expiry, setExpiry] = useState("");
  const [spotPrice, setSpotPrice] = useState<number>(0);
  const [availableStrikes, setAvailableStrikes] = useState<number[]>([]);
  const [selectedStrikes, setSelectedStrikes] = useState<number[]>([]);
  const [dropdownOpen, setDropdownOpen] = useState(false);

  const [seriesRows, setSeriesRows] = useState<Array<Record<string, string | number>>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchComparison = useCallback(
    async (
      sym: string,
      exp: string,
      strikes: number[],
      m: "live" | "historical",
      dt: string
    ) => {
      if (strikes.length === 0) {
        setSeriesRows([]);
        setLoading(false);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const results = await Promise.all(
          strikes.map((k) =>
            apiFetch<{ chart_series: Array<{ time: string; call_oi: number; put_oi: number }> }>(
              `/options-strike-analysis${buildQuery({
                symbol: sym,
                mode: m,
                expiry: exp || undefined,
                strike_price: k,
                date: m === "historical" ? dt : undefined,
                interval: "5m",
              })}`
            )
          )
        );
        const baseTimes = results[0]?.chart_series ?? [];
        const merged = baseTimes.map((pt, idx) => {
          const row: Record<string, string | number> = { time: pt.time };
          strikes.forEach((k, si) => {
            const item = results[si]?.chart_series[idx];
            if (item) {
              row[`${k} CE`] = item.call_oi;
              row[`${k} PE`] = item.put_oi;
            }
          });
          return row;
        });
        setSeriesRows(merged);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load Multiple OI Chart.");
      } finally {
        setLoading(false);
      }
    },
    []
  );

  // Auto-load available strikes AND default to ATM ± 1 (3 strikes) immediately with real backend data
  useEffect(() => {
    let active = true;
    apiFetch<OptionChainResponse>(
      `/option-chain${buildQuery({ symbol, expiry: expiry || undefined, strike_range: 8 })}`
    )
      .then((res) => {
        if (!active) return;
        setMeta(res.meta);
        setSpotPrice(res.spot_price);
        const resolvedExp = expiry || res.expiry;
        if (!expiry) setExpiry(res.expiry);
        const strikes = res.strikes.map((s) => s.strike_price);
        setAvailableStrikes(strikes);

        const atmIdx = Math.max(0, res.strikes.findIndex((s) => s.is_atm));
        const defaultStrikes = strikes.slice(Math.max(0, atmIdx - 1), Math.min(strikes.length, atmIdx + 2));
        setSelectedStrikes((prev) => {
          const next = prev.length > 0 && prev.every((k) => strikes.includes(k)) ? prev : defaultStrikes;
          fetchComparison(symbol, resolvedExp, next, mode, selectedDate);
          return next;
        });
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load option strikes.");
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [symbol, expiry, refreshTick]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggleStrike = (k: number) => {
    setSelectedStrikes((prev) =>
      prev.includes(k) ? prev.filter((x) => x !== k) : [...prev, k].slice(0, 6)
    );
  };

  const handleGo = (e: React.FormEvent) => {
    e.preventDefault();
    setDropdownOpen(false);
    fetchComparison(symbol, expiry, selectedStrikes, mode, selectedDate);
  };

  const inst = instruments.find((i) => i.symbol === symbol);
  const expiries = inst?.expiries ?? (expiry ? [expiry] : []);

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 text-sm">
        <h1 className="font-semibold text-white">Multiple Oi Chart</h1>
        <span className="text-slate-600">|</span>
        <span className="text-xs text-slate-400">Options Analysis</span>
      </div>

      <form onSubmit={handleGo} className="rounded-lg border border-[#1e2a45] bg-[#0e1628] px-3 py-2 shadow-sm">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-2">
            <div className="mb-1.5 text-[11px] font-medium text-slate-400">Mode</div>
            <div className="flex h-8 items-center gap-3 text-xs">
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-200 whitespace-nowrap">
                <input
                  type="radio"
                  name="moc-mode"
                  checked={mode === "live"}
                  onChange={() => setMode("live")}
                  className="accent-[#e53924]"
                />
                Live data
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-200 whitespace-nowrap">
                <input
                  type="radio"
                  name="moc-mode"
                  checked={mode === "historical"}
                  onChange={() => setMode("historical")}
                  className="accent-[#e53924]"
                />
                Historical
              </label>
            </div>
          </div>

          <div className="lg:col-span-2">
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Select Name</label>
            <Select
              className="w-full"
              value={symbol}
              onChange={(e) => {
                setSymbol(e.target.value);
                setSelectedStrikes([]);
              }}
            >
              <option value="NIFTY" className="bg-[#0e1628]">NIFTY</option>
              <option value="BANKNIFTY" className="bg-[#0e1628]">BANKNIFTY</option>
              <option value="FINNIFTY" className="bg-[#0e1628]">FINNIFTY</option>
              <option value="MIDCPNIFTY" className="bg-[#0e1628]">MIDCPNIFTY</option>
            </Select>
          </div>

          <div className="lg:col-span-2">
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Select Date</label>
            <Input
              type="date"
              value={selectedDate}
              disabled={mode === "live"}
              onChange={(e) => setSelectedDate(e.target.value)}
            />
          </div>

          <div className="lg:col-span-2">
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Expiry Date</label>
            <Select className="w-full" value={expiry} onChange={(e) => setExpiry(e.target.value)}>
              {expiries.map((exp) => (
                <option key={exp} value={exp} className="bg-[#0e1628]">
                  {exp}
                </option>
              ))}
            </Select>
          </div>

          <div className="lg:col-span-3 relative">
            <div className="mb-1.5 text-[11px] font-medium text-slate-400">Select Strike Price (up to 6)</div>
            <button
              type="button"
              onClick={() => setDropdownOpen((v) => !v)}
              className="flex h-8 w-full items-center justify-between rounded-md border border-[#243456] bg-[#09101f] px-2.5 text-xs text-slate-200 cursor-pointer"
            >
              <span className="truncate">
                {selectedStrikes.length === 0
                  ? "Please select strike price"
                  : selectedStrikes.join(", ")}
              </span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            </button>
            {dropdownOpen && (
              <div className="absolute left-0 right-0 top-14 z-40 max-h-56 overflow-y-auto rounded-md border border-[#2a3b60] bg-[#0e1628] p-2 shadow-xl space-y-1">
                {availableStrikes.map((k) => (
                  <label
                    key={k}
                    className="flex items-center gap-2 rounded px-2 py-1 text-xs text-slate-200 hover:bg-[#141f38] cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={selectedStrikes.includes(k)}
                      onChange={() => toggleStrike(k)}
                      className="accent-[#e53924]"
                    />
                    <span>{k}</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-1">
            <div className="mb-1.5 text-[11px] font-medium text-slate-400">Action</div>
            <button
              type="submit"
              className="h-8 w-full rounded-[4px] bg-[#c92a1d] px-3 text-xs font-semibold text-white hover:bg-[#b02216] cursor-pointer"
            >
              Go
            </button>
          </div>
        </div>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] tabular-nums">
        <span className="text-slate-400">
          Comparing Strikes: <strong className="text-white">{selectedStrikes.join(", ") || "None"}</strong>{" "}
          <span className="text-slate-500">(Solid = Call OI • Dashed = Put OI)</span>
        </span>
        {spotPrice > 0 && (
          <span className="text-slate-400">
            Underlying: <strong className="text-white">{symbol}</strong> at{" "}
            <strong className="text-white">{formatNumber(spotPrice)}</strong>
          </span>
        )}
      </div>

      {loading ? (
        <LoadingSkeleton rows={9} />
      ) : error ? (
        <ErrorState
          message={error}
          onRetry={() => fetchComparison(symbol, expiry, selectedStrikes, mode, selectedDate)}
        />
      ) : (
        <div className="relative rounded-lg border border-[#1e2a45] bg-[#0e1628] p-4 shadow-sm min-h-[420px] flex flex-col">
          <h2 className="mb-3 text-center text-sm font-semibold text-rose-400">Individual OI</h2>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center opacity-10 select-none">
            <span className="text-2xl font-extrabold text-slate-400">Smart Profit</span>
            <span className="text-xs font-semibold text-slate-400">{symbol}</span>
          </div>

          {seriesRows.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-16">
              <div className="text-xl font-bold text-slate-500">No strikes selected</div>
              <div className="mt-1 text-xs text-slate-400">Pick up to 6 strikes above and click Go.</div>
            </div>
          ) : (
            <div style={{ width: "100%", height: 390 }}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={seriesRows}>
                  <CartesianGrid stroke="#1b2640" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="time" tick={{ fill: "#8b9bb8", fontSize: 10 }} />
                  <YAxis
                    tickFormatter={(v) => formatCompact(Number(v))}
                    tick={{ fill: "#8b9bb8", fontSize: 10 }}
                    width={58}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0a1120",
                      border: "1px solid #2a3b60",
                      borderRadius: "6px",
                      fontSize: "11px",
                    }}
                    formatter={(val: number, name: string) => [val.toLocaleString("en-IN"), name]}
                  />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  {selectedStrikes.flatMap((k, idx) => [
                    <Line
                      key={`${k}-ce`}
                      type="monotone"
                      dataKey={`${k} CE`}
                      stroke={COLORS[idx % COLORS.length]}
                      strokeWidth={2}
                      dot={false}
                    />,
                    <Line
                      key={`${k}-pe`}
                      type="monotone"
                      dataKey={`${k} PE`}
                      stroke={COLORS[idx % COLORS.length]}
                      strokeDasharray="4 3"
                      strokeWidth={1.6}
                      dot={false}
                    />,
                  ])}
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
