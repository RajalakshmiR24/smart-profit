"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown, Info, LogOut, Menu, Moon, RefreshCw, ShieldCheck, Sun, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MarketStatus } from "@/components/market/MarketStatus";
import { InstrumentSelector } from "@/components/market/InstrumentSelector";
import { ExpirySelector } from "@/components/market/ExpirySelector";
import { TimeIntervalSelector } from "@/components/market/TimeIntervalSelector";
import { useMarket } from "@/context/MarketContext";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { cn } from "@/lib/utils";
import { formatNumber, formatPercent } from "@/lib/format";

export function Header() {
  const {
    meta,
    wsStatus,
    liveTickers,
    triggerRefresh,
    setSidebarOpen,
    autoRefresh,
    setAutoRefresh,
  } = useMarket();
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  return (
    <header className="shrink-0 z-40 border-b border-[#1e2a45] bg-[#0a1120]/95 backdrop-blur">
      {/* Single unified compact top bar: Status + Selectors + Live Tickers + Feed Badge + User Menu */}
      <div className="flex h-11 flex-nowrap items-center justify-between gap-2 px-2 lg:px-3">
        {/* Left: Menu trigger + Market Status + Global selectors */}
        <div className="flex shrink-0 flex-nowrap items-center gap-1.5">
          <Button
            variant="outline"
            size="icon"
            className="h-7 w-7 lg:hidden shrink-0"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open navigation menu"
          >
            <Menu className="h-3.5 w-3.5" />
          </Button>

          <MarketStatus meta={meta} wsStatus={wsStatus} />

          <span className="hidden md:block h-4 border-l border-[#1e2a45] shrink-0" aria-hidden="true" />

          <div className="flex shrink-0 flex-nowrap items-center gap-1">
            <InstrumentSelector className="h-7 w-[92px] sm:w-[104px] px-2 text-[11px] font-medium" />
            <ExpirySelector className="hidden sm:block h-7 w-[132px] px-2 text-[11px]" />
            <TimeIntervalSelector className="h-7 w-[54px] sm:w-[60px] px-1.5 text-[11px]" />
          </div>
        </div>

        {/* Middle: Inline Live Index Ticker Strip (scrollable on narrow viewports, zero wrapping) */}
        {liveTickers.length > 0 && (
          <div className="hidden lg:flex min-w-0 flex-1 flex-nowrap items-center gap-2.5 overflow-x-auto border-x border-[#1e2a45] px-2.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {liveTickers.slice(0, 5).map((t, idx) => (
              <React.Fragment key={t.symbol}>
                {idx > 0 && (
                  <span className="h-3 border-l border-[#1e2a45] shrink-0" aria-hidden="true" />
                )}
                <div className="flex shrink-0 items-center gap-1.5 text-[11px] tabular-nums whitespace-nowrap">
                  <span className="font-semibold tracking-tight text-slate-300">{t.symbol}</span>
                  <span className="font-medium text-slate-100">{formatNumber(t.spot_price, 1)}</span>
                  <span
                    className={cn(
                      "rounded px-1 py-0.5 text-[9.5px] font-semibold leading-none",
                      t.change > 0
                        ? "bg-emerald-500/10 text-emerald-400"
                        : t.change < 0
                        ? "bg-rose-500/10 text-rose-400"
                        : "bg-slate-500/10 text-slate-400"
                    )}
                  >
                    {formatPercent(t.change_pct)}
                  </span>
                </div>
              </React.Fragment>
            ))}
          </div>
        )}

        {/* Right: Compact Live/Sample Feed Disclosure Pill + User dropdown menu */}
        <div className="relative flex shrink-0 flex-nowrap items-center gap-1.5" ref={menuRef}>
          {meta && (
            <span
              title={
                meta.is_mock
                  ? `SAMPLE DATASET — Simulated data • ${meta.market_session.exchange_time}`
                  : `${meta.data_label} • ${meta.is_stale ? "STALE FEED" : "VERIFIED LIVE"} • ${meta.market_session.exchange_time}`
              }
              className={cn(
                "hidden xl:inline-flex h-7 shrink-0 items-center gap-1 rounded border px-2 text-[10px] font-semibold uppercase tracking-wide whitespace-nowrap",
                meta.is_mock
                  ? "border-amber-500/30 bg-amber-500/10 text-amber-300"
                  : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
              )}
            >
              {meta.is_mock ? (
                <Info className="h-3 w-3 shrink-0" />
              ) : (
                <ShieldCheck className="h-3 w-3 shrink-0" />
              )}
              <span>{meta.is_mock ? "Sample" : meta.is_stale ? "Stale" : "Live"}</span>
            </span>
          )}

          {user ? (
            <>
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                title={user.full_name}
                className={cn(
                  "inline-flex h-7 max-w-[160px] shrink-0 items-center gap-1.5 rounded-md border border-[#1e2a45] bg-[#0e1628] px-2 text-[11px] font-medium text-slate-200 transition-colors hover:bg-[#141f38] cursor-pointer whitespace-nowrap",
                  menuOpen && "border-sky-500/50 bg-[#141f38]"
                )}
              >
                <User className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                <span className="hidden sm:inline truncate">{user.full_name}</span>
                <ChevronDown
                  className={cn(
                    "h-3 w-3 shrink-0 text-slate-400 transition-transform",
                    menuOpen && "rotate-180"
                  )}
                />
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  aria-label="User menu"
                  className="absolute right-0 top-full z-50 mt-1.5 w-60 overflow-hidden rounded-lg border border-[#1e2a45] bg-[#0e1628] py-1 shadow-lg"
                >
                  <div className="border-b border-[#1e2a45] px-3 py-2">
                    <div className="truncate text-xs font-semibold text-white">{user.full_name}</div>
                    {user.email && (
                      <div className="truncate text-[10px] text-slate-400">{user.email}</div>
                    )}
                    {meta && (
                      <div className="mt-1 flex items-center gap-1 text-[9.5px] font-mono text-slate-400">
                        <span
                          className={cn(
                            "h-1.5 w-1.5 rounded-full shrink-0",
                            meta.is_mock ? "bg-amber-400" : "bg-emerald-400"
                          )}
                        />
                        <span className="truncate">
                          {meta.data_source} • {meta.market_session.exchange_time}
                        </span>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => setAutoRefresh(!autoRefresh)}
                    className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs text-slate-200 transition-colors hover:bg-[#141f38] cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <span
                        className={cn(
                          "h-2 w-2 rounded-full shrink-0",
                          autoRefresh ? "bg-emerald-400" : "bg-slate-500"
                        )}
                      />
                      <span>Auto Refresh</span>
                    </span>
                    <span
                      className={cn(
                        "rounded px-1.5 py-0.5 text-[10px] font-semibold",
                        autoRefresh
                          ? "bg-emerald-500/15 text-emerald-400"
                          : "bg-slate-500/15 text-slate-400"
                      )}
                    >
                      {autoRefresh ? "ON" : "OFF"}
                    </span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={toggleTheme}
                    className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs text-slate-200 transition-colors hover:bg-[#141f38] cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      {theme === "dark" ? (
                        <Sun className="h-3.5 w-3.5 text-amber-400" />
                      ) : (
                        <Moon className="h-3.5 w-3.5 text-slate-500" />
                      )}
                      <span>Theme</span>
                    </span>
                    <span className="text-[10px] font-medium text-slate-400">
                      {theme === "dark" ? "Light Mode" : "Dark Mode"}
                    </span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      triggerRefresh();
                      setMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-slate-200 transition-colors hover:bg-[#141f38] cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5 text-sky-400" />
                    <span>Refresh Data</span>
                  </button>

                  <div className="my-1 border-t border-[#1e2a45]" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      logout();
                    }}
                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium text-rose-400 transition-colors hover:bg-rose-500/10 cursor-pointer"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>
              )}
            </>
          ) : (
            <Link href="/login" className="shrink-0 pl-1">
              <Button variant="default" size="sm" className="h-7 whitespace-nowrap">
                Sign In
              </Button>
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}

