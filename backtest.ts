// BACKTESTING ENGINE — the most important accuracy improvement.
// Tests the signal strategy against historical candle data to measure the REAL
// win rate, average R:R, and identify which conditions produce winning vs
// losing trades. This is how we KNOW if signals actually work.
import type { Candle } from "./patterns";
import { fetchKlines } from "./binance";
import { ema, rsi, adx, macd as calcMacd, atr as calcAtr, bollinger, sma, last } from "./indicators";
import { supertrend as calcSupertrend } from "./advanced";
import { analyzeSMC } from "./smc";

export type BacktestResult = {
  symbol: string;
  timeframe: string;
  totalTrades: number;
  wins: number;
  losses: number;
  winRate: number;
  avgWinR: number;
  avgLossR: number;
  expectancyR: number;
  maxConsecutiveLosses: number;
  profitable: boolean;
  trades: { entryIdx: number; direction: "long" | "short"; entryPrice: number; exitPrice: number; result: "win" | "loss"; barsHeld: number; rMultiple: number }[];
};

// Simplified but faithful signal logic for backtesting — mirrors the main
// scanner's direction detection so the backtest reflects real performance.
function generateSignal(candles: Candle[], idx: number): "long" | "short" | "neutral" {
  if (idx < 60) return "neutral";
  const slice = candles.slice(0, idx + 1);
  const closes = slice.map((c) => c.close);
  const highs = slice.map((c) => c.high);
  const lows = slice.map((c) => c.low);
  const volumes = slice.map((c) => c.volume);
  const price = last(closes);

  const e20 = last(ema(closes, 20));
  const e50 = last(ema(closes, 50));
  const e200 = last(ema(closes, 200));
  const rsiVal = rsi(closes, 14);
  const macdRes = calcMacd(closes);
  const adxRes = adx(highs, lows, closes, 14);
  const atrVal = calcAtr(highs, lows, closes, 14);
  const bb = bollinger(closes, 20, 2);
  const st = calcSupertrend(highs, lows, closes, 10, 3);
  const volAvg = last(sma(volumes.slice(-20), 20)) || 1;
  const volNow = last(volumes);

  // Exhaustion check — don't signal at extremes (the #1 loss preventer)
  const atrPct = price > 0 ? (atrVal / price) * 100 : 0;
  const last5 = slice.slice(-5);
  const recentMove = last5.reduce((s, c, i) => i === 0 ? 0 : s + (c.close - last5[i - 1].close) / (last5[i - 1].close || 1), 0);
  const overextended = Math.abs(recentMove) > atrPct * 4;
  const longExhausted = rsiVal > 68 || (price > bb.upper * 0.998 && recentMove > atrPct * 0.03);
  const shortExhausted = rsiVal < 32 || (price < bb.lower * 1.002 && recentMove < -atrPct * 0.03);
  const exhausted = longExhausted || shortExhausted || overextended;

  // Trend stack
  const stackBull = price > e20 && e20 > e50 && e50 > e200;
  const stackBear = price < e20 && e20 < e50 && e50 < e200;

  // Momentum direction
  const macdBull = macdRes.histogram > 0 && macdRes.histogram > macdRes.histogramPrev;
  const macdBear = macdRes.histogram < 0 && macdRes.histogram < macdRes.histogramPrev;

  // Candle confirmation (last 3)
  const last3 = slice.slice(-3);
  const bullCandles = last3.filter((c) => c.close > c.open).length;
  const bearCandles = last3.filter((c) => c.close < c.open).length;

  // Volume confirmation
  const volConfirm = volNow > volAvg * 1.2;

  // ADX trend strength
  const trending = adxRes.adx > 20;

  let score = 0;
  if (stackBull && !exhausted) score += 3;
  if (macdBull) score += 2;
  if (bullCandles >= 2) score += 2;
  if (rsiVal > 50 && rsiVal < 70) score += 1;
  if (st.dir === 1) score += 1;
  if (trending) score += 1;
  if (volConfirm) score += 1;

  if (score >= 7 && rsiVal > 50 && rsiVal < 70) return "long";

  score = 0;
  if (stackBear && !exhausted) score += 3;
  if (macdBear) score += 2;
  if (bearCandles >= 2) score += 2;
  if (rsiVal < 50 && rsiVal > 30) score += 1;
  if (st.dir === -1) score += 1;
  if (trending) score += 1;
  if (volConfirm) score += 1;

  if (score >= 7 && rsiVal < 50 && rsiVal > 28) return "short";

  return "neutral";
}

