// Public market-data client for Binance. Uses the official public mirror
// (data-api.binance.vision) which requires NO API key and is NOT geo-blocked
// from cloud regions (unlike fapi.binance.com Futures REST, which is).
// This delivers the identical USDT coin universe + real-time Binance last
// prices for 24/7 cloud operation.
import type { Candle } from "./patterns";

export type Ticker24h = {
  symbol: string;
  lastPrice: string;
  priceChangePercent: string;
  quoteVolume: string;
  highPrice: string;
  lowPrice: string;
  volume: string;
};

// Public endpoints — no auth required, automatic host failover.
const HOSTS = [
  "https://data-api.binance.vision",
  "https://api.binance.com",
  "https://api-gcp.binance.com",
  "https://api1.binance.com",
  "https://api2.binance.com",
];

async function getJson<T>(path: string): Promise<T> {
  let lastErr: unknown;
  for (const host of HOSTS) {
    try {
      const res = await fetch(host + path, {
        cache: "no-store",
        headers: { accept: "application/json" },
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) {
        lastErr = new Error(`HTTP ${res.status} @ ${host}`);
        continue;
      }
      return (await res.json()) as T;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr ?? new Error("All Binance hosts failed for " + path);
}

export async function fetchKlines(symbol: string, interval: string, limit: number): Promise<Candle[]> {
  const raw = await getJson<(string | number)[][]>(
    `/api/v3/klines?symbol=${symbol}&interval=${interval}&limit=${limit}`,
  );
  return raw.map((k) => ({
    time: Number(k[0]),
    open: Number(k[1]),
    high: Number(k[2]),
    low: Number(k[3]),
    close: Number(k[4]),
    volume: Number(k[5]),
  }));
}

export async function fetchTicker24h(symbol?: string): Promise<Ticker24h[]> {
  const path = symbol ? `/api/v3/ticker/24hr?symbol=${symbol}` : `/api/v3/ticker/24hr`;
  return getJson<Ticker24h[]>(path);
}

// Exact real-time last price for a symbol (Binance ticker/price).
export async function fetchPrice(symbol: string): Promise<number> {
  const r = await getJson<{ price: string }>(`/api/v3/ticker/price?symbol=${symbol}`);
  return Number(r.price);
}

// Lightweight price map for ALL symbols — uses /ticker/price (no 24h stats),
// which is ~10× smaller and faster than /ticker/24hr, so it can be refreshed
// every second without load. Returns { SYMBOL: price }.
export async function fetchPriceMap(): Promise<Record<string, number>> {
  const r = await getJson<{ symbol: string; price: string }[]>(`/api/v3/ticker/price`);
  const out: Record<string, number> = {};
  for (const t of r) out[t.symbol] = Number(t.price);
  return out;
}

export type ExchangeSymbol = { symbol: string; base: string; quote: string; status: string };

export async function fetchExchangeInfo(): Promise<ExchangeSymbol[]> {
  const r = await getJson<{ symbols: { symbol: string; baseAsset: string; quoteAsset: string; status: string }[] }>(
    `/api/v3/exchangeInfo`,
  );
  return r.symbols.map((s) => ({ symbol: s.symbol, base: s.baseAsset, quote: s.quoteAsset, status: s.status }));
}

export const LEVERAGED = /(UP|DOWN|BULL|BEAR)USDT$/;
// Stablecoin bases (USDT quote stripped). Explicit list catches USDC(C)/USDP(P)/USDS(S).
export const STABLE_BASES =
  /(USDC|USDP|USDS|TUSD|BUSD|FDUSD|RLUSD|PYUSD|USD1|USD|DAI|EUR|GBP|AEUR|EURI|EURC|XUSD|USTC)$/;

export function isTradableUsdt(sym: string): boolean {
  return sym.endsWith("USDT") && !LEVERAGED.test(sym) && !STABLE_BASES.test(sym.replace("USDT", ""));
}

// Concurrency-limited map — keeps the multi-coin scan fast & polite.
export async function pMap<T, R>(items: T[], limit: number, fn: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;
  const workers = new Array(Math.min(limit, items.length)).fill(0).map(async () => {
    while (true) {
      const i = cursor++;
      if (i >= items.length) break;
      results[i] = await fn(items[i], i);
    }
  });
  await Promise.all(workers);
  return results;
}
