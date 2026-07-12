// Advanced, dependency-free indicators — the "A→Z" toolkit (Ichimoku,
// Supertrend, VWAP, CCI, Williams %R, Parabolic SAR, MFI, Aroon, TRIX,
// Keltner, Heikin-Ashi, pivots & Fibonacci) used by the confluence engine.
import type { Candle } from "./patterns";
import { atr as calcAtr, ema, sma } from "./indicators";

const last = (a: number[]) => a[a.length - 1];

export function supertrend(highs: number[], lows: number[], closes: number[], period = 10, mult = 3) {
  const len = closes.length;
  const atrSeries = atrSeriesOf(highs, lows, closes, period);
  const upper: number[] = new Array(len).fill(NaN);
  const lower: number[] = new Array(len).fill(NaN);
  const st: number[] = new Array(len).fill(NaN);
  let dir = 1; // 1 up (bull), -1 down (bear)
  for (let i = 0; i < len; i++) {
    if (isNaN(atrSeries[i])) continue;
    const mid = (highs[i] + lows[i]) / 2;
    const bUpper = mid + mult * atrSeries[i];
    const bLower = mid - mult * atrSeries[i];
    const prevUpper = i > 0 ? upper[i - 1] : bUpper;
    const prevLower = i > 0 ? lower[i - 1] : bLower;
    upper[i] = bUpper < prevUpper || prevUpper < closes[i - 1] ? bUpper : prevUpper;
    lower[i] = bLower > prevLower || prevLower > closes[i - 1] ? bLower : prevLower;
    if (dir === 1 && closes[i] < lower[i]) dir = -1;
    else if (dir === -1 && closes[i] > upper[i]) dir = 1;
    st[i] = dir === 1 ? lower[i] : upper[i];
  }
  return { value: last(st), dir, trend: dir === 1 ? "bull" : "bear" };
}

function atrSeriesOf(highs: number[], lows: number[], closes: number[], period: number): number[] {
  const tr: number[] = [];
  for (let i = 1; i < closes.length; i++) {
    tr.push(Math.max(highs[i] - lows[i], Math.abs(highs[i] - closes[i - 1]), Math.abs(lows[i] - closes[i - 1])));
  }
  const out: number[] = new Array(closes.length).fill(NaN);
  if (tr.length < period) return out;
  let a = sma(tr.slice(0, period), period)[period - 1];
  out[period] = a;
  for (let i = period + 1; i < closes.length; i++) {
    a = (a * (period - 1) + tr[i - 1]) / period;
    out[i] = a;
  }
  return out;
}

export function ichimoku(highs: number[], lows: number[], closes: number[]) {
  const len = closes.length;
  const half = (i: number, p: number) => {
    if (i < p - 1) return NaN;
    const hh = Math.max(...highs.slice(i - p + 1, i + 1));
    const ll = Math.min(...lows.slice(i - p + 1, i + 1));
    return (hh + ll) / 2;
  };
  const tenkan = (i: number) => half(i, 9);
  const kijun = (i: number) => half(i, 26);
  const spanB = (i: number) => half(i, 52);
  const i = len - 1;
  const t = tenkan(i);
  const k = kijun(i);
  const senA = (t + k) / 2;
  // Current cloud = values projected 26 bars ago (Kumo shifted forward).
  const j = Math.max(0, i - 26);
  const cloudA = (tenkan(j) + kijun(j)) / 2;
  const cloudB = spanB(j);
  const cloudTop = Math.max(cloudA, cloudB);
  const cloudBottom = Math.min(cloudA, cloudB);
  const price = closes[i];
  let color: "bull" | "bear" = "bear";
  if (cloudA > cloudB) color = "bull";
  const bias: "bull" | "bear" | "neutral" =
    price > cloudTop && t > k ? "bull" : price < cloudBottom && t < k ? "bear" : "neutral";
  return { tenkan: t, kijun: k, senkouA: cloudA, senkouB: cloudB, cloudTop, cloudBottom, color, bias };
}

