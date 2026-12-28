"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { apiFetch } from "@/lib/api";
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
        ];

  // Futures series (-I, -II, -III) for each index
  for (const idx of idxSource) {
    roman.forEach((suf, i) => {
      items.push({
        displaySymbol: `${idx.symbol}-${suf}`,
        apiSymbol: idx.symbol,
        description: `${idx.symbol}${monthLabels[i]}FUT`,
        category: "futures",
        exchange: "NSE",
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
      exchange: "NSE",
    });
  }
  items.push({
    displaySymbol: "INDIAVIX",
    apiSymbol: "NIFTY",
    description: "India Volatility Index",
    category: "index",
    exchange: "NSE",
  });

  // Key Options contracts
  const optSpecs: Array<{ sym: string; strikes: number[] }> = [
    { sym: "BANKNIFTY", strikes: [62500, 63000, 63500, 52400, 52500] },
    { sym: "NIFTY", strikes: [24600, 24700, 25300, 25400] },
    { sym: "FINNIFTY", strikes: [23800, 23900, 24000] },
  ];
  for (const spec of optSpecs) {
    for (const k of spec.strikes) {
      items.push({
        displaySymbol: `${spec.sym} ${k} CE`,
        apiSymbol: spec.sym,
        description: `${spec.sym} 29DEC ${k} CALL`,
        category: "options",
        exchange: "NSE",
      });
      items.push({
        displaySymbol: `${spec.sym} ${k} PE`,
        apiSymbol: spec.sym,
        description: `${spec.sym} 29DEC ${k} PUT`,
        category: "options",
        exchange: "NSE",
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
    items.push({
      displaySymbol: eq.symbol,
      apiSymbol: eq.symbol,
      description: eq.name,
      category: "stock",
      exchange: "NSE",
    });
    items.push({
      displaySymbol: `${eq.symbol}-I`,
      apiSymbol: eq.symbol,
      description: `${eq.symbol}${monthLabels[0]}FUT`,
      category: "futures",
      exchange: "NSE",
    });
  }

  return items;
}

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
  const inputRef = useRef<HTMLInputElement | null>(null);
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

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      onClose();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => Math.min(filtered.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter" && filtered[activeIndex]) {
      e.preventDefault();
      onSelect(filtered[activeIndex]);
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-start justify-center bg-black/45 pt-16 p-3"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-label="Symbol Search"
        onKeyDown={handleKeyDown}
        className="flex w-full max-w-[600px] max-h-[520px] flex-col overflow-hidden rounded-lg border border-[#243456] bg-[#0e1628] shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#1e2a45] px-4 py-3">
          <h2 className="text-[15px] font-bold text-white">Symbol Search</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Symbol Search"
            className="rounded p-1 text-slate-400 hover:bg-[#16223d] hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Search Input */}
        <div className="flex items-center gap-2.5 border-b border-[#1e2a45] px-4 py-2.5">
          <Search className="h-4 w-4 shrink-0 text-slate-400" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            placeholder="Search symbol (e.g. BANKNIFTY-I, NIFTY, RELIANCE)..."
            className="w-full bg-transparent text-xs font-semibold uppercase tracking-wide text-white placeholder:font-normal placeholder:normal-case placeholder:text-slate-500 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                inputRef.current?.focus();
              }}
              className="text-slate-500 hover:text-white cursor-pointer"
              aria-label="Clear search"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Category Tabs */}
        <div className="flex flex-wrap items-center gap-2 border-b border-[#1e2a45] px-4 py-2.5">
          {TAB_DEFS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => {
                setTab(t.key);
                setActiveIndex(0);
              }}
              className={cn(
                "rounded-full px-3 py-1 text-[11.5px] font-semibold transition-colors cursor-pointer",
                tab === t.key
                  ? "bg-[#2962ff] text-white"
                  : "bg-[#1a253d] text-slate-300 hover:bg-[#243456]"
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* List Header */}
        <div className="flex items-center justify-between border-b border-[#1e2a45] px-4 py-1.5 text-[10.5px] font-medium uppercase tracking-wide text-slate-400">
          <div className="flex items-center gap-8">
            <span className="w-28">Symbol</span>
            <span>Description</span>
          </div>
          <select
            value={exchange}
            onChange={(e) => setExchange(e.target.value)}
            aria-label="Exchange filter"
            className="rounded bg-transparent text-[11px] font-semibold text-sky-400 focus:outline-none cursor-pointer"
          >
            <option value="ALL" className="bg-[#0e1628]">All</option>
            <option value="NSE" className="bg-[#0e1628]">NSE</option>
          </select>
        </div>

        {/* Results */}
        <div className="flex-1 overflow-y-auto divide-y divide-[#1a253d]">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              No symbols matching &ldquo;{query}&rdquo;
            </div>
          ) : (
            filtered.slice(0, 60).map((item, idx) => (
              <button
                key={`${item.category}-${item.displaySymbol}`}
                type="button"
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => {
                  onSelect(item);
                  onClose();
                }}
                className={cn(
                  "flex w-full items-center justify-between px-4 py-2.5 text-left text-xs transition-colors cursor-pointer",
                  idx === activeIndex ? "bg-[#16223d]" : "hover:bg-[#131d33]"
                )}
              >
                <div className="flex items-center gap-8 min-w-0">
                  <span className="w-28 shrink-0 font-bold text-[#2962ff] truncate">
                    {item.displaySymbol}
                  </span>
                  <span className="truncate text-[11.5px] text-slate-200">
                    {item.description}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0 pl-2">
                  <span className="text-[10.5px] text-slate-400">{item.category}</span>
                  <span className="text-[11px] font-bold text-slate-100">{item.exchange}</span>
                </div>
              </button>
            ))
          )}
        </div>

        {/* Footer Hint */}
        <div className="border-t border-[#1e2a45] bg-[#0a1222] px-4 py-2 text-center text-[11px] text-slate-400">
          Simply start typing while on the chart to pull up this search box
        </div>
      </div>
    </div>
  );
}

