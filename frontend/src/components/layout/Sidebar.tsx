"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  BarChart3,
  BookOpen,
  Bookmark,
  Calculator,
  ChevronDown,
  ChevronUp,
  CircleDot,
  Flag,
  Gauge,
  LayoutGrid,
  LineChart,
  Map,
  Network,
  ScrollText,
  Settings,
  Store,
  TrendingUp,
  Wallet,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useMarket } from "@/context/MarketContext";
import { useTheme } from "@/context/ThemeContext";
import { SIDEBAR_NAV, type NavGroupItem } from "@/lib/navigation";

const ICON_MAP: Record<NavGroupItem["icon"], React.ComponentType<{ className?: string }>> = {
  gauge: Gauge,
  "connecting-dots": LineChart,
  "advance-chart": BarChart3,
  futures: TrendingUp,
  options: Activity,
  strategies: Network,
  equity: ScrollText,
  "fii-dii": BarChart3,
  "world-indices": Map,
  "vix-index": Flag,
  "multiple-window": LayoutGrid,
  "risk-calculator": Calculator,
  "paper-trading": Wallet,
  plans: Store,
  "event-days": Bookmark,
  "market-holidays": ScrollText,
  "update-logs": BookOpen,
};

export function SmartProfitLogo({ compact = false }: { compact?: boolean }) {
  const { theme } = useTheme();
  const iconSrc = theme === "light" ? "/smart-profit-icon-light.png" : "/smart-profit-icon.png";
  return (
    <div className="flex items-center gap-2 min-w-0">
      <img
        src={iconSrc}
        alt="Smart Profit"
        className="h-8 w-8 shrink-0 object-contain"
      />
      {!compact && (
        <div className="leading-none truncate">
          <div className="text-[15px] font-extrabold tracking-tight text-white">
            Smart<span className="bg-gradient-to-r from-rose-500 to-orange-400 bg-clip-text text-transparent">Profit</span>
          </div>
          <div className="mt-0.5 text-[8.5px] font-semibold uppercase tracking-[0.18em] text-slate-400">
            Algo Trading
          </div>
        </div>
      )}
    </div>
  );
}

function NewBadge() {
  return (
    <span className="ml-auto shrink-0 rounded-full bg-[#ef4444] px-2 py-0.5 text-[10px] font-semibold leading-none text-white shadow-sm">
      New
    </span>
  );
}

