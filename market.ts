// Global market context + trending coins from CoinGecko's free public API.
// No key required (rate-limited).

export type MarketOverview = {
  totalMarketCap: number;
  marketCapChange24h: number;
  totalVolume: number;
  btcDominance: number;
  ethDominance: number;
  activeCryptos: number;
  trending: { id: string; name: string; symbol: string; rank: number | null; thumb: string | null }[];
  fetchedAt: number;
};

const CG = "https://api.coingecko.com/api/v3";

async function cgJson<T>(path: string): Promise<T> {
  const res = await fetch(CG + path, {
    cache: "no-store",
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(9000),
  });
  if (!res.ok) throw new Error(`CoinGecko ${res.status}`);
  return (await res.json()) as T;
}

async function fetchMarket(): Promise<MarketOverview> {
  const [global, trending] = await Promise.all([
    cgJson<{ data: Record<string, unknown> }>(`/global`),
    cgJson<{ coins: { item: { id: string; name: string; symbol: string; market_cap_rank: number | null; thumb: string | null } }[] }>(`/search/trending`),
  ]);

  const d = global.data;
  const tmc = d.total_market_cap as Record<string, number>;
  const tv = d.total_volume as Record<string, number>;
  const mcp = d.market_cap_percentage as Record<string, number>;

  return {
    totalMarketCap: tmc?.usd ?? 0,
    marketCapChange24h: (d.market_cap_change_percentage_24h_usd as number) ?? 0,
    totalVolume: tv?.usd ?? 0,
    btcDominance: mcp?.btc ?? 0,
    ethDominance: mcp?.eth ?? 0,
    activeCryptos: (d.active_cryptocurrencies as number) ?? 0,
    fetchedAt: Date.now(),
    trending: (trending.coins ?? []).map((c) => ({
      id: c.item.id,
      name: c.item.name,
      symbol: c.item.symbol,
      rank: c.item.market_cap_rank,
      thumb: c.item.thumb,
    })),
  };
}

export function getMarket(): Promise<MarketOverview> {
  return fetchMarket();
}
