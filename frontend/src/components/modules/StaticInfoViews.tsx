"use client";

import React, { useEffect, useMemo, useState } from "react";
import { ArrowUpDown, CalendarDays, Check } from "lucide-react";
import { apiFetch, buildQuery } from "@/lib/api";
import { DashboardCard } from "@/components/common/DashboardCard";
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";
import { ErrorState } from "@/components/common/ErrorState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import Link from "next/link";

export function PlansView() {
  const plans = [
    {
      name: "Starter",
      price: "₹0",
      period: "/ month",
      tag: "Current",
      features: [
        "Dashboard & World Indices overview",
        "Sample dataset & educational sandbox",
        "Option Chain & SP Statistics",
        "Risk & Position Size Calculator",
      ],
      cta: "Active Plan",
      highlight: false,
    },
    {
      name: "Pro Trader",
      price: "₹1,499",
      period: "/ month",
      tag: "Popular",
      features: [
        "Full Futures & Options SP suite",
        "Trending SP & Big SP Movement alerts",
        "Connecting Dots confluence engine",
        "Multiple Window 4-pane terminal",
      ],
      cta: "Configure Provider",
      highlight: true,
    },
    {
      name: "Institutional Desk",
      price: "₹3,999",
      period: "/ month",
      tag: "Desk",
      features: [
        "Authorized broker live feed adapters",
        "Multi-leg Strategy Builder & Payoffs",
        "Historical SP & EOD Analyzer archive",
        "Dedicated WebSocket & audit logs",
      ],
      cta: "Open Settings",
      highlight: false,
    },
  ];

  return (
    <div className="space-y-2.5">
      <div>
        <h1 className="text-lg font-bold tracking-tight text-white">Smart Profit Plans</h1>
        <p className="text-xs text-slate-400">
          Transparent terminal tiers for individual option scalpers, swing traders, and research desks (display-only preview)
        </p>
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {plans.map((plan) => (
          <div
            key={plan.name}
            className={`rounded-xl border p-5 flex flex-col ${
              plan.highlight
                ? "border-rose-500/50 bg-gradient-to-b from-rose-500/10 to-[#0e1628]"
                : "border-[#1e2a45] bg-[#0e1628]"
            }`}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-white">{plan.name}</h2>
              <Badge variant={plan.highlight ? "bear" : "neutral"}>{plan.tag}</Badge>
            </div>
            <div className="mt-3 flex items-baseline gap-1">
              <span className="text-2xl font-extrabold text-white tabular-nums">{plan.price}</span>
              <span className="text-xs text-slate-400">{plan.period}</span>
            </div>
            <ul className="mt-4 flex-1 space-y-2 text-xs text-slate-300">
              {plan.features.map((f) => (
                <li key={f} className="flex items-start gap-2">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  <span>{f}</span>
                </li>
              ))}
            </ul>
            <Link href="/settings" className="mt-5">
              <Button variant={plan.highlight ? "default" : "outline"} className="w-full">
                {plan.cta}
              </Button>
            </Link>
          </div>
        ))}
      </div>
    </div>
  );
}

export function EventDaysView() {
  const events = [
    { date: "2027-01-07", day: "Thursday", event: "NIFTY Weekly Expiry", impact: "HIGH", category: "Expiry" },
    { date: "2027-01-14", day: "Thursday", event: "India CPI Inflation Data", impact: "HIGH", category: "Macro" },
    { date: "2027-01-28", day: "Thursday", event: "Monthly F&O Expiry (All Indices)", impact: "EXTREME", category: "Expiry" },
    { date: "2027-02-01", day: "Monday", event: "Union Budget Session", impact: "EXTREME", category: "Policy" },
    { date: "2027-02-05", day: "Friday", event: "RBI Monetary Policy Decision", impact: "EXTREME", category: "Central Bank" },
    { date: "2027-02-25", day: "Thursday", event: "Monthly F&O Expiry", impact: "HIGH", category: "Expiry" },
  ];
  return (
    <div className="space-y-2.5">
      <div>
        <h1 className="text-lg font-bold tracking-tight text-white">Event Days</h1>
        <p className="text-xs text-slate-400">Sample upcoming expiry & macroeconomic catalysts to plan volatility exposure</p>
      </div>
      <DashboardCard title="Scheduled Market Catalysts" action={<CalendarDays className="h-4 w-4 text-rose-400" />}>
        <div className="divide-y divide-[#1e2a45]/60 text-xs">
          {events.map((e) => (
            <div key={e.date + e.event} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <div>
                <div className="font-semibold text-white">{e.event}</div>
                <div className="text-[11px] text-slate-400">{e.date} • {e.day} • {e.category}</div>
              </div>
              <Badge variant={e.impact === "EXTREME" ? "bear" : "warn"}>{e.impact}</Badge>
            </div>
          ))}
        </div>
      </DashboardCard>
    </div>
  );
}

