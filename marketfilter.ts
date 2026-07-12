// BTC MARKET FILTER — the most important loss-prevention layer.
// Crypto altcoins are HIGHLY correlated to BTC. If BTC is bearish, almost all
// alts dump regardless of their individual indicators. This module fetches
// BTC's trend and provides a market-wide direction filter.
import { fetchKlines } from "./binance";
import { cached } from "./cache";
import { ema, rsi, adx, last } from "./indicators";

export type MarketBias = {
  btcTrend: "bull" | "bear" | "neutral";
  btcRsi: number;
  btcAdx: number;
  // Whether a long altcoin signal is safe right now
  longsSafe: boolean;
  // Whether a short altcoin signal is safe right now
  shortsSafe: boolean;
  summary: string;
  warning: string | null;
};

async function computeMarketBias(): Promise<MarketBias> {
  let btcTrend: "bull" | "bear" | "neutral" = "neutral";
  let btcRsi = 50;
  let btcAdx = 0;
  let summary = "Market neutral";
  let warning: string | null = null;

  try {
    const candles = await fetchKlines("BTCUSDT", "1h", 100);
    if (candles.length < 50) throw new Error("not enough data");

    const closes = candles.map((c) => c.close);
    const highs = candles.map((c) => c.high);
    const lows = candles.map((c) => c.low);
    const price = last(closes);
    const e20 = last(ema(closes, 20));
    const e50 = last(ema(closes, 50));
    btcRsi = rsi(closes, 14);
    btcAdx = adx(highs, lows, closes, 14).adx;

    // BTC trend from EMA structure
    const above20 = price > e20;
    const above50 = price > e50;
    const emaBull = e20 > e50;

    if (above20 && above50 && emaBull) {
      btcTrend = "bull";
      summary = "BTC bullish — market supports long positions";
    } else if (!above20 && !above50 && !emaBull) {
      btcTrend = "bear";
      summary = "BTC bearish — market favors shorts / avoid longs";
      warning = "⚠ BTC is bearish on 1H — most altcoin LONG signals will fail. Only consider SHORT signals.";
    } else {
      btcTrend = "neutral";
      summary = "BTC mixed/sideways — trade with caution, smaller sizes";
      warning = "⚠ BTC is range-bound — lower confidence in all directional signals.";
    }

    // If BTC is extremely overbought/oversold, add a warning
    if (btcRsi > 75) {
      warning = "⚠ BTC extremely overbought (RSI " + btcRsi.toFixed(0) + ") — expect a pullback. Avoid new longs.";
    } else if (btcRsi < 25) {
      warning = "⚠ BTC extremely oversold (RSI " + btcRsi.toFixed(0) + ") — expect a bounce. Avoid new shorts.";
    }
  } catch {
    summary = "Market data unavailable";
    warning = null;
  }

  return {
    btcTrend,
    btcRsi: Math.round(btcRsi),
    btcAdx: Math.round(btcAdx),
    longsSafe: btcTrend !== "bear",
    shortsSafe: btcTrend !== "bull",
    summary,
    warning,
  };
}

export function getMarketBias(): Promise<MarketBias> {
  // Cached 60s — BTC trend doesn't change every second
  return cached("market:bias", 60000, computeMarketBias);
}
