"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Database, Eye, EyeOff, Moon, Plug, RefreshCw, Server, ShieldAlert, Sun } from "lucide-react";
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

  // DhanHQ live connection state
  const [dhanClientId, setDhanClientId] = useState("");
  const [dhanToken, setDhanToken] = useState("");
  const [showToken, setShowToken] = useState(false);
  const [dhanPin, setDhanPin] = useState("");
  const [dhanTotpSecret, setDhanTotpSecret] = useState("");
  const [showTotpSecret, setShowTotpSecret] = useState(false);
  const [persistEnv, setPersistEnv] = useState(true);
  const [dhanBusy, setDhanBusy] = useState(false);
  const [dhanMsg, setDhanMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [autoMsg, setAutoMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const handleRenewDhanToken = async () => {
    setDhanBusy(true);
    setDhanMsg(null);
    try {
      const res = await apiFetch<{
        renewed: boolean;
        mode: string;
        expiry_time?: string | null;
        health: ProviderHealth;
      }>("/provider/dhan/renew", { method: "POST" });
      setHealth(res.health);
      setDhanMsg({
        ok: true,
        text: `Token refreshed (${res.mode})${res.expiry_time ? ` • Valid until: ${res.expiry_time}` : ""}.`,
      });
    } catch (err) {
      setDhanMsg({
        ok: false,
        text: err instanceof Error ? err.message : "Failed to renew Dhan token.",
      });
    } finally {
      setDhanBusy(false);
    }
  };

  const handleConfigureAutoLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setDhanBusy(true);
    setAutoMsg(null);
    try {
      const res = await apiFetch<{
        connected: boolean;
        persisted_to_env: boolean;
        refresh: { mode: string; expiry_time?: string | null };
        verification: { client_id_masked: string; data_plan?: string };
        health: ProviderHealth;
      }>("/provider/dhan/configure-auto-login", {
        method: "POST",
        body: JSON.stringify({
          client_id: dhanClientId.trim(),
          pin: dhanPin.trim(),
          totp_secret: dhanTotpSecret.trim(),
          persist_env: persistEnv,
        }),
      });
      setHealth(res.health);
      setDhanPin("");
      setDhanTotpSecret("");
      setAutoMsg({
        ok: true,
        text: `TOTP Auto-Login active (${res.verification.client_id_masked})${res.refresh.expiry_time ? ` • Token valid: ${res.refresh.expiry_time}` : ""}${res.persisted_to_env ? " • Saved to backend/.env" : ""}. Tokens now renew & regenerate automatically.`,
      });
    } catch (err) {
      setAutoMsg({
        ok: false,
        text: err instanceof Error ? err.message : "Failed to enable TOTP auto-login.",
      });
    } finally {
      setDhanBusy(false);
    }
  };

  const handleConnectDhan = async (e: React.FormEvent) => {
    e.preventDefault();
    setDhanBusy(true);
    setDhanMsg(null);
    try {
      const res = await apiFetch<{
        connected: boolean;
        provider: string;
        persisted_to_env: boolean;
        verification: {
          client_id_masked: string;
          token_validity?: string;
          active_segment?: string;
          data_plan?: string;
          available_balance?: number;
        };
        health: ProviderHealth;
      }>("/provider/dhan/connect", {
        method: "POST",
        body: JSON.stringify({
          client_id: dhanClientId.trim(),
          access_token: dhanToken.trim(),
          persist_env: persistEnv,
        }),
      });
      setHealth(res.health);
      setDhanToken("");
      setDhanMsg({
        ok: true,
        text: `Connected to Dhan Live (${res.verification.client_id_masked})${res.verification.token_validity ? ` • Token valid: ${res.verification.token_validity}` : ""}${res.verification.data_plan ? ` • Data Plan: ${res.verification.data_plan}` : ""}${res.persisted_to_env ? " • Saved to backend/.env" : ""}. All charts & Paper Trading now use live DhanHQ quotes.`,
      });
    } catch (err) {
      setDhanMsg({
        ok: false,
        text: err instanceof Error ? err.message : "Failed to verify DhanHQ credentials.",
      });
    } finally {
      setDhanBusy(false);
    }
  };

  const handleSwitchSample = async () => {
    setDhanBusy(true);
    setDhanMsg(null);
    try {
      const res = await apiFetch<{ provider: string; health: ProviderHealth }>("/provider/switch", {
        method: "POST",
        body: JSON.stringify({ provider: "sample" }),
      });
      setHealth(res.health);
      setDhanMsg({ ok: true, text: "Switched back to SAMPLE_DATASET (simulated development data)." });
    } catch (err) {
      setDhanMsg({ ok: false, text: err instanceof Error ? err.message : "Failed to switch provider." });
    } finally {
      setDhanBusy(false);
    }
  };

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
    <div className="space-y-2.5">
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

      {/* DhanHQ v2 Live Data Connection */}
      <DashboardCard
        title="Dhan Live Data Connection (DhanHQ v2 API)"
        subtitle="Connect your own Dhan Client ID & Access Token to stream live NSE quotes, Option Chain, OI, and Paper Trading prices"
        action={
          health ? (
            <Badge variant={health.provider === "DHAN_LIVE" ? "bull" : "warn"}>
              {health.provider === "DHAN_LIVE" ? `DHAN LIVE (${health.client_id_masked || "active"})` : health.provider}
            </Badge>
          ) : null
        }
      >
        <form onSubmit={handleConnectDhan} className="space-y-2">
          <div className="rounded-md border border-[#1e2a45] bg-[#0a1222] p-3 text-[11px] text-slate-300 space-y-1">
            <div className="font-semibold text-white">Where to get your Dhan API credentials:</div>
            <ol className="list-decimal pl-4 space-y-0.5 text-slate-400">
              <li>Log in to <span className="text-sky-400">web.dhan.co</span> → click your profile picture → <strong className="text-slate-200">DhanHQ Trading APIs</strong>.</li>
              <li>Copy your <strong className="text-slate-200">Client ID</strong> and click <strong className="text-slate-200">Generate Access Token</strong> (valid for 24 hours).</li>
              <li>Paste both below and click <strong className="text-slate-200">Test &amp; Connect Dhan Live</strong>. Tokens are verified directly against <code className="text-sky-300">api.dhan.co/v2/profile</code> and never logged or echoed back.</li>
            </ol>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-300">Dhan Client ID</label>
              <Input
                type="text"
                placeholder="e.g. 1000000123"
                value={dhanClientId}
                onChange={(e) => setDhanClientId(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-300">Dhan Access Token (JWT)</label>
              <div className="relative">
                <Input
                  type={showToken ? "text" : "password"}
                  placeholder="Paste your 24h JWT access token"
                  value={dhanToken}
                  onChange={(e) => setDhanToken(e.target.value)}
                  className="pr-9"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowToken((v) => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                  aria-label="Toggle token visibility"
                >
                  {showToken ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={persistEnv}
              onChange={(e) => setPersistEnv(e.target.checked)}
              className="accent-[#22a03c]"
            />
            Save credentials to local <code className="text-sky-300">backend/.env</code> (gitignored; persists across server restarts)
          </label>

          {dhanMsg && (
            <div
              className={`rounded-md border px-3 py-2 text-xs ${
                dhanMsg.ok
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                  : "border-rose-500/40 bg-rose-500/10 text-rose-300"
              }`}
            >
              {dhanMsg.text}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5">
            <Button type="submit" disabled={dhanBusy}>
              <Plug className="h-3.5 w-3.5" /> {dhanBusy ? "Verifying..." : "Test & Connect Dhan Live"}
            </Button>
            {health?.provider === "DHAN_LIVE" && (
              <Button type="button" variant="outline" disabled={dhanBusy} onClick={handleRenewDhanToken}>
                <RefreshCw className="h-3.5 w-3.5" /> Renew Token Now
              </Button>
            )}
            {health?.provider !== "SAMPLE_DATASET" && (
              <Button type="button" variant="outline" disabled={dhanBusy} onClick={handleSwitchSample}>
                Switch to Sample Data
              </Button>
            )}
            <Link href="/paper-trading">
              <Button type="button" variant="outline">Open Paper Trading Desk</Button>
            </Link>
          </div>
        </form>

        {/* Automatic Daily Token Generation (Dhan PIN + TOTP Secret) */}
        <form onSubmit={handleConfigureAutoLogin} className="mt-3 space-y-2 border-t border-[#1e2a45] pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-white">Automatic Daily Token Generation (Zero Manual Copy-Paste)</div>
              <p className="text-[11px] text-slate-400">
                Active tokens auto-renew every 12h via <code className="text-sky-300">/v2/RenewToken</code>. Add your Dhan PIN &amp; TOTP secret once so expired tokens regenerate automatically too.
              </p>
            </div>
            <Badge variant={health?.auto_login_configured ? "bull" : "neutral"}>
              {health?.auto_login_configured ? "TOTP Auto-Login Enabled" : "Manual Token Mode"}
            </Badge>
          </div>

          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-300">Dhan Client ID</label>
              <Input
                type="text"
                placeholder="e.g. 1000000123"
                value={dhanClientId}
                onChange={(e) => setDhanClientId(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-300">Dhan 6-Digit PIN</label>
              <Input
                type="password"
                placeholder="Enter your Dhan PIN"
                value={dhanPin}
                onChange={(e) => setDhanPin(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-300">Base32 TOTP Secret</label>
              <div className="relative">
                <Input
                  type={showTotpSecret ? "text" : "password"}
                  placeholder="From Dhan 2FA / Authenticator setup"
                  value={dhanTotpSecret}
                  onChange={(e) => setDhanTotpSecret(e.target.value)}
                  className="pr-9"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowTotpSecret((v) => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                  aria-label="Toggle TOTP secret visibility"
                >
                  {showTotpSecret ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>
          </div>

          {autoMsg && (
            <div
              className={`rounded-md border px-3 py-2 text-xs ${
                autoMsg.ok
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                  : "border-rose-500/40 bg-rose-500/10 text-rose-300"
              }`}
            >
              {autoMsg.text}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5">
            <Button type="submit" disabled={dhanBusy}>
              <Plug className="h-3.5 w-3.5" /> {dhanBusy ? "Enabling..." : "Enable Auto-Login & Generate Token"}
            </Button>
            {health?.last_token_refresh_at && (
              <span className="text-[11px] text-slate-400">
                Last refresh: {new Date(health.last_token_refresh_at).toLocaleString("en-IN")} ({health.last_token_refresh_mode})
              </span>
            )}
          </div>
        </form>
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
          <form onSubmit={handleSave} className="space-y-2.5">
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