interface HolidayItem {
  index: number;
  iso_date: string;
  date: string;
  day: string;
  description: string;
  validity: "Passed" | "Today" | "Upcoming";
}

interface MarketHolidaysResponse {
  year: number;
  available_years: number[];
  server_date: string;
  total: number;
  holidays: HolidayItem[];
}

export function MarketHolidaysView() {
  const [year, setYear] = useState(2026);
  const [sortKey, setSortKey] = useState<"iso_date" | "day" | "validity">("iso_date");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [data, setData] = useState<MarketHolidaysResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let active = true;
    apiFetch<MarketHolidaysResponse>(`/market-holidays${buildQuery({ year })}`)
      .then((res) => {
        if (!active) return;
        setError(null);
        setData(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load market holidays.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [year, tick]);

  const sortedRows = useMemo(() => {
    const list = [...(data?.holidays ?? [])];
    list.sort((a, b) => {
      const cmp = a[sortKey].localeCompare(b[sortKey]);
      return sortDir === "asc" ? cmp : -cmp;
    });
    return list;
  }, [data, sortKey, sortDir]);

  const toggleSort = (k: typeof sortKey) => {
    if (sortKey === k) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortKey(k);
      setSortDir("asc");
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2 text-sm">
          <h1 className="font-semibold text-white">Market Holidays</h1>
          <span className="text-slate-600">|</span>
          <span className="text-xs text-slate-400">Tool</span>
        </div>
        <div className="w-28">
          <Select
            className="w-full"
            value={String(year)}
            onChange={(e) => {
              setYear(Number(e.target.value));
              setLoading(true);
            }}
          >
            {(data?.available_years ?? [2025, 2026, 2027]).map((y) => (
              <option key={y} value={String(y)} className="bg-[#0e1628]">
                {y}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <div className="overflow-hidden rounded-lg border border-[#1e2a45] bg-[#0e1628] shadow-sm">
        <div className="border-b border-[#1e2a45] px-4 py-3 text-center">
          <h2 className="text-sm font-semibold text-[#c92a1d]">Market Holidays</h2>
        </div>

        {loading ? (
          <div className="p-4">
            <LoadingSkeleton rows={10} />
          </div>
        ) : error || !data ? (
          <div className="p-4">
            <ErrorState
              message={error || "No data."}
              onRetry={() => {
                setLoading(true);
                setTick((n) => n + 1);
              }}
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#1e2a45] bg-[#0a1222] text-[11px] font-semibold text-slate-300">
                  <th className="px-4 py-2.5 text-center w-10">#</th>
                  <th className="px-4 py-2.5 text-left whitespace-nowrap">
                    <button type="button" onClick={() => toggleSort("iso_date")} className="inline-flex items-center gap-1 hover:text-white cursor-pointer">
                      Date <ArrowUpDown className="h-3 w-3 opacity-60" />
                    </button>
                  </th>
                  <th className="px-4 py-2.5 text-left whitespace-nowrap">
                    <button type="button" onClick={() => toggleSort("day")} className="inline-flex items-center gap-1 hover:text-white cursor-pointer">
                      Day <ArrowUpDown className="h-3 w-3 opacity-60" />
                    </button>
                  </th>
                  <th className="px-4 py-2.5 text-left">Description</th>
                  <th className="px-4 py-2.5 text-center whitespace-nowrap w-40">
                    <button type="button" onClick={() => toggleSort("validity")} className="inline-flex items-center gap-1 hover:text-white cursor-pointer">
                      Validity <ArrowUpDown className="h-3 w-3 opacity-60" />
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1e2a45]/60">
                {sortedRows.map((h, i) => (
                  <tr key={h.iso_date} className="hover:bg-[#16223d]/60">
                    <td className="px-4 py-2.5 text-center font-semibold text-slate-400 tabular-nums">
                      {i + 1}
                    </td>
                    <td className="px-4 py-2.5 font-bold text-slate-100 tabular-nums whitespace-nowrap">
                      {h.date}
                    </td>
                    <td className="px-4 py-2.5 text-slate-300 whitespace-nowrap">{h.day}</td>
                    <td className="px-4 py-2.5 text-slate-200">{h.description}</td>
                    <td className="px-4 py-2.5 text-center whitespace-nowrap">
                      <span
                        className={cn(
                          "inline-flex min-w-[78px] justify-center rounded-[4px] px-3 py-0.5 text-[10.5px] font-semibold text-white",
                          h.validity === "Passed"
                            ? "bg-[#e53924]"
                            : h.validity === "Today"
                            ? "bg-[#f59e0b] text-[#0b1222]"
                            : "bg-[#22a03c]"
                        )}
                      >
                        {h.validity}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

interface UpdateLogEntry {
  type: "Release" | "Update" | "Fix";
  description: string;
}

interface UpdateLogGroup {
  date: string;
  iso_date: string;
  items: UpdateLogEntry[];
}

interface UpdateLogsResponse {
  total_groups: number;
  logs: UpdateLogGroup[];
}

export function UpdateLogsView() {
  const [data, setData] = useState<UpdateLogsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let active = true;
    apiFetch<UpdateLogsResponse>("/update-logs")
      .then((res) => {
        if (!active) return;
        setError(null);
        setData(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load update logs.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [tick]);

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 text-sm">
        <h1 className="font-semibold text-white">Website update logs</h1>
        <span className="text-slate-600">|</span>
        <span className="text-xs text-slate-400">Info</span>
      </div>

      <div className="rounded-lg border border-[#1e2a45] bg-[#0e1628] p-5 shadow-sm space-y-5">
        <h2 className="text-sm font-semibold text-slate-200">Update logs</h2>

        {loading ? (
          <LoadingSkeleton rows={8} />
        ) : error || !data ? (
          <ErrorState
            message={error || "No update logs available."}
            onRetry={() => {
              setLoading(true);
              setTick((n) => n + 1);
            }}
          />
        ) : (
          <div className="relative space-y-5">
            {/* Vertical Timeline Line */}
            <div className="pointer-events-none absolute left-[118px] top-2 bottom-2 w-0.5 bg-[#1e2a45] hidden sm:block" />

            {data.logs.map((group, gIdx) => (
              <div
                key={`${group.iso_date}-${gIdx}`}
                className="flex flex-col sm:flex-row sm:items-start gap-2 sm:gap-4"
              >
                <div className="w-[82px] shrink-0 pt-0.5 text-xs font-bold text-slate-300 tabular-nums">
                  {group.date}
                </div>

                <div className="flex-1 space-y-2">
                  {group.items.map((item, iIdx) => (
                    <div key={iIdx} className="flex items-start gap-3">
                      <span
                        className={cn(
                          "relative z-10 inline-flex w-[60px] shrink-0 justify-center rounded-full px-2 py-0.5 text-[10.5px] font-bold",
                          item.type === "Release"
                            ? "bg-[#22a03c] text-white"
                            : item.type === "Update"
                            ? "bg-amber-400 text-[#0b1222]"
                            : "bg-sky-500 text-white"
                        )}
                      >
                        {item.type}
                      </span>
                      <span className="text-xs leading-relaxed text-slate-200">
                        {item.description}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

