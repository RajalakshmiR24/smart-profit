"use client";

import React from "react";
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
import { formatNumber } from "@/lib/format";

export function StraddleIntradayChart({
  data,
  height = 280,
}: {
  data: Array<{ time: string; straddle: number; strangle: number; vwap: number }>;
  height?: number;
}) {
  return (
    <div style={{ width: "100%", height }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
          <CartesianGrid stroke="#1b2640" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="time" tick={{ fill: "#8b9bb8", fontSize: 10 }} axisLine={{ stroke: "#1e2a45" }} tickLine={false} />
          <YAxis tick={{ fill: "#8b9bb8", fontSize: 10 }} axisLine={false} tickLine={false} width={52} domain={["auto", "auto"]} />
          <Tooltip
            contentStyle={{ backgroundColor: "#0a1120", border: "1px solid #2a3b60", borderRadius: "6px", fontSize: "11px" }}
            formatter={(val: number, name: string) => [`₹${formatNumber(val)}`, name]}
          />
          <Legend wrapperStyle={{ fontSize: "11px" }} />
          <Line type="monotone" dataKey="straddle" name="ATM Straddle" stroke="#38bdf8" strokeWidth={2} dot={false} />
          <Line type="monotone" dataKey="strangle" name="OTM Strangle" stroke="#10b981" strokeWidth={2} dot={false} />
          <Line type="monotone" dataKey="vwap" name="Straddle VWAP" stroke="#f59e0b" strokeDasharray="4 4" strokeWidth={1.5} dot={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function PayoffChart({
  data,
  height = 280,
}: {
  data: Array<{ price: number; short_straddle_pnl: number; short_strangle_pnl: number }>;
  height?: number;
}) {
  return (
    <div style={{ width: "100%", height }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
          <CartesianGrid stroke="#1b2640" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="price" tick={{ fill: "#8b9bb8", fontSize: 10 }} axisLine={{ stroke: "#1e2a45" }} tickLine={false} />
          <YAxis tick={{ fill: "#8b9bb8", fontSize: 10 }} axisLine={false} tickLine={false} width={52} />
          <ReferenceLine y={0} stroke="#64748b" strokeDasharray="3 3" />
          <Tooltip
            contentStyle={{ backgroundColor: "#0a1120", border: "1px solid #2a3b60", borderRadius: "6px", fontSize: "11px" }}
            formatter={(val: number, name: string) => [`₹${formatNumber(val)}`, name]}
          />
          <Legend wrapperStyle={{ fontSize: "11px" }} />
          <Line type="monotone" dataKey="short_straddle_pnl" name="Short Straddle P&L" stroke="#38bdf8" strokeWidth={2} dot={{ r: 2 }} />
          <Line type="monotone" dataKey="short_strangle_pnl" name="Short Strangle P&L" stroke="#10b981" strokeWidth={2} dot={{ r: 2 }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

