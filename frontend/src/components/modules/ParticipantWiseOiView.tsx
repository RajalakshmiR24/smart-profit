"use client";

import React, { useEffect, useState } from "react";
import { apiFetch, buildQuery } from "@/lib/api";
import { useMarket } from "@/context/MarketContext";
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";
import { ErrorState } from "@/components/common/ErrorState";
import { Input } from "@/components/ui/input";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { DataMeta } from "@/types/market";

interface ParticipantRow {
  index: number;
  participant: string;
  type: string;
  long: number;
  long_pct: number;
  short: number;
  short_pct: number;
  total_diff: number;
  chng_long: number;
  chng_short: number;
  chng_total: number;
  interpretation: "Bullish" | "Bearish";
}

interface ParticipantGroup {
  participant: string;
  rows: ParticipantRow[];
}

interface ParticipantResponse {
  selected_date: string;
  display_date: string;
  groups: ParticipantGroup[];
  meta: DataMeta;
}

export function ParticipantWiseOiView() {
  const { setMeta, refreshTick } = useMarket();
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [data, setData] = useState<ParticipantResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let active = true;
    apiFetch<ParticipantResponse>(`/participant-wise-oi${buildQuery({ date: selectedDate })}`)
      .then((res) => {
        if (!active) return;
        setError(null);
        setData(res);
        setMeta(res.meta);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load participant-wise OI.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedDate, refreshTick, tick, setMeta]);

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-sm">
        <h1 className="font-semibold text-white">Participant Wise Oi</h1>
        <span className="text-slate-600">|</span>
        <span className="text-xs text-slate-400">FII &amp; DII Activity</span>
      </div>

      <div className="overflow-hidden rounded-lg border border-[#1e2a45] bg-[#0e1628] shadow-sm">
        <div className="px-4 py-3 text-center border-b border-[#1e2a45]/60">
          <h2 className="text-sm font-semibold text-[#c92a1d]">
            Participant Wise OI (No. Of Contracts)
          </h2>
        </div>

        <div className="px-4 py-2.5 border-b border-[#1e2a45]/60 flex items-center justify-between flex-wrap gap-2">
          <div className="w-52">
            <Input
              type="date"
              value={selectedDate}
              onChange={(e) => {
                setSelectedDate(e.target.value);
                setLoading(true);
              }}
            />
          </div>
          {data && (
            <span className="text-[11px] text-slate-400">
              Showing data for <strong className="text-slate-200">{data.display_date}</strong>
            </span>
          )}
        </div>

        {loading ? (
          <div className="p-4">
            <LoadingSkeleton rows={12} />
          </div>
        ) : error || !data ? (
          <div className="p-4">
            <ErrorState
              message={error || "No data available."}
              onRetry={() => {
                setLoading(true);
                setTick((n) => n + 1);
              }}
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs tabular-nums">
              <thead>
                <tr className="border-b border-[#1e2a45] bg-[#0a1222] text-[11px] font-semibold text-slate-300">
                  <th className="px-3 py-2.5 text-center w-10">#</th>
                  <th className="px-3 py-2.5 text-left whitespace-nowrap">Type</th>
                  <th className="px-3 py-2.5 text-right whitespace-nowrap">Long</th>
                  <th className="px-3 py-2.5 text-right whitespace-nowrap">Short</th>
                  <th className="px-3 py-2.5 text-right whitespace-nowrap">Total Diff.</th>
                  <th className="px-3 py-2.5 text-right whitespace-nowrap">Chng. In Long</th>
                  <th className="px-3 py-2.5 text-right whitespace-nowrap">Chng. In Short</th>
                  <th className="px-3 py-2.5 text-right whitespace-nowrap">Chng. In Total</th>
                  <th className="px-3 py-2.5 text-center whitespace-nowrap">Interpretation</th>
                </tr>
              </thead>
              <tbody>
                {data.groups.map((grp) => (
                  <React.Fragment key={grp.participant}>
                    <tr className="border-y border-[#1e2a45] bg-[#131d33]">
                      <td colSpan={9} className="px-3 py-1.5 text-xs font-bold text-slate-200">
                        {grp.participant}
                      </td>
                    </tr>
                    {grp.rows.map((row) => (
                      <tr
                        key={`${grp.participant}-${row.type}`}
                        className="border-b border-[#1a253d] hover:bg-[#16223d]/60"
                      >
                        <td className="px-3 py-2 text-center font-semibold text-slate-400">
                          {row.index}
                        </td>
                        <td className="px-3 py-2 text-slate-200 whitespace-nowrap">{row.type}</td>
                        <td className="px-3 py-2 text-right whitespace-nowrap">
                          <span className="font-bold text-white">{formatNumber(row.long, 0)}</span>{" "}
                          <span className="text-[11px] text-slate-400">({row.long_pct} %)</span>
                        </td>
                        <td className="px-3 py-2 text-right whitespace-nowrap">
                          <span className="font-bold text-white">{formatNumber(row.short, 0)}</span>{" "}
                          <span className="text-[11px] text-slate-400">({row.short_pct} %)</span>
                        </td>
                        <td
                          className={cn(
                            "px-3 py-2 text-right font-semibold",
                            row.total_diff >= 0 ? "text-[#22a03c]" : "text-[#e53924]"
                          )}
                        >
                          {formatNumber(row.total_diff, 0)}
                        </td>
                        <td className="px-3 py-2 text-right font-semibold text-slate-200">
                          {formatNumber(row.chng_long, 0)}
                        </td>
                        <td className="px-3 py-2 text-right font-semibold text-slate-200">
                          {formatNumber(row.chng_short, 0)}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <span
                            className={cn(
                              "inline-flex min-w-[72px] justify-end rounded-[3px] px-2 py-0.5 text-[11px] font-semibold",
                              row.chng_total >= 0
                                ? "bg-emerald-500/15 text-[#22a03c]"
                                : "bg-rose-500/15 text-[#e53924]"
                            )}
                          >
                            {formatNumber(row.chng_total, 0)}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-center whitespace-nowrap">
                          <span
                            className={cn(
                              "inline-flex min-w-[66px] justify-center rounded-[4px] px-2.5 py-0.5 text-[10.5px] font-semibold text-white",
                              row.interpretation === "Bullish"
                                ? "bg-[#22a03c]"
                                : "bg-[#e53924]"
                            )}
                          >
                            {row.interpretation}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

