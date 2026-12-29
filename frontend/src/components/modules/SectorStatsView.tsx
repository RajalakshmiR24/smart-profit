"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowUpDown,
  BarChart2,
  Download,
  RefreshCw,
  TrendingUp,
} from "lucide-react";
import { apiFetch, buildQuery } from "@/lib/api";
import { useMarket } from "@/context/MarketContext";
import { useTheme } from "@/context/ThemeContext";
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";
import { ErrorState } from "@/components/common/ErrorState";
import { Input } from "@/components/ui/input";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { DashboardSummary, FuturesOIResponse, FuturesOIRow } from "@/types/market";
import { getDefaultMarketMode, getDefaultTradingDate } from "@/lib/marketMode";

interface SectorConstituent {
  symbol: string;
  chgPct: number;
  contri: number;
  ltp: number;
  prevClose: number;
}

interface SectorBucket {
  name: string;
  ltp: number;
  change: number;
  changePct: number;
  rows: SectorConstituent[];
}

const SECTOR_DEFS: Array<{
  name: string;
  baseSpot: number;
  stocks: Array<{ symbol: string; baseLtp: number; weight: number }>;
}> = [
  {
    name: "NIFTY 50",
    baseSpot: 25295.35,
    stocks: [
      { symbol: "DRREDDY", baseLtp: 1353.0, weight: 0.03 },
      { symbol: "ADANIPORTS", baseLtp: 1824.9, weight: 0.03 },
      { symbol: "MAXHEALTH", baseLtp: 1111.3, weight: 0.025 },
      { symbol: "SUNPHARMA", baseLtp: 2153.8, weight: 0.04 },
      { symbol: "ICICIBANK", baseLtp: 1643.4, weight: 0.09 },
      { symbol: "HDFCLIFE", baseLtp: 587.7, weight: 0.02 },
      { symbol: "KOTAKBANK", baseLtp: 513.1, weight: 0.04 },
      { symbol: "TECHM", baseLtp: 895.9, weight: 0.02 },
      { symbol: "BAJFINANCE", baseLtp: 1081.1, weight: 0.04 },
      { symbol: "HDFCBANK", baseLtp: 1768.4, weight: 0.11 },
      { symbol: "RELIANCE", baseLtp: 1324.8, weight: 0.09 },
      { symbol: "INFY", baseLtp: 1882.75, weight: 0.06 },
      { symbol: "TCS", baseLtp: 4148.6, weight: 0.05 },
      { symbol: "LT", baseLtp: 3692.1, weight: 0.04 },
      { symbol: "SBIN", baseLtp: 846.9, weight: 0.04 },
      { symbol: "BHARTIARTL", baseLtp: 1644.2, weight: 0.04 },
      { symbol: "AXISBANK", baseLtp: 1164.55, weight: 0.03 },
      { symbol: "ITC", baseLtp: 476.3, weight: 0.04 },
    ],
  },
  {
    name: "NIFTY BANK",
    baseSpot: 63069.5,
    stocks: [
      { symbol: "ICICIBANK", baseLtp: 1296.25, weight: 0.24 },
      { symbol: "HDFCBANK", baseLtp: 1768.4, weight: 0.27 },
      { symbol: "SBIN", baseLtp: 846.9, weight: 0.12 },
      { symbol: "KOTAKBANK", baseLtp: 513.1, weight: 0.1 },
      { symbol: "AXISBANK", baseLtp: 1164.55, weight: 0.11 },
      { symbol: "INDUSINDBK", baseLtp: 985.4, weight: 0.06 },
      { symbol: "BANKBARODA", baseLtp: 293.2, weight: 0.05 },
      { symbol: "YESBANK", baseLtp: 20.75, weight: 0.05 },
    ],
  },
  {
    name: "NIFTY MID SELECT",
    baseSpot: 14196.6,
    stocks: [
      { symbol: "INDHOTEL", baseLtp: 899.35, weight: 0.12 },
      { symbol: "YESBANK", baseLtp: 20.75, weight: 0.08 },
      { symbol: "SUZLON", baseLtp: 32.06, weight: 0.1 },
      { symbol: "MCX", baseLtp: 5840.0, weight: 0.14 },
      { symbol: "NAUKRI", baseLtp: 1187.8, weight: 0.12 },
      { symbol: "INDUSINDBK", baseLtp: 985.4, weight: 0.12 },
      { symbol: "PERSISTENT", baseLtp: 6074.0, weight: 0.14 },
      { symbol: "COFORGE", baseLtp: 2193.5, weight: 0.18 },
    ],
  },
  {
    name: "NIFTY FIN SERVICE",
    baseSpot: 28278.25,
    stocks: [
      { symbol: "PFC", baseLtp: 307.8, weight: 0.07 },
      { symbol: "ICICIBANK", baseLtp: 1296.25, weight: 0.22 },
      { symbol: "HDFCLIFE", baseLtp: 587.7, weight: 0.06 },
      { symbol: "KOTAKBANK", baseLtp: 513.1, weight: 0.1 },
      { symbol: "BAJFINANCE", baseLtp: 1081.1, weight: 0.12 },
      { symbol: "CHOLAFIN", baseLtp: 1750.5, weight: 0.07 },
      { symbol: "ICICIGI", baseLtp: 1667.7, weight: 0.06 },
      { symbol: "SBIN", baseLtp: 846.9, weight: 0.1 },
      { symbol: "RECLTD", baseLtp: 279.9, weight: 0.05 },
      { symbol: "JIOFIN", baseLtp: 202.65, weight: 0.05 },
      { symbol: "BAJAJFINSV", baseLtp: 1817.6, weight: 0.05 },
      { symbol: "HDFCBANK", baseLtp: 1768.4, weight: 0.25 },
    ],
  },
  {
    name: "NIFTY IT",
    baseSpot: 31625.95,
    stocks: [
      { symbol: "PERSISTENT", baseLtp: 6074.0, weight: 0.09 },
      { symbol: "COFORGE", baseLtp: 2193.5, weight: 0.07 },
      { symbol: "TECHM", baseLtp: 895.9, weight: 0.1 },
      { symbol: "MPHASIS", baseLtp: 2279.2, weight: 0.05 },
      { symbol: "INFY", baseLtp: 1882.75, weight: 0.25 },
      { symbol: "HCLTECH", baseLtp: 1396.2, weight: 0.1 },
      { symbol: "LTM", baseLtp: 4113.5, weight: 0.06 },
      { symbol: "TCS", baseLtp: 4148.6, weight: 0.2 },
      { symbol: "WIPRO", baseLtp: 181.46, weight: 0.05 },
      { symbol: "OFSS", baseLtp: 9163.0, weight: 0.03 },
    ],
  },
  {
    name: "NIFTY INFRA",
    baseSpot: 9144.75,
    stocks: [
      { symbol: "SUZLON", baseLtp: 32.06, weight: 0.06 },
      { symbol: "INDHOTEL", baseLtp: 899.35, weight: 0.08 },
      { symbol: "CUMMINSIND", baseLtp: 4294.2, weight: 0.1 },
      { symbol: "ADANIPORTS", baseLtp: 1824.9, weight: 0.14 },
      { symbol: "MAXHEALTH", baseLtp: 1111.3, weight: 0.1 },
      { symbol: "MOTHERSON", baseLtp: 165.89, weight: 0.08 },
      { symbol: "GVT&D", baseLtp: 4092.3, weight: 0.08 },
      { symbol: "LT", baseLtp: 3692.1, weight: 0.2 },
      { symbol: "RELIANCE", baseLtp: 1324.8, weight: 0.16 },
    ],
  },
  {
    name: "NIFTY ENERGY",
    baseSpot: 36003.9,
    stocks: [
      { symbol: "SUZLON", baseLtp: 32.06, weight: 0.1 },
      { symbol: "GVT&D", baseLtp: 4092.3, weight: 0.1 },
      { symbol: "SIEMENS", baseLtp: 6420.0, weight: 0.12 },
      { symbol: "ADANIPOWER", baseLtp: 188.12, weight: 0.12 },
      { symbol: "ADANIENSOL", baseLtp: 1242.4, weight: 0.09 },
      { symbol: "ADANIGREEN", baseLtp: 1059.5, weight: 0.09 },
      { symbol: "ONGC", baseLtp: 214.21, weight: 0.15 },
      { symbol: "ABB", baseLtp: 7490.5, weight: 0.08 },
      { symbol: "HINDPETRO", baseLtp: 390.1, weight: 0.08 },
      { symbol: "GAIL", baseLtp: 179.83, weight: 0.07 },
    ],
  },
  {
    name: "NIFTY FMCG",
    baseSpot: 47460.9,
    stocks: [
      { symbol: "TATACONSUM", baseLtp: 1115.6, weight: 0.08 },
      { symbol: "BRITANNIA", baseLtp: 4640.5, weight: 0.07 },
      { symbol: "PATANJALI", baseLtp: 294.5, weight: 0.04 },
      { symbol: "UNITDSPR", baseLtp: 1325.6, weight: 0.06 },
      { symbol: "RADICO", baseLtp: 4207.4, weight: 0.04 },
      { symbol: "ITC", baseLtp: 476.3, weight: 0.28 },
      { symbol: "GODREJCP", baseLtp: 845.15, weight: 0.06 },
      { symbol: "NESTLEIND", baseLtp: 1282.3, weight: 0.1 },
      { symbol: "DABUR", baseLtp: 380.7, weight: 0.04 },
      { symbol: "HINDUNILVR", baseLtp: 2131.7, weight: 0.17 },
      { symbol: "VBL", baseLtp: 419.7, weight: 0.04 },
      { symbol: "COLPAL", baseLtp: 1605.0, weight: 0.02 },
    ],
  },
  {
    name: "NIFTY PHARMA",
    baseSpot: 31527.65,
    stocks: [
      { symbol: "SUNPHARMA", baseLtp: 2153.8, weight: 0.24 },
      { symbol: "TORNTPHARM", baseLtp: 5167.0, weight: 0.09 },
      { symbol: "MANKIND", baseLtp: 2835.7, weight: 0.07 },
      { symbol: "CIPLA", baseLtp: 1543.4, weight: 0.11 },
      { symbol: "ALKEM", baseLtp: 5296.5, weight: 0.05 },
      { symbol: "AUROPHARMA", baseLtp: 1933.0, weight: 0.06 },
      { symbol: "DIVISLAB", baseLtp: 12943.0, weight: 0.11 },
      { symbol: "GLENMARK", baseLtp: 3271.6, weight: 0.05 },
      { symbol: "LUPIN", baseLtp: 2109.0, weight: 0.08 },
      { symbol: "ZYDUSLIFE", baseLtp: 1301.0, weight: 0.06 },
      { symbol: "LAURUSLABS", baseLtp: 2846.9, weight: 0.08 },
    ],
  },
  {
    name: "NIFTY PSU BANK",
    baseSpot: 9200.95,
    stocks: [
      { symbol: "SBIN", baseLtp: 846.9, weight: 0.32 },
      { symbol: "BANKINDIA", baseLtp: 158.7, weight: 0.12 },
      { symbol: "MAHABANK", baseLtp: 87.28, weight: 0.08 },
      { symbol: "INDIANB", baseLtp: 866.15, weight: 0.14 },
      { symbol: "UNIONBANK", baseLtp: 195.19, weight: 0.12 },
      { symbol: "BANKBARODA", baseLtp: 293.2, weight: 0.14 },
      { symbol: "CANBK", baseLtp: 123.43, weight: 0.08 },
    ],
  },
  {
    name: "NIFTY SERV SECTOR",
    baseSpot: 32694.85,
    stocks: [
      { symbol: "ADANIPORTS", baseLtp: 1824.9, weight: 0.14 },
      { symbol: "MAXHEALTH", baseLtp: 1111.3, weight: 0.1 },
      { symbol: "ICICIBANK", baseLtp: 1296.25, weight: 0.2 },
      { symbol: "HDFCLIFE", baseLtp: 587.7, weight: 0.08 },
      { symbol: "KOTAKBANK", baseLtp: 513.1, weight: 0.1 },
      { symbol: "TECHM", baseLtp: 895.9, weight: 0.09 },
      { symbol: "HDFCBANK", baseLtp: 1768.4, weight: 0.19 },
      { symbol: "BHARTIARTL", baseLtp: 1644.2, weight: 0.1 },
    ],
  },
  {
    name: "NIFTY AUTO",
    baseSpot: 27883.35,
    stocks: [
      { symbol: "BOSCHLTD", baseLtp: 2760.0, weight: 0.09 },
      { symbol: "ASHOKLEY", baseLtp: 138.55, weight: 0.06 },
      { symbol: "TMPV", baseLtp: 247.6, weight: 0.08 },
      { symbol: "HEROMOTOCO", baseLtp: 5193.5, weight: 0.09 },
      { symbol: "BAJAJ-AUTO", baseLtp: 10344.0, weight: 0.12 },
      { symbol: "TVSMOTOR", baseLtp: 4228.2, weight: 0.09 },
      { symbol: "M&M", baseLtp: 3435.6, weight: 0.14 },
      { symbol: "MARUTI", baseLtp: 13207.0, weight: 0.15 },
      { symbol: "HYUNDAI", baseLtp: 1824.3, weight: 0.06 },
      { symbol: "EICHERMOT", baseLtp: 8372.5, weight: 0.06 },
      { symbol: "BHARATFORG", baseLtp: 1858.4, weight: 0.03 },
      { symbol: "MOTHERSON", baseLtp: 165.89, weight: 0.03 },
    ],
  },
  {
    name: "NIFTY METAL",
    baseSpot: 11339.25,
    stocks: [
      { symbol: "SAIL", baseLtp: 148.16, weight: 0.06 },
      { symbol: "HINDZINC", baseLtp: 528.5, weight: 0.09 },
      { symbol: "TATASTEEL", baseLtp: 157.04, weight: 0.16 },
      { symbol: "ADANIENT", baseLtp: 2548.9, weight: 0.14 },
      { symbol: "HINDALCO", baseLtp: 913.75, weight: 0.14 },
      { symbol: "APLAPOLLO", baseLtp: 1591.8, weight: 0.06 },
      { symbol: "NATIONALUM", baseLtp: 290.3, weight: 0.07 },
      { symbol: "JSWSTEEL", baseLtp: 1303.3, weight: 0.13 },
      { symbol: "VEDL", baseLtp: 221.2, weight: 0.06 },
      { symbol: "NMDC", baseLtp: 64.89, weight: 0.04 },
      { symbol: "JINDALSTEL", baseLtp: 1090.0, weight: 0.05 },
    ],
  },
  {
    name: "NIFTY COMMODITIES",
    baseSpot: 8988.8,
    stocks: [
      { symbol: "ADANIPOWER", baseLtp: 188.12, weight: 0.12 },
      { symbol: "ADANIENSOL", baseLtp: 1242.4, weight: 0.08 },
      { symbol: "ADANIGREEN", baseLtp: 1059.5, weight: 0.08 },
      { symbol: "ONGC", baseLtp: 214.21, weight: 0.14 },
      { symbol: "TATASTEEL", baseLtp: 157.04, weight: 0.14 },
      { symbol: "NTPC", baseLtp: 317.2, weight: 0.15 },
      { symbol: "SRF", baseLtp: 2430.0, weight: 0.09 },
      { symbol: "AMBUJACEM", baseLtp: 618.4, weight: 0.1 },
      { symbol: "HINDALCO", baseLtp: 913.75, weight: 0.1 },
    ],
  },
  {
    name: "NIFTY PVT BANK",
    baseSpot: 31310.2,
    stocks: [
      { symbol: "YESBANK", baseLtp: 20.75, weight: 0.06 },
      { symbol: "ICICIBANK", baseLtp: 1296.25, weight: 0.25 },
      { symbol: "KOTAKBANK", baseLtp: 513.1, weight: 0.14 },
      { symbol: "IDFCFIRSTB", baseLtp: 80.56, weight: 0.06 },
      { symbol: "FEDERALBNK", baseLtp: 341.0, weight: 0.07 },
      { symbol: "HDFCBANK", baseLtp: 1768.4, weight: 0.24 },
      { symbol: "AXISBANK", baseLtp: 1164.55, weight: 0.12 },
      { symbol: "INDUSINDBK", baseLtp: 985.4, weight: 0.06 },
    ],
  },
  {
    name: "NIFTY CONSR DURBL",
    baseSpot: 37280.8,
    stocks: [
      { symbol: "BLUESTARCO", baseLtp: 1644.5, weight: 0.12 },
      { symbol: "HAVELLS", baseLtp: 1032.0, weight: 0.13 },
      { symbol: "PGEL", baseLtp: 546.6, weight: 0.08 },
      { symbol: "VOLTAS", baseLtp: 1136.2, weight: 0.11 },
      { symbol: "AMBER", baseLtp: 6388.0, weight: 0.09 },
      { symbol: "TITAN", baseLtp: 4768.0, weight: 0.2 },
      { symbol: "DIXON", baseLtp: 12277.0, weight: 0.12 },
      { symbol: "CROMPTON", baseLtp: 213.99, weight: 0.07 },
      { symbol: "KALYANKJIL", baseLtp: 710.35, weight: 0.08 },
    ],
  },
  {
    name: "NIFTY HEALTHCARE",
    baseSpot: 19152.85,
    stocks: [
      { symbol: "DRREDDY", baseLtp: 1353.0, weight: 0.11 },
      { symbol: "MAXHEALTH", baseLtp: 1111.3, weight: 0.09 },
      { symbol: "BIOCON", baseLtp: 424.7, weight: 0.05 },
      { symbol: "SUNPHARMA", baseLtp: 2153.8, weight: 0.22 },
      { symbol: "TORNTPHARM", baseLtp: 5166.0, weight: 0.08 },
      { symbol: "MANKIND", baseLtp: 2835.7, weight: 0.06 },
      { symbol: "FORTIS", baseLtp: 915.0, weight: 0.05 },
      { symbol: "CIPLA", baseLtp: 1544.8, weight: 0.1 },
      { symbol: "APOLLOHOSP", baseLtp: 9489.5, weight: 0.08 },
      { symbol: "ALKEM", baseLtp: 5293.0, weight: 0.04 },
      { symbol: "AUROPHARMA", baseLtp: 1934.5, weight: 0.04 },
      { symbol: "DIVISLAB", baseLtp: 12946.0, weight: 0.05 },
      { symbol: "LUPIN", baseLtp: 2111.5, weight: 0.04 },
      { symbol: "GLENMARK", baseLtp: 3273.8, weight: 0.03 },
      { symbol: "ZYDUSLIFE", baseLtp: 1302.0, weight: 0.03 },
      { symbol: "LAURUSLABS", baseLtp: 2849.0, weight: 0.03 },
    ],
  },
  {
    name: "NIFTY OIL AND GAS",
    baseSpot: 10907.5,
    stocks: [
      { symbol: "ONGC", baseLtp: 214.25, weight: 0.18 },
      { symbol: "HINDPETRO", baseLtp: 390.0, weight: 0.1 },
      { symbol: "GAIL", baseLtp: 179.83, weight: 0.1 },
      { symbol: "BPCL", baseLtp: 290.75, weight: 0.11 },
      { symbol: "RELIANCE", baseLtp: 1324.8, weight: 0.25 },
      { symbol: "IOC", baseLtp: 146.58, weight: 0.1 },
      { symbol: "PETRONET", baseLtp: 340.9, weight: 0.08 },
      { symbol: "OIL", baseLtp: 418.15, weight: 0.08 },
    ],
  },
  {
    name: "NIFTY IND DEFENCE",
    baseSpot: 9761.7,
    stocks: [
      { symbol: "BDL", baseLtp: 1103.9, weight: 0.11 },
      { symbol: "MAZDOCK", baseLtp: 1866.7, weight: 0.12 },
      { symbol: "DATAPATTNS", baseLtp: 5207.4, weight: 0.08 },
      { symbol: "HAL", baseLtp: 5658.5, weight: 0.22 },
      { symbol: "COCHINSHIP", baseLtp: 1065.6, weight: 0.1 },
      { symbol: "BEL", baseLtp: 413.1, weight: 0.17 },
      { symbol: "SOLARINDS", baseLtp: 19605.0, weight: 0.11 },
      { symbol: "BHARATFORG", baseLtp: 1858.4, weight: 0.09 },
    ],
  },
];

