import type { OHLCVBar, SeriesPoint } from "@/lib/indicators";
import { calcEMA, calcRSI, calcSMA, calcVWAP, calcVWMA } from "@/lib/indicators";
import {
  EXTRA_INDICATORS_CATALOG,
  computeDhanAndExtendedIndicator,
} from "@/lib/indicatorCatalogExtras";

export type IndicatorKind = "core" | "overlay" | "oscillator";

export type IndicatorCategory =
  | "Trend"
  | "Momentum"
  | "Volatility"
  | "Volume"
  | "Price"
  | "Dhan Custom";

export interface IndicatorDefinition {
  id: string;
  name: string;
  shortLabel: string;
  kind: IndicatorKind;
  color: string;
  category: IndicatorCategory;
  source?: "Dhan" | "Standard";
  keywords?: string;
}

export interface IndicatorLine {
  label: string;
  color: string;
  data: SeriesPoint[];
  lineWidth?: 1 | 2;
  dashed?: boolean;
  histogram?: boolean;
}

export interface ComputedIndicator {
  id: string;
  name: string;
  shortLabel: string;
  kind: "overlay" | "oscillator";
  lines: IndicatorLine[];
  refLines?: number[];
}

// Alphabetical catalog matching Dhan (tv.dhan.co) standard TradingView + Dhan Custom indicators
export const INDICATORS_CATALOG: IndicatorDefinition[] = [
  ...EXTRA_INDICATORS_CATALOG,
  { id: "ad", name: "Accumulation/Distribution", shortLabel: "A/D", kind: "oscillator", color: "#38bdf8", category: "Volume" },
  { id: "asi", name: "Accumulative Swing Index", shortLabel: "ASI", kind: "oscillator", color: "#f59e0b", category: "Momentum" },
  { id: "ad_line", name: "Advance/Decline", shortLabel: "ADR", kind: "oscillator", color: "#10b981", category: "Momentum" },
  { id: "alma", name: "Arnaud Legoux Moving Average", shortLabel: "ALMA 9", kind: "overlay", color: "#f97316", category: "Trend" },
  { id: "aroon", name: "Aroon", shortLabel: "Aroon 14", kind: "oscillator", color: "#22c55e", category: "Trend" },
  { id: "adx", name: "Average Directional Index", shortLabel: "ADX 14", kind: "oscillator", color: "#e11d48", category: "Trend" },
  { id: "avg_price", name: "Average Price", shortLabel: "AvgPrice", kind: "overlay", color: "#94a3b8", category: "Price" },
  { id: "atr", name: "Average True Range", shortLabel: "ATR 14", kind: "oscillator", color: "#b91c1c", category: "Volatility" },
  { id: "ao", name: "Awesome Oscillator", shortLabel: "AO", kind: "oscillator", color: "#10b981", category: "Momentum" },
  { id: "bop", name: "Balance of Power", shortLabel: "BoP", kind: "oscillator", color: "#0ea5e9", category: "Momentum" },
  { id: "bb", name: "Bollinger Bands", shortLabel: "BB 20 2", kind: "overlay", color: "#3b82f6", category: "Volatility" },
  { id: "bb_pct_b", name: "Bollinger Bands %B", shortLabel: "BB %B", kind: "oscillator", color: "#6366f1", category: "Volatility" },
  { id: "bb_width", name: "Bollinger Bands Width", shortLabel: "BBW", kind: "oscillator", color: "#8b5cf6", category: "Volatility" },
  { id: "cmf", name: "Chaikin Money Flow", shortLabel: "CMF 20", kind: "oscillator", color: "#14b8a6", category: "Volume" },
  { id: "chaikin_osc", name: "Chaikin Oscillator", shortLabel: "ChOsc", kind: "oscillator", color: "#06b6d4", category: "Volume" },
  { id: "cmo", name: "Chande Momentum Oscillator", shortLabel: "CMO 14", kind: "oscillator", color: "#a855f7", category: "Momentum" },
  { id: "cci", name: "Commodity Channel Index", shortLabel: "CCI 20", kind: "oscillator", color: "#eab308", category: "Momentum" },
  { id: "coppock", name: "Coppock Curve", shortLabel: "Coppock", kind: "oscillator", color: "#ec4899", category: "Momentum" },
  { id: "dpo", name: "Detrended Price Oscillator", shortLabel: "DPO 20", kind: "oscillator", color: "#0284c7", category: "Momentum" },
  { id: "dmi", name: "Directional Movement", shortLabel: "DMI 14", kind: "oscillator", color: "#22c55e", category: "Trend" },
  { id: "donchian", name: "Donchian Channels", shortLabel: "DC 20", kind: "overlay", color: "#0ea5e9", category: "Volatility" },
  { id: "dema", name: "Double EMA", shortLabel: "DEMA 20", kind: "overlay", color: "#f43f5e", category: "Trend" },
  { id: "eom", name: "Ease of Movement", shortLabel: "EOM 14", kind: "oscillator", color: "#10b981", category: "Volume" },
  { id: "efi", name: "Elder's Force Index", shortLabel: "EFI 13", kind: "oscillator", color: "#f97316", category: "Volume" },
  { id: "envelopes", name: "Envelopes", shortLabel: "Env 20", kind: "overlay", color: "#64748b", category: "Volatility" },
  { id: "hv", name: "Historical Volatility", shortLabel: "HV 10", kind: "oscillator", color: "#6366f1", category: "Volatility" },
  { id: "hma", name: "Hull Moving Average", shortLabel: "HMA 20", kind: "overlay", color: "#06b6d4", category: "Trend" },
  { id: "ichimoku", name: "Ichimoku Cloud", shortLabel: "Ichimoku", kind: "overlay", color: "#0ea5e9", category: "Trend" },
  { id: "keltner", name: "Keltner Channels", shortLabel: "KC 20 2", kind: "overlay", color: "#8b5cf6", category: "Volatility" },
  { id: "kst", name: "Know Sure Thing", shortLabel: "KST", kind: "oscillator", color: "#10b981", category: "Momentum" },
  { id: "lsma", name: "Linear Regression Curve", shortLabel: "LSMA 25", kind: "overlay", color: "#f59e0b", category: "Trend" },
  { id: "macd", name: "MACD", shortLabel: "MACD 12 26 9", kind: "oscillator", color: "#2563eb", category: "Momentum" },
  { id: "mass", name: "Mass Index", shortLabel: "MassIdx", kind: "oscillator", color: "#a855f7", category: "Volatility" },
  { id: "mcginley", name: "McGinley Dynamic", shortLabel: "MD 14", kind: "overlay", color: "#ec4899", category: "Trend" },
  { id: "median_price", name: "Median Price", shortLabel: "HL2", kind: "overlay", color: "#94a3b8", category: "Price" },
  { id: "mom", name: "Momentum", shortLabel: "Mom 10", kind: "oscillator", color: "#3b82f6", category: "Momentum" },
  { id: "mfi", name: "Money Flow Index", shortLabel: "MFI 14", kind: "oscillator", color: "#14b8a6", category: "Volume" },
  { id: "sma20", name: "Moving Average (SMA 20)", shortLabel: "SMA 20", kind: "overlay", color: "#f59e0b", category: "Trend" },
  { id: "sma50", name: "Moving Average (SMA 50)", shortLabel: "SMA 50", kind: "overlay", color: "#8b5cf6", category: "Trend" },
  { id: "ema9", name: "Moving Average Exponential (EMA 9)", shortLabel: "EMA 9", kind: "overlay", color: "#06b6d4", category: "Trend" },
  { id: "ema20", name: "Moving Average Exponential (EMA 20)", shortLabel: "EMA 20", kind: "overlay", color: "#3b82f6", category: "Trend" },
  { id: "ema50", name: "Moving Average Exponential (EMA 50)", shortLabel: "EMA 50", kind: "overlay", color: "#ec4899", category: "Trend" },
  { id: "ema200", name: "Moving Average Exponential (EMA 200)", shortLabel: "EMA 200", kind: "overlay", color: "#f97316", category: "Trend" },
  { id: "wma20", name: "Moving Average Weighted (WMA 20)", shortLabel: "WMA 20", kind: "overlay", color: "#eab308", category: "Trend" },
  { id: "ma_cross", name: "MA Cross (9 / 21)", shortLabel: "MACross 9/21", kind: "overlay", color: "#10b981", category: "Trend" },
  { id: "obv", name: "On Balance Volume", shortLabel: "OBV", kind: "oscillator", color: "#0ea5e9", category: "Volume" },
  { id: "psar", name: "Parabolic SAR", shortLabel: "PSAR", kind: "overlay", color: "#f59e0b", category: "Trend" },
  { id: "pivots", name: "Pivot Points Standard", shortLabel: "Pivots", kind: "overlay", color: "#94a3b8", category: "Price" },
  { id: "ppo", name: "Price Oscillator", shortLabel: "PPO", kind: "oscillator", color: "#2563eb", category: "Momentum" },
  { id: "pvt", name: "Price Volume Trend", shortLabel: "PVT", kind: "oscillator", color: "#06b6d4", category: "Volume" },
  { id: "roc", name: "Rate Of Change", shortLabel: "ROC 9", kind: "oscillator", color: "#3b82f6", category: "Momentum" },
  { id: "rsi", name: "Relative Strength Index (RSI 14)", shortLabel: "RSI 14", kind: "core", color: "#a78bfa", category: "Momentum" },
  { id: "rvi", name: "Relative Vigor Index", shortLabel: "RVI 10", kind: "oscillator", color: "#22c55e", category: "Momentum" },
  { id: "smma20", name: "Smoothed Moving Average (SMMA 20)", shortLabel: "SMMA 20", kind: "overlay", color: "#14b8a6", category: "Trend" },
  { id: "stddev", name: "Standard Deviation", shortLabel: "StdDev 20", kind: "oscillator", color: "#64748b", category: "Volatility" },
  { id: "stoch", name: "Stochastic", shortLabel: "Stoch 14 3", kind: "oscillator", color: "#2563eb", category: "Momentum" },
  { id: "stoch_rsi", name: "Stochastic RSI", shortLabel: "StochRSI 14", kind: "oscillator", color: "#8b5cf6", category: "Momentum" },
  { id: "supertrend", name: "SuperTrend (10, 2)", shortLabel: "ST 10 2", kind: "core", color: "#22c55e", category: "Trend" },
  { id: "tema", name: "Triple EMA", shortLabel: "TEMA 20", kind: "overlay", color: "#e11d48", category: "Trend" },
  { id: "trix", name: "TRIX", shortLabel: "TRIX 18", kind: "oscillator", color: "#0ea5e9", category: "Momentum" },
  { id: "tsi", name: "True Strength Indicator", shortLabel: "TSI", kind: "oscillator", color: "#2563eb", category: "Momentum" },
  { id: "typical_price", name: "Typical Price", shortLabel: "HLC3", kind: "overlay", color: "#94a3b8", category: "Price" },
  { id: "uo", name: "Ultimate Oscillator", shortLabel: "UO", kind: "oscillator", color: "#ef4444", category: "Momentum" },
  { id: "volume", name: "Volume (20)", shortLabel: "Vol 20", kind: "core", color: "#10b981", category: "Volume" },
  { id: "vortex", name: "Vortex Indicator", shortLabel: "VI 14", kind: "oscillator", color: "#22c55e", category: "Trend" },
  { id: "vwap", name: "VWAP", shortLabel: "VWAP", kind: "core", color: "#ef4444", category: "Volume" },
  { id: "vwma", name: "VWMA (20)", shortLabel: "VWMA 20", kind: "core", color: "#2563eb", category: "Volume" },
  { id: "weighted_close", name: "Weighted Close", shortLabel: "HLCC4", kind: "overlay", color: "#94a3b8", category: "Price" },
  { id: "alligator", name: "Williams Alligator", shortLabel: "Alligator", kind: "overlay", color: "#22c55e", category: "Trend" },
  { id: "willr", name: "Williams %R", shortLabel: "%R 14", kind: "oscillator", color: "#06b6d4", category: "Momentum" },
];

