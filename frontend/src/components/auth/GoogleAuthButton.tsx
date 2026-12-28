"use client";

import React, { useEffect, useRef, useState } from "react";
import { apiFetch } from "@/lib/api";
import { useTheme } from "@/context/ThemeContext";

interface GoogleCredentialResponse {
  credential?: string;
}

interface GoogleAccountsApi {
  accounts?: {
    id?: {
      initialize: (opts: {
        client_id: string;
        callback: (response: GoogleCredentialResponse) => void;
      }) => void;
      renderButton: (
        parent: HTMLElement,
        options: {
          theme?: "outline" | "filled_blue" | "filled_black";
          size?: "large" | "medium" | "small";
          text?: "signin_with" | "signup_with" | "continue_with";
          shape?: "rectangular" | "pill";
          width?: number;
        }
      ) => void;
    };
  };
}

declare global {
  interface Window {
    google?: GoogleAccountsApi;
  }
}

interface AuthProvidersResponse {
  email_password: boolean;
  google_enabled: boolean;
  google_client_id: string;
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 0 0 0 10.76l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

export function GoogleAuthButton({
  mode,
  onCredential,
  onError,
}: {
  mode: "signup" | "signin";
  onCredential: (credential: string) => Promise<void>;
  onError: (msg: string) => void;
}) {
  const { theme } = useTheme();
  const btnContainerRef = useRef<HTMLDivElement | null>(null);
  const [clientId, setClientId] = useState<string>(
    process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim() ?? ""
  );
  const [scriptReady, setScriptReady] = useState(false);
  const [showSetupHint, setShowSetupHint] = useState(false);

  // Discover Google Client ID from backend if env var isn't set directly on frontend
  useEffect(() => {
    if (clientId) return;
    let active = true;
    apiFetch<AuthProvidersResponse>("/auth/providers")
      .then((res) => {
        if (active && res.google_enabled && res.google_client_id) {
          setClientId(res.google_client_id);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [clientId]);

  // Load Google Identity Services SDK only when client ID is configured
  useEffect(() => {
    if (!clientId) return;
    if (window.google?.accounts?.id) {
      Promise.resolve().then(() => setScriptReady(true));
      return;
    }
    const existing = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
    if (existing) {
      existing.addEventListener("load", () => setScriptReady(true));
      return;
    }
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = () => setScriptReady(true);
    script.onerror = () => onError("Failed to load Google Sign-In SDK.");
    document.head.appendChild(script);
  }, [clientId, onError]);

  // Render official Google button once SDK is ready
  useEffect(() => {
    if (!clientId || !scriptReady || !btnContainerRef.current) return;
    const gId = window.google?.accounts?.id;
    if (!gId) return;

    btnContainerRef.current.innerHTML = "";
    gId.initialize({
      client_id: clientId,
      callback: (resp) => {
        if (!resp.credential) {
          onError("Google sign-in did not return a credential token.");
          return;
        }
        onCredential(resp.credential).catch((err) => {
          onError(err instanceof Error ? err.message : "Google authentication failed.");
        });
      },
    });
    gId.renderButton(btnContainerRef.current, {
      theme: theme === "light" ? "outline" : "filled_black",
      size: "large",
      text: mode === "signup" ? "signup_with" : "signin_with",
      shape: "rectangular",
      width: Math.min(390, btnContainerRef.current.clientWidth || 360),
    });
  }, [clientId, scriptReady, theme, mode, onCredential, onError]);

  if (clientId && scriptReady) {
    return <div ref={btnContainerRef} className="flex w-full justify-center min-h-[40px]" />;
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={() => setShowSetupHint((v) => !v)}
        className="flex h-10 w-full items-center justify-center gap-2.5 rounded-md border border-[#243456] bg-[#0a1222] px-4 text-xs font-semibold text-slate-100 hover:bg-[#131d33] transition-colors cursor-pointer"
      >
        <GoogleIcon />
        <span>{mode === "signup" ? "Sign up with Google" : "Continue with Google"}</span>
      </button>

      {showSetupHint && (
        <div className="rounded-md border border-amber-500/35 bg-amber-500/10 p-2.5 text-[11px] leading-relaxed text-amber-200">
          <div className="font-semibold mb-1">Google OAuth setup required</div>
          <div>
            Add your Google Cloud OAuth 2.0 Web Client ID to <code className="font-mono text-white">backend/.env</code> (
            <code className="font-mono text-white">GOOGLE_CLIENT_ID=...</code>) and optionally{" "}
            <code className="font-mono text-white">frontend/.env.local</code> (
            <code className="font-mono text-white">NEXT_PUBLIC_GOOGLE_CLIENT_ID=...</code>), then restart the servers.
          </div>
        </div>
      )}
    </div>
  );
}

