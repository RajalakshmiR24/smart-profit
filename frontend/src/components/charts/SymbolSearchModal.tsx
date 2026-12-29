"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useTheme } from "@/context/ThemeContext";
import { cn } from "@/lib/utils";
import type { InstrumentItem } from "@/types/market";

export interface SymbolSearchItem {
  displaySymbol: string;
  apiSymbol: string;
  description: string;
  category: "futures" | "options" | "stock" | "index";
  exchange: string;
}

type CategoryTab = "all" | "futures" | "options" | "stock" | "index";

const TAB_DEFS: Array<{ key: CategoryTab; label: string }> = [
  { key: "all", label: "All" },
  { key: "futures", label: "Futures" },
  { key: "options", label: "Options" },
  { key: "stock", label: "Stocks" },
  { key: "index", label: "Index" },
];

function buildCatalog(instruments: InstrumentItem[]): SymbolSearchItem[] {
  const items: SymbolSearchItem[] = [];
  const monthLabels = ["26DEC", "27JAN", "27FEB"];
  const roman = ["I", "II", "III"];

  const indices = instruments.filter((i) => i.instrument_type === "INDEX");
  const equities = instruments.filter((i) => i.instrument_type === "EQUITY");

  const idxSource =
    indices.length > 0
      ? indices
      : [
          { symbol: "BANKNIFTY", name: "NIFTY BANK", exchange: "NSE" },
          { symbol: "NIFTY", name: "NIFTY 50", exchange: "NSE" },
          { symbol: "FINNIFTY", name: "NIFTY FIN SERVICE", exchange: "NSE" },
          { symbol: "MIDCPNIFTY", name: "NIFTY MID SELECT", exchange: "NSE" },
          { symbol: "NIFTYNXT50", name: "NIFTY NEXT 50", exchange: "NSE" },
          { symbol: "SENSEX", name: "BSE SENSEX", exchange: "BSE" },
          { symbol: "SENSEX50", name: "BSE SENSEX 50", exchange: "BSE" },
          { symbol: "BANKEX", name: "BSE BANKEX", exchange: "BSE" },
          { symbol: "FOCIT", name: "BSE FOCUSED IT", exchange: "BSE" },
        ];

  // Futures series (-I, -II, -III) for each index (preserves NSE / BSE exchange)
  for (const idx of idxSource) {
    const ex = (idx.exchange || "NSE").toUpperCase();
    roman.forEach((suf, i) => {
      items.push({
        displaySymbol: `${idx.symbol}-${suf}`,
        apiSymbol: idx.symbol,
        description: `${idx.symbol}${monthLabels[i]}FUT`,
        category: "futures",
        exchange: ex,
      });
    });
  }

  // Spot Indices
  for (const idx of idxSource) {
    items.push({
      displaySymbol: idx.symbol,
      apiSymbol: idx.symbol,
      description: `${idx.name} Spot Index`,
      category: "index",
      exchange: (idx.exchange || "NSE").toUpperCase(),
    });
  }
  items.push({
    displaySymbol: "INDIAVIX",
    apiSymbol: "NIFTY",
    description: "India Volatility Index",
    category: "index",
    exchange: "NSE",
  });

  // Key Options contracts (NSE + BSE)
  const optSpecs: Array<{ sym: string; exchange: string; strikes: number[] }> = [
    { sym: "BANKNIFTY", exchange: "NSE", strikes: [62500, 63000, 63500, 52400, 52500] },
    { sym: "NIFTY", exchange: "NSE", strikes: [24600, 24700, 25300, 25400] },
    { sym: "FINNIFTY", exchange: "NSE", strikes: [23800, 23900, 24000] },
    { sym: "SENSEX", exchange: "BSE", strikes: [77000, 77500, 78000, 78500] },
    { sym: "BANKEX", exchange: "BSE", strikes: [58000, 58500, 59000] },
  ];
  for (const spec of optSpecs) {
    for (const k of spec.strikes) {
      items.push({
        displaySymbol: `${spec.sym} ${k} CE`,
        apiSymbol: spec.sym,
        description: `${spec.sym} 29DEC ${k} CALL`,
        category: "options",
        exchange: spec.exchange,
      });
      items.push({
        displaySymbol: `${spec.sym} ${k} PE`,
        apiSymbol: spec.sym,
        description: `${spec.sym} 29DEC ${k} PUT`,
        category: "options",
        exchange: spec.exchange,
      });
    }
  }

  // Equities / Stocks
  const eqSource =
    equities.length > 0
      ? equities
      : [
          { symbol: "RELIANCE", name: "Reliance Industries", exchange: "NSE" },
          { symbol: "HDFCBANK", name: "HDFC Bank Ltd", exchange: "NSE" },
          { symbol: "ICICIBANK", name: "ICICI Bank Ltd", exchange: "NSE" },
          { symbol: "TCS", name: "Tata Consultancy Services", exchange: "NSE" },
          { symbol: "INFY", name: "Infosys Ltd", exchange: "NSE" },
          { symbol: "SBIN", name: "State Bank of India", exchange: "NSE" },
          { symbol: "LT", name: "Larsen & Toubro", exchange: "NSE" },
          { symbol: "AXISBANK", name: "Axis Bank Ltd", exchange: "NSE" },
          { symbol: "ITC", name: "ITC Ltd", exchange: "NSE" },
          { symbol: "BHARTIARTL", name: "Bharti Airtel Ltd", exchange: "NSE" },
          { symbol: "ADANIENT", name: "Adani Enterprises", exchange: "NSE" },
          { symbol: "TATAMOTORS", name: "Tata Motors Ltd", exchange: "NSE" },
        ];

  for (const eq of eqSource) {
    const ex = (eq.exchange || "NSE").toUpperCase();
    items.push({
      displaySymbol: eq.symbol,
      apiSymbol: eq.symbol,
      description: eq.name,
      category: "stock",
      exchange: ex,
    });
    items.push({
      displaySymbol: `${eq.symbol}-I`,
      apiSymbol: eq.symbol,
      description: `${eq.symbol}${monthLabels[0]}FUT`,
      category: "futures",
      exchange: ex,
    });
  }

  return items;
}

