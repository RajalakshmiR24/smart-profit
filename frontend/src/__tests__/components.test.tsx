import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { DataSourceBanner } from "@/components/market/DataSourceBanner";
import { DataTable } from "@/components/common/DataTable";
import { ErrorState } from "@/components/common/ErrorState";
import { EmptyState } from "@/components/common/EmptyState";

describe("Reusable UI components", () => {
  it("clearly discloses mock sample dataset in DataSourceBanner", () => {
    render(
      <DataSourceBanner
        meta={{
          is_mock: true,
          data_source: "SAMPLE_DATASET",
          data_label: "Sample Dataset",
          provider_status: "HEALTHY",
          is_stale: false,
          timestamp: new Date().toISOString(),
          market_session: {
            status: "CLOSED",
            label: "Market Closed",
            is_open: false,
            timezone: "Asia/Kolkata",
            exchange_time: "2026-12-28 10:30:00 IST",
            regular_hours: "09:15 - 15:30 IST",
          },
        }}
      />
    );
    expect(screen.getByText(/SAMPLE DATASET/i)).toBeInTheDocument();
    expect(screen.getByText(/Not live exchange market data/i)).toBeInTheDocument();
  });

  it("supports search and sorting in DataTable", () => {
    const rows = [
      { symbol: "NIFTY", oi: 100 },
      { symbol: "BANKNIFTY", oi: 500 },
    ];
    render(
      <DataTable
        data={rows}
        rowKey={(r) => r.symbol}
        searchable
        searchPlaceholder="Search contracts"
        searchPredicate={(r, q) => r.symbol.toLowerCase().includes(q)}
        initialSortKey="oi"
        initialSortDir="desc"
        columns={[
          { key: "symbol", label: "Symbol", sortable: true, sortValue: (r) => r.symbol, render: (r) => r.symbol },
          { key: "oi", label: "OI", sortable: true, sortValue: (r) => r.oi, render: (r) => String(r.oi) },
        ]}
      />
    );

    expect(screen.getByText("BANKNIFTY")).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText("Search contracts"), { target: { value: "bank" } });
    expect(screen.getByText("BANKNIFTY")).toBeInTheDocument();
    expect(screen.queryByText("NIFTY")).not.toBeInTheDocument();
  });

  it("renders ErrorState retry callback and EmptyState", () => {
    const onRetry = vi.fn();
    render(<ErrorState message="Backend offline" onRetry={onRetry} />);
    fireEvent.click(screen.getByRole("button", { name: /Retry/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);

    render(<EmptyState title="Nothing to show" />);
    expect(screen.getByText("Nothing to show")).toBeInTheDocument();
  });
});

