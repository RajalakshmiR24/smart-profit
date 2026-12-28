"use client";

import React, { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { apiFetch, buildQuery } from "@/lib/api";
import { useMarket } from "@/context/MarketContext";
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";
import { ErrorState } from "@/components/common/ErrorState";
import { Input } from "@/components/ui/input";
import type { DataMeta } from "@/types/market";

interface AnnouncementItem {
  id: string;
  date: string;
  iso_date: string;
  time: string;
  symbol: string;
  company_name: string;
  subject: string;
  detail: string;
  attachment_name: string;
  attachment_available: boolean;
}

interface AnnouncementsResponse {
  start_date: string;
  end_date: string;
  search: string;
  page: number;
  limit: number;
  total: number;
  items: AnnouncementItem[];
  meta: DataMeta;
}

function defaultRange() {
  const end = new Date();
  const start = new Date(end.getTime() - 7 * 86_400_000);
  return {
    start: start.toISOString().slice(0, 10),
    end: end.toISOString().slice(0, 10),
  };
}

export function AnnouncementView() {
  const { setMeta, refreshTick } = useMarket();
  const [searchInput, setSearchInput] = useState("");
  const [startDate, setStartDate] = useState(() => defaultRange().start);
  const [endDate, setEndDate] = useState(() => defaultRange().end);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [page, setPage] = useState(1);

  const [query, setQuery] = useState(() => {
    const r = defaultRange();
    return { search: "", start_date: r.start, end_date: r.end, tick: 0 };
  });

  const [data, setData] = useState<AnnouncementsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [previewItem, setPreviewItem] = useState<AnnouncementItem | null>(null);

  useEffect(() => {
    let active = true;
    const qs = buildQuery({
      search: query.search || undefined,
      start_date: query.start_date,
      end_date: query.end_date,
      page,
      limit: rowsPerPage,
    });
    apiFetch<AnnouncementsResponse>(`/equity-announcements${qs}`)
      .then((res) => {
        if (!active) return;
        setError(null);
        setData(res);
        setMeta(res.meta);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load announcements.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [query, page, rowsPerPage, refreshTick, setMeta]);

  const handleGo = (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setPage(1);
    setQuery({
      search: searchInput.trim(),
      start_date: startDate,
      end_date: endDate,
      tick: query.tick + 1,
    });
  };

  const total = data?.total ?? 0;
  const items = data?.items ?? [];
  const totalPages = Math.max(1, Math.ceil(total / rowsPerPage));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * rowsPerPage;

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-sm">
        <h1 className="font-semibold text-white">Announcement</h1>
        <span className="text-slate-600">|</span>
        <span className="text-xs text-slate-400">Equity</span>
      </div>

      {/* Filter Bar */}
      <form
        onSubmit={handleGo}
        className="rounded-lg border border-[#1e2a45] bg-[#0e1628] px-4 py-3 shadow-sm"
      >
        <div className="flex flex-wrap items-end gap-4">
          <div className="w-72">
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Search</label>
            <Input
              type="text"
              placeholder="Please write name of equity symbol..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
          </div>

          <div className="w-44">
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">Start Date</label>
            <Input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </div>

          <div className="w-44">
            <label className="mb-1.5 block text-[11px] font-medium text-slate-400">End Date</label>
            <Input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>

          <div>
            <div className="mb-1.5 text-[11px] font-medium text-slate-400">Actions</div>
            <button
              type="submit"
              className="h-8 rounded-[4px] bg-[#c92a1d] px-4 text-xs font-semibold text-white hover:bg-[#b02216] cursor-pointer"
            >
              Go
            </button>
          </div>
        </div>
      </form>

      {/* Dynamic Table Card */}
      {loading ? (
        <LoadingSkeleton rows={10} />
      ) : error ? (
        <ErrorState
          message={error}
          onRetry={() => {
            setLoading(true);
            setQuery((q) => ({ ...q, tick: q.tick + 1 }));
          }}
        />
      ) : (
        <div className="overflow-hidden rounded-lg border border-[#1e2a45] bg-[#0e1628] shadow-sm">
          <div className="border-b border-[#1e2a45] px-4 py-2.5 flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-slate-200">Company Announcement Data</span>
            <span className="text-[10.5px] font-medium text-amber-400">
              {data?.meta.is_mock ? "Dynamic Backend Sample Feed" : "Live Exchange Feed"}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#1e2a45] bg-[#0a1222] text-[11px] font-semibold text-slate-300">
                  <th className="px-3 py-2.5 text-center whitespace-nowrap">Date</th>
                  <th className="px-3 py-2.5 text-center whitespace-nowrap">Time</th>
                  <th className="px-3 py-2.5 text-center whitespace-nowrap">Name</th>
                  <th className="px-3 py-2.5 text-center whitespace-nowrap">Subject</th>
                  <th className="px-4 py-2.5 text-center">Detail</th>
                  <th className="px-3 py-2.5 text-center whitespace-nowrap">Attachment</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1e2a45]/60">
                {items.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-xs text-slate-500">
                      No announcements found for the selected symbol and date range.
                    </td>
                  </tr>
                ) : (
                  items.map((item) => (
                    <tr key={item.id} className="hover:bg-[#16223d]/60">
                      <td className="px-3 py-2.5 text-center font-bold text-slate-100 whitespace-nowrap">
                        {item.date}
                      </td>
                      <td className="px-3 py-2.5 text-center font-semibold text-slate-200 tabular-nums whitespace-nowrap">
                        {item.time}
                      </td>
                      <td className="px-3 py-2.5 text-center font-semibold text-slate-200 whitespace-nowrap">
                        {item.symbol}
                      </td>
                      <td className="px-3 py-2.5 text-center font-bold text-white whitespace-nowrap">
                        {item.subject}
                      </td>
                      <td className="px-4 py-2.5 text-center text-slate-300 max-w-xl">
                        {item.detail}
                      </td>
                      <td className="px-3 py-2.5 text-center whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setPreviewItem(item)}
                          className="text-xs font-semibold text-[#e53924] hover:underline cursor-pointer"
                        >
                          Open File
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#1e2a45] px-4 py-2.5 text-[11px] text-slate-400">
            <div className="flex items-center gap-1.5">
              <span>Rows per page:</span>
              <select
                value={rowsPerPage}
                onChange={(e) => {
                  setRowsPerPage(Number(e.target.value));
                  setPage(1);
                }}
                className="rounded border border-[#243456] bg-[#0a1222] px-1.5 py-0.5 text-slate-200"
              >
                <option value={10}>10</option>
                <option value={15}>15</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
              </select>
            </div>
            <div className="flex items-center gap-3 tabular-nums">
              <span>
                {total === 0 ? 0 : startIdx + 1} - {Math.min(startIdx + rowsPerPage, total)} of{" "}
                {total}
              </span>
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-0.5 text-slate-400 disabled:opacity-40 hover:text-white cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Previous
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-0.5 text-slate-400 disabled:opacity-40 hover:text-white cursor-pointer"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* In-app Attachment Disclosure Modal */}
      {previewItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-lg rounded-lg border border-[#1e2a45] bg-[#0e1628] shadow-xl">
            <div className="flex items-center justify-between border-b border-[#1e2a45] px-4 py-3">
              <h3 className="text-sm font-semibold text-white">
                {previewItem.symbol} — {previewItem.subject}
              </h3>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="rounded p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 p-4 text-xs text-slate-300">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                <span>
                  Company: <strong className="text-white">{previewItem.company_name}</strong>
                </span>
                <span>
                  Filed: <strong className="text-white">{previewItem.date}</strong> {previewItem.time} IST
                </span>
              </div>
              <div className="rounded border border-[#1e2a45] bg-[#0a1222] p-3 leading-relaxed">
                {previewItem.detail}
              </div>
              <div className="text-[11px] text-slate-400">
                Reference file: <code className="text-slate-200">{previewItem.attachment_name}</code>
              </div>
              {!previewItem.attachment_available && (
                <p className="text-[10.5px] text-amber-400">
                  Simulated announcement record from backend API — connect an authorized corporate filings provider to open live PDF attachments.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