const r2 = (v: number) => Number((Number.isFinite(v) ? v : 0).toFixed(2));
const r4 = (v: number) => Number((Number.isFinite(v) ? v : 0).toFixed(4));

function closes(bars: OHLCVBar[]): SeriesPoint[] {
  return bars.map((b) => ({ time: b.time, value: b.close }));
}

function calcWMA(pts: SeriesPoint[], period: number): SeriesPoint[] {
  const out: SeriesPoint[] = [];
  for (let i = 0; i < pts.length; i++) {
    const start = Math.max(0, i - period + 1);
    let num = 0;
    let den = 0;
    for (let j = start; j <= i; j++) {
      const w = j - start + 1;
      num += pts[j].value * w;
      den += w;
    }
    out.push({ time: pts[i].time, value: r2(num / Math.max(1, den)) });
  }
  return out;
}

function calcSMMA(pts: SeriesPoint[], period: number): SeriesPoint[] {
  if (pts.length === 0) return [];
  const out: SeriesPoint[] = [];
  let prev = pts[0].value;
  for (let i = 0; i < pts.length; i++) {
    prev = i === 0 ? pts[i].value : (prev * (period - 1) + pts[i].value) / period;
    out.push({ time: pts[i].time, value: r2(prev) });
  }
  return out;
}

