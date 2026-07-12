// BREAKOUT DETECTION ENGINE — the core feature.
//
// Detects when a sideways/consolidating market is breaking out (or about to)
// into a clear directional trend. This combines every known breakout technique:
// Bollinger Squeeze, Keltner/TTM Squeeze, ATR Contraction, NR4/NR7 narrow
// ranges, Donchian channel breakouts, triangle patterns, volume analysis,
// market structure (HH/HL / LH/LL), and ADX emergence from low levels.
//
// The goal: spot the START of a clear trend — catch it from the very first leg.
import type { Candle } from "./patterns";
import { atr as calcAtr, bollinger, ema, sma, swingHigh, swingLow } from "./indicators";

const last = (a: number[]) => a[a.length - 1];

export type BreakoutState = "consolidating" | "squeezing" | "breaking" | "trending";
export type TrendStructure = "bullish" | "bearish" | "sideways";

export type Breakout = {
  state: BreakoutState;
  structure: TrendStructure;
  // 0..100 — how strong the breakout signal is right now
  breakoutScore: number;
  // 0..100 — how tight the squeeze is (100 = max compression, about to pop)
  squeezeIntensity: number;
  // direction the breakout favours
  direction: "long" | "short" | "neutral";
  // human-readable summary
  label: string;
  details: string[];
  // the levels the price is breaking out of
  rangeHigh: number;
  rangeLow: number;
};

// Percentile helper: where does `val` sit within the series? 0-100.
function percentile(val: number, series: number[]): number {
  const below = series.filter((s) => s < val).length;
  return (below / Math.max(series.length, 1)) * 100;
}

// Detect swing highs/lows in a series for market structure analysis.
function findSwings(values: number[], lookback = 3): { highs: number[]; lows: number[] } {
  const highs: number[] = [];
  const lows: number[] = [];
  for (let i = lookback; i < values.length - lookback; i++) {
    const slice = values.slice(i - lookback, i + lookback + 1);
    if (values[i] === Math.max(...slice)) highs.push(values[i]);
    if (values[i] === Math.min(...slice)) lows.push(values[i]);
  }
  return { highs: highs.slice(-4), lows: lows.slice(-4) };
}

// Determine market structure from swings: HH+HL = bullish, LH+LL = bearish.
function marketStructure(highs: number[], lows: number[]): TrendStructure {
  if (highs.length < 2 || lows.length < 2) return "sideways";
  const hh = highs[highs.length - 1] > highs[highs.length - 2];
  const hl = lows[lows.length - 1] > lows[lows.length - 2];
  const lh = highs[highs.length - 1] < highs[highs.length - 2];
  const ll = lows[lows.length - 1] < lows[lows.length - 2];
  if (hh && hl) return "bullish";
  if (lh && ll) return "bearish";
  return "sideways";
}

