export interface OHLCVBar {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  oi?: number;
}

export interface SeriesPoint {
  time: number;
  value: number;
}

export interface SuperTrendPoint {
  time: number;
  value: number;
  direction: 1 | -1; // 1 = bullish (green), -1 = bearish (red)
}

/**
 * Session-anchored Volume Weighted Average Price (VWAP).
 * Resets cumulative price*volume and volume at the start of every IST trading day
 * so intraday VWAP tracks each session accurately (matching TradingView).
 */
export function calcVWAP(bars: OHLCVBar[], resetDaily = true): SeriesPoint[] {
  let cumPV = 0;
  let cumVol = 0;
  let prevDay = "";
  const dayFmt = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" });

  return bars.map((b) => {
    if (resetDaily) {
      const dayKey = dayFmt.format(new Date(b.time * 1000));
      if (dayKey !== prevDay) {
        cumPV = 0;
        cumVol = 0;
        prevDay = dayKey;
      }
    }
    const typical = (b.high + b.low + b.close) / 3;
    const vol = b.volume > 0 ? b.volume : 0;
    cumPV += typical * vol;
    cumVol += vol;
    return { time: b.time, value: Number((cumVol > 0 ? cumPV / cumVol : typical).toFixed(2)) };
  });
}

/**
 * Volume Weighted Moving Average (VWMA) with configurable period.
 */
export function calcVWMA(bars: OHLCVBar[], period = 20): SeriesPoint[] {
  const out: SeriesPoint[] = [];
  for (let i = 0; i < bars.length; i++) {
    const start = Math.max(0, i - period + 1);
    let pv = 0;
    let vol = 0;
    for (let j = start; j <= i; j++) {
      pv += bars[j].close * bars[j].volume;
      vol += bars[j].volume;
    }
    out.push({ time: bars[i].time, value: Number((vol > 0 ? pv / vol : bars[i].close).toFixed(2)) });
  }
  return out;
}

/**
 * Simple Moving Average (SMA) over numeric values.
 */
export function calcSMA(bars: Array<{ time: number; value: number }>, period = 20): SeriesPoint[] {
  const out: SeriesPoint[] = [];
  let sum = 0;
  for (let i = 0; i < bars.length; i++) {
    sum += bars[i].value;
    if (i >= period) sum -= bars[i - period].value;
    const denom = Math.min(i + 1, period);
    out.push({ time: bars[i].time, value: Number((sum / denom).toFixed(2)) });
  }
  return out;
}

/**
 * Exponential Moving Average (EMA) over numeric values.
 */
export function calcEMA(bars: Array<{ time: number; value: number }>, period = 20): SeriesPoint[] {
  if (bars.length === 0) return [];
  const k = 2 / (period + 1);
  const out: SeriesPoint[] = [];
  let prev = bars[0].value;
  for (let i = 0; i < bars.length; i++) {
    prev = i === 0 ? bars[i].value : bars[i].value * k + prev * (1 - k);
    out.push({ time: bars[i].time, value: Number(prev.toFixed(2)) });
  }
  return out;
}

/**
 * Wilder's Relative Strength Index (RSI) with default period 14.
 */
export function calcRSI(bars: OHLCVBar[], period = 14): SeriesPoint[] {
  if (bars.length < 2) return [];
  const out: SeriesPoint[] = [];
  let avgGain = 0;
  let avgLoss = 0;

  for (let i = 1; i < bars.length; i++) {
    const delta = bars[i].close - bars[i - 1].close;
    const gain = Math.max(0, delta);
    const loss = Math.max(0, -delta);

    if (i <= period) {
      avgGain += gain / period;
      avgLoss += loss / period;
    } else {
      avgGain = (avgGain * (period - 1) + gain) / period;
      avgLoss = (avgLoss * (period - 1) + loss) / period;
    }

    const rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
    const rsi = avgLoss === 0 ? 100 : 100 - 100 / (1 + rs);
    out.push({ time: bars[i].time, value: Number(rsi.toFixed(2)) });
  }
  return out;
}

/**
 * SuperTrend indicator (ATR period = 10, multiplier = 2 by default).
 */
export function calcSuperTrend(bars: OHLCVBar[], period = 10, multiplier = 2): SuperTrendPoint[] {
  if (bars.length === 0) return [];
  const trs: number[] = [];
  for (let i = 0; i < bars.length; i++) {
    if (i === 0) {
      trs.push(bars[i].high - bars[i].low);
    } else {
      const prevC = bars[i - 1].close;
      trs.push(Math.max(bars[i].high - bars[i].low, Math.abs(bars[i].high - prevC), Math.abs(bars[i].low - prevC)));
    }
  }

  let atr = trs[0];
  let upperBand = 0;
  let lowerBand = 0;
  let prevDir: 1 | -1 = 1;
  const out: SuperTrendPoint[] = [];

  for (let i = 0; i < bars.length; i++) {
    atr = i < period ? (atr * i + trs[i]) / (i + 1) : (atr * (period - 1) + trs[i]) / period;
    const hl2 = (bars[i].high + bars[i].low) / 2;
    const basicUpper = hl2 + multiplier * atr;
    const basicLower = hl2 - multiplier * atr;

    if (i === 0) {
      upperBand = basicUpper;
      lowerBand = basicLower;
    } else {
      const prevC = bars[i - 1].close;
      upperBand = basicUpper < upperBand || prevC > upperBand ? basicUpper : upperBand;
      lowerBand = basicLower > lowerBand || prevC < lowerBand ? basicLower : lowerBand;
    }

    let dir: 1 | -1 = prevDir;
    if (bars[i].close > upperBand) dir = 1;
    else if (bars[i].close < lowerBand) dir = -1;

    out.push({
      time: bars[i].time,
      value: Number((dir === 1 ? lowerBand : upperBand).toFixed(2)),
      direction: dir,
    });
    prevDir = dir;
  }

  return out;
}

