// Server-side background price warmer.
// Pre-fetches Binance prices + OKX futures continuously so the /api/prices
// cache is ALWAYS warm. This decouples fetch latency (670ms) from request
// latency — every request becomes an instant cache hit (~5ms), enabling true
// per-second price updates for all coins without request pileup.
import { fetchPriceMap, fetchTicker24h } from "./binance";
import { fetchFuturesPrices } from "./exchanges";
import { setCache } from "./cache";

let warming = false;
let started = false;
let okxCounter = 0;
let tickerCounter = 0;

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function warmLoop() {
  while (warming) {
    // Binance prices — the critical path. Refresh every cycle (~1s).
    // Write DIRECTLY to cache so requests never trigger a fetch.
    fetchPriceMap()
      .then((m) => setCache("binance:pricemap", m, 2000))
      .catch(() => {});

    // OKX mark + index — refresh every 2 cycles (~2s).
    if (okxCounter % 2 === 0) {
      fetchFuturesPrices()
        .then((f) => setCache("okx:futures", f, 4000))
        .catch(() => {});
    }
    okxCounter++;

    // 24h tickers — refresh every ~20 cycles (~20s).
    if (tickerCounter % 20 === 0) {
      fetchTicker24h()
        .then((t) => setCache("binance:ticker24h", t, 30000))
        .catch(() => {});
    }
    tickerCounter++;

    await delay(1000);
  }
}

export function startPriceWarmer() {
  if (started) return;
  started = true;
  warming = true;
  // Run in background — don't block server startup.
  warmLoop().catch(() => {
    // On unexpected error, allow restart.
    warming = false;
    started = false;
  });
}
