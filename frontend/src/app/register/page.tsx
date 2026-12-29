"use client";

import React, { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, Eye, EyeOff, ShieldCheck } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { GoogleAuthButton } from "@/components/auth/GoogleAuthButton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const NAME_RE = /^[A-Za-z][A-Za-z\s.'-]{1,119}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const SPECIAL_RE = /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>/?`~]/;

export default function RegisterPage() {
  const router = useRouter();
  const { register, googleLogin } = useAuth();
  const { theme } = useTheme();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [acceptTerms, setAcceptTerms] = useState(false);

  const [showPwd, setShowPwd] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitted, setSubmitted] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const checks = useMemo(() => {
    const cleanName = fullName.trim().replace(/\s+/g, " ");
    const cleanEmail = email.trim().toLowerCase();
    const pwdRules = {
      length: password.length >= 8,
      upper: /[A-Z]/.test(password),
      lower: /[a-z]/.test(password),
      number: /\d/.test(password),
      special: SPECIAL_RE.test(password),
    };
    const pwdScore = Object.values(pwdRules).filter(Boolean).length;

    const nameError = !cleanName
      ? "Full name is required."
      : cleanName.length < 2
      ? "Full name must be at least 2 characters."
      : !NAME_RE.test(cleanName)
      ? "Use only letters, spaces, dots, hyphens, or apostrophes."
      : "";

    const emailError = !cleanEmail
      ? "Email address is required."
      : !EMAIL_RE.test(cleanEmail)
      ? "Enter a valid email address (e.g. trader@example.com)."
      : "";

    const passwordError = !password
      ? "Password is required."
      : pwdScore < 5
      ? "Please meet all 5 password strength requirements below."
      : "";

    const confirmError = !confirmPassword
      ? "Please confirm your password."
      : confirmPassword !== password
      ? "Passwords do not match."
      : "";

    const termsError = !acceptTerms ? "Please accept the terms and risk disclosure to continue." : "";

    return {
      pwdRules,
      pwdScore,
      nameError,
      emailError,
      passwordError,
      confirmError,
      termsError,
      isValid: !nameError && !emailError && !passwordError && !confirmError && !termsError,
    };
  }, [fullName, email, password, confirmPassword, acceptTerms]);

  const strengthMeta =
    checks.pwdScore <= 2
      ? { label: "Weak", color: "bg-[#e53924]", text: "text-[#e53924]" }
      : checks.pwdScore === 3
      ? { label: "Fair", color: "bg-amber-400", text: "text-amber-400" }
      : checks.pwdScore === 4
      ? { label: "Good", color: "bg-sky-400", text: "text-sky-400" }
      : { label: "Strong", color: "bg-[#22a03c]", text: "text-[#22a03c]" };

  const markTouched = (field: string) => setTouched((prev) => ({ ...prev, [field]: true }));
  const showErr = (field: string, msg: string) => Boolean((touched[field] || submitted) && msg);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    setServerError(null);
    if (!checks.isValid) return;

    setSubmitting(true);
    try {
      await register(email, fullName, password, confirmPassword);
      router.push("/");
    } catch (err) {
      setServerError(err instanceof Error ? err.message : "Registration failed. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleCredential = useCallback(
    async (credential: string) => {
      setServerError(null);
      await googleLogin(credential);
      router.push("/");
    },
    [googleLogin, router]
  );

  const handleGoogleError = useCallback((msg: string) => {
    setServerError(msg);
  }, []);

  const fieldRing = (field: string, hasError: boolean, hasValue: boolean) => {
    if (showErr(field, hasError ? "err" : "")) return "border-rose-500 focus:border-rose-500";
    if ((touched[field] || submitted) && !hasError && hasValue) return "border-emerald-500/70 focus:border-emerald-500";
    return "";
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#070c18] p-4">
      <div className="w-full max-w-md rounded-xl border border-[#1e2a45] bg-[#0e1628] p-6 shadow-2xl space-y-5">
        <div className="flex flex-col items-center text-center">
          <img
            src={theme === "light" ? "/smart-profit-logo-light.png" : "/smart-profit-logo.png"}
            alt="Smart Profit Algo Trading"
            className="h-24 w-auto object-contain"
          />
          <h1 className="mt-3 text-lg font-bold text-white">Create your Smart Profit account</h1>
          <p className="mt-1 text-xs text-slate-400">
            Save custom watchlists, paper portfolios, and live SP alert preferences
          </p>
        </div>

        {/* Google Sign-Up */}
        <GoogleAuthButton
          mode="signup"
          onCredential={handleGoogleCredential}
          onError={handleGoogleError}
        />

        <div className="flex items-center gap-3 text-[10.5px] font-medium uppercase tracking-wider text-slate-500">
          <div className="h-px flex-1 bg-[#1e2a45]" />
          <span>or sign up with email</span>
          <div className="h-px flex-1 bg-[#1e2a45]" />
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
          {serverError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-md border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{serverError}</span>
            </div>
          )}

          {/* Full Name */}
          <div>
            <label htmlFor="fullName" className="mb-1 flex items-center justify-between text-xs font-medium text-slate-300">
              <span>Full Name</span>
              {!checks.nameError && fullName.trim() && (
                <span className="inline-flex items-center gap-1 text-[10.5px] text-emerald-400">
                  <CheckCircle2 className="h-3 w-3" /> Valid
                </span>
              )}
            </label>
            <Input
              id="fullName"
              autoComplete="name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              onBlur={() => markTouched("fullName")}
              placeholder="Aarav Mehta"
              className={fieldRing("fullName", Boolean(checks.nameError), Boolean(fullName.trim()))}
            />
            {showErr("fullName", checks.nameError) && (
              <p className="mt-1 flex items-center gap-1 text-[11px] text-rose-400">
                <AlertCircle className="h-3 w-3 shrink-0" /> {checks.nameError}
              </p>
            )}
          </div>

          {/* Email */}
          <div>
            <label htmlFor="email" className="mb-1 flex items-center justify-between text-xs font-medium text-slate-300">
              <span>Email Address</span>
              {!checks.emailError && email.trim() && (
                <span className="inline-flex items-center gap-1 text-[10.5px] text-emerald-400">
                  <CheckCircle2 className="h-3 w-3" /> Valid
                </span>
              )}
            </label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onBlur={() => markTouched("email")}
              placeholder="trader@example.com"
              className={fieldRing("email", Boolean(checks.emailError), Boolean(email.trim()))}
            />
            {showErr("email", checks.emailError) && (
              <p className="mt-1 flex items-center gap-1 text-[11px] text-rose-400">
                <AlertCircle className="h-3 w-3 shrink-0" /> {checks.emailError}
              </p>
            )}
          </div>

          {/* Password + Strength Meter */}
          <div>
            <label htmlFor="password" className="mb-1 flex items-center justify-between text-xs font-medium text-slate-300">
              <span>Password</span>
              {password.length > 0 && (
                <span className={cn("text-[10.5px] font-semibold", strengthMeta.text)}>
                  {strengthMeta.label}
                </span>
              )}
            </label>
            <div className="relative">
              <Input
                id="password"
                type={showPwd ? "text" : "password"}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onBlur={() => markTouched("password")}
                placeholder="Create a strong password"
                className={cn("pr-9", fieldRing("password", Boolean(checks.passwordError), Boolean(password)))}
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

            {/* 4-bar strength indicator */}
            {password.length > 0 && (
              <div className="mt-2 space-y-2">
                <div className="grid grid-cols-5 gap-1">
                  {[1, 2, 3, 4, 5].map((lvl) => (
                    <div
                      key={lvl}
                      className={cn(
                        "h-1 rounded-full transition-colors",
                        checks.pwdScore >= lvl ? strengthMeta.color : "bg-[#1e2a45]"
                      )}
                    />
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[10.5px]">
                  {[
                    { ok: checks.pwdRules.length, label: "8+ characters" },
                    { ok: checks.pwdRules.upper, label: "Uppercase (A-Z)" },
                    { ok: checks.pwdRules.lower, label: "Lowercase (a-z)" },
                    { ok: checks.pwdRules.number, label: "Number (0-9)" },
                    { ok: checks.pwdRules.special, label: "Symbol (!@#$...)" },
                  ].map((rule) => (
                    <span
                      key={rule.label}
                      className={cn(
                        "inline-flex items-center gap-1",
                        rule.ok ? "text-emerald-400" : "text-slate-500"
                      )}
                    >
                      <CheckCircle2 className={cn("h-3 w-3 shrink-0", rule.ok ? "opacity-100" : "opacity-35")} />
                      {rule.label}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {showErr("password", checks.passwordError) && (
              <p className="mt-1 flex items-center gap-1 text-[11px] text-rose-400">
                <AlertCircle className="h-3 w-3 shrink-0" /> {checks.passwordError}
              </p>
            )}
          </div>

          {/* Confirm Password */}
          <div>
            <label htmlFor="confirmPassword" className="mb-1 flex items-center justify-between text-xs font-medium text-slate-300">
              <span>Confirm Password</span>
              {confirmPassword && !checks.confirmError && (
                <span className="inline-flex items-center gap-1 text-[10.5px] text-emerald-400">
                  <CheckCircle2 className="h-3 w-3" /> Matches
                </span>
              )}
            </label>
            <div className="relative">
              <Input
                id="confirmPassword"
                type={showConfirm ? "text" : "password"}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                onBlur={() => markTouched("confirmPassword")}
                placeholder="Re-enter your password"
                className={cn(
                  "pr-9",
                  fieldRing("confirmPassword", Boolean(checks.confirmError), Boolean(confirmPassword))
                )}
              />
              <button
                type="button"
                onClick={() => setShowConfirm((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                aria-label={showConfirm ? "Hide confirm password" : "Show confirm password"}
              >
                {showConfirm ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </div>
            {showErr("confirmPassword", checks.confirmError) && (
              <p className="mt-1 flex items-center gap-1 text-[11px] text-rose-400">
                <AlertCircle className="h-3 w-3 shrink-0" /> {checks.confirmError}
              </p>
            )}
          </div>

          {/* Terms Checkbox */}
          <div>
            <label className="flex items-start gap-2 text-[11px] text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={acceptTerms}
                onChange={(e) => setAcceptTerms(e.target.checked)}
                onBlur={() => markTouched("terms")}
                className="mt-0.5 accent-[#22a03c]"
              />
              <span>
                I understand Smart Profit provides analytical tools and paper trading, and I accept the platform terms &amp; market risk disclosure.
              </span>
            </label>
            {showErr("terms", checks.termsError) && (
              <p className="mt-1 flex items-center gap-1 text-[11px] text-rose-400">
                <AlertCircle className="h-3 w-3 shrink-0" /> {checks.termsError}
              </p>
            )}
          </div>

          <Button type="submit" className="w-full h-10 font-semibold" disabled={submitting}>
            <ShieldCheck className="h-4 w-4" />
            {submitting ? "Creating account..." : "Create Account"}
          </Button>
        </form>

        <div className="flex items-center justify-center text-xs text-slate-400 pt-1">
          <Link href="/login" className="text-sky-400 hover:underline font-medium">
            Already have an account? Sign in
          </Link>
        </div>
      </div>
    </div>
  );
}
