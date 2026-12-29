"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Plus, Trash2, Lock } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { useMarket } from "@/context/MarketContext";
import { DashboardCard } from "@/components/common/DashboardCard";
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";
import { EmptyState } from "@/components/common/EmptyState";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import type { Watchlist } from "@/types/market";

export default function WatchlistsPage() {
  const { user, loading: authLoading } = useAuth();
  const { setInstrument } = useMarket();
  const [watchlists, setWatchlists] = useState<Watchlist[]>([]);
  const [loading, setLoading] = useState(false);
  const [name, setName] = useState("");
  const [symbolsText, setSymbolsText] = useState("NIFTY, RELIANCE, HDFCBANK");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    let active = true;
    apiFetch<Watchlist[]>("/watchlists", {}, true)
      .then((res) => {
        if (!active) return;
        setError(null);
        setWatchlists(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load watchlists.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      setError(null);
      const symbols = symbolsText
        .split(",")
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean);
      const created = await apiFetch<Watchlist>(
        "/watchlists",
        {
          method: "POST",
          body: JSON.stringify({ name: name.trim(), symbols }),
        },
        true
      );
      setWatchlists((prev) => [...prev, created]);
      setName("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create watchlist.");
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await apiFetch(`/watchlists/${id}`, { method: "DELETE" }, true);
      setWatchlists((prev) => prev.filter((w) => w.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete watchlist.");
    }
  };

  if (authLoading) return <LoadingSkeleton rows={4} />;

  if (!user) {
    return (
      <div className="mx-auto max-w-lg py-12">
        <DashboardCard title="Sign In Required">
          <div className="flex flex-col items-center text-center py-6 space-y-3">
            <Lock className="h-8 w-8 text-sky-400" />
            <h2 className="text-base font-semibold text-white">Personalized Watchlists</h2>
            <p className="text-xs text-slate-400">
              Sign in to create, manage, and persist your index & stock derivatives watchlists.
            </p>
            <div className="flex gap-2 pt-2">
              <Link href="/login">
                <Button>Sign In</Button>
              </Link>
              <Link href="/register">
                <Button variant="outline">Register</Button>
              </Link>
            </div>
          </div>
        </DashboardCard>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      <div>
        <h1 className="text-lg font-bold tracking-tight text-white">Watchlists</h1>
        <p className="text-xs text-slate-400">Organize F&O symbols for one-click switching across Smart Profit modules</p>
      </div>

      {error && (
        <div role="alert" className="rounded-md border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
          {error}
        </div>
      )}

      <DashboardCard title="Create Watchlist">
        <form onSubmit={handleCreate} className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <Input
            placeholder="Watchlist name (e.g., High Beta Banks)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
          <Input
            placeholder="Symbols comma-separated (HDFCBANK, SBIN)"
            value={symbolsText}
            onChange={(e) => setSymbolsText(e.target.value)}
          />
          <Button type="submit">
            <Plus className="h-3.5 w-3.5" />
            Add Watchlist
          </Button>
        </form>
      </DashboardCard>

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : watchlists.length === 0 ? (
        <EmptyState title="No watchlists yet" description="Create your first watchlist above." />
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {watchlists.map((wl) => (
            <DashboardCard
              key={wl.id}
              title={wl.name}
              subtitle={wl.description || `${wl.symbols.length} symbols`}
              action={
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => handleDelete(wl.id)}
                  title="Delete watchlist"
                  aria-label={`Delete ${wl.name}`}
                >
                  <Trash2 className="h-3.5 w-3.5 text-rose-400" />
                </Button>
              }
            >
              <div className="flex flex-wrap gap-2">
                {wl.symbols.map((sym) => (
                  <button
                    key={sym}
                    type="button"
                    onClick={() => setInstrument(sym)}
                    className="cursor-pointer"
                  >
                    <Badge variant="default" className="px-2 py-1 text-[11px] hover:bg-sky-500/25">
                      {sym}
                    </Badge>
                  </button>
                ))}
              </div>
            </DashboardCard>
          ))}
        </div>
      )}
    </div>
  );
}
