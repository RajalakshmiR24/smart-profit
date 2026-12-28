"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Database, Moon, Server, ShieldAlert, Sun } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { DashboardCard } from "@/components/common/DashboardCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import type { ProviderHealth, UserPreference } from "@/types/market";

export default function SettingsPage() {
  const { user } = useAuth();
  const { theme, setTheme } = useTheme();
  const [health, setHealth] = useState<ProviderHealth | null>(null);
  const [prefs, setPrefs] = useState<UserPreference | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<ProviderHealth>("/provider/health")
      .then(setHealth)
      .catch(() => null);

    if (user) {
      apiFetch<UserPreference>("/settings", {}, true)
        .then(setPrefs)
        .catch(() => null);
    }
  }, [user]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prefs) return;
    setSavedMsg(null);
    setError(null);
    try {
      const updated = await apiFetch<UserPreference>(
        "/settings",
        {
          method: "PUT",
          body: JSON.stringify({
            default_instrument: prefs.default_instrument,
            default_interval: prefs.default_interval,
            auto_refresh_seconds: prefs.auto_refresh_seconds,
            oi_alert_threshold_pct: prefs.oi_alert_threshold_pct,
            compact_tables: prefs.compact_tables,
          }),
        },
        true
      );
      setPrefs(updated);
      setSavedMsg("Preferences saved successfully.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save preferences.");
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-bold tracking-tight text-white">Settings &amp; Provider Health</h1>
        <p className="text-xs text-slate-400">
          Switch appearance mode, monitor market data feed disclosure, and configure preferences
        </p>
      </div>

      {/* Appearance Theme Switcher */}
      <DashboardCard title="Appearance" subtitle="Choose between Dark Mode and Light Mode (saved automatically)">
        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant={theme === "dark" ? "default" : "outline"}
            onClick={() => setTheme("dark")}
          >
            <Moon className="h-3.5 w-3.5" /> Dark Mode
          </Button>
          <Button
            variant={theme === "light" ? "default" : "outline"}
            onClick={() => setTheme("light")}
          >
            <Sun className="h-3.5 w-3.5" /> Light Mode
          </Button>
        </div>
      </DashboardCard>

      {/* Live Broker / Market Data Setup Guide */}
      <DashboardCard
        title="Connecting Live Market Data"
        subtitle="Switch from SAMPLE_DATASET to an authorized broker/vendor API (Zerodha Kite Connect, Upstox, Dhan, Angel One SmartAPI, or Fyers)"
      >
        <div className="space-y-2.5 text-xs text-slate-300">
          <p>
            Smart Profit never scrapes NSE or represents simulated data as live. To stream real market prices into both analytics and <strong className="text-white">Paper Trading</strong>, configure your authorized API credentials in <code className="rounded bg-[#0a1222] px-1.5 py-0.5 text-sky-300">backend/.env</code> and restart <code className="rounded bg-[#0a1222] px-1.5 py-0.5 text-sky-300">uvicorn</code>:
          </p>
          <pre className="overflow-x-auto rounded-md border border-[#1e2a45] bg-[#0a1222] p-3 text-[11px] text-emerald-300 leading-relaxed">{`MARKET_DATA_PROVIDER=external
EXTERNAL_PROVIDER_BASE_URL=https://api.your-authorized-broker.example/v1
EXTERNAL_PROVIDER_API_KEY=your_api_key_here
STALE_DATA_THRESHOLD_SECONDS=180`}</pre>
          <div className="text-[11px] text-slate-400">
            See <code className="text-slate-200">backend/app/providers/external_provider.py</code> for the exact JSON adapter contract.
          </div>
        </div>
      </DashboardCard>

      {/* Market Data Provider Health */}
      <DashboardCard
        title="Market Data Provider Diagnostics"
        action={<Server className="h-4 w-4 text-sky-400" />}
      >
        {!health ? (
          <div className="text-xs text-slate-400">Checking provider health...</div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-md border border-[#1e2a45] bg-[#0a1222] p-3">
              <div className="text-[10px] uppercase text-slate-400">Active Provider</div>
              <div className="mt-1 flex items-center gap-2">
                <Database className="h-4 w-4 text-sky-400" />
                <span className="text-sm font-bold text-white">{health.provider}</span>
              </div>
              <Badge variant={health.is_mock ? "warn" : "bull"} className="mt-2">
                {health.is_mock ? "Sample Dataset (Non-Live)" : "Authorized Live Feed"}
              </Badge>
            </div>

            <div className="rounded-md border border-[#1e2a45] bg-[#0a1222] p-3">
              <div className="text-[10px] uppercase text-slate-400">Feed Status</div>
              <div className="mt-1 flex items-center gap-2">
                {health.status === "HEALTHY" ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                ) : (
                  <ShieldAlert className="h-4 w-4 text-amber-400" />
                )}
                <span className="text-sm font-bold text-white">{health.status}</span>
              </div>
              <div className="mt-1 text-[10px] text-slate-400">
                Stale check: {health.is_stale ? "STALE" : "Fresh"} (limit {health.stale_threshold_seconds}s)
              </div>
            </div>

            <div className="rounded-md border border-[#1e2a45] bg-[#0a1222] p-3">
              <div className="text-[10px] uppercase text-slate-400">Configured</div>
              <div className="mt-1 text-sm font-bold text-white">{health.configured ? "Yes" : "No"}</div>
              <div className="mt-1 text-[10px] text-slate-400">
                Consecutive failures: {health.consecutive_failures}
              </div>
            </div>

            <div className="rounded-md border border-[#1e2a45] bg-[#0a1222] p-3">
              <div className="text-[10px] uppercase text-slate-400">Disclosure Note</div>
              <div className="mt-1 text-[11px] text-slate-300 leading-relaxed">
                {health.note || "Connected to configured authorized provider."}
              </div>
            </div>
          </div>
        )}
      </DashboardCard>

      {/* User Preferences */}
      <DashboardCard title="Terminal Preferences" subtitle={user ? `Signed in as ${user.email}` : "Sign in to save preferences"}>
        {!user ? (
          <div className="flex items-center justify-between py-2">
            <span className="text-xs text-slate-400">Authenticate to persist your default instrument, interval & alert threshold.</span>
            <Link href="/login">
              <Button size="sm">Sign In</Button>
            </Link>
          </div>
        ) : !prefs ? (
          <div className="text-xs text-slate-400">Loading preferences...</div>
        ) : (
          <form onSubmit={handleSave} className="space-y-4">
            {savedMsg && <div className="rounded border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">{savedMsg}</div>}
            {error && <div className="rounded border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">{error}</div>}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs text-slate-300">Default Instrument</label>
                <Select
                  className="w-full"
                  value={prefs.default_instrument}
                  onChange={(e) => setPrefs({ ...prefs, default_instrument: e.target.value })}
                >
                  <option value="NIFTY" className="bg-[#0e1628]">NIFTY</option>
                  <option value="BANKNIFTY" className="bg-[#0e1628]">BANKNIFTY</option>
                  <option value="FINNIFTY" className="bg-[#0e1628]">FINNIFTY</option>
                  <option value="MIDCPNIFTY" className="bg-[#0e1628]">MIDCPNIFTY</option>
                </Select>
              </div>

              <div>
                <label className="mb-1 block text-xs text-slate-300">Default Interval</label>
                <Select
                  className="w-full"
                  value={prefs.default_interval}
                  onChange={(e) => setPrefs({ ...prefs, default_interval: e.target.value })}
                >
                  {["1m", "3m", "5m", "15m", "30m", "1h", "1d"].map((iv) => (
                    <option key={iv} value={iv} className="bg-[#0e1628]">{iv}</option>
                  ))}
                </Select>
              </div>

              <div>
                <label className="mb-1 block text-xs text-slate-300">Auto-Refresh (seconds)</label>
                <Input
                  type="number"
                  min={5}
                  max={300}
                  value={prefs.auto_refresh_seconds}
                  onChange={(e) => setPrefs({ ...prefs, auto_refresh_seconds: Number(e.target.value) || 30 })}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-slate-300">Big OI Alert Threshold (%)</label>
                <Input
                  type="number"
                  min={1}
                  max={500}
                  step="0.5"
                  value={prefs.oi_alert_threshold_pct}
                  onChange={(e) => setPrefs({ ...prefs, oi_alert_threshold_pct: Number(e.target.value) || 15 })}
                />
              </div>
            </div>

            <Button type="submit">Save Preferences</Button>
          </form>
        )}
      </DashboardCard>
    </div>
  );
}

