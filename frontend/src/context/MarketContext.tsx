"use client";

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { apiFetch } from "@/lib/api";
import { getWsUrl } from "@/lib/ws";
import type { DataMeta, InstrumentItem } from "@/types/market";

interface TickerUpdate {
  symbol: string;
  spot_price: number;
  change: number;
  change_pct: number;
  pcr: number;
}

interface MarketContextValue {
  instruments: InstrumentItem[];
  instrument: string;
  setInstrument: (symbol: string) => void;
  expiry: string;
  setExpiry: (exp: string) => void;
  interval: string;
  setInterval: (iv: string) => void;
  availableExpiries: string[];
  meta: DataMeta | null;
  setMeta: (m: DataMeta | null) => void;
  refreshTick: number;
  triggerRefresh: () => void;
  wsStatus: "connecting" | "connected" | "disconnected";
  liveTickers: TickerUpdate[];
  sidebarOpen: boolean;
  setSidebarOpen: (open: boolean) => void;
  sidebarCollapsed: boolean;
  setSidebarCollapsed: (collapsed: boolean) => void;
  autoRefresh: boolean;
  setAutoRefresh: (enabled: boolean) => void;
}

const MarketContext = createContext<MarketContextValue | null>(null);

export function MarketProvider({ children }: { children: React.ReactNode }) {
  const [instruments, setInstruments] = useState<InstrumentItem[]>([]);
  const [instrument, setInstrumentState] = useState<string>("NIFTY");
  const [expiry, setExpiry] = useState<string>("");
  const [interval, setIntervalState] = useState<string>("5m");
  const [meta, setMeta] = useState<DataMeta | null>(null);
  const [refreshTick, setRefreshTick] = useState<number>(0);
  const [wsStatus, setWsStatus] = useState<"connecting" | "connected" | "disconnected">("disconnected");
  const [liveTickers, setLiveTickers] = useState<TickerUpdate[]>([]);
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);
  const [autoRefresh, setAutoRefresh] = useState<boolean>(false);
  const wsRef = useRef<WebSocket | null>(null);

  const triggerRefresh = useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  // Load instruments & default expiry
  useEffect(() => {
    let active = true;
    apiFetch<{ instruments: InstrumentItem[]; meta: DataMeta }>("/instruments")
      .then((res) => {
        if (!active) return;
        setInstruments(res.instruments);
        setMeta(res.meta);
        const def = res.instruments.find((i) => i.symbol === "NIFTY") || res.instruments[0];
        if (def) {
          setExpiry((prev) => prev || def.current_expiry);
        }
      })
      .catch(() => {
        // Pages display their own detailed error states
      });
    return () => {
      active = false;
    };
  }, []);

  const currentInst = instruments.find((i) => i.symbol === instrument);
  const availableExpiries = currentInst?.expiries || (expiry ? [expiry] : []);

  const setInstrument = useCallback(
    (sym: string) => {
      setInstrumentState(sym);
      const found = instruments.find((i) => i.symbol === sym);
      if (found && !found.expiries.includes(expiry)) {
        setExpiry(found.current_expiry);
      }
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ action: "subscribe", symbol: sym }));
      }
    },
    [instruments, expiry]
  );

  // WebSocket stream with automatic reconnect
  useEffect(() => {
    let cancelled = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      if (cancelled) return;
      setWsStatus("connecting");
      try {
        const ws = new WebSocket(getWsUrl(instrument));
        wsRef.current = ws;

        ws.onopen = () => {
          if (!cancelled) setWsStatus("connected");
        };
        ws.onmessage = (event) => {
          try {
            const msg = JSON.parse(event.data);
            if (Array.isArray(msg.indices)) {
              setLiveTickers(msg.indices);
            }
          } catch {
            // ignore malformed frame
          }
        };
        ws.onclose = () => {
          if (cancelled) return;
          setWsStatus("disconnected");
          reconnectTimer = setTimeout(connect, 5000);
        };
        ws.onerror = () => {
          ws.close();
        };
      } catch {
        setWsStatus("disconnected");
      }
    };

    connect();
    return () => {
      cancelled = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Optional auto-refresh interval
  useEffect(() => {
    if (!autoRefresh) return;
    const id = window.setInterval(triggerRefresh, 30_000);
    return () => window.clearInterval(id);
  }, [autoRefresh, triggerRefresh]);

  return (
    <MarketContext.Provider
      value={{
        instruments,
        instrument,
        setInstrument,
        expiry,
        setExpiry,
        interval,
        setInterval: setIntervalState,
        availableExpiries,
        meta,
        setMeta,
        refreshTick,
        triggerRefresh,
        wsStatus,
        liveTickers,
        sidebarOpen,
        setSidebarOpen,
        sidebarCollapsed,
        setSidebarCollapsed,
        autoRefresh,
        setAutoRefresh,
      }}
    >
      {children}
    </MarketContext.Provider>
  );
}

export function useMarket(): MarketContextValue {
  const ctx = useContext(MarketContext);
  if (!ctx) throw new Error("useMarket must be used inside MarketProvider");
  return ctx;
}

