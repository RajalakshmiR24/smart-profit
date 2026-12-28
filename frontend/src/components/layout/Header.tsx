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
import { cn, } from "@/lib/utils";
import { formatNumber, formatPercent, trendColorClass } from "@/lib/format";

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
    <header className="sticky top-0 z-20 border-b border-[#1e2a45] bg-[#0a1120]/95 backdrop-blur">
      <div className="flex h-14 items-center justify-between gap-2 px-3 lg:px-4">
        {/* Left: Menu trigger + Global controls */}
        <div className="flex items-center gap-2 min-w-0">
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

          <div className="flex items-center gap-1.5">
            <InstrumentSelector className="w-[116px]" />
            <ExpirySelector className="hidden sm:block w-[132px]" />
            <TimeIntervalSelector className="w-[68px]" />
          </div>
        </div>

        {/* Center live ticker strip (XL screens) */}
        {liveTickers.length > 0 && (
          <div className="hidden xl:flex items-center gap-4 overflow-hidden px-2">
            {liveTickers.slice(0, 3).map((t) => (
              <div key={t.symbol} className="flex items-center gap-1.5 text-[11px] tabular-nums whitespace-nowrap">
                <span className="font-semibold text-slate-300">{t.symbol}</span>
                <span className="text-slate-100">{formatNumber(t.spot_price, 1)}</span>
                <span className={cn("font-medium", trendColorClass(t.change))}>
                  {formatPercent(t.change_pct)}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Right: Auto-refresh, Refresh, Settings, Auth */}
        <div className="flex items-center gap-1.5 shrink-0">
          <Button
            variant={autoRefresh ? "bull" : "outline"}
            size="sm"
            onClick={() => setAutoRefresh(!autoRefresh)}
            title="Toggle 30s automatic refresh"
            className="hidden sm:inline-flex"
          >
            {autoRefresh ? "Auto: ON" : "Auto: OFF"}
          </Button>

          <Button
            variant="outline"
            size="icon"
            onClick={toggleTheme}
            title={theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"}
            aria-label={theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"}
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
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </Button>

          <Link href="/settings" aria-label="Settings">
            <Button variant="outline" size="icon" title="Settings & Provider Health">
              <Settings className="h-3.5 w-3.5" />
            </Button>
          </Link>

          {user ? (
            <div className="flex items-center gap-1.5 pl-1">
              <span className="hidden md:inline-flex items-center gap-1 rounded-md border border-[#1e2a45] bg-[#0e1628] px-2 py-1 text-[11px] text-slate-200 max-w-[140px] truncate">
                <User className="h-3 w-3 text-sky-400 shrink-0" />
                <span className="truncate">{user.full_name}</span>
              </span>
              <Button variant="ghost" size="icon" onClick={logout} title="Sign out" aria-label="Sign out">
                <LogOut className="h-3.5 w-3.5 text-slate-400" />
              </Button>
            </div>
          ) : (
            <Link href="/login">
              <Button variant="default" size="sm">
                Sign In
              </Button>
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}

