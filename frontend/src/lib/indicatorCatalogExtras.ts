import type { OHLCVBar, SeriesPoint } from "@/lib/indicators";
import { calcEMA, calcSMA, calcVWAP, calcVWMA } from "@/lib/indicators";
import type { ComputedIndicator, IndicatorDefinition } from "@/lib/indicatorCatalog";

const r2 = (v: number) => Number((Number.isFinite(v) ? v : 0).toFixed(2));
const r4 = (v: number) => Number((Number.isFinite(v) ? v : 0).toFixed(4));

const dayFmt = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" });

function istDayKey(tsSec: number): string {
  return dayFmt.format(new Date(tsSec * 1000));
}

function istWeekKey(tsSec: number): string {
  const d = new Date((tsSec + 5.5 * 3600) * 1000);
  const year = d.getUTCFullYear();
  const jan1 = new Date(Date.UTC(year, 0, 1));
  const days = Math.floor((d.getTime() - jan1.getTime()) / 86400000);
  const wk = Math.ceil((days + jan1.getUTCDay() + 1) / 7);
  return `${year}-W${wk}`;
}

function istMonthKey(tsSec: number): string {
  return istDayKey(tsSec).slice(0, 7);
}

function closes(bars: OHLCVBar[]): SeriesPoint[] {
  return bars.map((b) => ({ time: b.time, value: b.close }));
}

