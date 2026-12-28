"use client";

import React from "react";
import Link from "next/link";
import { LogOut, Menu, Moon, RefreshCw, Settings, Sun, User } from "lucide-react";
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

  return (
    <header className="shrink-0 z-20 border-b border-[#1e2a45] bg-[#0a1120]/95 backdrop-blur">
      {/* Row 1: Primary controls & utility actions */}
      <div className="flex h-12 items-center justify-between gap-3 px-3 lg:px-4">
        {/* Left: Menu trigger + Market Status + Global selectors */}
        <div className="flex min-w-0 shrink-0 items-center gap-2">
          <Button
            variant="outline"
            size="icon"
            className="lg:hidden shrink-0"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open navigation menu"
          >
            <Menu className="h-4 w-4" />
          </Button>

          <MarketStatus meta={meta} wsStatus={wsStatus} />

          <span className="hidden md:block h-4 border-l border-[#1e2a45] shrink-0" aria-hidden="true" />

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <InstrumentSelector className="w-[102px] sm:w-[116px] font-medium" />
            <ExpirySelector className="hidden sm:block w-[154px]" />
            <TimeIntervalSelector className="w-[60px] sm:w-[68px]" />
          </div>
        </div>

        {/* Right: Auto-refresh, Theme, Refresh, Settings, User & Logout */}
        <div className="flex shrink-0 items-center gap-1.5">
          <Button
            variant={autoRefresh ? "bull" : "outline"}
            size="sm"
            onClick={() => setAutoRefresh(!autoRefresh)}
            title="Toggle 30s automatic refresh"
            className="hidden sm:inline-flex h-8 shrink-0 items-center gap-1.5 px-2.5 whitespace-nowrap"
          >
            <span
              className={cn(
                "h-1.5 w-1.5 rounded-full shrink-0",
                autoRefresh ? "bg-emerald-400" : "bg-slate-500"
              )}
            />
            <span className="hidden xl:inline">Auto:</span>
            <span>{autoRefresh ? "ON" : "OFF"}</span>
          </Button>

          <span className="hidden sm:block mx-0.5 h-4 border-l border-[#1e2a45] shrink-0" aria-hidden="true" />

          <Button
            variant="outline"
            size="icon"
            onClick={toggleTheme}
            title={theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"}
            aria-label={theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"}
            className="shrink-0"
          >
            {theme === "dark" ? (
              <Sun className="h-3.5 w-3.5 text-amber-400" />
            ) : (
              <Moon className="h-3.5 w-3.5 text-slate-700" />
            )}
          </Button>

          <Button
            variant="outline"
            size="icon"
            onClick={triggerRefresh}
            title="Refresh data"
            aria-label="Refresh data"
            className="shrink-0"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </Button>

          <Link href="/settings" aria-label="Settings" className="shrink-0">
            <Button variant="outline" size="icon" title="Settings & Provider Health">
              <Settings className="h-3.5 w-3.5" />
            </Button>
          </Link>

          {user ? (
            <div className="flex shrink-0 items-center gap-1.5 pl-1">
              <span
                className="hidden md:inline-flex h-8 max-w-[152px] items-center gap-1.5 rounded-md border border-[#1e2a45] bg-[#0e1628] px-2.5 text-[11px] font-medium text-slate-200"
                title={user.full_name}
              >
                <User className="h-3 w-3 text-sky-400 shrink-0" />
                <span className="hidden xl:inline truncate">{user.full_name}</span>
              </span>
              <Button
                variant="outline"
                size="icon"
                onClick={logout}
                title="Sign out"
                aria-label="Sign out"
                className="shrink-0"
              >
                <LogOut className="h-3.5 w-3.5 text-slate-400" />
              </Button>
            </div>
          ) : (
            <Link href="/login" className="shrink-0 pl-1">
              <Button variant="default" size="sm" className="h-8 whitespace-nowrap">
                Sign In
              </Button>
            </Link>
          )}
        </div>
      </div>

      {/* Row 2: Dedicated live index ticker strip (never overlaps controls) */}
      {liveTickers.length > 0 && (
        <div className="hidden sm:flex h-8 items-center justify-between gap-4 border-t border-[#1e2a45] bg-[#0a1222] px-3 lg:px-4">
          <div className="flex min-w-0 items-center gap-4 overflow-x-auto">
            {liveTickers.slice(0, 5).map((t, idx) => (
              <React.Fragment key={t.symbol}>
                {idx > 0 && (
                  <span className="h-3.5 border-l border-[#1e2a45] shrink-0" aria-hidden="true" />
                )}
                <div className="flex shrink-0 items-center gap-2 text-[11px] tabular-nums whitespace-nowrap">
                  <span className="font-semibold tracking-tight text-slate-300">{t.symbol}</span>
                  <span className="font-medium text-slate-100">{formatNumber(t.spot_price, 1)}</span>
                  <span
                    className={cn(
                      "rounded px-1.5 py-0.5 text-[10px] font-semibold leading-none",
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

          <div className="hidden md:flex shrink-0 items-center gap-1.5 text-[10px] font-medium uppercase tracking-wider text-slate-500 whitespace-nowrap">
            <span
              className={cn(
                "h-1.5 w-1.5 rounded-full",
                meta?.is_mock ? "bg-amber-400" : "bg-emerald-400"
              )}
            />
            <span>{meta?.is_mock ? "Sample Index Feed" : "Live Index Feed"}</span>
          </div>
        </div>
      )}
    </header>
  );
}

