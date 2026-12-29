"use client";

import React, { useEffect, useRef, useState } from "react";
import { ChevronDown, PlusCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { FuturesOIAnalysisView } from "@/components/modules/FuturesOIAnalysisView";
import { OptionsOIAnalysisView } from "@/components/modules/OptionsOIAnalysisView";
import { OptionsOIChartView } from "@/components/modules/OptionsOIChartView";
import { OptionsOISpurtView } from "@/components/modules/OptionsOISpurtView";
import { OptionsChainView } from "@/components/modules/OptionsChainView";
import { CombinedStrategyChartView } from "@/components/modules/CombinedStrategyChartView";
import OIStatisticsPage from "@/app/oi-statistics/page";
import OptionsPremiumPage from "@/app/options-premium/page";
import TrendingOIPage from "@/app/trending-oi/page";
import BigOIMovementPage from "@/app/big-oi-movement/page";

type WidgetKey =
  | "futures-oi-analysis"
  | "options-oi-analysis"
  | "options-oi-chart"
  | "options-oi-statistics"
  | "options-oi-spurt"
  | "options-chain"
  | "options-premium"
  | "trending-oi"
  | "big-oi-movement"
  | "straddle-chart"
  | "strangle-chart";

const WIDGET_OPTIONS: Array<{ key: WidgetKey; label: string }> = [
  { key: "futures-oi-analysis", label: "Futures OI Analysis" },
  { key: "options-oi-analysis", label: "Options OI Analysis" },
  { key: "options-oi-chart", label: "Options OI Chart" },
  { key: "options-oi-statistics", label: "Options OI Statistics" },
  { key: "options-oi-spurt", label: "Options OI Spurt" },
  { key: "options-chain", label: "Options Chain" },
  { key: "options-premium", label: "Options Premium" },
  { key: "trending-oi", label: "Trending OI" },
  { key: "big-oi-movement", label: "Big OI Movement" },
  { key: "straddle-chart", label: "Straddle Chart" },
  { key: "strangle-chart", label: "Strangle Chart" },
];

const LABEL_MAP: Record<WidgetKey, string> = Object.fromEntries(
  WIDGET_OPTIONS.map((w) => [w.key, w.label])
) as Record<WidgetKey, string>;

function renderWidget(widget: WidgetKey) {
  switch (widget) {
    case "futures-oi-analysis":
      return <FuturesOIAnalysisView />;
    case "options-oi-analysis":
      return <OptionsOIAnalysisView />;
    case "options-oi-chart":
      return <OptionsOIChartView />;
    case "options-oi-statistics":
      return <OIStatisticsPage />;
    case "options-oi-spurt":
      return <OptionsOISpurtView />;
    case "options-chain":
      return <OptionsChainView />;
    case "options-premium":
      return <OptionsPremiumPage />;
    case "trending-oi":
      return <TrendingOIPage />;
    case "big-oi-movement":
      return <BigOIMovementPage />;
    case "straddle-chart":
      return <CombinedStrategyChartView modeKind="straddle" />;
    case "strangle-chart":
      return <CombinedStrategyChartView modeKind="strangle" />;
  }
}

function MultiWindowPane({
  widget,
  onSelect,
}: {
  widget: WidgetKey;
  onSelect: (w: WidgetKey) => void;
}) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open]);

  return (
    <div className="flex h-[470px] flex-col rounded-lg border border-[#1e2a45] bg-[#0e1628] shadow-sm">
      {/* Sticky Pane Header */}
      <div className="flex shrink-0 items-center justify-between rounded-t-lg border-b border-[#1e2a45] px-4 py-2.5">
        <h2 className="text-sm font-semibold text-[#c92a1d] truncate">
          {LABEL_MAP[widget]}
        </h2>

        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            title="Switch pane module"
            aria-expanded={open}
            className="inline-flex h-7 items-center gap-1 rounded-[4px] bg-[#c92a1d] px-2.5 text-white hover:bg-[#b02216] cursor-pointer transition-colors"
          >
            <PlusCircle className="h-3.5 w-3.5" />
            <ChevronDown className="h-3 w-3" />
          </button>

          {open && (
            <div className="absolute right-0 top-8 z-50 w-52 rounded-md border border-[#243456] bg-[#0e1628] py-1 shadow-2xl">
              {WIDGET_OPTIONS.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => {
                    onSelect(opt.key);
                    setOpen(false);
                  }}
                  className={cn(
                    "block w-full px-3.5 py-1.5 text-left text-xs transition-colors hover:bg-[#16223d] cursor-pointer",
                    opt.key === widget
                      ? "bg-[#16223d]/80 font-semibold text-[#e53924]"
                      : "text-slate-200"
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Independent Scrollable Viewport */}
      <div className="flex-1 overflow-auto rounded-b-lg p-3">
        <div className="mw-pane-body min-w-[760px]">
          {renderWidget(widget)}
        </div>
      </div>
    </div>
  );
}

export function MultipleWindowView() {
  const [panes, setPanes] = useState<[WidgetKey, WidgetKey, WidgetKey, WidgetKey]>([
    "futures-oi-analysis",
    "options-oi-analysis",
    "options-oi-statistics",
    "options-premium",
  ]);

  const updatePane = (index: 0 | 1 | 2 | 3, value: WidgetKey) => {
    setPanes((prev) => {
      const next = [...prev] as [WidgetKey, WidgetKey, WidgetKey, WidgetKey];
      next[index] = value;
      return next;
    });
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 text-sm">
        <h1 className="font-semibold text-white">Multiple Window</h1>
        <span className="text-slate-600">|</span>
        <span className="text-xs text-slate-400">Tool</span>
      </div>

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
        {([0, 1, 2, 3] as const).map((idx) => (
          <MultiWindowPane
            key={idx}
            widget={panes[idx]}
            onSelect={(w) => updatePane(idx, w)}
          />
        ))}
      </div>
    </div>
  );
}
