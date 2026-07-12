// Lightweight, dependency-free technical-analysis primitives.
// All functions are pure and operate on plain number[] candle series.

export const last = (a: number[]): number => a[a.length - 1];
export const avg = (a: number[]): number =>
  a.length === 0 ? 0 : a.reduce((s, v) => s + v, 0) / a.length;

export function sma(values: number[], period: number): number[] {
  const out: number[] = new Array(values.length).fill(NaN);
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= period) sum -= values[i - period];
    if (i >= period - 1) out[i] = sum / period;
  }
  return out;
}

export function ema(values: number[], period: number): number[] {
  const k = 2 / (period + 1);
  const out: number[] = new Array(values.length);
  if (values.length === 0) return out;
  let prev = values[0];
  out[0] = prev;
  for (let i = 1; i < values.length; i++) {
    prev = values[i] * k + prev * (1 - k);
    out[i] = prev;
  }
  return out;
}

// Wilder's RSI — returns the latest value (0-100).
export function rsi(closes: number[], period = 14): number {
  if (closes.length < period + 1) return 50;
  let gains = 0;
  let losses = 0;
  for (let i = 1; i <= period; i++) {
    const ch = closes[i] - closes[i - 1];
    if (ch >= 0) gains += ch;
    else losses -= ch;
  }
  let avgGain = gains / period;
  let avgLoss = losses / period;
  for (let i = period + 1; i < closes.length; i++) {
    const ch = closes[i] - closes[i - 1];
    const gain = ch > 0 ? ch : 0;
    const loss = ch < 0 ? -ch : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
  }
  if (avgLoss === 0) return 100;
  const rs = avgGain / avgLoss;
  return 100 - 100 / (1 + rs);
}

export function macd(closes: number[], fast = 12, slow = 26, signal = 9) {
  const emaFast = ema(closes, fast);
  const emaSlow = ema(closes, slow);
  const macdLine = closes.map((_, i) => emaFast[i] - emaSlow[i]);
  const signalLine = ema(macdLine, signal);
  const histogram = macdLine.map((v, i) => v - signalLine[i]);
  return {
    macd: last(macdLine),
    signal: last(signalLine),
    histogram: last(histogram),
    histogramPrev: histogram[histogram.length - 2] ?? last(histogram),
  };
}

export function bollinger(closes: number[], period = 20, mult = 2) {
  const slice = closes.slice(-period);
  const mean = avg(slice);
  const variance = avg(slice.map((v) => (v - mean) ** 2));
  const sd = Math.sqrt(variance);
  return {
    middle: mean,
    upper: mean + mult * sd,
    lower: mean - mult * sd,
    bandwidth: mean === 0 ? 0 : (4 * sd) / mean,
  };
}

// Wilder's ATR — average true range (latest value).
export function atr(highs: number[], lows: number[], closes: number[], period = 14): number {
  if (closes.length < period + 1) return avg(highs.map((h, i) => h - lows[i])) || 0;
  const trs: number[] = [];
  for (let i = 1; i < closes.length; i++) {
    trs.push(
      Math.max(
        highs[i] - lows[i],
        Math.abs(highs[i] - closes[i - 1]),
        Math.abs(lows[i] - closes[i - 1]),
      ),
    );
  }
  let a = avg(trs.slice(0, period));
  for (let i = period; i < trs.length; i++) {
    a = (a * (period - 1) + trs[i]) / period;
  }
  return a;
}

export function stochastic(highs: number[], lows: number[], closes: number[], kPeriod = 14, dPeriod = 3) {
  const kSeries: number[] = [];
  for (let i = kPeriod - 1; i < closes.length; i++) {
    const hh = Math.max(...highs.slice(i - kPeriod + 1, i + 1));
    const ll = Math.min(...lows.slice(i - kPeriod + 1, i + 1));
    kSeries.push(hh === ll ? 50 : ((closes[i] - ll) / (hh - ll)) * 100);
  }
  const dSeries = sma(kSeries, dPeriod);
  return { k: last(kSeries) || 50, d: last(dSeries) || 50 };
}

// Wilder's ADX / DI — trend strength (0-100) + directional indicators.
export function adx(highs: number[], lows: number[], closes: number[], period = 14) {
  const len = closes.length;
  if (len < period * 3) return { adx: 0, plusDI: 0, minusDI: 0 };
  const plusDM: number[] = [];
  const minusDM: number[] = [];
  const tr: number[] = [];
  for (let i = 1; i < len; i++) {
    const up = highs[i] - highs[i - 1];
    const down = lows[i - 1] - lows[i];
    plusDM.push(up > down && up > 0 ? up : 0);
    minusDM.push(down > up && down > 0 ? down : 0);
    tr.push(
      Math.max(
        highs[i] - lows[i],
        Math.abs(highs[i] - closes[i - 1]),
        Math.abs(lows[i] - closes[i - 1]),
      ),
    );
  }
  let trS = avg(tr.slice(0, period));
  let pS = avg(plusDM.slice(0, period));
  let mS = avg(minusDM.slice(0, period));
  const dx: number[] = [];
  for (let i = period; i < tr.length; i++) {
    trS = trS - trS / period + tr[i];
    pS = pS - pS / period + plusDM[i];
    mS = mS - mS / period + minusDM[i];
    const pDI = trS === 0 ? 0 : (pS / trS) * 100;
    const mDI = trS === 0 ? 0 : (mS / trS) * 100;
    const denom = pDI + mDI;
    dx.push(denom === 0 ? 0 : (Math.abs(pDI - mDI) / denom) * 100);
  }
  let adxVal = avg(dx.slice(0, period)) || 0;
  for (let i = period; i < dx.length; i++) {
    adxVal = (adxVal * (period - 1) + dx[i]) / period;
  }
  const pDIlast = trS === 0 ? 0 : (pS / trS) * 100;
  const mDIlast = trS === 0 ? 0 : (mS / trS) * 100;
  return { adx: adxVal, plusDI: pDIlast, minusDI: mDIlast };
}

// On-Balance Volume series — used to gauge volume-driven conviction.
export function obv(closes: number[], volumes: number[]): number[] {
  const out: number[] = [0];
  for (let i = 1; i < closes.length; i++) {
    const prev = out[i - 1];
    if (closes[i] > closes[i - 1]) out.push(prev + volumes[i]);
    else if (closes[i] < closes[i - 1]) out.push(prev - volumes[i]);
    else out.push(prev);
  }
  return out;
}

export function slope(values: number[], lookback = 10): number {
  if (values.length < lookback + 1) return 0;
  const a = values[values.length - 1 - lookback];
  const b = values[values.length - 1];
  if (a === 0) return 0;
  return (b - a) / Math.abs(a);
}

export function swingHigh(highs: number[], lookback = 20): number {
  return Math.max(...highs.slice(-lookback));
}
export function swingLow(lows: number[], lookback = 20): number {
  return Math.min(...lows.slice(-lookback));
}
