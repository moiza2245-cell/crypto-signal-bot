// Multi-exchange price fetcher.
// LAST price: Binance spot (exact Binance last, fresh every second).
// MARK price: OKX SWAP mark-price (proxy for Binance futures mark — same market).
// INDEX price: OKX index-tickers (cross-exchange weighted spot reference).
// Both OKX endpoints are public, fast (~200ms), and NOT geo-blocked.

const OKX = "https://www.okx.com/api/v5";

async function okxJson<T>(path: string): Promise<T> {
  const res = await fetch(OKX + path, {
    cache: "no-store",
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(9000),
  });
  if (!res.ok) throw new Error(`OKX ${res.status}`);
  return (await res.json()) as T;
}

type MarkPx = { instId: string; markPx: string; idxPx: string | null };

// Returns { "BTC": mark, ... } for all USDT-SWAP pairs (base asset as key).
export async function fetchMarkPrices(): Promise<Record<string, number>> {
  const d = await okxJson<{ data: MarkPx[] }>(`/public/mark-price?instType=SWAP`);
  const out: Record<string, number> = {};
  for (const r of d.data) {
    if (r.instId.endsWith("-USDT-SWAP") && r.markPx) {
      const base = r.instId.replace("-USDT-SWAP", "");
      out[base] = Number(r.markPx);
    }
  }
  return out;
}

// Returns { "BTC": index, ... } from OKX index-tickers (USD-quoted).
export async function fetchIndexPrices(): Promise<Record<string, number>> {
  const d = await okxJson<{ data: { instId: string; idxPx: string }[] }>(`/market/index-tickers?quoteCcy=USD`);
  const out: Record<string, number> = {};
  for (const r of d.data) {
    if (r.instId.endsWith("-USD") && r.idxPx) {
      const base = r.instId.replace("-USD", "");
      out[base] = Number(r.idxPx);
    }
  }
  return out;
}

// Combined mark + index map: { base: { mark, index } }.
export type FuturesPx = { mark: number | null; index: number | null };

export async function fetchFuturesPrices(): Promise<Record<string, FuturesPx>> {
  const [marks, indices] = await Promise.all([fetchMarkPrices(), fetchIndexPrices()]);
  const bases = new Set([...Object.keys(marks), ...Object.keys(indices)]);
  const out: Record<string, FuturesPx> = {};
  for (const b of bases) {
    out[b] = { mark: marks[b] ?? null, index: indices[b] ?? null };
  }
  return out;
}