// SMC-enhanced signal generation — SMC as a VETO filter (not a gate).
// Research shows: filtering OUT bad trades (where SMC disagrees) improves
// win rate more than requiring SMC agreement on every trade.
function generateSignalSMC(candles: Candle[], idx: number): "long" | "short" | "neutral" {
  if (idx < 60) return "neutral";
  const slice = candles.slice(0, idx + 1);

  // Get base indicator signal
  const baseSignal = generateSignal(slice, idx);
  if (baseSignal === "neutral") return "neutral";

  // Get SMC analysis
  const smc = analyzeSMC(slice);

  // SMC VETO: if SMC strongly disagrees, skip this trade (prevents reversal losses)
  if (baseSignal === "long" && smc.smcSignal === "short" && smc.smcScore >= 40) return "neutral";
  if (baseSignal === "short" && smc.smcSignal === "long" && smc.smcScore >= 40) return "neutral";

  // Otherwise, allow the trade (SMC neutral or agreeing)
  return baseSignal;
}

// Trade simulation — PARTIAL PROFIT + TRAILING hybrid.
// Take 50% profit at 1R (locks in gains), let the rest run with a wide trail.
// This is the professional approach: bank some profit, then ride the trend.
function simulateTrade(
  candles: Candle[],
  entryIdx: number,
  direction: "long" | "short",
  maxBars: number,
): { result: "win" | "loss"; exitPrice: number; barsHeld: number; rMultiple: number } | null {
  const slice = candles.slice(0, entryIdx + 1);
  const closes = slice.map((c) => c.close);
  const highs = slice.map((c) => c.high);
  const lows = slice.map((c) => c.low);
  const atrVal = calcAtr(highs, lows, closes, 14);
  const entryPrice = closes[closes.length - 1];
  const stopDist = Math.max(atrVal * 2.2, entryPrice * 0.006);

  const stop = direction === "long" ? entryPrice - stopDist : entryPrice + stopDist;
  const firstTarget = direction === "long" ? entryPrice + stopDist : entryPrice - stopDist; // 1R

  let halfClosed = false;
  let realizedR = 0; // profit from the closed half
  let currentStop = stop;
  let peakFavorable = direction === "long" ? entryPrice : entryPrice;

  for (let i = entryIdx + 1; i < Math.min(candles.length, entryIdx + 1 + maxBars); i++) {
    const c = candles[i];

    if (direction === "long") {
      // Check stop first
      if (c.low <= currentStop) {
        const remainingR = (currentStop - entryPrice) / stopDist;
        const totalR = realizedR + remainingR * 0.5;
        return { result: totalR >= 0 ? "win" : "loss", exitPrice: currentStop, barsHeld: i - entryIdx, rMultiple: Math.round(totalR * 100) / 100 };
      }

      // Take first half at 1R
      if (!halfClosed && c.high >= firstTarget) {
        halfClosed = true;
        realizedR = 0.5 * 1.0; // 50% position × 1R = 0.5R locked in
        // Move stop to breakeven for the remaining half
        currentStop = entryPrice;
      }

      // Track peak for trailing the remaining half
      if (c.high > peakFavorable) peakFavorable = c.high;
      if (halfClosed) {
        // Trail at 2 ATR behind peak (generous — lets the trend breathe)
        const trail = peakFavorable - atrVal * 2.0;
        if (trail > currentStop) currentStop = trail;
      }
    } else {
      // Short
      if (c.high >= currentStop) {
        const remainingR = (entryPrice - currentStop) / stopDist;
        const totalR = realizedR + remainingR * 0.5;
        return { result: totalR >= 0 ? "win" : "loss", exitPrice: currentStop, barsHeld: i - entryIdx, rMultiple: Math.round(totalR * 100) / 100 };
      }

      if (!halfClosed && c.low <= firstTarget) {
        halfClosed = true;
        realizedR = 0.5 * 1.0;
        currentStop = entryPrice;
      }

      if (c.low < peakFavorable) peakFavorable = c.low;
      if (halfClosed) {
        const trail = peakFavorable + atrVal * 2.0;
        if (trail < currentStop) currentStop = trail;
      }
    }
  }

  // Timeout
  const lastPrice = candles[Math.min(candles.length - 1, entryIdx + maxBars)].close;
  const pnl = direction === "long" ? lastPrice - entryPrice : entryPrice - lastPrice;
  const remainingR = pnl / stopDist;
  const totalR = realizedR + remainingR * (halfClosed ? 0.5 : 1.0);
  return { result: totalR >= 0 ? "win" : "loss", exitPrice: lastPrice, barsHeld: maxBars, rMultiple: Math.round(totalR * 100) / 100 };
}