function sectorSeedHash(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function SectorCard({ bucket }: { bucket: SectorBucket }) {
  const [filterText, setFilterText] = useState("");
  const [sortKey, setSortKey] = useState<"symbol" | "chgPct" | "contri" | "ltp" | "prevClose">("chgPct");
  const [sortDir, setSortDir] = useState<"asc" | "desc">(bucket.changePct >= 0 ? "desc" : "asc");

  const advCount = bucket.rows.filter((r) => r.chgPct >= 0).length;
  const decCount = bucket.rows.length - advCount;
  const advPct = bucket.rows.length > 0 ? (advCount / bucket.rows.length) * 100 : 50;

  const topAdv = [...bucket.rows].filter((r) => r.contri >= 0).sort((a, b) => b.contri - a.contri).slice(0, 3);
  const topDec = [...bucket.rows].filter((r) => r.contri < 0).sort((a, b) => a.contri - b.contri).slice(0, 3);

  const visible = useMemo(() => {
    const q = filterText.trim().toUpperCase();
    const list = bucket.rows.filter((r) => !q || r.symbol.includes(q));
    list.sort((a, b) => {
      const cmp =
        sortKey === "symbol" ? a.symbol.localeCompare(b.symbol) : a[sortKey] - b[sortKey];
      return sortDir === "asc" ? cmp : -cmp;
    });
    return list;
  }, [bucket.rows, filterText, sortKey, sortDir]);

  const toggleSort = (k: typeof sortKey) => {
    if (sortKey === k) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortKey(k);
      setSortDir("desc");
    }
  };

  return (
    <div className="overflow-hidden rounded-lg border border-[#1e2a45] bg-[#0e1628] shadow-sm flex flex-col">
      {/* Header */}
      <div className="border-b border-[#1e2a45] px-3.5 py-2.5 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
            <span className="font-bold text-white">{bucket.name}</span>
            <span className="text-slate-500">:</span>
            <span className="font-semibold text-slate-200">{formatNumber(bucket.ltp)}</span>
            <span
              className={cn(
                "rounded px-1.5 py-0.5 text-[10.5px] font-semibold",
                bucket.changePct >= 0
                  ? "bg-emerald-500/15 text-[#22a03c]"
                  : "bg-rose-500/15 text-[#e53924]"
              )}
            >
              {bucket.change >= 0 ? "+" : ""}
              {bucket.change.toFixed(2)} {bucket.changePct >= 0 ? "+" : ""}
              {bucket.changePct.toFixed(2)} %
            </span>
          </div>

          <div className="w-36 space-y-1 text-[10px] tabular-nums">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[#22a03c]">▲ {advCount}</span>
              <span className="text-slate-400">{bucket.rows.length}</span>
              <span className="font-semibold text-[#e53924]">▼ {decCount}</span>
            </div>
            <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-[#1a253d]">
              <div className="h-full bg-[#22a03c]" style={{ width: `${advPct}%` }} />
              <div className="h-full bg-[#e53924]" style={{ width: `${100 - advPct}%` }} />
            </div>
          </div>
        </div>

        {/* Inline top contributors */}
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10px] tabular-nums">
          {topAdv.map((r) => (
            <span key={`a-${r.symbol}`} className="text-[#22a03c]">
              ▲ {r.symbol} +{r.contri.toFixed(2)}
            </span>
          ))}
          {topDec.map((r) => (
            <span key={`d-${r.symbol}`} className="text-[#e53924]">
              ▼ {r.symbol} {r.contri.toFixed(2)}
            </span>
          ))}
        </div>

        {/* Search strip */}
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <input
            type="text"
            placeholder={`Filter ${bucket.name} symbols`}
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            className="h-6 w-48 rounded border border-[#243456] bg-[#0a1222] px-2 text-[11px] text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
          />
          <span className="text-[10.5px] text-slate-400 tabular-nums">
            Showing {visible.length} of {bucket.rows.length}
          </span>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-auto max-h-[290px]">
        <table className="w-full border-collapse text-[11px] tabular-nums">
          <thead className="sticky top-0 bg-[#0a1222] z-10">
            <tr className="border-b border-[#1e2a45] text-[10px] font-semibold text-slate-400">
              <th className="px-3 py-1.5 text-left">
                <button type="button" onClick={() => toggleSort("symbol")} className="inline-flex items-center gap-0.5 cursor-pointer hover:text-white">
                  SYMBOL <ArrowUpDown className="h-2.5 w-2.5 opacity-60" />
                </button>
              </th>
              <th className="px-2 py-1.5 text-center">CHART</th>
              <th className="px-2 py-1.5 text-right">
                <button type="button" onClick={() => toggleSort("chgPct")} className="inline-flex items-center gap-0.5 cursor-pointer hover:text-white">
                  CHG % <ArrowUpDown className="h-2.5 w-2.5 opacity-60" />
                </button>
              </th>
              <th className="px-2 py-1.5 text-right">
                <button type="button" onClick={() => toggleSort("contri")} className="inline-flex items-center gap-0.5 cursor-pointer hover:text-white">
                  CONTRI. <ArrowUpDown className="h-2.5 w-2.5 opacity-60" />
                </button>
              </th>
              <th className="px-2 py-1.5 text-right">
                <button type="button" onClick={() => toggleSort("ltp")} className="inline-flex items-center gap-0.5 cursor-pointer hover:text-white">
                  LTP <ArrowUpDown className="h-2.5 w-2.5 opacity-60" />
                </button>
              </th>
              <th className="px-3 py-1.5 text-right whitespace-nowrap">
                <button type="button" onClick={() => toggleSort("prevClose")} className="inline-flex items-center gap-0.5 cursor-pointer hover:text-white">
                  PREV CLOSE <ArrowUpDown className="h-2.5 w-2.5 opacity-60" />
                </button>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1a253d]">
            {visible.map((row) => (
              <tr key={row.symbol} className="hover:bg-[#16223d]/60">
                <td className="px-3 py-1.5 font-semibold text-slate-100 whitespace-nowrap">
                  {row.symbol}
                </td>
                <td className="px-2 py-1.5 text-center">
                  <div className="inline-flex items-center gap-1">
                    <Link
                      href={`/oi-charts?symbol=${row.symbol}`}
                      title="Price Chart"
                      className="text-slate-400 hover:text-sky-400"
                    >
                      <BarChart2 className="h-3 w-3" />
                    </Link>
                    <Link
                      href={`/futures/oi-chart?symbol=${row.symbol}`}
                      title="SP Trend"
                      className="text-slate-400 hover:text-emerald-400"
                    >
                      <TrendingUp className="h-3 w-3" />
                    </Link>
                  </div>
                </td>
                <td className="px-2 py-1.5 text-right">
                  <span
                    className={cn(
                      "inline-flex rounded px-1.5 py-0.5 text-[10px] font-semibold whitespace-nowrap",
                      row.chgPct >= 0
                        ? "bg-emerald-500/15 text-[#22a03c]"
                        : "bg-rose-500/15 text-[#e53924]"
                    )}
                  >
                    {row.chgPct >= 0 ? "+" : ""}
                    {row.chgPct.toFixed(2)} %
                  </span>
                </td>
                <td
                  className={cn(
                    "px-2 py-1.5 text-right font-semibold",
                    row.contri >= 0 ? "text-[#22a03c]" : "text-[#e53924]"
                  )}
                >
                  {row.contri >= 0 ? "+" : ""}
                  {row.contri.toFixed(2)}
                </td>
                <td className="px-2 py-1.5 text-right font-medium text-slate-200">
                  {row.ltp.toFixed(2)}
                </td>
                <td className="px-3 py-1.5 text-right text-slate-400">
                  {row.prevClose.toFixed(2)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function SectorStatsView() {
  const { setMeta, refreshTick } = useMarket();
  const { theme } = useTheme();
  const [mode, setMode] = useState<"live" | "historical">(getDefaultMarketMode);
  const [selectedDate, setSelectedDate] = useState(getDefaultTradingDate);
  const [fut, setFut] = useState<FuturesOIResponse | null>(null);
  const [dash, setDash] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiFetch<FuturesOIResponse>(`/futures-oi${buildQuery({ segment: "equity" })}`),
      apiFetch<DashboardSummary>(`/dashboard`),
    ])
      .then(([fRes, dRes]) => {
        if (!active) return;
        setError(null);
        setFut(fRes);
        setDash(dRes);
        setMeta(fRes.meta);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load sector stats.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refreshTick, tick, setMeta]);

  const buckets = useMemo<SectorBucket[]>(() => {
    const liveMap = new Map<string, FuturesOIRow>();
    for (const r of fut?.rows ?? []) {
      liveMap.set(r.symbol.toUpperCase(), r);
    }
    return SECTOR_DEFS.map((def) => {
      const rows: SectorConstituent[] = def.stocks.map((st) => {
        const live = liveMap.get(st.symbol.toUpperCase());
        if (live) {
          return {
            symbol: live.symbol,
            chgPct: live.price_change_pct,
            contri: Number(((def.baseSpot * st.weight * live.price_change_pct) / 100).toFixed(2)),
            ltp: live.spot_price,
            prevClose: live.prev_close,
          };
        }
        const h = sectorSeedHash(`${def.name}-${st.symbol}-${selectedDate}`);
        const chgPct = Number((((h % 380) - 190) / 100).toFixed(2));
        const prevClose = Number((st.baseLtp / (1 + chgPct / 100)).toFixed(2));
        const contri = Number(((def.baseSpot * st.weight * chgPct) / 100).toFixed(2));
        return {
          symbol: st.symbol,
          chgPct,
          contri,
          ltp: st.baseLtp,
          prevClose,
        };
      });

      const weightedPct = rows.reduce(
        (acc, r, idx) => acc + r.chgPct * (def.stocks[idx]?.weight ?? 0.08),
        0
      );
      const totalWeight = def.stocks.reduce((acc, s) => acc + s.weight, 0) || 1;
      const calcPct = Number((weightedPct / totalWeight).toFixed(2));
      const liveIdx = dash?.indices.find((i) =>
        def.name === "NIFTY 50"
          ? i.symbol === "NIFTY"
          : def.name === "NIFTY BANK"
          ? i.symbol === "BANKNIFTY"
          : def.name === "NIFTY FIN SERVICE"
          ? i.symbol === "FINNIFTY"
          : false
      );
      const ltp = liveIdx?.spot_price ?? Number((def.baseSpot * (1 + calcPct / 100)).toFixed(2));
      const changePct = liveIdx?.change_pct ?? calcPct;
      const change = liveIdx?.change ?? Number(((ltp * changePct) / 100).toFixed(2));
      return { name: def.name, ltp, change, changePct, rows };
    });
  }, [fut, dash, selectedDate]);

  const chartData = useMemo(() => {
    return [...buckets]
      .sort((a, b) => a.changePct - b.changePct)
      .map((b) => ({ name: b.name, changePct: Number(b.changePct.toFixed(2)) }));
  }, [buckets]);

  const exportCsv = () => {
    const lines = ["Sector,LTP,Change,Change%"];
    for (const b of buckets) {
      lines.push(`${b.name},${b.ltp},${b.change},${b.changePct}`);
    }
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "smart-profit-sector-stats.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const isLight = theme === "light";
  const niftyCard = buckets[0];
  const restCards = buckets.slice(1);

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 text-sm">
        <h1 className="font-semibold text-white">Sector Stats</h1>
        <span className="text-slate-600">|</span>
        <span className="text-xs text-slate-400">Equity</span>
      </div>

      {/* Filter Bar */}
      <div className="rounded-lg border border-[#1e2a45] bg-[#0e1628] px-3 py-2 shadow-sm flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-5">
          <div>
            <div className="mb-1.5 text-[11px] font-medium text-slate-400">Mode</div>
            <div className="flex h-8 items-center gap-3 text-xs">
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-200">
                <input
                  type="radio"
                  checked={mode === "live"}
                  onChange={() => setMode("live")}
                  className="accent-[#c92a1d]"
                />
                Live data
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-200">
                <input
                  type="radio"
                  checked={mode === "historical"}
                  onChange={() => setMode("historical")}
                  className="accent-[#c92a1d]"
                />
                Historical
              </label>
            </div>
          </div>

          <div className="w-44">
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Select Date</label>
            <Input
              type="date"
              value={selectedDate}
              disabled={mode === "live"}
              onChange={(e) => setSelectedDate(e.target.value)}
            />
          </div>

          <div>
            <div className="mb-1.5 text-[11px] font-medium text-slate-400">Action</div>
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                setTick((n) => n + 1);
              }}
              className="h-8 rounded-[4px] bg-[#c92a1d] px-4 text-xs font-semibold text-white hover:bg-[#b02216] cursor-pointer"
            >
              Go
            </button>
          </div>
        </div>

        {fut && (
          <div className="text-[11px] text-slate-400 tabular-nums">
            Data Auto-updated At:{" "}
            <strong className="text-slate-200">{fut.meta.market_session.exchange_time}</strong>
          </div>
        )}
      </div>

      {loading ? (
        <LoadingSkeleton rows={12} />
      ) : error ? (
        <ErrorState message={error} onRetry={() => setTick((n) => n + 1)} />
      ) : (
        <div className="space-y-2">
          {/* Top row: Bar chart + NIFTY 50 Card */}
          <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
            <div className="rounded-lg border border-[#1e2a45] bg-[#0e1628] p-4 shadow-sm flex flex-col">
              <div className="flex items-center justify-between mb-2">
                <div className="w-16" />
                <h2 className="text-sm font-semibold text-[#c92a1d]">Sector Stats</h2>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setTick((n) => n + 1)}
                    title="Refresh"
                    className="rounded border border-[#243456] bg-[#0a1222] p-1 text-slate-300 hover:text-white cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={exportCsv}
                    title="Download CSV"
                    className="rounded border border-[#243456] bg-[#0a1222] p-1 text-slate-300 hover:text-white cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="relative h-[340px] w-full">
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center opacity-15 select-none">
                  <div className="text-xl font-extrabold text-slate-400">Smart Profit</div>
                  <div className="text-xs font-semibold text-slate-400">Sector Stats</div>
                </div>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 22, right: 12, left: -12, bottom: 72 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={isLight ? "#e2e8f0" : "#1a253d"} />
                    <XAxis
                      dataKey="name"
                      angle={-42}
                      textAnchor="end"
                      interval={0}
                      tick={{ fill: isLight ? "#475569" : "#94a3b8", fontSize: 9 }}
                    />
                    <YAxis
                      tickFormatter={(v) => `${v}%`}
                      tick={{ fill: isLight ? "#475569" : "#94a3b8", fontSize: 10 }}
                    />
                    <Tooltip
                      formatter={(val: unknown) => [`${Number(val).toFixed(2)}%`, "Change %"]}
                      contentStyle={{
                        backgroundColor: isLight ? "#ffffff" : "#0b1222",
                        borderColor: isLight ? "#cbd5e1" : "#1e2a45",
                        fontSize: 11,
                      }}
                    />
                    <ReferenceLine y={0} stroke="#64748b" />
                    <Bar dataKey="changePct" radius={[3, 3, 0, 0]}>
                      {chartData.map((entry) => (
                        <Cell
                          key={entry.name}
                          fill={entry.changePct >= 0 ? "#22a03c" : "#e53924"}
                        />
                      ))}
                      <LabelList
                        dataKey="changePct"
                        position="top"
                        formatter={(v: unknown) => `${Number(v).toFixed(2)}%`}
                        style={{ fill: isLight ? "#334155" : "#cbd5e1", fontSize: 8.5, fontWeight: 600 }}
                      />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-1 flex items-center justify-center gap-2 text-xs text-slate-300">
                <span className="h-2.5 w-3.5 rounded-[2px] bg-[#22a03c]" />
                Change %
              </div>
            </div>

            {niftyCard && <SectorCard bucket={niftyCard} />}
          </div>

          {/* Remaining sector cards */}
          <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
            {restCards.map((bucket) => (
              <SectorCard key={bucket.name} bucket={bucket} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