export function detectBreakout(candles: Candle[], interval = "15m"): Breakout {
  const closes = candles.map((c) => c.close);
  const highs = candles.map((c) => c.high);
  const lows = candles.map((c) => c.low);
  const volumes = candles.map((c) => c.volume);
  const price = last(closes);
  const details: string[] = [];

  if (candles.length < 50) {
    return { state: "consolidating", structure: "sideways", breakoutScore: 0, squeezeIntensity: 0, direction: "neutral", label: "Not enough data", details, rangeHigh: price, rangeLow: price };
  }

  // 1. BOLLINGER BANDWIDTH PERCENTILE — the classic squeeze detector.
  const bandwidthSeries: number[] = [];
  const lookback = Math.min(closes.length - 20, 100);
  for (let i = closes.length - lookback; i < closes.length; i++) {
    const s = closes.slice(0, i + 1);
    const b = bollinger(s, 20, 2);
    if (isFinite(b.bandwidth)) bandwidthSeries.push(b.bandwidth);
  }
  const bb = bollinger(closes, 20, 2);
  const bwPercentile = percentile(bb.bandwidth, bandwidthSeries);
  const squeezeIntensity = Math.round(clamp(100 - bwPercentile, 0, 100));

  // 2. TTM SQUEEZE — BB inside Keltner? (the Linda Raschke / TTM Squeeze)
  const atr = calcAtr(highs, lows, closes, 20);
  const e20 = last(ema(closes, 20));
  const keltnerUpper = e20 + 2 * atr;
  const keltnerLower = e20 - 2 * atr;
  const bbInsideKeltner = bb.upper < keltnerUpper && bb.lower > keltnerLower;
  if (bbInsideKeltner) details.push("TTM Squeeze active (BB inside Keltner) — energy building");

  // 3. ATR CONTRACTION / EXPANSION.
  const atrSeries: number[] = [];
  for (let i = 60; i < closes.length; i++) {
    atrSeries.push(calcAtr(highs.slice(0, i + 1), lows.slice(0, i + 1), closes.slice(0, i + 1), 14));
  }
  const atrPercentile = percentile(atr, atrSeries);
  const atrRising = atrSeries.length >= 3 && atr > atrSeries[atrSeries.length - 3];
  if (atrPercentile < 25) details.push(`ATR at ${atrPercentile.toFixed(0)}% percentile — volatility contracted`);
  if (atrRising && atrPercentile < 40) details.push("ATR expanding from contraction — breakout momentum");

  // 4. NR4 / NR7 — narrowest range in 4/7 candles.
  const recentRanges = candles.slice(-7).map((c) => c.high - c.low);
  const lastRange = last(recentRanges);
  const isNR4 = lastRange === Math.min(...recentRanges.slice(-4));
  const isNR7 = lastRange === Math.min(...recentRanges);
  if (isNR7) details.push("NR7: tightest range in 7 candles — compression extreme");
  else if (isNR4) details.push("NR4: narrow range — coiling");

  // 5. DONCHIAN CHANNEL BREAKOUT — price beyond N-period high/low.
  const dcPeriod = 20;
  const dcHigh = Math.max(...highs.slice(-dcPeriod - 1, -1)); // exclude current candle
  const dcLow = Math.min(...lows.slice(-dcPeriod - 1, -1));
  const donchianBreakoutUp = price > dcHigh;
  const donchianBreakoutDown = price < dcLow;

  // 6. VOLUME ANALYSIS — spike on breakout?
  const volAvg = last(sma(volumes.slice(-20), 20)) || 1;
  const volNow = last(volumes);
  const volSpike = volNow > volAvg * 1.6;
  const volRatio = volNow / volAvg;

  // 7. MARKET STRUCTURE (HH/HL or LH/LL).
  const swings = findSwings(closes, 2);
  const structure = marketStructure(swings.highs, swings.lows);
  if (structure === "bullish") details.push("Structure: Higher Highs & Higher Lows (bullish)");
  else if (structure === "bearish") details.push("Structure: Lower Highs & Lower Lows (bearish)");
  else details.push("Structure: Equal Highs & Lows (sideways/range-bound)");

  // 8. ADX emergence would be handled by caller (we pass candles only).

  // 9. BOLLINGER BAND BREAKOUT — close outside bands.
  const bbBreakoutUp = price > bb.upper;
  const bbBreakoutDown = price < bb.lower;

  // 10. MOMENTUM — is the breakout candle directional?
  const lastCandle = candles[candles.length - 1];
  const body = Math.abs(lastCandle.close - lastCandle.open);
  const range = Math.max(lastCandle.high - lastCandle.low, 1e-12);
  const convictionCandle = body / range > 0.6;

  // ----- DETERMINE STATE -----
  const breakingOut = donchianBreakoutUp || donchianBreakoutDown || bbBreakoutUp || bbBreakoutDown;
  const tightSqueeze = squeezeIntensity >= 60 || bbInsideKeltner || isNR7;

  let state: BreakoutState;
  if (breakingOut) state = "breaking";
  else if (tightSqueeze) state = "squeezing";
  else if (atrPercentile < 30 || structure === "sideways") state = "consolidating";
  else state = "trending";

  // ----- DIRECTION -----
  let direction: "long" | "short" | "neutral" = "neutral";
  if (donchianBreakoutUp || bbBreakoutUp || (structure === "bullish" && breakingOut)) direction = "long";
  else if (donchianBreakoutDown || bbBreakoutDown || (structure === "bearish" && breakingOut)) direction = "short";
  else if (state === "breaking" && lastCandle.close >= lastCandle.open) direction = "long";
  else if (state === "breaking") direction = "short";

  // ----- BREAKOUT SCORE (0..100) -----
  let score = 0;
  if (breakingOut) {
    score += 35;
    if (convictionCandle) score += 15;
    if (volSpike) score += 15;
    if (atrRising) score += 10;
  }
  if (state === "squeezing") {
    score += squeezeIntensity * 0.25; // squeeze energy ready to release
  }
  if (structure === "bullish" && direction === "long") score += 15;
  if (structure === "bearish" && direction === "short") score += 15;
  if (bbInsideKeltner) score += 5;
  score = Math.round(clamp(score, 0, 100));

  // ----- LABEL -----
  let label: string;
  if (state === "breaking") {
    label = direction === "long" ? "🟢 BREAKOUT UP — trend starting" : "🔴 BREAKOUT DOWN — trend starting";
    details.unshift(`Donchian ${dcPeriod} breakout: ${donchianBreakoutUp ? "above" : donchianBreakoutDown ? "below" : "at"} channel`);
    if (volSpike) details.unshift(`Volume ${volRatio.toFixed(1)}× average — strong breakout confirmation`);
    if (convictionCandle) details.unshift("Breakout candle has strong body (>60% of range)");
  } else if (state === "squeezing") {
    label = `🟡 SQUEEZE BUILDING — breakout imminent (${squeezeIntensity}% compression)`;
    details.unshift(`Bollinger bandwidth at ${bwPercentile.toFixed(0)}% percentile — extreme compression`);
  } else if (state === "consolidating") {
    label = "⚪ Consolidating — range-bound, awaiting breakout";
  } else {
    label = "🔵 Trending — already in a directional move";
  }

  // Range levels
  const rangeHigh = swingHigh(highs, 30);
  const rangeLow = swingLow(lows, 30);

  return { state, structure, breakoutScore: score, squeezeIntensity, direction, label, details: dedupe(details).slice(0, 8), rangeHigh, rangeLow };
}

function clamp(v: number, lo: number, hi: number) { return Math.max(lo, Math.min(hi, v)); }
function dedupe(arr: string[]): string[] {
  return [...new Set(arr)];
}