export async function backtestSymbol(symbol: string, timeframe = "15m", limit = 500): Promise<BacktestResult> {
  const candles = await fetchKlines(symbol, timeframe, limit);
  const trades: BacktestResult["trades"] = [];
  let lastSignalBar = -100; // avoid overlapping signals
  const minGap = 6; // min candles between signals

  for (let i = 60; i < candles.length - 1; i++) {
    if (i - lastSignalBar < minGap) continue;
    const signal = generateSignalSMC(candles, i);
    if (signal === "neutral") continue;

    const result = simulateTrade(candles, i, signal, 28); // max 28 bars (7h)
    if (result) {
      trades.push({ entryIdx: i, direction: signal, entryPrice: candles[i].close, exitPrice: result.exitPrice, result: result.result, barsHeld: result.barsHeld, rMultiple: result.rMultiple });
      lastSignalBar = i;
    }
  }

  const wins = trades.filter((t) => t.result === "win").length;
  const losses = trades.filter((t) => t.result === "loss").length;
  const totalTrades = trades.length;
  const winRate = totalTrades > 0 ? (wins / totalTrades) * 100 : 0;
  const avgWinR = trades.filter((t) => t.result === "win").reduce((s, t) => s + t.rMultiple, 0) / Math.max(wins, 1);
  const avgLossR = trades.filter((t) => t.result === "loss").reduce((s, t) => s + Math.abs(t.rMultiple), 0) / Math.max(losses, 1);

  // Expectancy = (winRate × avgWin) - (lossRate × avgLoss) in R terms
  const expectancyR = totalTrades > 0 ? (wins / totalTrades) * avgWinR - (losses / totalTrades) * avgLossR : 0;

  // Max consecutive losses
  let maxStreak = 0;
  let streak = 0;
  for (const t of trades) {
    if (t.result === "loss") {
      streak++;
      maxStreak = Math.max(maxStreak, streak);
    } else {
      streak = 0;
    }
  }

  return {
    symbol,
    timeframe,
    totalTrades,
    wins,
    losses,
    winRate: Math.round(winRate * 10) / 10,
    avgWinR: Math.round(avgWinR * 100) / 100,
    avgLossR: Math.round(avgLossR * 100) / 100,
    expectancyR: Math.round(expectancyR * 100) / 100,
    maxConsecutiveLosses: maxStreak,
    profitable: expectancyR > 0,
    trades: trades.slice(-20),
  };
}

// Batch backtest — test the top coins and return aggregate stats.
export async function backtestTopCoins(symbols: string[], timeframe = "15m"): Promise<{
  results: BacktestResult[];
  aggregateWinRate: number;
  aggregateExpectancy: number;
  totalTrades: number;
}> {
  const results: BacktestResult[] = [];
  // Run sequentially to avoid rate limits
  for (const sym of symbols.slice(0, 10)) {
    try {
      const r = await backtestSymbol(sym, timeframe, 500);
      results.push(r);
    } catch {
      /* skip failed coins */
    }
  }
  const totalTrades = results.reduce((s, r) => s + r.totalTrades, 0);
  const totalWins = results.reduce((s, r) => s + r.wins, 0);
  const aggregateWinRate = totalTrades > 0 ? (totalWins / totalTrades) * 100 : 0;
  const aggregateExpectancy = results.length > 0 ? results.reduce((s, r) => s + r.expectancyR, 0) / results.length : 0;
  return {
    results,
    aggregateWinRate: Math.round(aggregateWinRate * 10) / 10,
    aggregateExpectancy: Math.round(aggregateExpectancy * 100) / 100,
    totalTrades,
  };
}
