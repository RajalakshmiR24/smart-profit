"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import type { UserProfile } from "@/types/market";

interface AuthTokens {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
}

interface AuthResponse {
  user: UserProfile;
  tokens: AuthTokens;
}

interface AuthContextValue {
  user: UserProfile | null;
  token: string | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, fullName: string, password: string, confirmPassword?: string) => Promise<void>;
  googleLogin: (credential: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const clearSession = useCallback(() => {
    window.localStorage.removeItem("sp_access_token");
    window.localStorage.removeItem("sp_refresh_token");
    setToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    let active = true;
    const stored = typeof window !== "undefined" ? window.localStorage.getItem("sp_access_token") : null;
    if (!stored) {
      Promise.resolve().then(() => {
        if (active) setLoading(false);
      });
      return () => {
        active = false;
      };
    }
    apiFetch<UserProfile>("/auth/me", {}, true)
      .then((profile) => {
        if (!active) return;
        setToken(stored);
        setUser(profile);
      })
      .catch(() => {
        if (active) clearSession();
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [clearSession]);

  const persistSession = (res: AuthResponse) => {
    window.localStorage.setItem("sp_access_token", res.tokens.access_token);
    window.localStorage.setItem("sp_refresh_token", res.tokens.refresh_token);
    setToken(res.tokens.access_token);
    setUser(res.user);
  };

  const login = async (email: string, password: string) => {
    const res = await apiFetch<AuthResponse>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    persistSession(res);
  };

  const register = async (email: string, fullName: string, password: string, confirmPassword?: string) => {
    const res = await apiFetch<AuthResponse>("/auth/register", {
      method: "POST",
      body: JSON.stringify({
        email: email.trim().toLowerCase(),
        full_name: fullName.trim(),
        password,
        confirm_password: confirmPassword,
      }),
    });
    persistSession(res);
  };

  const googleLogin = async (credential: string) => {
    const res = await apiFetch<AuthResponse>("/auth/google", {
      method: "POST",
      body: JSON.stringify({ credential }),
    });
    persistSession(res);
  };

  const logout = useCallback(() => {
    clearSession();
  }, [clearSession]);

  return (
    <AuthContext.Provider value={{ user, token, loading, login, register, googleLogin, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