const CATEGORY_META: Record<
  SymbolSearchItem["category"],
  { label: string; lightCls: string; darkCls: string; avatarLight: string; avatarDark: string }
> = {
  futures: {
    label: "FUT",
    lightCls: "bg-blue-50 text-blue-700 border-blue-200",
    darkCls: "bg-blue-500/15 text-blue-300 border-blue-500/30",
    avatarLight: "bg-blue-100 text-blue-700",
    avatarDark: "bg-blue-500/20 text-blue-300",
  },
  options: {
    label: "OPT",
    lightCls: "bg-amber-50 text-amber-700 border-amber-200",
    darkCls: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    avatarLight: "bg-amber-100 text-amber-700",
    avatarDark: "bg-amber-500/20 text-amber-300",
  },
  stock: {
    label: "EQ",
    lightCls: "bg-emerald-50 text-emerald-700 border-emerald-200",
    darkCls: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    avatarLight: "bg-emerald-100 text-emerald-700",
    avatarDark: "bg-emerald-500/20 text-emerald-300",
  },
  index: {
    label: "IDX",
    lightCls: "bg-violet-50 text-violet-700 border-violet-200",
    darkCls: "bg-violet-500/15 text-violet-300 border-violet-500/30",
    avatarLight: "bg-violet-100 text-violet-700",
    avatarDark: "bg-violet-500/20 text-violet-300",
  },
};