function calcStdDev(pts: SeriesPoint[], period: number): SeriesPoint[] {
  const out: SeriesPoint[] = [];
  for (let i = 0; i < pts.length; i++) {
    const start = Math.max(0, i - period + 1);
    const slice = pts.slice(start, i + 1);
    const mean = slice.reduce((a, b) => a + b.value, 0) / slice.length;
    const variance = slice.reduce((a, b) => a + (b.value - mean) ** 2, 0) / slice.length;
    out.push({ time: pts[i].time, value: r2(Math.sqrt(variance)) });
  }
  return out;
}

function calcATR(bars: OHLCVBar[], period = 14): SeriesPoint[] {
  const out: SeriesPoint[] = [];
  let atr = 0;
  for (let i = 0; i < bars.length; i++) {
    const tr =
      i === 0
        ? bars[i].high - bars[i].low
        : Math.max(
            bars[i].high - bars[i].low,
            Math.abs(bars[i].high - bars[i - 1].close),
            Math.abs(bars[i].low - bars[i - 1].close)
          );
    atr = i < period ? (atr * i + tr) / (i + 1) : (atr * (period - 1) + tr) / period;
    out.push({ time: bars[i].time, value: r2(atr) });
  }
  return out;
}

function calcLSMA(pts: SeriesPoint[], period = 25): SeriesPoint[] {
  const out: SeriesPoint[] = [];
  for (let i = 0; i < pts.length; i++) {
    const start = Math.max(0, i - period + 1);
    const slice = pts.slice(start, i + 1);
    const n = slice.length;
    if (n < 2) {
      out.push({ time: pts[i].time, value: r2(pts[i].value) });
      continue;
    }
    const sumX = ((n - 1) * n) / 2;
    const sumXX = ((n - 1) * n * (2 * n - 1)) / 6;
    let sumY = 0;
    let sumXY = 0;
    for (let k = 0; k < n; k++) {
      sumY += slice[k].value;
      sumXY += k * slice[k].value;
    }
    const denom = n * sumXX - sumX * sumX;
    const slope = denom === 0 ? 0 : (n * sumXY - sumX * sumY) / denom;
    const intercept = (sumY - slope * sumX) / n;
    out.push({ time: pts[i].time, value: r2(intercept + slope * (n - 1)) });
  }
  return out;
}

function calcDMI(bars: OHLCVBar[], period = 14) {
  const plusDi: SeriesPoint[] = [];
  const minusDi: SeriesPoint[] = [];
  const adx: SeriesPoint[] = [];
  let sTr = 0;
  let sPlus = 0;
  let sMinus = 0;
  let adxVal = 0;
  for (let i = 0; i < bars.length; i++) {
    if (i === 0) {
      plusDi.push({ time: bars[i].time, value: 0 });
      minusDi.push({ time: bars[i].time, value: 0 });
      adx.push({ time: bars[i].time, value: 0 });
      continue;
    }
    const upMove = bars[i].high - bars[i - 1].high;
    const dnMove = bars[i - 1].low - bars[i].low;
    const pDm = upMove > dnMove && upMove > 0 ? upMove : 0;
    const mDm = dnMove > upMove && dnMove > 0 ? dnMove : 0;
    const tr = Math.max(
      bars[i].high - bars[i].low,
      Math.abs(bars[i].high - bars[i - 1].close),
      Math.abs(bars[i].low - bars[i - 1].close)
    );
    if (i <= period) {
      sTr += tr;
      sPlus += pDm;
      sMinus += mDm;
    } else {
      sTr = sTr - sTr / period + tr;
      sPlus = sPlus - sPlus / period + pDm;
      sMinus = sMinus - sMinus / period + mDm;
    }
    const pdi = sTr > 0 ? (100 * sPlus) / sTr : 0;
    const mdi = sTr > 0 ? (100 * sMinus) / sTr : 0;
    const dx = pdi + mdi > 0 ? (100 * Math.abs(pdi - mdi)) / (pdi + mdi) : 0;
    adxVal = i <= period ? dx : (adxVal * (period - 1) + dx) / period;
    plusDi.push({ time: bars[i].time, value: r2(pdi) });
    minusDi.push({ time: bars[i].time, value: r2(mdi) });
    adx.push({ time: bars[i].time, value: r2(adxVal) });
  }
  return { plusDi, minusDi, adx };
}

