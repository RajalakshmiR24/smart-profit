"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { apiFetch, buildQuery } from "@/lib/api";
import { useMarket } from "@/context/MarketContext";
import { DashboardCard } from "@/components/common/DashboardCard";
import { DataTable, type ColumnDef } from "@/components/common/DataTable";
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";
import { ErrorState } from "@/components/common/ErrorState";
import { PriceChart } from "@/components/charts/PriceChart";
import { OITrendChart } from "@/components/charts/OIChart";
import { Tabs } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { formatCompact, formatNumber, formatSignedCompact, trendColorClass } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { HistoricalDataResponse } from "@/types/market";

type HistRow = HistoricalDataResponse["records"][number];

export default function HistoricalDataPage() {
  const { instrument, interval, refreshTick, setMeta } = useMarket();
  const [datasetType, setDatasetType] = useState<"oi" | "option_chain" | "futures" | "premium">("oi");
  const [selectedDate, setSelectedDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [data, setData] = useState<HistoricalDataResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const q = buildQuery({ symbol: instrument, dataset_type: datasetType, date: selectedDate, interval });
      const res = await apiFetch<HistoricalDataResponse>(`/historical-data${q}`);
      setError(null);
      setData(res);
      setMeta(res.meta);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load historical data.");
    } finally {
      setLoading(false);
    }
  }, [instrument, datasetType, selectedDate, interval, setMeta]);

  useEffect(() => {
    let active = true;
    const q = buildQuery({ symbol: instrument, dataset_type: datasetType, date: selectedDate, interval });
    apiFetch<HistoricalDataResponse>(`/historical-data${q}`)
      .then((res) => {
        if (!active) return;
        setError(null);
        setData(res);
        setMeta(res.meta);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load historical data.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [instrument, datasetType, selectedDate, interval, setMeta, refreshTick]);

  const columns = useMemo<ColumnDef<HistRow>[]>(
    () => [
      { key: "time", label: "Time / Date", sortable: true, sortValue: (r) => r.unix_time, render: (r) => <span className="font-semibold text-white">{r.time}</span> },
      { key: "open", label: "Open", align: "right", render: (r) => formatNumber(r.open) },
      { key: "high", label: "High", align: "right", render: (r) => formatNumber(r.high) },
      { key: "low", label: "Low", align: "right", render: (r) => formatNumber(r.low) },
      { key: "close", label: "Close", align: "right", sortable: true, sortValue: (r) => r.close, render: (r) => <span className="font-semibold text-white">{formatNumber(r.close)}</span> },
      { key: "volume", label: "Volume", align: "right", sortable: true, sortValue: (r) => r.volume, render: (r) => formatCompact(r.volume) },
      { key: "call_oi", label: "Call SP", align: "right", render: (r) => <span className="text-rose-300">{formatCompact(r.call_oi)}</span> },
      { key: "put_oi", label: "Put SP", align: "right", render: (r) => <span className="text-emerald-300">{formatCompact(r.put_oi)}</span> },
      { key: "futures_oi", label: "Futures SP", align: "right", render: (r) => formatCompact(r.futures_oi) },
      { key: "oi_diff", label: "SP Diff", align: "right", render: (r) => <span className={cn(trendColorClass(r.oi_diff))}>{formatSignedCompact(r.oi_diff)}</span> },
      { key: "pcr", label: "PCR", align: "right", sortable: true, sortValue: (r) => r.pcr, render: (r) => r.pcr.toFixed(2) },
    ],
    []
  );

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-white">Historical Data — {instrument}</h1>
          <p className="text-xs text-slate-400">
            Review historical SP, option chain, futures positioning, and OHLC bars by date and interval
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="w-40"
            aria-label="Select historical date"
          />
          <Tabs
            value={datasetType}
            onChange={setDatasetType}
            items={[
              { value: "oi", label: "Historical SP" },
              { value: "option_chain", label: "Option Chain" },
              { value: "futures", label: "Futures" },
              { value: "premium", label: "Premium" },
            ]}
          />
        </div>
      </div>

      {loading ? (
        <LoadingSkeleton rows={8} />
      ) : error || !data ? (
        <ErrorState message={error || "No historical data."} onRetry={load} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-lg border border-[#1e2a45] bg-[#0e1628] p-3">
              <div className="text-[10px] uppercase text-slate-400">Closing Price</div>
              <div className="mt-1 text-xl font-bold text-white tabular-nums">{formatNumber(data.summary.closing_price)}</div>
            </div>
            <div className="rounded-lg border border-[#1e2a45] bg-[#0e1628] p-3">
              <div className="text-[10px] uppercase text-emerald-300">Period High</div>
              <div className="mt-1 text-xl font-bold text-emerald-400 tabular-nums">{formatNumber(data.summary.period_high)}</div>
            </div>
            <div className="rounded-lg border border-[#1e2a45] bg-[#0e1628] p-3">
              <div className="text-[10px] uppercase text-rose-300">Period Low</div>
              <div className="mt-1 text-xl font-bold text-rose-400 tabular-nums">{formatNumber(data.summary.period_low)}</div>
            </div>
            <div className="rounded-lg border border-[#1e2a45] bg-[#0e1628] p-3">
              <div className="text-[10px] uppercase text-slate-400">Average PCR</div>
              <div className="mt-1 text-xl font-bold text-sky-400 tabular-nums">{data.summary.average_pcr.toFixed(2)}</div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
            <DashboardCard title="Historical Price Candles" subtitle={`${data.selected_date} • Interval ${data.interval}`}>
              <PriceChart
                data={data.records.map((r) => ({
                  time: r.unix_time,
                  open: r.open,
                  high: r.high,
                  low: r.low,
                  close: r.close,
                  volume: r.volume,
                }))}
                height={270}
              />
            </DashboardCard>

            <DashboardCard title="Historical Call vs Put SP">
              <OITrendChart
                data={data.records.map((r) => ({
                  time: r.time,
                  call_oi: r.call_oi,
                  put_oi: r.put_oi,
                  spot: r.close,
                }))}
                height={270}
              />
            </DashboardCard>
          </div>

          <DashboardCard title="Historical Dataset Records" subtitle={`${data.summary.records_count} bars loaded`}>
            <DataTable
              data={data.records}
              columns={columns}
              rowKey={(r) => `${r.unix_time}-${r.time}`}
              initialSortKey="time"
              initialSortDir="desc"
              pageSize={15}
            />
          </DashboardCard>
        </>
      )}
    </div>
  );
}
