"use client";

import React, { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Sidebar } from "@/components/layout/Sidebar";
import { Header } from "@/components/layout/Header";
import { useAuth } from "@/context/AuthContext";
import { useMarket } from "@/context/MarketContext";
import { cn } from "@/lib/utils";

function AuthGateScreen({ message }: { message: string }) {
  return (
    <div className="flex h-screen w-full flex-col items-center justify-center gap-3 bg-[#070c18] text-slate-300">
      <div className="flex items-center gap-2.5">
        <img
          src="/smart-profit-icon.png"
          alt="Smart Profit"
          className="h-10 w-10 object-contain"
        />
        <div className="leading-tight">
          <div className="text-sm font-extrabold text-white">
            Smart<span className="bg-gradient-to-r from-rose-500 to-orange-400 bg-clip-text text-transparent">Profit</span>
          </div>
          <div className="text-[9.5px] font-semibold uppercase tracking-[0.16em] text-slate-400">
            Algo Trading
          </div>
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
  const { sidebarCollapsed } = useMarket();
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
        <main className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden">
          <div className="px-2 py-2 lg:px-2.5 lg:py-2 w-full">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
