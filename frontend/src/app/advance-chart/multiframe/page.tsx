"use client";

import React from "react";
import { AdvanceChartView } from "@/components/modules/AdvanceChartView";

export default function MultiframeChartPage() {
  return (
    <div className="space-y-2.5">
      <div className="flex items-center gap-2 text-sm">
        <h1 className="font-semibold text-white">TradingView Chart</h1>
        <span className="text-slate-600">|</span>
        <span className="text-xs text-slate-400">Multiframe Advance Chart</span>
      </div>

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
        <AdvanceChartView
          defaultSymbol="BANKNIFTY"
          defaultInterval="3m"
          compact
          hideBreadcrumb
          storageKey="sp_multiframe_left"
        />
        <AdvanceChartView
          defaultSymbol="NIFTY"
          defaultInterval="3m"
          compact
          hideBreadcrumb
          storageKey="sp_multiframe_right"
        />
      </div>
    </div>
  );
}