export function Sidebar() {
  const pathname = usePathname();
  const { sidebarOpen, setSidebarOpen, sidebarCollapsed, setSidebarCollapsed } = useMarket();

  // All submenus start closed; clicking a main menu opens only that group (accordion behavior)
  const [expanded, setExpanded] = useState<string | null>(null);

  const toggleGroup = (id: string) => {
    setExpanded((prev) => (prev === id ? null : id));
  };

  const isRouteActive = (href?: string) => {
    if (!href) return false;
    return href === "/" ? pathname === "/" : pathname === href;
  };

  const renderNav = (collapsed: boolean) => (
    <div className="flex h-full flex-col bg-[#0a1120] border-r border-[#1e2a45]">
      {/* Brand + Collapse Toggle Switch */}
      <div className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-[#1e2a45] px-3">
        <Link href="/" onClick={() => setSidebarOpen(false)} className="min-w-0">
          <SmartProfitLogo compact={collapsed} />
        </Link>

        {/* Desktop pill collapse toggle switch matching the screenshot */}
        <button
          type="button"
          onClick={() => setSidebarCollapsed(!collapsed)}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="hidden lg:inline-flex h-5 w-9 shrink-0 items-center rounded-full border border-[#3a4b6d] bg-[#10192d] p-0.5 transition-colors hover:border-rose-400/70 cursor-pointer"
        >
          <span
            className={cn(
              "h-3.5 w-3.5 rounded-full border border-[#64748b] bg-slate-200 transition-transform",
              collapsed ? "translate-x-3.5 bg-rose-400 border-rose-300" : "translate-x-0"
            )}
          />
        </button>

        {/* Mobile close */}
        <button
          type="button"
          className="rounded p-1 text-slate-400 hover:bg-[#141f38] hover:text-white lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close navigation menu"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Scrollable full taxonomy */}
      <nav className="flex-1 overflow-y-auto px-2 py-1.5 space-y-0.5" aria-label="Primary">
        {SIDEBAR_NAV.map((item) => {
          const Icon = ICON_MAP[item.icon];
          const hasChildren = Boolean(item.children?.length);
          const childActive = hasChildren && item.children?.some((c) => isRouteActive(c.href));
          const active = isRouteActive(item.href);
          const isOpen = expanded === item.id;

          if (!hasChildren && item.href) {
            return (
              <Link
                key={item.id}
                href={item.href}
                onClick={() => setSidebarOpen(false)}
                title={collapsed ? item.label : undefined}
                className={cn(
                  "flex items-center gap-2.5 rounded-full px-3 py-2 text-[12.5px] font-medium transition-colors",
                  active
                    ? "bg-rose-500/15 text-rose-300 ring-1 ring-rose-500/25"
                    : "text-slate-300 hover:bg-[#131e36] hover:text-white",
                  collapsed && "justify-center px-2"
                )}
              >
                <Icon
                  className={cn(
                    "h-4 w-4 shrink-0",
                    active ? "text-rose-400" : "text-slate-400"
                  )}
                />
                {!collapsed && <span className="truncate">{item.label}</span>}
                {!collapsed && item.badge === "New" && <NewBadge />}
              </Link>
            );
          }

          return (
            <div key={item.id} className="pt-0.5">
              <button
                type="button"
                onClick={() => {
                  if (collapsed) {
                    setSidebarCollapsed(false);
                    setExpanded(item.id);
                  } else {
                    toggleGroup(item.id);
                  }
                }}
                aria-expanded={isOpen}
                title={collapsed ? item.label : undefined}
                className={cn(
                  "flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-[12.5px] font-semibold transition-colors cursor-pointer",
                  childActive ? "text-rose-200" : "text-slate-200 hover:bg-[#131e36] hover:text-white",
                  collapsed && "justify-center px-2"
                )}
              >
                <Icon
                  className={cn(
                    "h-4 w-4 shrink-0",
                    childActive ? "text-rose-400" : "text-slate-400"
                  )}
                />
                {!collapsed && (
                  <>
                    <span className="truncate text-left flex-1">{item.label}</span>
                    {isOpen ? (
                      <ChevronUp className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                    )}
                  </>
                )}
              </button>

              {!collapsed && isOpen && item.children && (
                <div className="mt-0.5 space-y-0.5 pl-2">
                  {item.children.map((sub) => {
                    const subActive = isRouteActive(sub.href);
                    return (
                      <Link
                        key={sub.href}
                        href={sub.href}
                        onClick={() => setSidebarOpen(false)}
                        className={cn(
                          "flex items-center gap-2.5 rounded-full px-3 py-1.5 text-[12px] font-medium transition-colors",
                          subActive
                            ? "bg-rose-500/15 text-rose-300 ring-1 ring-rose-500/25"
                            : "text-slate-300/90 hover:bg-[#131e36] hover:text-white"
                        )}
                      >
                        <CircleDot
                          className={cn(
                            "h-3.5 w-3.5 shrink-0",
                            subActive ? "text-rose-400" : "text-slate-500"
                          )}
                        />
                        <span className="truncate">{sub.label}</span>
                        {sub.badge === "New" && <NewBadge />}
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}

        {/* Utility links at bottom of scroll area */}
        <div className="mt-3 border-t border-[#1e2a45] pt-2 space-y-0.5">
          <Link
            href="/watchlists"
            onClick={() => setSidebarOpen(false)}
            className={cn(
              "flex items-center gap-2.5 rounded-full px-3 py-1.5 text-[12px] font-medium transition-colors",
              isRouteActive("/watchlists")
                ? "bg-rose-500/15 text-rose-300 ring-1 ring-rose-500/25"
                : "text-slate-400 hover:bg-[#131e36] hover:text-white",
              collapsed && "justify-center px-2"
            )}
          >
            <Bookmark className="h-3.5 w-3.5 shrink-0" />
            {!collapsed && <span className="truncate">Watchlists</span>}
          </Link>
          <Link
            href="/settings"
            onClick={() => setSidebarOpen(false)}
            className={cn(
              "flex items-center gap-2.5 rounded-full px-3 py-1.5 text-[12px] font-medium transition-colors",
              isRouteActive("/settings")
                ? "bg-rose-500/15 text-rose-300 ring-1 ring-rose-500/25"
                : "text-slate-400 hover:bg-[#131e36] hover:text-white",
              collapsed && "justify-center px-2"
            )}
          >
            <Settings className="h-3.5 w-3.5 shrink-0" />
            {!collapsed && <span className="truncate">Settings & Health</span>}
          </Link>
        </div>
      </nav>
    </div>
  );

  return (
    <>
      <aside
        className={cn(
          "hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block transition-all duration-200",
          sidebarCollapsed ? "lg:w-[68px]" : "lg:w-64"
        )}
      >
        {renderNav(sidebarCollapsed)}
      </aside>

      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-black/60 backdrop-blur-[1px]"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative h-full w-64 max-w-[82vw]">{renderNav(false)}</aside>
        </div>
      )}
    </>
  );
}
