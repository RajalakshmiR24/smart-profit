"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { Sidebar } from "@/components/layout/Sidebar";
import { Header } from "@/components/layout/Header";
import { DataSourceBanner } from "@/components/market/DataSourceBanner";
import { useMarket } from "@/context/MarketContext";
import { cn } from "@/lib/utils";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { meta, sidebarCollapsed } = useMarket();
  const isAuthPage = pathname === "/login" || pathname === "/register";

  if (isAuthPage) {
    return <div className="min-h-screen bg-[#070c18]">{children}</div>;
  }

  return (
    <div className="min-h-screen bg-[#070c18]">
      <Sidebar />
      <div
        className={cn(
          "flex min-h-screen flex-col transition-all duration-200",
          sidebarCollapsed ? "lg:pl-[68px]" : "lg:pl-64"
        )}
      >
        <Header />
        <DataSourceBanner meta={meta} />
        <main className="flex-1 p-3 lg:p-4 max-w-[1600px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