function wv(b: OHLCVBar): number {
  return b.volume > 0 ? b.volume : 1;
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

function calcHMA(pts: SeriesPoint[], period: number): SeriesPoint[] {
  const half = Math.max(1, Math.round(period / 2));
  const sqrtP = Math.max(1, Math.round(Math.sqrt(period)));
  const wHalf = calcWMA(pts, half);
  const wFull = calcWMA(pts, period);
  const diff = wHalf.map((p, i) => ({ time: p.time, value: 2 * p.value - wFull[i].value }));
  return calcWMA(diff, sqrtP);
}

function calcRMA(pts: SeriesPoint[], period: number): SeriesPoint[] {
  if (pts.length === 0) return [];
  const out: SeriesPoint[] = [];
  let prev = pts[0].value;
  for (let i = 0; i < pts.length; i++) {
    prev = i === 0 ? pts[i].value : (prev * (period - 1) + pts[i].value) / period;
    out.push({ time: pts[i].time, value: prev });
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
    out.push({ time: pts[i].time, value: Math.sqrt(variance) });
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
    out.push({ time: bars[i].time, value: atr });
  }
  return out;
}

function calcLinReg(pts: SeriesPoint[], period: number): { value: SeriesPoint[]; slope: SeriesPoint[]; stderr: SeriesPoint[] } {
  const value: SeriesPoint[] = [];
  const slope: SeriesPoint[] = [];
  const stderr: SeriesPoint[] = [];
  for (let i = 0; i < pts.length; i++) {
    const start = Math.max(0, i - period + 1);
    const slice = pts.slice(start, i + 1);
    const n = slice.length;
    if (n < 2) {
      value.push({ time: pts[i].time, value: r2(pts[i].value) });
      slope.push({ time: pts[i].time, value: 0 });
      stderr.push({ time: pts[i].time, value: 0 });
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
    const m = denom === 0 ? 0 : (n * sumXY - sumX * sumY) / denom;
    const b = (sumY - m * sumX) / n;
    let sse = 0;
    for (let k = 0; k < n; k++) {
      const err = slice[k].value - (b + m * k);
      sse += err * err;
    }
    value.push({ time: pts[i].time, value: r2(b + m * (n - 1)) });
    slope.push({ time: pts[i].time, value: r4(m) });
    stderr.push({ time: pts[i].time, value: r2(Math.sqrt(sse / Math.max(1, n - 2))) });
  }
  return { value, slope, stderr };
}

function calcMFI(bars: OHLCVBar[], period = 14): number[] {
  return bars.map((_, i) => {
    const start = Math.max(1, i - period + 1);
    let pos = 0;
    let neg = 0;
    for (let k = start; k <= i; k++) {
      const tp = (bars[k].high + bars[k].low + bars[k].close) / 3;
      const prevTp = (bars[k - 1].high + bars[k - 1].low + bars[k - 1].close) / 3;
      if (tp >= prevTp) pos += tp * wv(bars[k]);
      else neg += tp * wv(bars[k]);
    }
    return neg === 0 ? 100 : 100 - 100 / (1 + pos / neg);
  });
}

function calcPeriodCPR(bars: OHLCVBar[], keyFn: (ts: number) => string) {
  const groups = new Map<string, { high: number; low: number; close: number; open: number }>();
  const order: string[] = [];
  for (const b of bars) {
    const k = keyFn(b.time);
    const cur = groups.get(k);
    if (!cur) {
      groups.set(k, { open: b.open, high: b.high, low: b.low, close: b.close });
      order.push(k);
    } else {
      cur.high = Math.max(cur.high, b.high);
      cur.low = Math.min(cur.low, b.low);
      cur.close = b.close;
    }
  }
  const prevMap = new Map<string, { open: number; high: number; low: number; close: number }>();
  order.forEach((k, idx) => {
    if (idx > 0) prevMap.set(k, groups.get(order[idx - 1])!);
    else prevMap.set(k, groups.get(k)!);
  });
  return bars.map((b) => {
    const p = prevMap.get(keyFn(b.time))!;
    const pp = (p.high + p.low + p.close) / 3;
    const bc = (p.high + p.low) / 2;
    const tc = pp - bc + pp;
    const r1 = 2 * pp - p.low;
    const s1 = 2 * pp - p.high;
    return { time: b.time, pp: r2(pp), tc: r2(Math.max(tc, bc)), bc: r2(Math.min(tc, bc)), r1: r2(r1), s1: r2(s1), p };
  });
}

function calcRSIFromValues(vals: number[], period: number): number[] {
  if (vals.length === 0) return [];
  const out = new Array<number>(vals.length).fill(50);
  let avgG = 0;
  let avgL = 0;
  for (let i = 1; i < vals.length; i++) {
    const d = vals[i] - vals[i - 1];
    const g = Math.max(0, d);
    const l = Math.max(0, -d);
    if (i <= period) {
      avgG += g / period;
      avgL += l / period;
    } else {
      avgG = (avgG * (period - 1) + g) / period;
      avgL = (avgL * (period - 1) + l) / period;
    }
    const rs = avgL === 0 ? 100 : avgG / avgL;
    out[i] = avgL === 0 ? (avgG === 0 ? 50 : 100) : 100 - 100 / (1 + rs);
  }
  return out;
}

export const EXTRA_INDICATORS_CATALOG: IndicatorDefinition[] = [
  // --- DHAN CUSTOM & IN-HOUSE INDICATORS (tv.dhan.co / MadeForTrade) ---
  { id: "dhan_alphatrend", name: "Dhan AlphaTrend", shortLabel: "AlphaTrend", kind: "overlay", color: "#f97316", category: "Dhan Custom", source: "Dhan", keywords: "alpha trend mfi atr trailing" },
  { id: "dhan_halftrend", name: "Dhan HalfTrend", shortLabel: "HalfTrend", kind: "overlay", color: "#0ea5e9", category: "Dhan Custom", source: "Dhan", keywords: "half trend amplitude" },
  { id: "dhan_ut_bot", name: "Dhan UT Bot", shortLabel: "UT Bot", kind: "overlay", color: "#ef4444", category: "Dhan Custom", source: "Dhan", keywords: "ut bot atr trailing stop alert" },
  { id: "dhan_super_scalper", name: "Dhan Super Scalper", shortLabel: "Scalper", kind: "overlay", color: "#22c55e", category: "Dhan Custom", source: "Dhan", keywords: "super scalper ema 21 50" },
  { id: "dhan_ssl_channel", name: "Dhan SSL Channel", shortLabel: "SSL 10", kind: "overlay", color: "#10b981", category: "Dhan Custom", source: "Dhan", keywords: "ssl channel high low" },
  { id: "dhan_hull_suite", name: "Dhan Hull Suite", shortLabel: "Hull Suite", kind: "overlay", color: "#06b6d4", category: "Dhan Custom", source: "Dhan", keywords: "hull suite hma 55" },
  { id: "dhan_tii", name: "Dhan Trend Intensity Index", shortLabel: "TII 30", kind: "oscillator", color: "#f59e0b", category: "Dhan Custom", source: "Dhan", keywords: "trend intensity index" },
  { id: "dhan_jma", name: "Dhan Jurik Moving Average", shortLabel: "JMA 14", kind: "overlay", color: "#a855f7", category: "Dhan Custom", source: "Dhan", keywords: "jurik jma adaptive" },
  { id: "dhan_zlema", name: "Dhan Zero Lag EMA v2", shortLabel: "ZLEMA 20", kind: "overlay", color: "#f43f5e", category: "Dhan Custom", source: "Dhan", keywords: "zero lag ema zlema" },
  { id: "dhan_vama", name: "Dhan VAMA (Volume Adjusted MA)", shortLabel: "VAMA 20", kind: "overlay", color: "#3b82f6", category: "Dhan Custom", source: "Dhan", keywords: "volume adjusted moving average" },
  { id: "dhan_6ema", name: "Dhan Moving Average Colored (6 EMA)", shortLabel: "6 EMA", kind: "overlay", color: "#14b8a6", category: "Dhan Custom", source: "Dhan", keywords: "6 ema ribbon colored multiple" },
  { id: "dhan_cpr_daily", name: "Dhan CPR with Pivot Levels (Daily)", shortLabel: "CPR Daily", kind: "overlay", color: "#f59e0b", category: "Dhan Custom", source: "Dhan", keywords: "cpr central pivot range daily tc bc" },
  { id: "dhan_cpr_weekly", name: "Dhan CPR with Pivot Levels (Weekly)", shortLabel: "CPR Weekly", kind: "overlay", color: "#eab308", category: "Dhan Custom", source: "Dhan", keywords: "cpr central pivot range weekly" },
  { id: "dhan_cpr_monthly", name: "Dhan CPR with Pivot Levels (Monthly)", shortLabel: "CPR Monthly", kind: "overlay", color: "#ca8a04", category: "Dhan Custom", source: "Dhan", keywords: "cpr central pivot range monthly" },
  { id: "dhan_prev_ohlc", name: "Dhan Prev Day OHLC", shortLabel: "PD OHLC", kind: "overlay", color: "#64748b", category: "Dhan Custom", source: "Dhan", keywords: "previous day open high low close pdh pdl" },
  { id: "dhan_orb", name: "Dhan Opening Range Breakout (ORB)", shortLabel: "ORB 15m", kind: "overlay", color: "#0284c7", category: "Dhan Custom", source: "Dhan", keywords: "opening range breakout orb 15m" },
  { id: "dhan_darvas", name: "Dhan Darvas Box", shortLabel: "Darvas", kind: "overlay", color: "#8b5cf6", category: "Dhan Custom", source: "Dhan", keywords: "darvas box breakout" },
  { id: "dhan_autofib", name: "Dhan AutoFib Retracement", shortLabel: "AutoFib", kind: "overlay", color: "#ec4899", category: "Dhan Custom", source: "Dhan", keywords: "auto fib fibonacci retracement 0.618" },
  { id: "dhan_avwap_bands", name: "Dhan Anchored VWAP With Bands", shortLabel: "AVWAP±σ", kind: "overlay", color: "#e11d48", category: "Dhan Custom", source: "Dhan", keywords: "anchored vwap bands std dev" },
  { id: "dhan_fcb", name: "Dhan Fractal Chaos Bands", shortLabel: "FCB", kind: "overlay", color: "#22c55e", category: "Dhan Custom", source: "Dhan", keywords: "fractal chaos bands" },
  { id: "dhan_fib_bb", name: "Dhan Fibonacci Bollinger Bands", shortLabel: "Fib BB", kind: "overlay", color: "#6366f1", category: "Dhan Custom", source: "Dhan", keywords: "fibonacci bollinger bands vwma" },
  { id: "dhan_rupee_vol", name: "Dhan Total Rupees Volume", shortLabel: "₹ Vol", kind: "oscillator", color: "#10b981", category: "Dhan Custom", source: "Dhan", keywords: "total rupees volume turnover value" },
  { id: "dhan_dist_ma", name: "Dhan Distance from Moving Average", shortLabel: "Dist MA%", kind: "oscillator", color: "#0ea5e9", category: "Dhan Custom", source: "Dhan", keywords: "distance from moving average extension" },
  { id: "dhan_prsi", name: "Dhan Premier RSI Oscillator", shortLabel: "PRSI 14", kind: "oscillator", color: "#a855f7", category: "Dhan Custom", source: "Dhan", keywords: "premier rsi oscillator" },
  { id: "dhan_pstoch", name: "Dhan Premier Stochastic Oscillator", shortLabel: "PStoch 8", kind: "oscillator", color: "#2563eb", category: "Dhan Custom", source: "Dhan", keywords: "premier stochastic oscillator" },
  { id: "dhan_squeeze_mom", name: "Dhan Squeeze Momentum Indicator", shortLabel: "SQZ Mom", kind: "oscillator", color: "#22c55e", category: "Dhan Custom", source: "Dhan", keywords: "squeeze momentum lazybear ttm" },
  { id: "dhan_cm_macd", name: "Dhan CM MACD Custom Indicator", shortLabel: "CM MACD", kind: "oscillator", color: "#f97316", category: "Dhan Custom", source: "Dhan", keywords: "cm macd chris moody custom" },
  { id: "dhan_wavetrend", name: "Dhan WaveTrend with Crosses", shortLabel: "WT 10 21", kind: "oscillator", color: "#14b8a6", category: "Dhan Custom", source: "Dhan", keywords: "wavetrend wt crosses lazybear" },
  { id: "dhan_simple_range", name: "Dhan Simple Range", shortLabel: "Range", kind: "oscillator", color: "#64748b", category: "Dhan Custom", source: "Dhan", keywords: "simple range high low" },
  { id: "dhan_sp_series", name: "Dhan Open Interest (SP)", shortLabel: "Dhan SP", kind: "oscillator", color: "#f97316", category: "Dhan Custom", source: "Dhan", keywords: "open interest oi sp dhan futures options" },
  { id: "dhan_sp_chg_series", name: "Dhan Change in Open Interest (SP)", shortLabel: "SP Chg", kind: "oscillator", color: "#ef4444", category: "Dhan Custom", source: "Dhan", keywords: "change in open interest oi sp buildup" },

  // --- ADDITIONAL STANDARD TRADINGVIEW BUILT-IN STUDIES ---
  { id: "range_52w", name: "52 Week / Range High Low", shortLabel: "Range H/L", kind: "overlay", color: "#64748b", category: "Price", source: "Standard", keywords: "52 week high low range" },
  { id: "ac_osc", name: "Accelerator Oscillator", shortLabel: "AC", kind: "oscillator", color: "#22c55e", category: "Momentum", source: "Standard", keywords: "accelerator oscillator bill williams" },
  { id: "atr_bands", name: "ATR Bands", shortLabel: "ATR Bands", kind: "overlay", color: "#ef4444", category: "Volatility", source: "Standard", keywords: "atr bands channel" },
  { id: "atr_trailing_stop", name: "ATR Trailing Stop", shortLabel: "ATR Stop", kind: "overlay", color: "#f97316", category: "Trend", source: "Standard", keywords: "atr trailing stop" },
  { id: "chaikin_vol", name: "Chaikin Volatility", shortLabel: "ChVol 10", kind: "oscillator", color: "#06b6d4", category: "Volatility", source: "Standard", keywords: "chaikin volatility" },
  { id: "cfo", name: "Chande Forecast Oscillator", shortLabel: "CFO 14", kind: "oscillator", color: "#a855f7", category: "Momentum", source: "Standard", keywords: "chande forecast oscillator" },
  { id: "ck_stop", name: "Chande Kroll Stop", shortLabel: "CK Stop", kind: "overlay", color: "#ec4899", category: "Volatility", source: "Standard", keywords: "chande kroll stop" },
  { id: "choppiness", name: "Choppiness Index", shortLabel: "CHOP 14", kind: "oscillator", color: "#3b82f6", category: "Volatility", source: "Standard", keywords: "choppiness index chop" },
  { id: "connors_rsi", name: "Connors RSI", shortLabel: "CRSI", kind: "oscillator", color: "#8b5cf6", category: "Momentum", source: "Standard", keywords: "connors rsi crsi" },
  { id: "ema_cross", name: "EMA Cross (9 / 21)", shortLabel: "EMACross", kind: "overlay", color: "#10b981", category: "Trend", source: "Standard", keywords: "ema cross 9 21" },
  { id: "fisher", name: "Fisher Transform", shortLabel: "Fisher 9", kind: "oscillator", color: "#0ea5e9", category: "Momentum", source: "Standard", keywords: "fisher transform ehlers" },
  { id: "gmma", name: "Guppy Multiple Moving Average", shortLabel: "GMMA", kind: "overlay", color: "#14b8a6", category: "Trend", source: "Standard", keywords: "guppy multiple moving average gmma" },
  { id: "kdj", name: "KDJ", shortLabel: "KDJ 9 3 3", kind: "oscillator", color: "#2563eb", category: "Momentum", source: "Standard", keywords: "kdj stochastic j line" },
  { id: "klinger", name: "Klinger Oscillator", shortLabel: "Klinger", kind: "oscillator", color: "#0284c7", category: "Volume", source: "Standard", keywords: "klinger volume oscillator" },
  { id: "linreg_slope", name: "Linear Regression Slope", shortLabel: "LR Slope", kind: "oscillator", color: "#f59e0b", category: "Trend", source: "Standard", keywords: "linear regression slope" },
  { id: "majority_rule", name: "Majority Rule", shortLabel: "Majority", kind: "oscillator", color: "#22c55e", category: "Momentum", source: "Standard", keywords: "majority rule" },
  { id: "kama", name: "Moving Average Adaptive (KAMA)", shortLabel: "KAMA 10", kind: "overlay", color: "#f97316", category: "Trend", source: "Standard", keywords: "kaufman adaptive moving average kama" },
  { id: "ma_channel", name: "Moving Average Channel", shortLabel: "MA Ch", kind: "overlay", color: "#94a3b8", category: "Trend", source: "Standard", keywords: "moving average channel high low" },
  { id: "nvi", name: "Negative Volume Index", shortLabel: "NVI", kind: "oscillator", color: "#3b82f6", category: "Volume", source: "Standard", keywords: "negative volume index nvi" },
  { id: "net_volume", name: "Net Volume", shortLabel: "NetVol", kind: "oscillator", color: "#10b981", category: "Volume", source: "Standard", keywords: "net volume" },
  { id: "price_channel", name: "Price Channel", shortLabel: "PC 20", kind: "overlay", color: "#06b6d4", category: "Volatility", source: "Standard", keywords: "price channel" },
  { id: "rwi", name: "Random Walk Index", shortLabel: "RWI 14", kind: "oscillator", color: "#ef4444", category: "Trend", source: "Standard", keywords: "random walk index rwi" },
  { id: "rci", name: "Rank Correlation Index", shortLabel: "RCI 9", kind: "oscillator", color: "#6366f1", category: "Momentum", source: "Standard", keywords: "rank correlation index rci spearman" },
  { id: "rvi_vol", name: "Relative Volatility Index", shortLabel: "RVI Vol", kind: "oscillator", color: "#ec4899", category: "Volatility", source: "Standard", keywords: "relative volatility index" },
  { id: "smi_ergodic", name: "SMI Ergodic Indicator", shortLabel: "SMI Erg", kind: "oscillator", color: "#0ea5e9", category: "Momentum", source: "Standard", keywords: "smi ergodic tsi" },
  { id: "stderr", name: "Standard Error", shortLabel: "StdErr 20", kind: "oscillator", color: "#64748b", category: "Volatility", source: "Standard", keywords: "standard error" },
  { id: "se_bands", name: "Standard Error Bands", shortLabel: "SE Bands", kind: "overlay", color: "#8b5cf6", category: "Volatility", source: "Standard", keywords: "standard error bands" },
  { id: "williams_fractal", name: "Williams Fractal", shortLabel: "Fractal", kind: "overlay", color: "#22c55e", category: "Trend", source: "Standard", keywords: "williams fractal" },
];

export function computeDhanAndExtendedIndicator(
  def: IndicatorDefinition,
  bars: OHLCVBar[]
): ComputedIndicator | null {
  const cPts = closes(bars);
  const id = def.id;

  switch (id) {
    // ===== DHAN CUSTOM INDICATORS =====
    case "dhan_alphatrend": {
      const atr = calcATR(bars, 14);
      const mfi = calcMFI(bars, 14);
      const out: SeriesPoint[] = [];
      let prev = bars[0].close;
      for (let i = 0; i < bars.length; i++) {
        const upT = bars[i].low - atr[i].value;
        const dnT = bars[i].high + atr[i].value;
        const val = mfi[i] >= 50 ? Math.max(prev, upT) : Math.min(prev, dnT);
        prev = val;
        out.push({ time: bars[i].time, value: r2(val) });
      }
      const sig = out.map((p, i) => ({ time: p.time, value: out[Math.max(0, i - 2)].value }));
      return {
        id, name: def.name, shortLabel: def.shortLabel, kind: "overlay",
        lines: [
          { label: "AlphaTrend", color: "#22c55e", data: out, lineWidth: 2 },
          { label: "AT Signal", color: "#ef4444", data: sig, dashed: true },
        ],
      };
    }
    case "dhan_halftrend": {
      const amp = 2;
      const atr = calcATR(bars, 100);
      const out: SeriesPoint[] = [];
      let trend = 0;
      let maxLowPrice = bars[0].low;
      let minHighPrice = bars[0].high;
      let up = bars[0].low;
      let down = bars[0].high;
      for (let i = 0; i < bars.length; i++) {
        const sl = bars.slice(Math.max(0, i - amp + 1), i + 1);
        const hiPrice = Math.max(...sl.map((x) => x.high));
        const loPrice = Math.min(...sl.map((x) => x.low));
        const hiMA = sl.reduce((a, x) => a + x.high, 0) / sl.length;
        const loMA = sl.reduce((a, x) => a + x.low, 0) / sl.length;
        const prevLow = i > 0 ? bars[i - 1].low : bars[0].low;
        const prevHigh = i > 0 ? bars[i - 1].high : bars[0].high;
        if (trend === 0) {
          maxLowPrice = Math.max(loPrice, maxLowPrice);
          if (hiMA < maxLowPrice && bars[i].close < prevLow) {
            trend = 1;
            minHighPrice = hiPrice;
          }
          up = Math.max(maxLowPrice, up);
          out.push({ time: bars[i].time, value: r2(up) });
        } else {
          minHighPrice = Math.min(hiPrice, minHighPrice);
          if (loMA > minHighPrice && bars[i].close > prevHigh) {
            trend = 0;
            maxLowPrice = loPrice;
          }
          down = Math.min(minHighPrice, down);
          out.push({ time: bars[i].time, value: r2(down) });
        }
        if (i > 0 && trend === 0) up = Math.max(up, bars[i].low - atr[i].value * 0.5);
        if (i > 0 && trend === 1) down = Math.min(down, bars[i].high + atr[i].value * 0.5);
      }
      return {
        id, name: def.name, shortLabel: def.shortLabel, kind: "overlay",
        lines: [{ label: "HalfTrend", color: "#0ea5e9", data: out, lineWidth: 2 }],
      };
    }
    case "dhan_ut_bot": {
      const atr = calcATR(bars, 10);
      const stop: SeriesPoint[] = [];
      let prev = bars[0].close;
      for (let i = 0; i < bars.length; i++) {
        const nLoss = 1 * atr[i].value;
        const src = bars[i].close;
        const prevSrc = i > 0 ? bars[i - 1].close : src;
        let cur: number;
        if (src > prev && prevSrc > prev) cur = Math.max(prev, src - nLoss);
        else if (src < prev && prevSrc < prev) cur = Math.min(prev, src + nLoss);
        else cur = src > prev ? src - nLoss : src + nLoss;
        prev = cur;
        stop.push({ time: bars[i].time, value: r2(cur) });
      }
      return {
        id, name: def.name, shortLabel: def.shortLabel, kind: "overlay",
        lines: [{ label: "UT Bot Stop", color: "#ef4444", data: stop, lineWidth: 2 }],
      };
    }
    case "dhan_super_scalper":
      return {
        id, name: def.name, shortLabel: def.shortLabel, kind: "overlay",
        lines: [
          { label: "EMA 21", color: "#22c55e", data: calcEMA(cPts, 21), lineWidth: 2 },
          { label: "EMA 50", color: "#ef4444", data: calcEMA(cPts, 50), lineWidth: 2 },
        ],
      };
    case "dhan_ssl_channel": {
      const hiSma = calcSMA(bars.map((b) => ({ time: b.time, value: b.high })), 10);
      const loSma = calcSMA(bars.map((b) => ({ time: b.time, value: b.low })), 10);
      const sslUp: SeriesPoint[] = [];
      const sslDn: SeriesPoint[] = [];
      let hlv = 1;
      for (let i = 0; i < bars.length; i++) {
        if (bars[i].close > hiSma[i].value) hlv = 1;
        else if (bars[i].close < loSma[i].value) hlv = -1;
        sslUp.push({ time: bars[i].time, value: hlv < 0 ? loSma[i].value : hiSma[i].value });
        sslDn.push({ time: bars[i].time, value: hlv < 0 ? hiSma[i].value : loSma[i].value });
      }
      return {
        id, name: def.name, shortLabel: def.shortLabel, kind: "overlay",
        lines: [
          { label: "SSL Up", color: "#22c55e", data: sslUp },
          { label: "SSL Down", color: "#ef4444", data: sslDn },
        ],
      };
    }
    case "dhan_hull_suite": {
      const mh = calcHMA(cPts, 55);
      const sh = mh.map((p, i) => ({ time: p.time, value: mh[Math.max(0, i - 2)].value }));
      return {
        id, name: def.name, shortLabel: def.shortLabel, kind: "overlay",
        lines: [
          { label: "MHULL 55", color: "#06b6d4", data: mh, lineWidth: 2 },
          { label: "SHULL 55", color: "#f97316", data: sh, dashed: true },
        ],
      };
    }
    case "dhan_tii": {
      const sma = calcSMA(cPts, 60);
      const data = bars.map((b, i) => {
        const start = Math.max(0, i - 29);
        let pos = 0;
        let neg = 0;
        for (let k = start; k <= i; k++) {
          const diff = bars[k].close - sma[k].value;
          if (diff >= 0) pos += diff;
          else neg -= diff;
        }
        return { time: b.time, value: r2(pos + neg > 0 ? (pos / (pos + neg)) * 100 : 50) };
      });
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator", lines: [{ label: "TII 30", color: def.color, data }], refLines: [20, 50, 80] };
    }
    case "dhan_jma": {
      const e1 = calcEMA(cPts, 14);
      const e2 = calcEMA(e1, 5);
      const data = e1.map((p, i) => ({ time: p.time, value: r2(1.5 * p.value - 0.5 * e2[i].value) }));
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "overlay", lines: [{ label: "JMA 14", color: def.color, data, lineWidth: 2 }] };
    }
    case "dhan_zlema": {
      const lag = 9;
      const deLagged = bars.map((b, i) => ({
        time: b.time,
        value: b.close + (b.close - bars[Math.max(0, i - lag)].close),
      }));
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "overlay", lines: [{ label: "ZLEMA 20", color: def.color, data: calcEMA(deLagged, 20), lineWidth: 2 }] };
    }
    case "dhan_vama": {
      const out: SeriesPoint[] = [];
      for (let i = 0; i < bars.length; i++) {
        const sl = bars.slice(Math.max(0, i - 19), i + 1);
        const totV = sl.reduce((a, x) => a + wv(x), 0);
        const val = sl.reduce((a, x) => a + x.close * wv(x), 0) / Math.max(1, totV);
        out.push({ time: bars[i].time, value: r2(val) });
      }
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "overlay", lines: [{ label: "VAMA 20", color: def.color, data: out, lineWidth: 2 }] };
    }
    case "dhan_6ema":
      return {
        id, name: def.name, shortLabel: def.shortLabel, kind: "overlay",
        lines: [
          { label: "EMA 8", color: "#22c55e", data: calcEMA(cPts, 8) },
          { label: "EMA 13", color: "#14b8a6", data: calcEMA(cPts, 13) },
          { label: "EMA 21", color: "#0ea5e9", data: calcEMA(cPts, 21) },
          { label: "EMA 34", color: "#6366f1", data: calcEMA(cPts, 34) },
          { label: "EMA 55", color: "#f59e0b", data: calcEMA(cPts, 55) },
          { label: "EMA 89", color: "#ef4444", data: calcEMA(cPts, 89) },
        ],
      };
    case "dhan_cpr_daily":
    case "dhan_cpr_weekly":
    case "dhan_cpr_monthly": {
      const keyFn = id === "dhan_cpr_daily" ? istDayKey : id === "dhan_cpr_weekly" ? istWeekKey : istMonthKey;
      const cpr = calcPeriodCPR(bars, keyFn);
      return {
        id, name: def.name, shortLabel: def.shortLabel, kind: "overlay",
        lines: [
          { label: "Pivot", color: "#f59e0b", data: cpr.map((x) => ({ time: x.time, value: x.pp })) },
          { label: "TC", color: "#3b82f6", data: cpr.map((x) => ({ time: x.time, value: x.tc })), dashed: true },
          { label: "BC", color: "#3b82f6", data: cpr.map((x) => ({ time: x.time, value: x.bc })), dashed: true },
          { label: "R1", color: "#ef4444", data: cpr.map((x) => ({ time: x.time, value: x.r1 })), dashed: true },
          { label: "S1", color: "#22c55e", data: cpr.map((x) => ({ time: x.time, value: x.s1 })), dashed: true },
        ],
      };
    }
    case "dhan_prev_ohlc": {
      const cpr = calcPeriodCPR(bars, istDayKey);
      return {
        id, name: def.name, shortLabel: def.shortLabel, kind: "overlay",
        lines: [
          { label: "PD High", color: "#ef4444", data: cpr.map((x) => ({ time: x.time, value: r2(x.p.high) })), dashed: true },
          { label: "PD Low", color: "#22c55e", data: cpr.map((x) => ({ time: x.time, value: r2(x.p.low) })), dashed: true },
          { label: "PD Close", color: "#94a3b8", data: cpr.map((x) => ({ time: x.time, value: r2(x.p.close) })), dashed: true },
          { label: "PD Open", color: "#f59e0b", data: cpr.map((x) => ({ time: x.time, value: r2(x.p.open) })), dashed: true },
        ],
      };
    }
    case "dhan_orb": {
      const orbHi: SeriesPoint[] = [];
      const orbLo: SeriesPoint[] = [];
      let curDay = "";
      let firstTs = 0;
      let hi = 0;
      let lo = 0;
      for (const b of bars) {
        const dk = istDayKey(b.time);
        if (dk !== curDay) {
          curDay = dk;
          firstTs = b.time;
          hi = b.high;
          lo = b.low;
        } else if (b.time - firstTs < 15 * 60) {
          hi = Math.max(hi, b.high);
          lo = Math.min(lo, b.low);
        }
        orbHi.push({ time: b.time, value: r2(hi) });
        orbLo.push({ time: b.time, value: r2(lo) });
      }
      return {
        id, name: def.name, shortLabel: def.shortLabel, kind: "overlay",
        lines: [
          { label: "ORB High", color: "#22c55e", data: orbHi, dashed: true },
          { label: "ORB Low", color: "#ef4444", data: orbLo, dashed: true },
        ],
      };
    }
    case "dhan_darvas": {
      const top: SeriesPoint[] = [];
      const bot: SeriesPoint[] = [];
      for (let i = 0; i < bars.length; i++) {
        const sl = bars.slice(Math.max(0, i - 19), i + 1);
        top.push({ time: bars[i].time, value: r2(Math.max(...sl.map((x) => x.high))) });
        bot.push({ time: bars[i].time, value: r2(Math.min(...sl.map((x) => x.low))) });
      }
      return {
        id, name: def.name, shortLabel: def.shortLabel, kind: "overlay",
        lines: [
          { label: "Box Top", color: "#8b5cf6", data: top },
          { label: "Box Bot", color: "#a78bfa", data: bot },
        ],
      };
    }
    case "dhan_autofib": {
      const hi = Math.max(...bars.map((b) => b.high));
      const lo = Math.min(...bars.map((b) => b.low));
      const rng = hi - lo;
      const lvl = (f: number) => r2(hi - rng * f);
      return {
        id, name: def.name, shortLabel: def.shortLabel, kind: "overlay",
        lines: [
          { label: "0.236", color: "#94a3b8", data: bars.map((b) => ({ time: b.time, value: lvl(0.236) })), dashed: true },
          { label: "0.382", color: "#38bdf8", data: bars.map((b) => ({ time: b.time, value: lvl(0.382) })), dashed: true },
          { label: "0.500", color: "#f59e0b", data: bars.map((b) => ({ time: b.time, value: lvl(0.5) })), dashed: true },
          { label: "0.618", color: "#ec4899", data: bars.map((b) => ({ time: b.time, value: lvl(0.618) })), dashed: true },
          { label: "0.786", color: "#22c55e", data: bars.map((b) => ({ time: b.time, value: lvl(0.786) })), dashed: true },
        ],
      };
    }
    case "dhan_avwap_bands": {
      const vwap = calcVWAP(bars, true);
      const sd = calcStdDev(bars.map((b, i) => ({ time: b.time, value: b.close - vwap[i].value })), 20);
      return {
        id, name: def.name, shortLabel: def.shortLabel, kind: "overlay",
        lines: [
          { label: "AVWAP", color: "#e11d48", data: vwap, lineWidth: 2 },
          { label: "+1σ", color: "#f97316", data: vwap.map((p, i) => ({ time: p.time, value: r2(p.value + sd[i].value) })), dashed: true },
          { label: "-1σ", color: "#22c55e", data: vwap.map((p, i) => ({ time: p.time, value: r2(p.value - sd[i].value) })), dashed: true },
          { label: "+2σ", color: "#ef4444", data: vwap.map((p, i) => ({ time: p.time, value: r2(p.value + 2 * sd[i].value) })), dashed: true },
          { label: "-2σ", color: "#10b981", data: vwap.map((p, i) => ({ time: p.time, value: r2(p.value - 2 * sd[i].value) })), dashed: true },
        ],
      };
    }
    case "dhan_fcb": {
      const up: SeriesPoint[] = [];
      const dn: SeriesPoint[] = [];
      let lastH = bars[0].high;
      let lastL = bars[0].low;
      for (let i = 0; i < bars.length; i++) {
        if (i >= 4) {
          const m = i - 2;
          if (bars[m].high > bars[m - 1].high && bars[m].high > bars[m - 2].high && bars[m].high > bars[m + 1].high && bars[m].high > bars[m + 2].high) {
            lastH = bars[m].high;
          }
          if (bars[m].low < bars[m - 1].low && bars[m].low < bars[m - 2].low && bars[m].low < bars[m + 1].low && bars[m].low < bars[m + 2].low) {
            lastL = bars[m].low;
          }
        }
        up.push({ time: bars[i].time, value: r2(lastH) });
        dn.push({ time: bars[i].time, value: r2(lastL) });
      }
      return {
        id, name: def.name, shortLabel: def.shortLabel, kind: "overlay",
        lines: [
          { label: "FCB High", color: "#22c55e", data: up, dashed: true },
          { label: "FCB Low", color: "#ef4444", data: dn, dashed: true },
        ],
      };
    }
    case "dhan_fib_bb": {
      const mid = calcVWMA(bars, 20);
      const sd = calcStdDev(cPts, 20);
      return {
        id, name: def.name, shortLabel: def.shortLabel, kind: "overlay",
        lines: [
          { label: "Basis", color: "#f59e0b", data: mid },
          { label: "+1.618", color: "#6366f1", data: mid.map((p, i) => ({ time: p.time, value: r2(p.value + 1.618 * sd[i].value) })), dashed: true },
          { label: "-1.618", color: "#6366f1", data: mid.map((p, i) => ({ time: p.time, value: r2(p.value - 1.618 * sd[i].value) })), dashed: true },
          { label: "+2.618", color: "#ef4444", data: mid.map((p, i) => ({ time: p.time, value: r2(p.value + 2.618 * sd[i].value) })), dashed: true },
          { label: "-2.618", color: "#22c55e", data: mid.map((p, i) => ({ time: p.time, value: r2(p.value - 2.618 * sd[i].value) })), dashed: true },
        ],
      };
    }
    case "dhan_rupee_vol":
      return {
        id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator",
        lines: [{ label: "₹ Volume", color: def.color, data: bars.map((b) => ({ time: b.time, value: r2(b.close * b.volume) })), histogram: true }],
      };
    case "dhan_dist_ma": {
      const ema = calcEMA(cPts, 20);
      return {
        id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator",
        lines: [{ label: "Dist EMA20 %", color: def.color, data: bars.map((b, i) => ({ time: b.time, value: r2(ema[i].value > 0 ? ((b.close - ema[i].value) / ema[i].value) * 100 : 0) })) }],
        refLines: [0],
      };
    }
    case "dhan_prsi": {
      const rsi = calcRSIFromValues(bars.map((b) => b.close), 14);
      const norm = rsi.map((v, i) => ({ time: bars[i].time, value: 0.1 * (v - 50) }));
      const s2 = calcEMA(calcEMA(norm, 5), 5);
      const data = s2.map((p) => {
        const e = Math.exp(Math.max(-20, Math.min(20, p.value)));
        return { time: p.time, value: r4((e - 1) / (e + 1)) };
      });
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator", lines: [{ label: "PRSI", color: def.color, data }], refLines: [-0.9, -0.2, 0.2, 0.9] };
    }
    case "dhan_pstoch": {
      const kPts: SeriesPoint[] = bars.map((b, i) => {
        const sl = bars.slice(Math.max(0, i - 7), i + 1);
        const hi = Math.max(...sl.map((x) => x.high));
        const lo = Math.min(...sl.map((x) => x.low));
        return { time: b.time, value: 0.1 * ((hi - lo > 0 ? ((b.close - lo) / (hi - lo)) * 100 : 50) - 50) };
      });
      const s2 = calcEMA(calcEMA(kPts, 5), 5);
      const data = s2.map((p) => {
        const e = Math.exp(Math.max(-20, Math.min(20, p.value)));
        return { time: p.time, value: r4((e - 1) / (e + 1)) };
      });
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator", lines: [{ label: "PStoch", color: def.color, data }], refLines: [-0.9, -0.2, 0.2, 0.9] };
    }
    case "dhan_squeeze_mom": {
      const sma = calcSMA(cPts, 20);
      const devPts = bars.map((b, i) => {
        const sl = bars.slice(Math.max(0, i - 19), i + 1);
        const hi = Math.max(...sl.map((x) => x.high));
        const lo = Math.min(...sl.map((x) => x.low));
        const mid = ((hi + lo) / 2 + sma[i].value) / 2;
        return { time: b.time, value: b.close - mid };
      });
      const { value: mom } = calcLinReg(devPts, 20);
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator", lines: [{ label: "SQZ Mom", color: def.color, data: mom, histogram: true }], refLines: [0] };
    }
    case "dhan_cm_macd": {
      const fast = calcEMA(cPts, 12);
      const slow = calcEMA(cPts, 26);
      const macd = fast.map((p, i) => ({ time: p.time, value: r2(p.value - slow[i].value) }));
      const sig = calcSMA(macd, 9);
      const hist = macd.map((p, i) => ({ time: p.time, value: r2(p.value - sig[i].value) }));
      return {
        id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator",
        lines: [
          { label: "CM Hist", color: "#22c55e", data: hist, histogram: true },
          { label: "CM MACD", color: "#f97316", data: macd, lineWidth: 2 },
          { label: "CM Signal", color: "#3b82f6", data: sig },
        ],
        refLines: [0],
      };
    }
    case "dhan_wavetrend": {
      const ap = bars.map((b) => ({ time: b.time, value: (b.high + b.low + b.close) / 3 }));
      const esa = calcEMA(ap, 10);
      const d = calcEMA(ap.map((p, i) => ({ time: p.time, value: Math.abs(p.value - esa[i].value) })), 10);
      const ci = ap.map((p, i) => ({ time: p.time, value: d[i].value > 0 ? (p.value - esa[i].value) / (0.015 * d[i].value) : 0 }));
      const wt1 = calcEMA(ci, 21);
      const wt2 = calcSMA(wt1, 4);
      return {
        id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator",
        lines: [
          { label: "WT1", color: "#22c55e", data: wt1 },
          { label: "WT2", color: "#ef4444", data: wt2, dashed: true },
        ],
        refLines: [-60, 0, 60],
      };
    }
    case "dhan_simple_range": {
      const rng = bars.map((b) => ({ time: b.time, value: r2(b.high - b.low) }));
      return {
        id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator",
        lines: [
          { label: "Range", color: "#38bdf8", data: rng, histogram: true },
          { label: "Avg 14", color: "#f59e0b", data: calcSMA(rng, 14) },
        ],
      };
    }
    case "dhan_sp_series":
      return {
        id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator",
        lines: [{ label: "SP (OI)", color: def.color, data: bars.map((b) => ({ time: b.time, value: b.oi ?? 0 })), lineWidth: 2 }],
      };
    case "dhan_sp_chg_series":
      return {
        id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator",
        lines: [{ label: "SP Chg", color: def.color, data: bars.map((b, i) => ({ time: b.time, value: i === 0 ? 0 : (b.oi ?? 0) - (bars[i - 1].oi ?? 0) })), histogram: true }],
        refLines: [0],
      };

    // ===== ADDITIONAL STANDARD TRADINGVIEW INDICATORS =====
    case "range_52w": {
      const hi = Math.max(...bars.map((b) => b.high));
      const lo = Math.min(...bars.map((b) => b.low));
      return {
        id, name: def.name, shortLabel: def.shortLabel, kind: "overlay",
        lines: [
          { label: "High", color: "#22c55e", data: bars.map((b) => ({ time: b.time, value: r2(hi) })), dashed: true },
          { label: "Low", color: "#ef4444", data: bars.map((b) => ({ time: b.time, value: r2(lo) })), dashed: true },
        ],
      };
    }
    case "ac_osc": {
      const med = bars.map((b) => ({ time: b.time, value: (b.high + b.low) / 2 }));
      const s5 = calcSMA(med, 5);
      const s34 = calcSMA(med, 34);
      const ao = s5.map((p, i) => ({ time: p.time, value: p.value - s34[i].value }));
      const aoSma = calcSMA(ao, 5);
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator", lines: [{ label: "AC", color: def.color, data: ao.map((p, i) => ({ time: p.time, value: r2(p.value - aoSma[i].value) })), histogram: true }], refLines: [0] };
    }
    case "atr_bands": {
      const atr = calcATR(bars, 14);
      return {
        id, name: def.name, shortLabel: def.shortLabel, kind: "overlay",
        lines: [
          { label: "ATR Upper", color: "#ef4444", data: bars.map((b, i) => ({ time: b.time, value: r2(b.close + 2 * atr[i].value) })), dashed: true },
          { label: "ATR Lower", color: "#22c55e", data: bars.map((b, i) => ({ time: b.time, value: r2(b.close - 2 * atr[i].value) })), dashed: true },
        ],
      };
    }
    case "atr_trailing_stop": {
      const atr = calcATR(bars, 14);
      const out: SeriesPoint[] = [];
      let prev = bars[0].close - 2.5 * atr[0].value;
      for (let i = 0; i < bars.length; i++) {
        const loss = 2.5 * atr[i].value;
        const c = bars[i].close;
        const pc = i > 0 ? bars[i - 1].close : c;
        let cur: number;
        if (c > prev && pc > prev) cur = Math.max(prev, c - loss);
        else if (c < prev && pc < prev) cur = Math.min(prev, c + loss);
        else cur = c > prev ? c - loss : c + loss;
        prev = cur;
        out.push({ time: bars[i].time, value: r2(cur) });
      }
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "overlay", lines: [{ label: "ATR Stop", color: def.color, data: out, lineWidth: 2 }] };
    }
    case "chaikin_vol": {
      const hl = bars.map((b) => ({ time: b.time, value: b.high - b.low }));
      const em = calcEMA(hl, 10);
      const data = em.map((p, i) => {
        const prev = em[Math.max(0, i - 10)].value;
        return { time: p.time, value: r2(prev > 0 ? ((p.value - prev) / prev) * 100 : 0) };
      });
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator", lines: [{ label: "ChVol", color: def.color, data }], refLines: [0] };
    }
    case "cfo": {
      const { value: lr } = calcLinReg(cPts, 14);
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator", lines: [{ label: "CFO 14", color: def.color, data: bars.map((b, i) => ({ time: b.time, value: r2(b.close > 0 ? ((b.close - lr[i].value) / b.close) * 100 : 0) })) }], refLines: [0] };
    }
    case "ck_stop": {
      const atr = calcATR(bars, 10);
      const hiStop: SeriesPoint[] = [];
      const loStop: SeriesPoint[] = [];
      for (let i = 0; i < bars.length; i++) {
        const sl = bars.slice(Math.max(0, i - 9), i + 1);
        hiStop.push({ time: bars[i].time, value: r2(Math.max(...sl.map((x) => x.high)) - atr[i].value) });
        loStop.push({ time: bars[i].time, value: r2(Math.min(...sl.map((x) => x.low)) + atr[i].value) });
      }
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "overlay", lines: [{ label: "CK Long", color: "#22c55e", data: hiStop }, { label: "CK Short", color: "#ef4444", data: loStop }] };
    }
    case "choppiness": {
      const atr1 = calcATR(bars, 1);
      const data = bars.map((b, i) => {
        const sl = bars.slice(Math.max(0, i - 13), i + 1);
        const sumTr = atr1.slice(Math.max(0, i - 13), i + 1).reduce((a, x) => a + x.value, 0);
        const hi = Math.max(...sl.map((x) => x.high));
        const lo = Math.min(...sl.map((x) => x.low));
        const rng = Math.max(0.01, hi - lo);
        const val = (100 * Math.log10(Math.max(1, sumTr / rng))) / Math.log10(Math.max(2, sl.length));
        return { time: b.time, value: r2(Math.max(0, Math.min(100, val))) };
      });
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator", lines: [{ label: "CHOP 14", color: def.color, data }], refLines: [38.2, 61.8] };
    }
    case "connors_rsi": {
      const rsi3 = calcRSIFromValues(bars.map((b) => b.close), 3);
      const streak: number[] = [];
      let cur = 0;
      bars.forEach((b, i) => {
        if (i === 0) cur = 0;
        else if (b.close > bars[i - 1].close) cur = cur >= 0 ? cur + 1 : 1;
        else if (b.close < bars[i - 1].close) cur = cur <= 0 ? cur - 1 : -1;
        else cur = 0;
        streak.push(cur);
      });
      const streakRsi = calcRSIFromValues(streak, 2);
      const roc = bars.map((b, i) => (i === 0 || bars[i - 1].close === 0 ? 0 : (b.close - bars[i - 1].close) / bars[i - 1].close));
      const data = bars.map((b, i) => {
        const start = Math.max(0, i - 99);
        let below = 0;
        for (let k = start; k < i; k++) if (roc[k] < roc[i]) below++;
        const pr = (below / Math.max(1, i - start)) * 100;
        return { time: b.time, value: r2((rsi3[i] + streakRsi[i] + pr) / 3) };
      });
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator", lines: [{ label: "CRSI", color: def.color, data }], refLines: [10, 90] };
    }
    case "ema_cross":
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "overlay", lines: [{ label: "EMA 9", color: "#10b981", data: calcEMA(cPts, 9) }, { label: "EMA 21", color: "#ef4444", data: calcEMA(cPts, 21) }] };
    case "fisher": {
      const fish: SeriesPoint[] = [];
      let val = 0;
      let prevF = 0;
      for (let i = 0; i < bars.length; i++) {
        const sl = bars.slice(Math.max(0, i - 8), i + 1);
        const hi = Math.max(...sl.map((x) => x.high));
        const lo = Math.min(...sl.map((x) => x.low));
        const hl2 = (bars[i].high + bars[i].low) / 2;
        const raw = hi - lo > 0 ? 0.66 * ((hl2 - lo) / (hi - lo) - 0.5) + 0.67 * val : 0;
        val = Math.max(-0.999, Math.min(0.999, raw));
        prevF = 0.5 * Math.log((1 + val) / (1 - val)) + 0.5 * prevF;
        fish.push({ time: bars[i].time, value: r2(prevF) });
      }
      const trig = fish.map((p, i) => ({ time: p.time, value: fish[Math.max(0, i - 1)].value }));
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator", lines: [{ label: "Fisher", color: "#0ea5e9", data: fish }, { label: "Trigger", color: "#f97316", data: trig }], refLines: [-1.5, 0, 1.5] };
    }
    case "gmma":
      return {
        id, name: def.name, shortLabel: def.shortLabel, kind: "overlay",
        lines: [
          { label: "EMA 3", color: "#22c55e", data: calcEMA(cPts, 3) },
          { label: "EMA 8", color: "#14b8a6", data: calcEMA(cPts, 8) },
          { label: "EMA 15", color: "#0ea5e9", data: calcEMA(cPts, 15) },
          { label: "EMA 30", color: "#f97316", data: calcEMA(cPts, 30) },
          { label: "EMA 45", color: "#ef4444", data: calcEMA(cPts, 45) },
          { label: "EMA 60", color: "#b91c1c", data: calcEMA(cPts, 60) },
        ],
      };
    case "kdj": {
      const kArr: SeriesPoint[] = [];
      const dArr: SeriesPoint[] = [];
      const jArr: SeriesPoint[] = [];
      let k = 50;
      let d = 50;
      for (let i = 0; i < bars.length; i++) {
        const sl = bars.slice(Math.max(0, i - 8), i + 1);
        const hi = Math.max(...sl.map((x) => x.high));
        const lo = Math.min(...sl.map((x) => x.low));
        const rsv = hi - lo > 0 ? ((bars[i].close - lo) / (hi - lo)) * 100 : 50;
        k = (2 * k + rsv) / 3;
        d = (2 * d + k) / 3;
        kArr.push({ time: bars[i].time, value: r2(k) });
        dArr.push({ time: bars[i].time, value: r2(d) });
        jArr.push({ time: bars[i].time, value: r2(3 * k - 2 * d) });
      }
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator", lines: [{ label: "K", color: "#2563eb", data: kArr }, { label: "D", color: "#f97316", data: dArr }, { label: "J", color: "#a855f7", data: jArr }], refLines: [20, 80] };
    }
    case "klinger": {
      const vf: SeriesPoint[] = bars.map((b, i) => {
        if (i === 0) return { time: b.time, value: 0 };
        const hlc = b.high + b.low + b.close;
        const pHlc = bars[i - 1].high + bars[i - 1].low + bars[i - 1].close;
        return { time: b.time, value: (hlc >= pHlc ? 1 : -1) * wv(b) };
      });
      const e34 = calcEMA(vf, 34);
      const e55 = calcEMA(vf, 55);
      const ko = e34.map((p, i) => ({ time: p.time, value: r2(p.value - e55[i].value) }));
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator", lines: [{ label: "KVO", color: "#0284c7", data: ko }, { label: "Signal", color: "#ef4444", data: calcEMA(ko, 13) }], refLines: [0] };
    }
    case "linreg_slope": {
      const { slope } = calcLinReg(cPts, 14);
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator", lines: [{ label: "Slope 14", color: def.color, data: slope }], refLines: [0] };
    }
    case "majority_rule": {
      const data = bars.map((b, i) => {
        const start = Math.max(1, i - 13);
        let up = 0;
        for (let k = start; k <= i; k++) if (bars[k].close > bars[k - 1].close) up++;
        return { time: b.time, value: r2((up / Math.max(1, i - start + 1)) * 100) };
      });
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator", lines: [{ label: "Majority %", color: def.color, data }], refLines: [50] };
    }
    case "kama": {
      const p = 10;
      const fastSC = 2 / 3;
      const slowSC = 2 / 31;
      const out: SeriesPoint[] = [];
      let prev = bars[0].close;
      for (let i = 0; i < bars.length; i++) {
        if (i >= p) {
          const chg = Math.abs(bars[i].close - bars[i - p].close);
          let vol = 0;
          for (let k = i - p + 1; k <= i; k++) vol += Math.abs(bars[k].close - bars[k - 1].close);
          const er = vol > 0 ? chg / vol : 0;
          const sc = (er * (fastSC - slowSC) + slowSC) ** 2;
          prev = prev + sc * (bars[i].close - prev);
        } else {
          prev = bars[i].close;
        }
        out.push({ time: bars[i].time, value: r2(prev) });
      }
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "overlay", lines: [{ label: "KAMA 10", color: def.color, data: out, lineWidth: 2 }] };
    }
    case "ma_channel":
      return {
        id, name: def.name, shortLabel: def.shortLabel, kind: "overlay",
        lines: [
          { label: "SMA High 20", color: "#22c55e", data: calcSMA(bars.map((b) => ({ time: b.time, value: b.high })), 20) },
          { label: "SMA Low 20", color: "#ef4444", data: calcSMA(bars.map((b) => ({ time: b.time, value: b.low })), 20) },
        ],
      };
    case "nvi": {
      const nvi: SeriesPoint[] = [];
      let cur = 1000;
      bars.forEach((b, i) => {
        if (i > 0 && b.volume < bars[i - 1].volume && bars[i - 1].close > 0) {
          cur = cur * (1 + (b.close - bars[i - 1].close) / bars[i - 1].close);
        }
        nvi.push({ time: b.time, value: r2(cur) });
      });
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator", lines: [{ label: "NVI", color: "#3b82f6", data: nvi }, { label: "EMA 255", color: "#f97316", data: calcEMA(nvi, 255) }] };
    }
    case "net_volume":
      return {
        id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator",
        lines: [{ label: "NetVol", color: def.color, data: bars.map((b, i) => ({ time: b.time, value: i === 0 ? 0 : b.close >= bars[i - 1].close ? b.volume : -b.volume })), histogram: true }],
        refLines: [0],
      };
    case "price_channel": {
      const up: SeriesPoint[] = [];
      const lo: SeriesPoint[] = [];
      for (let i = 0; i < bars.length; i++) {
        const sl = bars.slice(Math.max(0, i - 20), Math.max(1, i));
        up.push({ time: bars[i].time, value: r2(Math.max(...sl.map((x) => x.high))) });
        lo.push({ time: bars[i].time, value: r2(Math.min(...sl.map((x) => x.low))) });
      }
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "overlay", lines: [{ label: "PC High", color: "#06b6d4", data: up }, { label: "PC Low", color: "#06b6d4", data: lo }] };
    }
    case "rwi": {
      const atr = calcATR(bars, 14);
      const rwiH: SeriesPoint[] = [];
      const rwiL: SeriesPoint[] = [];
      for (let i = 0; i < bars.length; i++) {
        let mh = 0;
        let ml = 0;
        for (let n = 2; n <= Math.min(14, i + 1); n++) {
          const den = Math.max(0.01, atr[i].value * Math.sqrt(n));
          mh = Math.max(mh, (bars[i].high - bars[i - n + 1].low) / den);
          ml = Math.max(ml, (bars[i - n + 1].high - bars[i].low) / den);
        }
        rwiH.push({ time: bars[i].time, value: r2(mh) });
        rwiL.push({ time: bars[i].time, value: r2(ml) });
      }
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator", lines: [{ label: "RWI High", color: "#22c55e", data: rwiH }, { label: "RWI Low", color: "#ef4444", data: rwiL }], refLines: [1] };
    }
    case "rci": {
      const p = 9;
      const data = bars.map((b, i) => {
        const sl = bars.slice(Math.max(0, i - p + 1), i + 1).map((x) => x.close);
        const n = sl.length;
        if (n < 2) return { time: b.time, value: 0 };
        const sorted = sl.map((v, idx) => ({ v, idx })).sort((a, x) => x.v - a.v);
        const pRank = new Array<number>(n).fill(0);
        sorted.forEach((item, rankIdx) => { pRank[item.idx] = rankIdx + 1; });
        let d2 = 0;
        for (let k = 0; k < n; k++) {
          const tRank = n - k;
          d2 += (tRank - pRank[k]) ** 2;
        }
        return { time: b.time, value: r2((1 - (6 * d2) / (n * (n * n - 1))) * 100) };
      });
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator", lines: [{ label: "RCI 9", color: def.color, data }], refLines: [-80, 0, 80] };
    }
    case "rvi_vol": {
      const sd = calcStdDev(cPts, 10);
      const up = sd.map((p, i) => ({ time: p.time, value: i > 0 && bars[i].close >= bars[i - 1].close ? p.value : 0 }));
      const dn = sd.map((p, i) => ({ time: p.time, value: i > 0 && bars[i].close < bars[i - 1].close ? p.value : 0 }));
      const upE = calcRMA(up, 14);
      const dnE = calcRMA(dn, 14);
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator", lines: [{ label: "RVI Vol", color: def.color, data: bars.map((b, i) => ({ time: b.time, value: r2(upE[i].value + dnE[i].value > 0 ? (upE[i].value / (upE[i].value + dnE[i].value)) * 100 : 50) })) }], refLines: [30, 50, 70] };
    }
    case "smi_ergodic": {
      const mom = bars.map((b, i) => ({ time: b.time, value: i === 0 ? 0 : b.close - bars[i - 1].close }));
      const absMom = mom.map((p) => ({ time: p.time, value: Math.abs(p.value) }));
      const ds = calcEMA(calcEMA(mom, 20), 5);
      const dsa = calcEMA(calcEMA(absMom, 20), 5);
      const smi = ds.map((p, i) => ({ time: p.time, value: r4(dsa[i].value > 0 ? p.value / dsa[i].value : 0) }));
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator", lines: [{ label: "SMI", color: "#0ea5e9", data: smi }, { label: "Signal", color: "#ef4444", data: calcEMA(smi, 5) }], refLines: [0] };
    }
    case "stderr": {
      const { stderr } = calcLinReg(cPts, 20);
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "oscillator", lines: [{ label: "StdErr 20", color: def.color, data: stderr }] };
    }
    case "se_bands": {
      const { value: lr, stderr } = calcLinReg(cPts, 20);
      return {
        id, name: def.name, shortLabel: def.shortLabel, kind: "overlay",
        lines: [
          { label: "LR 20", color: "#8b5cf6", data: lr },
          { label: "SE Upper", color: "#a78bfa", data: lr.map((p, i) => ({ time: p.time, value: r2(p.value + 2 * stderr[i].value) })), dashed: true },
          { label: "SE Lower", color: "#a78bfa", data: lr.map((p, i) => ({ time: p.time, value: r2(p.value - 2 * stderr[i].value) })), dashed: true },
        ],
      };
    }
    case "williams_fractal": {
      const up: SeriesPoint[] = [];
      const dn: SeriesPoint[] = [];
      let lastH = bars[0].high;
      let lastL = bars[0].low;
      for (let i = 0; i < bars.length; i++) {
        if (i >= 4) {
          const m = i - 2;
          if (bars[m].high > bars[m - 1].high && bars[m].high > bars[m - 2].high && bars[m].high > bars[m + 1].high && bars[m].high > bars[m + 2].high) lastH = bars[m].high;
          if (bars[m].low < bars[m - 1].low && bars[m].low < bars[m - 2].low && bars[m].low < bars[m + 1].low && bars[m].low < bars[m + 2].low) lastL = bars[m].low;
        }
        up.push({ time: bars[i].time, value: r2(lastH) });
        dn.push({ time: bars[i].time, value: r2(lastL) });
      }
      return { id, name: def.name, shortLabel: def.shortLabel, kind: "overlay", lines: [{ label: "Fractal High", color: "#22c55e", data: up, dashed: true }, { label: "Fractal Low", color: "#ef4444", data: dn, dashed: true }] };
    }
    default:
      return null;
  }
}

