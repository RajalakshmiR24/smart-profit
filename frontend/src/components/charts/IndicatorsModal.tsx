"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Check, Search, X } from "lucide-react";
import { INDICATORS_CATALOG, type IndicatorCategory } from "@/lib/indicatorCatalog";
import { cn } from "@/lib/utils";

const FILTER_TABS: Array<"All" | IndicatorCategory> = [
  "All",
  "Dhan Custom",
  "Trend",
  "Momentum",
  "Volatility",
  "Volume",
  "Price",
];

interface IndicatorsModalProps {
  open: boolean;
  onClose: () => void;
  coreState: {
    vwap: boolean;
    vwma: boolean;
    supertrend: boolean;
    volume: boolean;
    rsi: boolean;
  };
  activeExtras: string[];
  onToggleCore: (key: "vwap" | "vwma" | "supertrend" | "volume" | "rsi") => void;
  onToggleExtra: (id: string) => void;
  onClearExtras: () => void;
}

export function IndicatorsModal({
  open,
  onClose,
  coreState,
  activeExtras,
  onToggleCore,
  onToggleExtra,
  onClearExtras,
}: IndicatorsModalProps) {
  const [query, setQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState<"All" | IndicatorCategory>("All");
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => inputRef.current?.focus(), 40);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const sorted = [...INDICATORS_CATALOG]
      .filter((item) => activeCategory === "All" || item.category === activeCategory)
      .sort((a, b) => a.name.localeCompare(b.name));
    if (!q) return sorted;
    return sorted.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.shortLabel.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        (item.keywords?.toLowerCase().includes(q) ?? false)
    );
  }, [query, activeCategory]);

  if (!open) return null;

  const isSelected = (id: string, kind: string) => {
    if (kind === "core" && id in coreState) {
      return coreState[id as keyof typeof coreState];
    }
    return activeExtras.includes(id);
  };

  const handleToggle = (id: string, kind: string) => {
    if (kind === "core" && id in coreState) {
      onToggleCore(id as keyof typeof coreState);
    } else {
      onToggleExtra(id);
    }
  };

  const totalActive =
    Object.values(coreState).filter(Boolean).length + activeExtras.length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Indicators"
    >
      <div className="flex w-full max-w-[440px] max-h-[82vh] flex-col overflow-hidden rounded-lg border border-[#2a3b60] bg-[#0e1628] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#1e2a45] px-4 py-3">
          <div className="flex items-center gap-2">
            <h2 className="text-[15px] font-semibold text-white">Indicators</h2>
            <span className="rounded-full bg-sky-500/15 px-2 py-0.5 text-[10px] font-semibold text-sky-400">
              {totalActive} active
            </span>
          </div>
          <div className="flex items-center gap-2">
            {activeExtras.length > 0 && (
              <button
                type="button"
                onClick={onClearExtras}
                className="text-[11px] font-medium text-rose-400 hover:text-rose-300 cursor-pointer"
              >
                Clear added
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close indicators dialog"
              className="flex h-7 w-7 items-center justify-center rounded text-slate-400 hover:bg-[#141f38] hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Search & Category Pills */}
        <div className="border-b border-[#1e2a45] px-4 py-2.5 space-y-2">
          <div className="relative flex items-center">
            <Search className="pointer-events-none absolute left-2.5 h-4 w-4 text-slate-400" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search Dhan & TradingView indicators..."
              className="h-8 w-full rounded bg-[#0a1222] pl-8 pr-7 text-xs text-slate-100 placeholder:text-slate-500 border border-[#1e2a45] focus:border-sky-500 focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="absolute right-2 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
            {FILTER_TABS.map((tab) => {
              const selected = activeCategory === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveCategory(tab)}
                  className={cn(
                    "shrink-0 rounded-full px-2.5 py-0.5 text-[10.5px] font-medium transition-colors cursor-pointer",
                    selected
                      ? tab === "Dhan Custom"
                        ? "bg-amber-500 text-white"
                        : "bg-sky-500 text-white"
                      : "bg-[#141f38] text-slate-300 hover:bg-[#1e2a45]"
                  )}
                >
                  {tab}
                </button>
              );
            })}
          </div>
        </div>

        {/* Column Header */}
        <div className="flex items-center justify-between border-b border-[#1e2a45] bg-[#0a1222] px-4 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
          <span>Script Name</span>
          <span>{filtered.length} scripts</span>
        </div>

        {/* Scrollable List */}
        <div className="flex-1 overflow-y-auto py-1">
          {filtered.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-slate-500">
              No indicators match &ldquo;{query}&rdquo;
            </div>
          ) : (
            filtered.map((item) => {
              const active = isSelected(item.id, item.kind);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleToggle(item.id, item.kind)}
                  className={cn(
                    "flex w-full items-center justify-between gap-2 px-4 py-2 text-left text-[12.5px] transition-colors cursor-pointer",
                    active
                      ? "bg-sky-500/15 text-sky-300 font-medium"
                      : "text-slate-200 hover:bg-[#141f38]"
                  )}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="truncate">{item.name}</span>
                    {item.source === "Dhan" && (
                      <span className="shrink-0 rounded bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-amber-500">
                        Dhan
                      </span>
                    )}
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    <span className="text-[10px] uppercase tracking-wide text-slate-500">
                      {item.kind === "oscillator" ? "Pane" : "Chart"}
                    </span>
                    {active && <Check className="h-3.5 w-3.5 text-sky-400" />}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