// Session-based VWAP — resets daily (96 candles on 15m = 24h).
// FIX: Previously computed over ALL 200 candles (50 hours), making it
// meaningless. Now uses the last 96 candles for a proper daily VWAP.
export function vwap(highs: number[], lows: number[], closes: number[], volumes: number[], sessionLength = 96): number {
  const start = Math.max(0, closes.length - sessionLength);
  let pv = 0;
  let vol = 0;
  for (let i = start; i < closes.length; i++) {
    const tp = (highs[i] + lows[i] + closes[i]) / 3;
    pv += tp * volumes[i];
    vol += volumes[i];
  }
  return vol === 0 ? last(closes) : pv / vol;
}

export function cci(highs: number[], lows: number[], closes: number[], period = 20): number {
  if (closes.length < period) return 0;
  const tp = closes.map((_, i) => (highs[i] + lows[i] + closes[i]) / 3);
  const slice = tp.slice(-period);
  const mean = slice.reduce((s, v) => s + v, 0) / period;
  const md = slice.reduce((s, v) => s + Math.abs(v - mean), 0) / period;
  if (md === 0) return 0;
  return (last(tp) - mean) / (0.015 * md);
}

export function williamsR(highs: number[], lows: number[], closes: number[], period = 14): number {
  if (closes.length < period) return -50;
  const hh = Math.max(...highs.slice(-period));
  const ll = Math.min(...lows.slice(-period));
  if (hh === ll) return -50;
  return ((hh - last(closes)) / (hh - ll)) * -100;
}

export function psar(highs: number[], lows: number[], closes: number[], step = 0.02, max = 0.2) {
  const len = closes.length;
  if (len < 2) return { value: last(closes), dir: 1 as const };
  let sar = lows[0];
  let ep = highs[0];
  let af = step;
  let dir: 1 | -1 = 1; // 1 up
  let prev = sar;
  for (let i = 1; i < len; i++) {
    sar = prev + af * (ep - prev);
    if (dir === 1) {
      if (lows[i] < sar) {
        dir = -1;
        sar = ep;
        ep = lows[i];
        af = step;
      } else {
        if (highs[i] > ep) {
          ep = highs[i];
          af = Math.min(af + step, max);
        }
      }
    } else {
      if (highs[i] > sar) {
        dir = 1;
        sar = ep;
        ep = highs[i];
        af = step;
      } else {
        if (lows[i] < ep) {
          ep = lows[i];
          af = Math.min(af + step, max);
        }
      }
    }
    prev = sar;
  }
  return { value: sar, dir };
}

export function mfi(highs: number[], lows: number[], closes: number[], volumes: number[], period = 14): number {
  if (closes.length < period + 1) return 50;
  const tp = closes.map((_, i) => (highs[i] + lows[i] + closes[i]) / 3);
  let pos = 0;
  let neg = 0;
  for (let i = closes.length - period; i < closes.length; i++) {
    const rmf = tp[i] * volumes[i];
    if (tp[i] > tp[i - 1]) pos += rmf;
    else if (tp[i] < tp[i - 1]) neg += rmf;
  }
  if (neg === 0) return 100;
  const mr = pos / neg;
  return 100 - 100 / (1 + mr);
}

export function aroon(highs: number[], lows: number[], period = 25) {
  if (highs.length < period) return { up: 0, down: 0, osc: 0 };
  const recentH = highs.slice(-period - 1);
  const recentL = lows.slice(-period - 1);
  const hiIdx = recentH.indexOf(Math.max(...recentH));
  const loIdx = recentL.indexOf(Math.min(...recentL));
  const up = ((period - hiIdx) / period) * 100;
  const down = ((period - loIdx) / period) * 100;
  return { up, down, osc: up - down };
}

export function trix(closes: number[], period = 15): number {
  if (closes.length < period * 3 + 1) return 0;
  const e1 = ema(closes, period);
  const e2 = ema(e1, period);
  const e3 = ema(e2, period);
  const a = e3[e3.length - 2];
  const b = last(e3);
  if (a === 0) return 0;
  return ((b - a) / a) * 100;
}

export function keltner(closes: number[], highs: number[], lows: number[], period = 20, mult = 2) {
  const mid = last(ema(closes, period));
  const a = calcAtr(highs, lows, closes, period);
  return { middle: mid, upper: mid + mult * a, lower: mid - mult * a, atr: a };
}

