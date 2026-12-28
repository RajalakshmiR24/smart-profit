"use client";

import React from "react";
import { Radio } from "lucide-react";
import { cn } from "@/lib/utils";
import type { DataMeta } from "@/types/market";

export function MarketStatus({
  meta,
  wsStatus,
}: {
  meta: DataMeta | null;
  wsStatus: "connecting" | "connected" | "disconnected";
}) {
  const session = meta?.market_session;
  const isOpen = session?.is_open ?? false;
  const statusLabel = session?.label || "Checking Session";

  return (
    <div className="hidden md:flex h-8 shrink-0 items-center gap-2 rounded-md border border-[#1e2a45] bg-[#0a1222] px-2.5">
      <span
        className={cn(
          "h-2 w-2 shrink-0 rounded-full",
          isOpen ? "bg-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.7)]" : "bg-amber-400"
        )}
      />
      <span className="hidden xl:inline text-[11px] font-medium text-slate-200 whitespace-nowrap">
        {statusLabel}
      </span>
      <span className="hidden xl:inline text-[#263656]">|</span>
      <span
        className={cn(
          "inline-flex items-center gap-1 text-[10px] font-medium uppercase tracking-wide whitespace-nowrap",
          wsStatus === "connected"
            ? "text-emerald-400"
            : wsStatus === "connecting"
            ? "text-amber-400"
            : "text-slate-500"
        )}
        title={`${statusLabel} • WebSocket stream: ${wsStatus}`}
      >
        <Radio className="h-3 w-3 shrink-0" />
        {wsStatus === "connected" ? "WS" : wsStatus === "connecting" ? "..." : "OFF"}
      </span>
    </div>
  );
}