export function computeExtraIndicator(id: string, bars: OHLCVBar[]): ComputedIndicator | null {
  if (bars.length === 0) return null;
  const def = INDICATORS_CATALOG.find((x) => x.id === id);
  if (!def || def.kind === "core") return null;

  const cPts = closes(bars);
  const wv = (b: OHLCVBar) => (b.volume > 0 ? b.volume : 1);

  switch (id) {
    case "sma20":
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "overlay", lines: [{ label: "SMA 20", color: def.color, data: calcSMA(cPts, 20) }] };
    case "sma50":
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "overlay", lines: [{ label: "SMA 50", color: def.color, data: calcSMA(cPts, 50) }] };
    case "ema9":
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "overlay", lines: [{ label: "EMA 9", color: def.color, data: calcEMA(cPts, 9) }] };
    case "ema20":
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "overlay", lines: [{ label: "EMA 20", color: def.color, data: calcEMA(cPts, 20) }] };
    case "ema50":
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "overlay", lines: [{ label: "EMA 50", color: def.color, data: calcEMA(cPts, 50) }] };
    case "ema200":
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "overlay", lines: [{ label: "EMA 200", color: def.color, data: calcEMA(cPts, 200) }] };
    case "wma20":
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "overlay", lines: [{ label: "WMA 20", color: def.color, data: calcWMA(cPts, 20) }] };
    case "smma20":
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "overlay", lines: [{ label: "SMMA 20", color: def.color, data: calcSMMA(cPts, 20) }] };
    case "ma_cross":
      return {
        id, name: def.name, shortLabel: def.shortLabel, kind: "overlay",
        lines: [
          { label: "EMA 9", color: "#10b981", data: calcEMA(cPts, 9) },
          { label: "EMA 21", color: "#ef4444", data: calcEMA(cPts, 21) },
        ],
      };
    case "dema": {
      const e1 = calcEMA(cPts, 20);
      const e2 = calcEMA(e1, 20);
      return {
        id, name: def.name, shortLabel: def.shortLabel, kind: "overlay",
        lines: [{ label: "DEMA 20", color: def.color, data: e1.map((p, i) => ({ time: p.time, value: r2(2 * p.value - e2[i].value) })) }],
      };
    }
    case "tema": {
      const e1 = calcEMA(cPts, 20);
      const e2 = calcEMA(e1, 20);
      const e3 = calcEMA(e2, 20);
      return {
        id, name: def.name, shortLabel: def.shortLabel, kind: "overlay",
        lines: [{ label: "TEMA 20", color: def.color, data: e1.map((p, i) => ({ time: p.time, value: r2(3 * p.value - 3 * e2[i].value + e3[i].value) })) }],
      };
    }
    case "hma": {
      const wHalf = calcWMA(cPts, 10);
      const wFull = calcWMA(cPts, 20);
      const diff = wHalf.map((p, i) => ({ time: p.time, value: 2 * p.value - wFull[i].value }));
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "overlay", lines: [{ label: "HMA 20", color: def.color, data: calcWMA(diff, 4) }] };
    }
    case "alma": {
      const windowSize = 9;
      const offset = 0.85;
      const sigma = 6;
      const m = offset * (windowSize - 1);
      const s = windowSize / sigma;
      const data: SeriesPoint[] = bars.map((b, i) => {
        const start = Math.max(0, i - windowSize + 1);
        const slice = bars.slice(start, i + 1);
        let norm = 0;
        let sum = 0;
        slice.forEach((x, idx) => {
          const w = Math.exp(-((idx - m) ** 2) / (2 * s * s));
          norm += w;
          sum += x.close * w;
        });
        return { time: b.time, value: r2(norm > 0 ? sum / norm : b.close) };
      });
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "overlay", lines: [{ label: "ALMA 9", color: def.color, data }] };
    }
    case "mcginley": {
      const data: SeriesPoint[] = [];
      let md = bars[0].close;
      for (const b of bars) {
        const ratio = Math.max(0.2, Math.min(5, b.close / Math.max(0.01, md)));
        md = md + (b.close - md) / (14 * Math.pow(ratio, 4));
        data.push({ time: b.time, value: r2(md) });
      }
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "overlay", lines: [{ label: "MD 14", color: def.color, data }] };
    }
    case "lsma":
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "overlay", lines: [{ label: "LSMA 25", color: def.color, data: calcLSMA(cPts, 25) }] };
    case "avg_price":
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "overlay", lines: [{ label: "AvgPrice", color: def.color, data: bars.map((b) => ({ time: b.time, value: r2((b.open + b.high + b.low + b.close) / 4) })) }] };
    case "median_price":
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "overlay", lines: [{ label: "HL2", color: def.color, data: bars.map((b) => ({ time: b.time, value: r2((b.high + b.low) / 2) })) }] };
    case "typical_price":
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "overlay", lines: [{ label: "HLC3", color: def.color, data: bars.map((b) => ({ time: b.time, value: r2((b.high + b.low + b.close) / 3) })) }] };
    case "weighted_close":
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "overlay", lines: [{ label: "HLCC4", color: def.color, data: bars.map((b) => ({ time: b.time, value: r2((b.high + b.low + 2 * b.close) / 4) })) }] };
    case "bb": {
      const mid = calcSMA(cPts, 20);
      const sd = calcStdDev(cPts, 20);
      return {
        id, name: def.name, shortLabel: def.shortLabel, kind: "overlay",
        lines: [
          { label: "BB Basis", color: "#f59e0b", data: mid },
          { label: "BB Upper", color: "#3b82f6", data: mid.map((p, i) => ({ time: p.time, value: r2(p.value + 2 * sd[i].value) })) },
          { label: "BB Lower", color: "#3b82f6", data: mid.map((p, i) => ({ time: p.time, value: r2(p.value - 2 * sd[i].value) })) },
        ],
      };
    }
    case "keltner": {
      const mid = calcEMA(cPts, 20);
      const atr = calcATR(bars, 20);
      return {
        id, name: def.name, shortLabel: def.shortLabel, kind: "overlay",
        lines: [
          { label: "KC Mid", color: "#8b5cf6", data: mid },
          { label: "KC Upper", color: "#a78bfa", data: mid.map((p, i) => ({ time: p.time, value: r2(p.value + 2 * atr[i].value) })), dashed: true },
          { label: "KC Lower", color: "#a78bfa", data: mid.map((p, i) => ({ time: p.time, value: r2(p.value - 2 * atr[i].value) })), dashed: true },
        ],
      };
    }
    case "donchian": {
      const up: SeriesPoint[] = [];
      const lo: SeriesPoint[] = [];
      const mid: SeriesPoint[] = [];
      for (let i = 0; i < bars.length; i++) {
        const sl = bars.slice(Math.max(0, i - 19), i + 1);
        const hi = Math.max(...sl.map((x) => x.high));
        const lw = Math.min(...sl.map((x) => x.low));
        up.push({ time: bars[i].time, value: r2(hi) });
        lo.push({ time: bars[i].time, value: r2(lw) });
        mid.push({ time: bars[i].time, value: r2((hi + lw) / 2) });
      }
      return {
        id, name: def.name, shortLabel: def.shortLabel, kind: "overlay",
        lines: [
          { label: "DC Upper", color: "#0ea5e9", data: up },
          { label: "DC Mid", color: "#64748b", data: mid, dashed: true },
          { label: "DC Lower", color: "#0ea5e9", data: lo },
        ],
      };
    }
    case "envelopes": {
      const mid = calcSMA(cPts, 20);
      return {
        id, name: def.name, shortLabel: def.shortLabel, kind: "overlay",
        lines: [
          { label: "Env Upper", color: "#22c55e", data: mid.map((p) => ({ time: p.time, value: r2(p.value * 1.025) })), dashed: true },
          { label: "Env Lower", color: "#ef4444", data: mid.map((p) => ({ time: p.time, value: r2(p.value * 0.975) })), dashed: true },
        ],
      };
    }
    case "ichimoku": {
      const hlMid = (idx: number, period: number) => {
        const sl = bars.slice(Math.max(0, idx - period + 1), idx + 1);
        return r2((Math.max(...sl.map((x) => x.high)) + Math.min(...sl.map((x) => x.low))) / 2);
      };
      return {
        id, name: def.name, shortLabel: def.shortLabel, kind: "overlay",
        lines: [
          { label: "Tenkan 9", color: "#0ea5e9", data: bars.map((b, i) => ({ time: b.time, value: hlMid(i, 9) })) },
          { label: "Kijun 26", color: "#ef4444", data: bars.map((b, i) => ({ time: b.time, value: hlMid(i, 26) })) },
          { label: "Span A", color: "#22c55e", data: bars.map((b, i) => ({ time: b.time, value: r2((hlMid(i, 9) + hlMid(i, 26)) / 2) })), dashed: true },
        ],
      };
    }
    case "alligator": {
      const med = bars.map((b) => ({ time: b.time, value: (b.high + b.low) / 2 }));
      return {
        id, name: def.name, shortLabel: def.shortLabel, kind: "overlay",
        lines: [
          { label: "Jaw 13", color: "#2563eb", data: calcSMMA(med, 13) },
          { label: "Teeth 8", color: "#ef4444", data: calcSMMA(med, 8) },
          { label: "Lips 5", color: "#22c55e", data: calcSMMA(med, 5) },
        ],
      };
    }
    case "psar": {
      const sar: SeriesPoint[] = [];
      let bull = true;
      let af = 0.02;
      let ep = bars[0].high;
      let cur = bars[0].low;
      for (let i = 0; i < bars.length; i++) {
        sar.push({ time: bars[i].time, value: r2(cur) });
        cur = cur + af * (ep - cur);
        if (bull) {
          if (bars[i].low < cur) { bull = false; cur = ep; ep = bars[i].low; af = 0.02; }
          else if (bars[i].high > ep) { ep = bars[i].high; af = Math.min(0.2, af + 0.02); }
        } else {
          if (bars[i].high > cur) { bull = true; cur = ep; ep = bars[i].high; af = 0.02; }
          else if (bars[i].low < ep) { ep = bars[i].low; af = Math.min(0.2, af + 0.02); }
        }
      }
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "overlay", lines: [{ label: "PSAR", color: def.color, data: sar, dashed: true }] };
    }
    case "pivots": {
      const hi = Math.max(...bars.map((b) => b.high));
      const lo = Math.min(...bars.map((b) => b.low));
      const cl = bars[bars.length - 1].close;
      const pp = r2((hi + lo + cl) / 3);
      const r1 = r2(2 * pp - lo);
      const s1 = r2(2 * pp - hi);
      return {
        id, name: def.name, shortLabel: def.shortLabel, kind: "overlay",
        lines: [
          { label: "PP", color: "#f59e0b", data: bars.map((b) => ({ time: b.time, value: pp })), dashed: true },
          { label: "R1", color: "#ef4444", data: bars.map((b) => ({ time: b.time, value: r1 })), dashed: true },
          { label: "S1", color: "#22c55e", data: bars.map((b) => ({ time: b.time, value: s1 })), dashed: true },
        ],
      };
    }

    // --- OSCILLATORS & SUB-PANE STUDIES ---
    case "macd": {
      const e12 = calcEMA(cPts, 12);
      const e26 = calcEMA(cPts, 26);
      const macdLine = e12.map((p, i) => ({ time: p.time, value: r2(p.value - e26[i].value) }));
      const sig = calcEMA(macdLine, 9);
      const hist = macdLine.map((p, i) => ({ time: p.time, value: r2(p.value - sig[i].value) }));
      return {
        id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator",
        lines: [
          { label: "Hist", color: "#10b981", data: hist, histogram: true },
          { label: "MACD", color: "#2563eb", data: macdLine },
          { label: "Signal", color: "#f97316", data: sig },
        ],
        refLines: [0],
      };
    }
    case "atr":
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator", lines: [{ label: "ATR 14", color: def.color, data: calcATR(bars, 14) }] };
    case "adx": {
      const { adx } = calcDMI(bars, 14);
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator", lines: [{ label: "ADX 14", color: def.color, data: adx }], refLines: [20, 25] };
    }
    case "dmi": {
      const { plusDi, minusDi, adx } = calcDMI(bars, 14);
      return {
        id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator",
        lines: [
          { label: "+DI", color: "#22c55e", data: plusDi },
          { label: "-DI", color: "#ef4444", data: minusDi },
          { label: "ADX", color: "#3b82f6", data: adx },
        ],
      };
    }
    case "aroon": {
      const up: SeriesPoint[] = [];
      const dn: SeriesPoint[] = [];
      const p = 14;
      for (let i = 0; i < bars.length; i++) {
        const sl = bars.slice(Math.max(0, i - p), i + 1);
        let hiIdx = 0;
        let loIdx = 0;
        sl.forEach((x, idx) => {
          if (x.high >= sl[hiIdx].high) hiIdx = idx;
          if (x.low <= sl[loIdx].low) loIdx = idx;
        });
        up.push({ time: bars[i].time, value: r2((hiIdx / Math.max(1, sl.length - 1)) * 100) });
        dn.push({ time: bars[i].time, value: r2((loIdx / Math.max(1, sl.length - 1)) * 100) });
      }
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator", lines: [{ label: "Aroon Up", color: "#22c55e", data: up }, { label: "Aroon Down", color: "#ef4444", data: dn }], refLines: [30, 70] };
    }
    case "cci": {
      const tp = bars.map((b) => ({ time: b.time, value: (b.high + b.low + b.close) / 3 }));
      const sma = calcSMA(tp, 20);
      const data = tp.map((pt, i) => {
        const sl = tp.slice(Math.max(0, i - 19), i + 1);
        const md = sl.reduce((a, x) => a + Math.abs(x.value - sma[i].value), 0) / sl.length;
        return { time: pt.time, value: r2(md > 0 ? (pt.value - sma[i].value) / (0.015 * md) : 0) };
      });
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator", lines: [{ label: "CCI 20", color: def.color, data }], refLines: [-100, 0, 100] };
    }
    case "bb_pct_b": {
      const mid = calcSMA(cPts, 20);
      const sd = calcStdDev(cPts, 20);
      const data = mid.map((p, i) => {
        const up = p.value + 2 * sd[i].value;
        const lo = p.value - 2 * sd[i].value;
        return { time: p.time, value: r2(up - lo > 0 ? (bars[i].close - lo) / (up - lo) : 0.5) };
      });
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator", lines: [{ label: "BB %B", color: def.color, data }], refLines: [0, 0.5, 1] };
    }
    case "bb_width": {
      const mid = calcSMA(cPts, 20);
      const sd = calcStdDev(cPts, 20);
      const data = mid.map((p, i) => ({ time: p.time, value: r2(p.value > 0 ? ((4 * sd[i].value) / p.value) * 100 : 0) }));
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator", lines: [{ label: "BBW %", color: def.color, data }] };
    }
    case "stoch": {
      const kPts: SeriesPoint[] = bars.map((b, i) => {
        const sl = bars.slice(Math.max(0, i - 13), i + 1);
        const hi = Math.max(...sl.map((x) => x.high));
        const lo = Math.min(...sl.map((x) => x.low));
        return { time: b.time, value: r2(hi - lo > 0 ? ((b.close - lo) / (hi - lo)) * 100 : 50) };
      });
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator", lines: [{ label: "%K", color: "#2563eb", data: kPts }, { label: "%D", color: "#f97316", data: calcSMA(kPts, 3) }], refLines: [20, 80] };
    }
    case "stoch_rsi": {
      const rsi = calcRSI(bars, 14);
      const sr: SeriesPoint[] = rsi.map((p, i) => {
        const sl = rsi.slice(Math.max(0, i - 13), i + 1).map((x) => x.value);
        const hi = Math.max(...sl);
        const lo = Math.min(...sl);
        return { time: p.time, value: r2(hi - lo > 0 ? ((p.value - lo) / (hi - lo)) * 100 : 50) };
      });
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator", lines: [{ label: "K", color: "#8b5cf6", data: sr }, { label: "D", color: "#f59e0b", data: calcSMA(sr, 3) }], refLines: [20, 80] };
    }
    case "willr": {
      const data = bars.map((b, i) => {
        const sl = bars.slice(Math.max(0, i - 13), i + 1);
        const hi = Math.max(...sl.map((x) => x.high));
        const lo = Math.min(...sl.map((x) => x.low));
        return { time: b.time, value: r2(hi - lo > 0 ? ((hi - b.close) / (hi - lo)) * -100 : -50) };
      });
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator", lines: [{ label: "%R 14", color: def.color, data }], refLines: [-80, -20] };
    }
    case "obv": {
      let val = 0;
      const data = bars.map((b, i) => {
        if (i > 0) {
          if (b.close > bars[i - 1].close) val += wv(b);
          else if (b.close < bars[i - 1].close) val -= wv(b);
        }
        return { time: b.time, value: val };
      });
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator", lines: [{ label: "OBV", color: def.color, data }] };
    }
    case "ad": {
      let val = 0;
      const data = bars.map((b) => {
        const hl = b.high - b.low;
        const mfm = hl > 0 ? ((b.close - b.low) - (b.high - b.close)) / hl : 0;
        val += mfm * wv(b);
        return { time: b.time, value: r2(val) };
      });
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator", lines: [{ label: "A/D", color: def.color, data }] };
    }
    case "cmf": {
      const data = bars.map((b, i) => {
        const sl = bars.slice(Math.max(0, i - 19), i + 1);
        let mfv = 0;
        let tv = 0;
        for (const x of sl) {
          const hl = x.high - x.low;
          const mfm = hl > 0 ? ((x.close - x.low) - (x.high - x.close)) / hl : 0;
          mfv += mfm * wv(x);
          tv += wv(x);
        }
        return { time: b.time, value: r4(tv > 0 ? mfv / tv : 0) };
      });
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator", lines: [{ label: "CMF 20", color: def.color, data }], refLines: [0] };
    }
    case "chaikin_osc": {
      let ad = 0;
      const adPts = bars.map((b) => {
        const hl = b.high - b.low;
        ad += (hl > 0 ? ((b.close - b.low) - (b.high - b.close)) / hl : 0) * wv(b);
        return { time: b.time, value: ad };
      });
      const e3 = calcEMA(adPts, 3);
      const e10 = calcEMA(adPts, 10);
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator", lines: [{ label: "ChOsc", color: def.color, data: e3.map((p, i) => ({ time: p.time, value: r2(p.value - e10[i].value) })) }], refLines: [0] };
    }
    case "mfi": {
      const data = bars.map((b, i) => {
        const sl = bars.slice(Math.max(1, i - 13), i + 1);
        let pos = 0;
        let neg = 0;
        for (let k = 0; k < sl.length; k++) {
          const idx = Math.max(1, i - sl.length + k + 1);
          const tp = (bars[idx].high + bars[idx].low + bars[idx].close) / 3;
          const prevTp = (bars[idx - 1].high + bars[idx - 1].low + bars[idx - 1].close) / 3;
          if (tp >= prevTp) pos += tp * wv(bars[idx]);
          else neg += tp * wv(bars[idx]);
        }
        const mfi = neg === 0 ? 100 : 100 - 100 / (1 + pos / neg);
        return { time: b.time, value: r2(mfi) };
      });
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator", lines: [{ label: "MFI 14", color: def.color, data }], refLines: [20, 80] };
    }
    case "ao": {
      const med = bars.map((b) => ({ time: b.time, value: (b.high + b.low) / 2 }));
      const s5 = calcSMA(med, 5);
      const s34 = calcSMA(med, 34);
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator", lines: [{ label: "AO", color: def.color, data: s5.map((p, i) => ({ time: p.time, value: r2(p.value - s34[i].value) })), histogram: true }], refLines: [0] };
    }
    case "bop":
      return {
        id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator",
        lines: [{ label: "BoP", color: def.color, data: bars.map((b) => ({ time: b.time, value: r2(b.high - b.low > 0 ? (b.close - b.open) / (b.high - b.low) : 0) })) }],
        refLines: [0],
      };
    case "mom":
      return {
        id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator",
        lines: [{ label: "Mom 10", color: def.color, data: bars.map((b, i) => ({ time: b.time, value: r2(b.close - bars[Math.max(0, i - 10)].close) })) }],
        refLines: [0],
      };
    case "roc":
      return {
        id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator",
        lines: [{ label: "ROC 9", color: def.color, data: bars.map((b, i) => { const prev = bars[Math.max(0, i - 9)].close; return { time: b.time, value: r2(prev > 0 ? ((b.close - prev) / prev) * 100 : 0) }; }) }],
        refLines: [0],
      };
    case "cmo": {
      const data = bars.map((b, i) => {
        let up = 0;
        let dn = 0;
        for (let k = Math.max(1, i - 13); k <= i; k++) {
          const d = bars[k].close - bars[k - 1].close;
          if (d >= 0) up += d;
          else dn -= d;
        }
        return { time: b.time, value: r2(up + dn > 0 ? ((up - dn) / (up + dn)) * 100 : 0) };
      });
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator", lines: [{ label: "CMO 14", color: def.color, data }], refLines: [-50, 0, 50] };
    }
    case "stddev":
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator", lines: [{ label: "StdDev 20", color: def.color, data: calcStdDev(cPts, 20) }] };
    case "hv": {
      const rets = bars.map((b, i) => ({ time: b.time, value: i === 0 ? 0 : Math.log(b.close / Math.max(0.01, bars[i - 1].close)) }));
      const sd = calcStdDev(rets, 10);
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator", lines: [{ label: "HV %", color: def.color, data: sd.map((p) => ({ time: p.time, value: r2(p.value * Math.sqrt(252) * 100) })) }] };
    }
    case "ppo": {
      const e12 = calcEMA(cPts, 12);
      const e26 = calcEMA(cPts, 26);
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator", lines: [{ label: "PPO", color: def.color, data: e12.map((p, i) => ({ time: p.time, value: r2(e26[i].value > 0 ? ((p.value - e26[i].value) / e26[i].value) * 100 : 0) })) }], refLines: [0] };
    }
    case "pvt": {
      let val = 0;
      const data = bars.map((b, i) => {
        if (i > 0 && bars[i - 1].close > 0) val += ((b.close - bars[i - 1].close) / bars[i - 1].close) * wv(b);
        return { time: b.time, value: r2(val) };
      });
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator", lines: [{ label: "PVT", color: def.color, data }] };
    }
    case "dpo": {
      const sma = calcSMA(cPts, 20);
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator", lines: [{ label: "DPO 20", color: def.color, data: bars.map((b, i) => ({ time: b.time, value: r2(b.close - sma[Math.max(0, i - 11)].value) })) }], refLines: [0] };
    }
    case "trix": {
      const e1 = calcEMA(cPts, 18);
      const e2 = calcEMA(e1, 18);
      const e3 = calcEMA(e2, 18);
      const data = e3.map((p, i) => ({ time: p.time, value: r4(i === 0 || e3[i - 1].value === 0 ? 0 : ((p.value - e3[i - 1].value) / e3[i - 1].value) * 100) }));
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator", lines: [{ label: "TRIX", color: def.color, data }], refLines: [0] };
    }
    case "asi": {
      let asi = 0;
      const data = bars.map((b, i) => {
        if (i > 0) {
          const p = bars[i - 1];
          const si = (b.close - p.close + 0.5 * (b.close - b.open) + 0.25 * (p.close - p.open)) / Math.max(0.01, b.high - b.low);
          asi += si;
        }
        return { time: b.time, value: r2(asi) };
      });
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator", lines: [{ label: "ASI", color: def.color, data }], refLines: [0] };
    }
    case "ad_line": {
      let cum = 0;
      const data = bars.map((b, i) => {
        if (i > 0) cum += b.close > bars[i - 1].close ? 1 : b.close < bars[i - 1].close ? -1 : 0;
        return { time: b.time, value: cum };
      });
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator", lines: [{ label: "A/D Line", color: def.color, data }], refLines: [0] };
    }
    case "efi": {
      const raw = bars.map((b, i) => ({ time: b.time, value: i === 0 ? 0 : (b.close - bars[i - 1].close) * wv(b) }));
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator", lines: [{ label: "EFI 13", color: def.color, data: calcEMA(raw, 13) }], refLines: [0] };
    }
    case "eom": {
      const raw = bars.map((b, i) => {
        if (i === 0) return { time: b.time, value: 0 };
        const dm = (b.high + b.low) / 2 - (bars[i - 1].high + bars[i - 1].low) / 2;
        const br = wv(b) / 10000 / Math.max(0.01, b.high - b.low);
        return { time: b.time, value: dm / Math.max(0.0001, br) };
      });
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator", lines: [{ label: "EOM 14", color: def.color, data: calcSMA(raw, 14) }], refLines: [0] };
    }
    case "coppock": {
      const roc14 = bars.map((b, i) => { const p = bars[Math.max(0, i - 14)].close; return p > 0 ? ((b.close - p) / p) * 100 : 0; });
      const roc11 = bars.map((b, i) => { const p = bars[Math.max(0, i - 11)].close; return p > 0 ? ((b.close - p) / p) * 100 : 0; });
      const sum = bars.map((b, i) => ({ time: b.time, value: roc14[i] + roc11[i] }));
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator", lines: [{ label: "Coppock", color: def.color, data: calcWMA(sum, 10) }], refLines: [0] };
    }
    case "kst": {
      const roc = (n: number) => bars.map((b, i) => { const p = bars[Math.max(0, i - n)].close; return { time: b.time, value: p > 0 ? ((b.close - p) / p) * 100 : 0 }; });
      const r1 = calcSMA(roc(10), 10);
      const r2p = calcSMA(roc(15), 10);
      const r3 = calcSMA(roc(20), 10);
      const r4p = calcSMA(roc(30), 15);
      const kst = bars.map((b, i) => ({ time: b.time, value: r2(r1[i].value + 2 * r2p[i].value + 3 * r3[i].value + 4 * r4p[i].value) }));
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator", lines: [{ label: "KST", color: "#10b981", data: kst }, { label: "Signal", color: "#ef4444", data: calcSMA(kst, 9) }], refLines: [0] };
    }
    case "mass": {
      const hl = bars.map((b) => ({ time: b.time, value: b.high - b.low }));
      const e1 = calcEMA(hl, 9);
      const e2 = calcEMA(e1, 9);
      const ratio = e1.map((p, i) => p.value / Math.max(0.01, e2[i].value));
      const data = bars.map((b, i) => ({ time: b.time, value: r2(ratio.slice(Math.max(0, i - 24), i + 1).reduce((a, x) => a + x, 0)) }));
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator", lines: [{ label: "MassIdx", color: def.color, data }], refLines: [27] };
    }
    case "rvi": {
      const raw = bars.map((b) => ({ time: b.time, value: b.high - b.low > 0 ? (b.close - b.open) / (b.high - b.low) : 0 }));
      const rvi = calcSMA(raw, 10);
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator", lines: [{ label: "RVI", color: "#22c55e", data: rvi }, { label: "Sig", color: "#ef4444", data: calcSMA(rvi, 4) }], refLines: [0] };
    }
    case "tsi": {
      const mom = bars.map((b, i) => ({ time: b.time, value: i === 0 ? 0 : b.close - bars[i - 1].close }));
      const absMom = mom.map((p) => ({ time: p.time, value: Math.abs(p.value) }));
      const ds = calcEMA(calcEMA(mom, 25), 13);
      const dsa = calcEMA(calcEMA(absMom, 25), 13);
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator", lines: [{ label: "TSI", color: def.color, data: ds.map((p, i) => ({ time: p.time, value: r2(dsa[i].value > 0 ? (p.value / dsa[i].value) * 100 : 0) })) }], refLines: [0] };
    }
    case "uo": {
      const data = bars.map((b, i) => {
        const calcAvg = (len: number) => {
          let bp = 0;
          let tr = 0;
          for (let k = Math.max(1, i - len + 1); k <= i; k++) {
            const pc = bars[k - 1].close;
            bp += bars[k].close - Math.min(bars[k].low, pc);
            tr += Math.max(bars[k].high, pc) - Math.min(bars[k].low, pc);
          }
          return tr > 0 ? bp / tr : 0.5;
        };
        return { time: b.time, value: r2(((4 * calcAvg(7) + 2 * calcAvg(14) + calcAvg(28)) / 7) * 100) };
      });
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator", lines: [{ label: "UO", color: def.color, data }], refLines: [30, 70] };
    }
    case "vortex": {
      const vip: SeriesPoint[] = [];
      const vim: SeriesPoint[] = [];
      for (let i = 0; i < bars.length; i++) {
        let sp = 0;
        let sm = 0;
        let str = 0;
        for (let k = Math.max(1, i - 13); k <= i; k++) {
          sp += Math.abs(bars[k].high - bars[k - 1].low);
          sm += Math.abs(bars[k].low - bars[k - 1].high);
          str += Math.max(bars[k].high - bars[k].low, Math.abs(bars[k].high - bars[k - 1].close), Math.abs(bars[k].low - bars[k - 1].close));
        }
        vip.push({ time: bars[i].time, value: r2(str > 0 ? sp / str : 1) });
        vim.push({ time: bars[i].time, value: r2(str > 0 ? sm / str : 1) });
      }
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator", lines: [{ label: "VI+", color: "#22c55e", data: vip }, { label: "VI-", color: "#ef4444", data: vim }], refLines: [1] };
    }
    default: {
      const extended = computeDhanAndExtendedIndicator(def, bars);
      if (extended) return extended;
      // Fallback to existing core reference exports if ever called
      if (id === "vwap") return { id, name: def.name, shortLabel: def.shortLabel, kind: "overlay", lines: [{ label: "VWAP", color: def.color, data: calcVWAP(bars) }] };
      if (id === "vwma") return { id, name: def.name, shortLabel: def.shortLabel, kind: "overlay", lines: [{ label: "VWMA 20", color: def.color, data: calcVWMA(bars, 20) }] };
      return null;
    }
  }
}