export function heikinAshi(candles: Candle[]): Candle[] {
  const out: Candle[] = [];
  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    const close = (c.open + c.high + c.low + c.close) / 4;
    const open = i === 0 ? (c.open + c.close) / 2 : (out[i - 1].open + out[i - 1].close) / 2;
    const high = Math.max(c.high, open, close);
    const low = Math.min(c.low, open, close);
    out.push({ time: c.time, open, high, low, close, volume: c.volume });
  }
  return out;
}

export function pivotPoints(high: number, low: number, close: number) {
  const pp = (high + low + close) / 3;
  const r1 = 2 * pp - low;
  const s1 = 2 * pp - high;
  const r2 = pp + (high - low);
  const s2 = pp - (high - low);
  const r3 = high + 2 * (pp - low);
  const s3 = low - 2 * (high - pp);
  return { pp, r1, r2, r3, s1, s2, s3 };
}

// Fibonacci extension levels for take-profit targets (ratios of the risk).
export function fibTargets(entry: number, sl: number, direction: "long" | "short") {
  const risk = Math.abs(entry - sl);
  const ratios = [1, 1.272, 1.414, 1.618, 2, 2.618];
  const out: { ratio: number; price: number }[] = [];
  for (const r of ratios) {
    out.push({
      ratio: r,
      price: direction === "long" ? entry + risk * r : entry - risk * r,
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// WORLD-CLASS INDICATOR EXPANSION — the "every technique" arsenal.
// ---------------------------------------------------------------------------

// Connors RSI — composite of RSI(3), RSI(streak), percent-rank.
export function connorsRsi(closes: number[], period = 3): number {
  if (closes.length < period + 10) return 50;
  const rsi3 = rsiSimple(closes, period);
  // streak RSI
  const streaks: number[] = [0];
  for (let i = 1; i < closes.length; i++) {
    if (closes[i] > closes[i - 1]) streaks.push(streaks[i - 1] >= 0 ? streaks[i - 1] + 1 : 1);
    else if (closes[i] < closes[i - 1]) streaks.push(streaks[i - 1] <= 0 ? streaks[i - 1] - 1 : -1);
    else streaks.push(streaks[i - 1]);
  }
  const streakRsi = rsiSimple(streaks, 2);
  // percent rank of latest return
  const returns = closes.map((c, i) => (i > 0 ? (c - closes[i - 1]) / closes[i - 1] : 0));
  const lookback = returns.slice(-100);
  const cur = returns[returns.length - 1] ?? 0;
  const rank = (lookback.filter((r) => r <= cur).length / Math.max(lookback.length, 1)) * 100;
  return (rsi3 + streakRsi + rank) / 3;
}
function rsiSimple(closes: number[], period: number): number {
  if (closes.length < period + 1) return 50;
  let gains = 0, losses = 0;
  for (let i = 1; i <= period; i++) {
    const ch = closes[i] - closes[i - 1];
    if (ch >= 0) gains += ch; else losses -= ch;
  }
  if (losses === 0) return 100;
  return 100 - 100 / (1 + gains / losses);
}

// Vortex Indicator — VI+ / VI-
export function vortex(highs: number[], lows: number[], closes: number[], period = 14) {
  const len = closes.length;
  if (len < period + 1) return { vip: 1, vim: 1 };
  let trSum = 0, vmPlus = 0, vmMinus = 0;
  for (let i = len - period; i < len; i++) {
    const tr = Math.max(highs[i] - lows[i], Math.abs(highs[i] - closes[i - 1]), Math.abs(lows[i] - closes[i - 1]));
    trSum += tr;
    vmPlus += Math.abs(highs[i] - lows[i - 1]);
    vmMinus += Math.abs(lows[i] - highs[i - 1]);
  }
  return { vip: trSum === 0 ? 1 : vmPlus / trSum, vim: trSum === 0 ? 1 : vmMinus / trSum };
}

// Chande Momentum Oscillator
export function cmo(closes: number[], period = 14): number {
  if (closes.length < period + 1) return 0;
  let su = 0, sd = 0;
  for (let i = closes.length - period; i < closes.length; i++) {
    const ch = closes[i] - closes[i - 1];
    if (ch >= 0) su += ch; else sd += -ch;
  }
  const denom = su + sd;
  return denom === 0 ? 0 : ((su - sd) / denom) * 100;
}

// Accumulation/Distribution Line (latest value)
export function accumulationDist(highs: number[], lows: number[], closes: number[], volumes: number[]): number {
  let ad = 0;
  for (let i = 0; i < closes.length; i++) {
    const range = highs[i] - lows[i];
    const mfm = range === 0 ? 0 : ((closes[i] - lows[i]) - (highs[i] - closes[i])) / range;
    ad += mfm * volumes[i];
  }
  return ad;
}

// Chaikin Money Flow
export function cmf(highs: number[], lows: number[], closes: number[], volumes: number[], period = 20): number {
  if (closes.length < period) return 0;
  let mfvol = 0, vol = 0;
  for (let i = closes.length - period; i < closes.length; i++) {
    const range = highs[i] - lows[i];
    const mfm = range === 0 ? 0 : ((closes[i] - lows[i]) - (highs[i] - closes[i])) / range;
    mfvol += mfm * volumes[i];
    vol += volumes[i];
  }
  return vol === 0 ? 0 : mfvol / vol;
}

// Know Sure Thing (KST)
export function kst(closes: number[]): number {
  if (closes.length < 80) return 0;
  const roc = (p: number) => {
    const arr = closes.map((c, i) => (i >= p ? ((c - closes[i - p]) / closes[i - p]) * 100 : 0));
    return sma(arr, 10);
  };
  const r1 = roc(10), r2 = roc(15), r3 = roc(20), r4 = roc(30);
  const i = closes.length - 1;
  const k = r1[i] * 1 + r2[i] * 2 + r3[i] * 3 + r4[i] * 4;
  return k;
}

// Triple EMA (TEMA)
export function tema(closes: number[], period = 20): number {
  const e1 = ema(closes, period);
  const e2 = ema(e1, period);
  const e3 = ema(e2, period);
  return 3 * (last(e1) - last(e2)) + last(e3);
}

// Fisher Transform
export function fisherTransform(highs: number[], lows: number[], period = 9): number {
  if (highs.length < period) return 0;
  const mid = (highs[highs.length - 1] + lows[lows.length - 1]) / 2;
  const hh = Math.max(...highs.slice(-period));
  const ll = Math.min(...lows.slice(-period));
  const val = hh === ll ? 0 : (2 / 3) * ((mid - ll) / (hh - ll) - 0.5);
  const clamped = Math.max(-0.99, Math.min(0.99, val));
  return 0.5 * Math.log((1 + clamped) / (1 - clamped));
}

// Detrended Price Oscillator
export function dpo(closes: number[], period = 20): number {
  if (closes.length < period + 1) return 0;
  const shift = Math.floor(period / 2) + 1;
  const sliced = closes.slice(-(period + shift));
  const smaVal = sma(closes.slice(0, -shift), period);
  return sliced[sliced.length - 1] - smaVal[smaVal.length - 1];
}

// Ultimate Oscillator
export function ultimateOscillator(highs: number[], lows: number[], closes: number[]): number {
  const len = closes.length;
  if (len < 28) return 50;
  const bp: number[] = [], tr: number[] = [];
  for (let i = 1; i < len; i++) {
    bp.push(closes[i] - Math.min(lows[i], closes[i - 1]));
    tr.push(Math.max(highs[i], closes[i - 1]) - Math.min(lows[i], closes[i - 1]));
  }
  const sum7 = bp.slice(-7).reduce((a, b) => a + b, 0) / tr.slice(-7).reduce((a, b) => a + b, 1);
  const sum14 = bp.slice(-14).reduce((a, b) => a + b, 0) / tr.slice(-14).reduce((a, b) => a + b, 1);
  const sum28 = bp.slice(-28).reduce((a, b) => a + b, 0) / tr.slice(-28).reduce((a, b) => a + b, 1);
  return 100 * ((4 * sum7 + 2 * sum14 + sum28) / 7);
}

// Ease of Movement
export function easeOfMovement(highs: number[], lows: number[], volumes: number[], period = 14): number {
  if (highs.length < 2) return 0;
  const emvs: number[] = [];
  for (let i = 1; i < highs.length; i++) {
    const mv = ((highs[i] + lows[i]) / 2 - (highs[i - 1] + lows[i - 1]) / 2);
    const br = volumes[i] > 0 ? (highs[i] - lows[i]) / (volumes[i] / 1e9) : 1;
    emvs.push(br === 0 ? 0 : mv / br);
  }
  return sma(emvs, Math.min(period, emvs.length))[emvs.length - 1] ?? 0;
}

// McGinley Dynamic
export function mcginley(closes: number[], period = 14): number {
  if (closes.length < 2) return closes[0] ?? 0;
  let md = closes[0];
  for (let i = 1; i < closes.length; i++) {
    md = md + (closes[i] - md) / (period * Math.pow(closes[i] / md, 4));
  }
  return md;
}

// T3 Tillson
export function t3(closes: number[], period = 5, vfactor = 0.7): number {
  const e1 = ema(closes, period);
  const e2 = ema(e1, period);
  const e3 = ema(e2, period);
  const e4 = ema(e3, period);
  const e5 = ema(e4, period);
  const e6 = ema(e5, period);
  const c1 = -vfactor * vfactor * vfactor;
  const c2 = 3 * vfactor * vfactor + 3 * vfactor * vfactor * vfactor;
  const c3 = -6 * vfactor * vfactor - 3 * vfactor - 3 * vfactor * vfactor * vfactor;
  const c4 = 1 + 3 * vfactor + vfactor * vfactor * vfactor + 3 * vfactor * vfactor;
  return c1 * last(e6) + c2 * last(e5) + c3 * last(e4) + c4 * last(e3);
}

// ---------------------------------------------------------------------------
// SMART REGIME / STRATEGY SELECTION SYSTEM
// Detects current market conditions and returns the optimal strategy profile
// (which indicator families to weight higher). This is the "pick-and-choose"
// brain: trending markets → trend-following; ranging → mean-reversion; etc.
// ---------------------------------------------------------------------------

export type Regime = "trending" | "ranging" | "volatile" | "transitional";
export type StrategyProfile = {
  regime: Regime;
  label: string;
  description: string;
  // multiplier applied to indicator family weights
  trendWeight: number;
  momentumWeight: number;
  meanRevWeight: number;
  volumeWeight: number;
};

export function detectRegime(
  closes: number[],
  adxVal: number,
  bbBandwidth: number,
  atrPct: number,
): StrategyProfile {
  // ATR percentile vs recent (volatility expansion?)
  const recent = closes.slice(-50);
  const ret = recent.map((c, i) => (i > 0 ? Math.abs(c - recent[i - 1]) / recent[i - 1] : 0));
  const avgRet = ret.reduce((s, v) => s + v, 0) / Math.max(ret.length, 1);
  const volExpansion = atrPct > avgRet * 100 * 1.6;

  let regime: Regime;
  if (adxVal >= 25 && bbBandwidth > 2) regime = "trending";
  else if (adxVal >= 22) regime = volExpansion ? "volatile" : "trending";
  else if (bbBandwidth < 1.5 && adxVal < 20) regime = "ranging";
  else regime = "transitional";

  switch (regime) {
    case "trending":
      return {
        regime,
        label: "Trending — Trend-Following Mode",
        description: "Strong directional move detected. Trend indicators (EMA, Supertrend, ADX, PSAR, Ichimoku) are weighted highest. Ride the trend.",
        trendWeight: 1.5, momentumWeight: 1.1, meanRevWeight: 0.5, volumeWeight: 1.0,
      };
    case "ranging":
      return {
        regime,
        label: "Ranging — Mean-Reversion Mode",
        description: "Sideways/consolidating market. Oscillators (RSI, Stochastic, Bollinger, Williams %R, CCI) are weighted highest. Fade extremes.",
        trendWeight: 0.55, momentumWeight: 1.0, meanRevWeight: 1.55, volumeWeight: 0.9,
      };
    case "volatile":
      return {
        regime,
        label: "Volatile — Momentum + Volatility Mode",
        description: "High volatility expansion. Momentum & volume (MACD, MFI, OBV, ATR-based) weighted highest. Trade breakouts with caution.",
        trendWeight: 1.0, momentumWeight: 1.4, meanRevWeight: 0.7, volumeWeight: 1.3,
      };
    case "transitional":
    default:
      return {
        regime,
        label: "Transitional — Balanced Mode",
        description: "Market is shifting. All indicator families weighted evenly; require extra confluence before acting.",
        trendWeight: 1.0, momentumWeight: 1.0, meanRevWeight: 1.0, volumeWeight: 1.0,
      };
  }
}
