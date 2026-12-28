"use client";

import React, { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Sidebar } from "@/components/layout/Sidebar";
import { Header } from "@/components/layout/Header";
import { DataSourceBanner } from "@/components/market/DataSourceBanner";
import { useAuth } from "@/context/AuthContext";
import { useMarket } from "@/context/MarketContext";
import { cn } from "@/lib/utils";

function AuthGateScreen({ message }: { message: string }) {
  return (
    <div className="flex h-screen w-full flex-col items-center justify-center gap-3 bg-[#070c18] text-slate-300">
      <div className="flex items-center gap-2.5">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-rose-500 to-rose-600 text-sm font-bold text-white shadow">
          SP
        </div>
        <div className="leading-tight">
          <div className="text-sm font-bold text-white">
            Smart<span className="text-rose-500">Profit</span>
          </div>
          <div className="text-[10px] tracking-wider text-slate-400">OI ANALYTICS</div>
        </div>
      </div>
      <div className="flex items-center gap-2 text-xs text-slate-400">
        <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-400" />
        <span>{message}</span>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { meta, sidebarCollapsed } = useMarket();
  const isAuthPage = pathname === "/login" || pathname === "/register";

  useEffect(() => {
    if (authLoading) return;
    if (!isAuthPage && !user) {
      const target = pathname && pathname !== "/" ? `/login?next=${encodeURIComponent(pathname)}` : "/login";
      router.replace(target);
    } else if (isAuthPage && user) {
      let nextPath = "/";
      if (typeof window !== "undefined") {
        const candidate = new URLSearchParams(window.location.search).get("next");
        if (candidate && candidate.startsWith("/") && !candidate.startsWith("//") && candidate !== "/login" && candidate !== "/register") {
          nextPath = candidate;
        }
      }
      router.replace(nextPath);
    }
  }, [authLoading, user, isAuthPage, pathname, router]);

  if (isAuthPage) {
    if (authLoading || user) {
      return <AuthGateScreen message={user ? "Opening Smart Profit..." : "Loading..."} />;
    }
    return <div className="min-h-screen bg-[#070c18]">{children}</div>;
  }

  if (authLoading) {
    return <AuthGateScreen message="Verifying your session..." />;
  }

  if (!user) {
    return <AuthGateScreen message="Redirecting to sign in..." />;
  }

  return (
    <div className="h-screen overflow-hidden bg-[#070c18]">
      <Sidebar />
      <div
        className={cn(
          "flex h-screen min-w-0 flex-col overflow-hidden transition-all duration-200",
          sidebarCollapsed ? "lg:pl-[68px]" : "lg:pl-64"
        )}
      >
        <Header />
        <div className="shrink-0">
          <DataSourceBanner meta={meta} />
        </div>
        <main className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden">
          <div className="p-3 lg:p-4 max-w-[1600px] w-full mx-auto">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
