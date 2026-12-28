"use client";

import React from "react";
import { Info, ShieldCheck } from "lucide-react";
import type { DataMeta } from "@/types/market";

export function DataSourceBanner({ meta }: { meta: DataMeta | null }) {
  if (!meta) return null;

  if (meta.is_mock) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/25 bg-amber-500/10 px-4 py-1.5 text-[11px] text-amber-200">
        <div className="flex items-center gap-2">
          <Info className="h-3.5 w-3.5 shrink-0 text-amber-400" />
          <span>
            <strong className="font-semibold">SAMPLE DATASET</strong> — Simulated derivatives data for development & testing. Not live exchange market data.
          </span>
        </div>
        <span className="font-mono text-[10px] text-amber-300/80">
          SOURCE: {meta.data_source} • {meta.market_session.exchange_time}
        </span>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-500/25 bg-emerald-500/10 px-4 py-1.5 text-[11px] text-emerald-200">
      <div className="flex items-center gap-2">
        <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
        <span>{meta.data_label}</span>
      </div>
      <span className="font-mono text-[10px] text-emerald-300/80">
        {meta.is_stale ? "STALE FEED WARNING" : "VERIFIED LIVE"} • {meta.market_session.exchange_time}
      </span>
    </div>
  );
}

