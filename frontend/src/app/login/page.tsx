"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { SmartProfitLogo } from "@/components/layout/Sidebar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function LoginPage() {
  const router = useRouter();
  const { login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(email, password);
      router.push("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign in failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#070c18] p-4">
      <div className="w-full max-w-md rounded-xl border border-[#1e2a45] bg-[#0e1628] p-6 shadow-xl">
        <div className="mb-6 flex flex-col items-center text-center">
          <SmartProfitLogo />
          <h1 className="mt-4 text-lg font-bold text-white">Sign in to Smart Profit</h1>
          <p className="mt-1 text-xs text-slate-400">
            Access personalized watchlists, alert thresholds, and terminal preferences
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {error && (
            <div role="alert" className="rounded-md border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="email" className="mb-1 block text-xs font-medium text-slate-300">
              Email Address
            </label>
            <Input
              id="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="demo@smartprofit.io"
            />
          </div>

          <div>
            <label htmlFor="password" className="mb-1 block text-xs font-medium text-slate-300">
              Password
            </label>
            <Input
              id="password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
            />
          </div>

          <Button type="submit" className="w-full h-9" disabled={submitting}>
            {submitting ? "Signing in..." : "Sign In"}
          </Button>
        </form>

        <div className="mt-4 rounded-md border border-[#1e2a45] bg-[#0a1222] px-3 py-2 text-[11px] text-slate-400">
          Demo account (after running seed script): <span className="text-slate-200 font-mono">demo@smartprofit.io</span> /{" "}
          <span className="text-slate-200 font-mono">SmartProfit@123</span>
        </div>

        <div className="mt-5 flex items-center justify-between text-xs text-slate-400">
          <Link href="/" className="hover:text-sky-400">
            ← Back to Dashboard
          </Link>
          <Link href="/register" className="text-sky-400 hover:underline">
            Create account
          </Link>
        </div>
      </div>
    </div>
  );
}

