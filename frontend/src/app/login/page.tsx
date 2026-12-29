"use client";

import React, { useCallback, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, Eye, EyeOff } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { GoogleAuthButton } from "@/components/auth/GoogleAuthButton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export default function LoginPage() {
  const router = useRouter();
  const { login, googleLogin } = useAuth();
  const { theme } = useTheme();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const emailErr = !email.trim()
    ? "Email address is required."
    : !EMAIL_RE.test(email.trim())
    ? "Enter a valid email address."
    : "";
  const pwdErr = !password ? "Password is required." : "";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    setError(null);
    if (emailErr || pwdErr) return;

    setSubmitting(true);
    try {
      await login(email.trim().toLowerCase(), password);
      router.push("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign in failed. Please check your credentials.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleCredential = useCallback(
    async (credential: string) => {
      setError(null);
      await googleLogin(credential);
      router.push("/");
    },
    [googleLogin, router]
  );

  const handleGoogleError = useCallback((msg: string) => {
    setError(msg);
  }, []);

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#070c18] p-4">
      <div className="w-full max-w-md rounded-xl border border-[#1e2a45] bg-[#0e1628] p-6 shadow-2xl space-y-5">
        <div className="flex flex-col items-center text-center">
          <img
            src={theme === "light" ? "/smart-profit-logo-light.png" : "/smart-profit-logo.png"}
            alt="Smart Profit Algo Trading"
            className="h-24 w-auto object-contain"
          />
          <h1 className="mt-3 text-lg font-bold text-white">Sign in to Smart Profit</h1>
          <p className="mt-1 text-xs text-slate-400">
            Access personalized watchlists, paper trading desk, and terminal preferences
          </p>
        </div>

        <GoogleAuthButton
          mode="signin"
          onCredential={handleGoogleCredential}
          onError={handleGoogleError}
        />

        <div className="flex items-center gap-3 text-[10.5px] font-medium uppercase tracking-wider text-slate-500">
          <div className="h-px flex-1 bg-[#1e2a45]" />
          <span>or sign in with email</span>
          <div className="h-px flex-1 bg-[#1e2a45]" />
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-md border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label htmlFor="email" className="mb-1 block text-xs font-medium text-slate-300">
              Email Address
            </label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="demo@smartprofit.io"
              className={submitted && emailErr ? "border-rose-500" : ""}
            />
            {submitted && emailErr && (
              <p className="mt-1 flex items-center gap-1 text-[11px] text-rose-400">
                <AlertCircle className="h-3 w-3 shrink-0" /> {emailErr}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="password" className="mb-1 block text-xs font-medium text-slate-300">
              Password
            </label>
            <div className="relative">
              <Input
                id="password"
                type={showPwd ? "text" : "password"}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className={submitted && pwdErr ? "border-rose-500 pr-9" : "pr-9"}
              />
              <button
                type="button"
                onClick={() => setShowPwd((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                aria-label={showPwd ? "Hide password" : "Show password"}
              >
                {showPwd ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </div>
            {submitted && pwdErr && (
              <p className="mt-1 flex items-center gap-1 text-[11px] text-rose-400">
                <AlertCircle className="h-3 w-3 shrink-0" /> {pwdErr}
              </p>
            )}
          </div>

          <Button type="submit" className="w-full h-10 font-semibold" disabled={submitting}>
            {submitting ? "Signing in..." : "Sign In"}
          </Button>
        </form>

        <div className="rounded-md border border-[#1e2a45] bg-[#0a1222] px-3 py-2 text-[11px] text-slate-400">
          Demo account (after running seed script):{" "}
          <span className="text-slate-200 font-mono">demo@smartprofit.io</span> /{" "}
          <span className="text-slate-200 font-mono">SmartProfit@123</span>
        </div>

        <div className="flex items-center justify-center text-xs text-slate-400">
          <span>New to Smart Profit?&nbsp;</span>
          <Link href="/register" className="text-sky-400 hover:underline font-medium">
            Create account
          </Link>
        </div>
      </div>
    </div>
  );
}
