"use client";

import React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  Area,
  AreaChart,
  ComposedChart,
  Line,
} from "recharts";
import { formatCompact, formatNumber } from "@/lib/format";

interface OIBarDatum {
  strike: string;
  call_oi: number;
  put_oi: number;
  call_oi_change?: number;
  put_oi_change?: number;
}

export function OIChart({
  data,
  mode = "total",
  height = 300,
}: {
  data: OIBarDatum[];
  mode?: "total" | "change";
  height?: number;
}) {
  const callKey = mode === "total" ? "call_oi" : "call_oi_change";
  const putKey = mode === "total" ? "put_oi" : "put_oi_change";

  return (
    <div style={{ width: "100%", height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
          <CartesianGrid stroke="#1b2640" strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="strike"
            tick={{ fill: "#8b9bb8", fontSize: 10 }}
            axisLine={{ stroke: "#1e2a45" }}
            tickLine={false}
          />
          <YAxis
            tickFormatter={(v) => formatCompact(Number(v))}
            tick={{ fill: "#8b9bb8", fontSize: 10 }}
            axisLine={false}
            tickLine={false}
            width={58}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: "#0a1120",
              border: "1px solid #2a3b60",
              borderRadius: "6px",
              fontSize: "11px",
              color: "#e6ecf8",
            }}
            formatter={(value: number, name: string) => [formatCompact(value), name]}
          />
          <Legend wrapperStyle={{ fontSize: "11px", color: "#cbd5e1" }} />
          <Bar dataKey={callKey} name="Call SP" fill="#ef4444" radius={[2, 2, 0, 0]} maxBarSize={22} />
          <Bar dataKey={putKey} name="Put SP" fill="#10b981" radius={[2, 2, 0, 0]} maxBarSize={22} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function OITrendChart({
  data,
  height = 300,
}: {
  data: Array<{
    time: string;
    call_oi: number;
    put_oi: number;
    spot_price?: number;
    spot?: number;
    diff_oi?: number;
  }>;
  height?: number;
}) {
  return (
    <div style={{ width: "100%", height }}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
          <CartesianGrid stroke="#1b2640" strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="time"
            tick={{ fill: "#8b9bb8", fontSize: 10 }}
            axisLine={{ stroke: "#1e2a45" }}
            tickLine={false}
          />
          <YAxis
            yAxisId="oi"
            tickFormatter={(v) => formatCompact(Number(v))}
            tick={{ fill: "#8b9bb8", fontSize: 10 }}
            axisLine={false}
            tickLine={false}
            width={62}
          />
          <YAxis
            yAxisId="price"
            orientation="right"
            domain={["auto", "auto"]}
            tickFormatter={(v) => formatNumber(Number(v), 0)}
            tick={{ fill: "#38bdf8", fontSize: 10 }}
            axisLine={false}
            tickLine={false}
            width={58}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: "#0a1120",
              border: "1px solid #2a3b60",
              borderRadius: "6px",
              fontSize: "11px",
              color: "#e6ecf8",
            }}
            formatter={(value: number, name: string) =>
              name === "Spot" ? [formatNumber(value, 2), name] : [formatCompact(value), name]
            }
          />
          <Legend wrapperStyle={{ fontSize: "11px" }} />
          <Area
            yAxisId="oi"
            type="monotone"
            dataKey="put_oi"
            name="Put SP"
            stroke="#10b981"
            fill="#10b981"
            fillOpacity={0.14}
            strokeWidth={1.8}
          />
          <Area
            yAxisId="oi"
            type="monotone"
            dataKey="call_oi"
            name="Call SP"
            stroke="#ef4444"
            fill="#ef4444"
            fillOpacity={0.14}
            strokeWidth={1.8}
          />
          <Line
            yAxisId="price"
            type="monotone"
            dataKey={(d) => d.spot_price ?? d.spot ?? 0}
            name="Spot"
            stroke="#38bdf8"
            strokeWidth={2}
            dot={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

export function DiffAreaChart({
  data,
  height = 240,
}: {
  data: Array<{ time: string; diff_oi: number; pcr: number }>;
  height?: number;
}) {
  return (
    <div style={{ width: "100%", height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
          <CartesianGrid stroke="#1b2640" strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="time"
            tick={{ fill: "#8b9bb8", fontSize: 10 }}
            axisLine={{ stroke: "#1e2a45" }}
            tickLine={false}
          />
          <YAxis
            tickFormatter={(v) => formatCompact(Number(v))}
            tick={{ fill: "#8b9bb8", fontSize: 10 }}
            axisLine={false}
            tickLine={false}
            width={62}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: "#0a1120",
              border: "1px solid #2a3b60",
              borderRadius: "6px",
              fontSize: "11px",
              color: "#e6ecf8",
            }}
            formatter={(value: number) => [formatCompact(value), "Put-Call Diff"]}
          />
          <Area
            type="monotone"
            dataKey="diff_oi"
            stroke="#38bdf8"
            fill="#38bdf8"
            fillOpacity={0.18}
            strokeWidth={2}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

