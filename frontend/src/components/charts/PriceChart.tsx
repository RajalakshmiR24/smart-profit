"use client";

import React, { useEffect, useRef } from "react";
import { createChart, ColorType, TickMarkType, type Time } from "lightweight-charts";
import { createIstChartLocalization, formatChartTickMark } from "@/lib/chartTime";
import { useTheme } from "@/context/ThemeContext";

export interface CandlePoint {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
}

export function PriceChart({
  data,
  height = 320,
}: {
  data: CandlePoint[];
  height?: number;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const { theme } = useTheme();

  useEffect(() => {
    const el = containerRef.current;
    if (!el || data.length === 0) return;

    const isLight = theme === "light";
    const chart = createChart(el, {
      width: el.clientWidth || 640,
      height,
      layout: {
        background: { type: ColorType.Solid, color: isLight ? "#ffffff" : "#0b1222" },
        textColor: isLight ? "#475569" : "#8b9bb8",
        fontSize: 11,
        attributionLogo: false,
      },
      grid: {
        vertLines: { color: isLight ? "#eef2f6" : "#162038" },
        horzLines: { color: isLight ? "#eef2f6" : "#162038" },
      },
      localization: createIstChartLocalization(false),
      crosshair: {
        vertLine: { color: "#38bdf8", labelBackgroundColor: "#131722" },
        horzLine: { color: "#38bdf8", labelBackgroundColor: "#131722" },
      },
      rightPriceScale: {
        borderColor: isLight ? "#e2e8f0" : "#1e2a45",
      },
      timeScale: {
        borderColor: isLight ? "#e2e8f0" : "#1e2a45",
        timeVisible: true,
        secondsVisible: false,
        tickMarkFormatter: (time: Time, tickMarkType: TickMarkType) =>
          formatChartTickMark(time, tickMarkType, false),
      },
      handleScroll: {
        mouseWheel: true,
        pressedMouseMove: true,
        horzTouchDrag: true,
      },
      handleScale: {
        mouseWheel: true,
        pinch: true,
        axisPressedMouseMove: true,
      },
    });

    const candleSeries = chart.addCandlestickSeries({
      upColor: "#10b981",
      downColor: "#ef4444",
      borderUpColor: "#10b981",
      borderDownColor: "#ef4444",
      wickUpColor: "#10b981",
      wickDownColor: "#ef4444",
    });

    // Deduplicate and sort strictly ascending by timestamp as required by Lightweight Charts
    const seen = new Set<number>();
    const formatted = data
      .filter((d) => {
        if (seen.has(d.time)) return false;
        seen.add(d.time);
        return true;
      })
      .sort((a, b) => a.time - b.time)
      .map((d) => ({
        time: d.time as Time,
        open: d.open,
        high: d.high,
        low: d.low,
        close: d.close,
      }));

    candleSeries.setData(formatted);
    chart.timeScale().fitContent();

    const handleResize = () => {
      if (containerRef.current) {
        chart.applyOptions({ width: containerRef.current.clientWidth });
      }
    };
    window.addEventListener("resize", handleResize);

    return () => {
      window.removeEventListener("resize", handleResize);
      chart.remove();
    };
  }, [data, height, theme]);

  return (
    <div
      ref={containerRef}
      className="w-full overflow-hidden rounded-md border border-[#1e2a45]"
      style={{ height }}
      aria-label="Interactive candlestick chart with zoom and pan"
    />
  );
}