export function SymbolSearchModal({
  open,
  initialQuery,
  onClose,
  onSelect,
}: {
  open: boolean;
  initialQuery: string;
  onClose: () => void;
  onSelect: (item: SymbolSearchItem) => void;
}) {
  const { theme } = useTheme();
  const isLight = theme === "light";
  const inputRef = useRef<HTMLInputElement | null>(null);
  const rowRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [query, setQuery] = useState(initialQuery);
  const [tab, setTab] = useState<CategoryTab>("all");
  const [exchange, setExchange] = useState("ALL");
  const [instruments, setInstruments] = useState<InstrumentItem[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);

  // Sync query & auto-focus + select when modal opens
  useEffect(() => {
    if (!open) return;
    Promise.resolve().then(() => {
      setQuery(initialQuery);
      setActiveIndex(0);
    });
    const t = window.setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 20);
    return () => window.clearTimeout(t);
  }, [open, initialQuery]);

  // Keep active row scrolled into view for arrow-key navigation
  useEffect(() => {
    rowRefs.current[activeIndex]?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  // Fetch dynamic instruments from backend
  useEffect(() => {
    if (!open) return;
    let active = true;
    apiFetch<{ instruments: InstrumentItem[] }>("/instruments")
      .then((res) => {
        if (active && Array.isArray(res.instruments)) setInstruments(res.instruments);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [open]);

  const catalog = useMemo(() => buildCatalog(instruments), [instruments]);

  const filtered = useMemo(() => {
    const q = query.trim().toUpperCase();
    return catalog.filter((item) => {
      if (tab !== "all" && item.category !== tab) return false;
      if (exchange !== "ALL" && item.exchange !== exchange) return false;
      if (!q) return true;
      return (
        item.displaySymbol.toUpperCase().includes(q) ||
        item.description.toUpperCase().includes(q) ||
        item.apiSymbol.toUpperCase().includes(q)
      );
    });
  }, [catalog, query, tab, exchange]);

  if (!open) return null;

  const visibleItems = filtered.slice(0, 60);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      onClose();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => Math.min(Math.max(0, visibleItems.length - 1), i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter" && visibleItems[activeIndex]) {
      e.preventDefault();
      onSelect(visibleItems[activeIndex]);
      onClose();
    }
  };

  return (
    <div
      className={cn(
        "fixed inset-0 z-[70] flex items-start justify-center p-3 pt-16 backdrop-blur-[2px]",
        isLight ? "bg-slate-900/35" : "bg-black/60"
      )}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Symbol Search"
        onKeyDown={handleKeyDown}
        className={cn(
          "flex w-full max-w-[620px] max-h-[540px] flex-col overflow-hidden rounded-xl border shadow-2xl",
          isLight
            ? "border-slate-200 bg-white text-slate-900 shadow-slate-900/15"
            : "border-[#243456] bg-[#0e1628] text-slate-100 shadow-black/50"
        )}
      >
        {/* Header */}
        <div
          className={cn(
            "flex items-center justify-between border-b px-4 py-3",
            isLight ? "border-slate-200" : "border-[#1e2a45]"
          )}
        >
          <div className="flex items-center gap-2">
            <h2 className="text-[15px] font-bold tracking-tight">Symbol Search</h2>
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-[10px] font-semibold tabular-nums",
                isLight ? "bg-slate-100 text-slate-600" : "bg-[#1a253d] text-slate-300"
              )}
            >
              {filtered.length}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Symbol Search"
            className={cn(
              "flex h-7 w-7 items-center justify-center rounded-md transition-colors cursor-pointer",
              isLight
                ? "text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                : "text-slate-400 hover:bg-[#1a253d] hover:text-white"
            )}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Search Input */}
        <div
          className={cn(
            "flex items-center gap-2.5 border-b px-4 py-2.5",
            isLight ? "border-slate-200 bg-slate-50/70" : "border-[#1e2a45] bg-[#0a1222]"
          )}
        >
          <Search className={cn("h-4 w-4 shrink-0", isLight ? "text-slate-400" : "text-slate-400")} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            placeholder="Search symbol (e.g. BANKNIFTY-I, NIFTY, RELIANCE)..."
            className={cn(
              "w-full bg-transparent text-[13px] font-semibold uppercase tracking-wide placeholder:font-normal placeholder:normal-case focus:outline-none",
              isLight
                ? "text-slate-900 placeholder:text-slate-400"
                : "text-white placeholder:text-slate-500"
            )}
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setActiveIndex(0);
                inputRef.current?.focus();
              }}
              aria-label="Clear search"
              className={cn(
                "flex h-5 w-5 shrink-0 items-center justify-center rounded-full transition-colors cursor-pointer",
                isLight
                  ? "bg-slate-200 text-slate-600 hover:bg-slate-300 hover:text-slate-900"
                  : "bg-[#1a253d] text-slate-400 hover:bg-[#243456] hover:text-white"
              )}
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>

        {/* Category Pill Tabs */}
        <div
          className={cn(
            "flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2",
            isLight ? "border-slate-200" : "border-[#1e2a45]"
          )}
        >
          <div className="flex flex-wrap items-center gap-1.5">
            {TAB_DEFS.map((t) => {
              const active = tab === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => {
                    setTab(t.key);
                    setActiveIndex(0);
                  }}
                  style={active ? { backgroundColor: "#2962ff", color: "#ffffff" } : undefined}
                  className={cn(
                    "rounded-full border px-3 py-1 text-[11px] font-semibold transition-colors cursor-pointer",
                    active
                      ? "border-[#2962ff] shadow-sm"
                      : isLight
                      ? "border-slate-200 bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900"
                      : "border-[#243456] bg-[#141f38] text-slate-300 hover:bg-[#1e2e4f] hover:text-white"
                  )}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          <select
            value={exchange}
            onChange={(e) => {
              setExchange(e.target.value);
              setActiveIndex(0);
            }}
            aria-label="Exchange filter"
            className={cn(
              "h-7 rounded-md border px-2 text-[11px] font-semibold focus:outline-none cursor-pointer",
              isLight
                ? "border-slate-200 bg-white text-blue-600 hover:bg-slate-50"
                : "border-[#243456] bg-[#0a1222] text-sky-400 hover:bg-[#141f38]"
            )}
          >
            <option value="ALL">All Exchanges</option>
            <option value="NSE">NSE</option>
            <option value="BSE">BSE</option>
          </select>
        </div>

        {/* Column Header */}
        <div
          className={cn(
            "flex items-center justify-between border-b px-4 py-1.5 text-[10px] font-semibold uppercase tracking-wider",
            isLight
              ? "border-slate-100 bg-slate-50 text-slate-500"
              : "border-[#1a253d] bg-[#0a1222] text-slate-400"
          )}
        >
          <span>Symbol & Description</span>
          <span>Type · Exchange</span>
        </div>

        {/* Results */}
        <div className="flex-1 overflow-y-auto overscroll-contain py-1">
          {visibleItems.length === 0 ? (
            <div className={cn("py-12 text-center text-xs", isLight ? "text-slate-500" : "text-slate-400")}>
              No symbols matching &ldquo;{query}&rdquo;
            </div>
          ) : (
            visibleItems.map((item, idx) => {
              const isSelected = idx === activeIndex;
              const cat = CATEGORY_META[item.category];
              const initial = item.displaySymbol.slice(0, 1).toUpperCase();
              return (
                <button
                  key={`${item.category}-${item.displaySymbol}`}
                  ref={(el) => {
                    rowRefs.current[idx] = el;
                  }}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => {
                    onSelect(item);
                    onClose();
                  }}
                  className={cn(
                    "flex w-full items-center justify-between gap-3 border-l-2 px-4 py-2 text-left transition-colors cursor-pointer",
                    isSelected
                      ? isLight
                        ? "border-l-[#2962ff] bg-blue-50/90"
                        : "border-l-sky-400 bg-[#16223d]"
                      : "border-l-transparent"
                  )}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className={cn(
                        "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold",
                        isLight ? cat.avatarLight : cat.avatarDark
                      )}
                    >
                      {initial}
                    </span>
                    <div className="min-w-0">
                      <div
                        className={cn(
                          "truncate text-[12.5px] font-bold leading-tight",
                          isSelected
                            ? isLight
                              ? "text-[#1d4ed8]"
                              : "text-sky-300"
                            : isLight
                            ? "text-slate-900"
                            : "text-slate-100"
                        )}
                      >
                        {item.displaySymbol}
                      </div>
                      <div
                        className={cn(
                          "truncate text-[11px] leading-tight mt-0.5",
                          isLight ? "text-slate-500" : "text-slate-400"
                        )}
                      >
                        {item.description}
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <span
                      className={cn(
                        "rounded border px-1.5 py-0.5 text-[9.5px] font-bold tracking-wide",
                        isLight ? cat.lightCls : cat.darkCls
                      )}
                    >
                      {cat.label}
                    </span>
                    <span
                      className={cn(
                        "rounded px-1.5 py-0.5 text-[10px] font-bold tracking-wide",
                        item.exchange === "BSE"
                          ? isLight
                            ? "bg-orange-50 text-orange-700"
                            : "bg-orange-500/15 text-orange-300"
                          : isLight
                          ? "bg-slate-100 text-slate-700"
                          : "bg-slate-500/15 text-slate-300"
                      )}
                    >
                      {item.exchange}
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Footer Shortcuts */}
        <div
          className={cn(
            "flex flex-wrap items-center justify-between gap-2 border-t px-4 py-2 text-[10.5px]",
            isLight
              ? "border-slate-200 bg-slate-50 text-slate-500"
              : "border-[#1e2a45] bg-[#0a1222] text-slate-400"
          )}
        >
          <span>Start typing on any chart to search quickly</span>
          <div className="flex items-center gap-2">
            <span>
              <kbd className={cn("rounded border px-1 py-0.5 font-mono text-[9.5px]", isLight ? "border-slate-300 bg-white text-slate-600" : "border-[#243456] bg-[#141f38] text-slate-300")}>↑↓</kbd>{" "}
              Move
            </span>
            <span>
              <kbd className={cn("rounded border px-1 py-0.5 font-mono text-[9.5px]", isLight ? "border-slate-300 bg-white text-slate-600" : "border-[#243456] bg-[#141f38] text-slate-300")}>↵</kbd>{" "}
              Select
            </span>
            <span>
              <kbd className={cn("rounded border px-1 py-0.5 font-mono text-[9.5px]", isLight ? "border-slate-300 bg-white text-slate-600" : "border-[#243456] bg-[#141f38] text-slate-300")}>Esc</kbd>{" "}
              Close
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

