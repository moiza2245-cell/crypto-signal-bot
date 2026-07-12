// Crypto news aggregated from free RSS feeds (no API key needed).
// Parsed with a dependency-free regex extractor.

export type NewsItem = {
  title: string;
  link: string;
  source: string;
  pubDate: string;
  summary: string;
  image: string | null;
};

const FEEDS: { url: string; source: string }[] = [
  { url: "https://cointelegraph.com/rss", source: "CoinTelegraph" },
  { url: "https://cryptoslate.com/feed/", source: "CryptoSlate" },
];

function stripTags(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]+>/g, "")
    .replace(/&quot;/g, '"')
    .replace(/&#8220;|&#8221;/g, '"')
    .replace(/&#8217;|&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function pickTag(block: string, tag: string): string {
  const m = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, "i"));
  return m ? m[1] : "";
}

function pickAttr(block: string, tag: string, attr: string): string | null {
  const m = block.match(new RegExp(`<${tag}[^>]*${attr}="([^"]+)"`, "i"));
  return m ? m[1] : null;
}

async function fetchFeed(feed: { url: string; source: string }): Promise<NewsItem[]> {
  try {
    const res = await fetch(feed.url, {
      cache: "no-store",
      headers: { accept: "application/rss+xml, application/xml, text/xml, */*" },
      signal: AbortSignal.timeout(9000),
    });
    if (!res.ok) return [];
    const xml = await res.text();
    const items: NewsItem[] = [];
    const matches = xml.match(/<item>([\s\S]*?)<\/item>/gi) ?? [];
    for (const raw of matches.slice(0, 12)) {
      const title = stripTags(pickTag(raw, "title"));
      let link = stripTags(pickTag(raw, "link"));
      if (!link) link = pickAttr(raw, "guid", "isPermaLink") ? pickTag(raw, "guid") : link;
      const pubDate = stripTags(pickTag(raw, "pubDate"));
      const summary = stripTags(pickTag(raw, "description")).slice(0, 220);
      const image = pickAttr(raw, "media:content", "url") ?? pickAttr(raw, "enclosure", "url");
      if (title && link) {
        items.push({ title, link, source: feed.source, pubDate, summary, image });
      }
    }
    return items;
  } catch {
    return [];
  }
}

// Score how much a headline is likely to move crypto markets.
const HIGH_IMPACT =
  /\b(bitcoin|btc|ethereum|eth|crypto|cryptocurrency|altcoin|stablecoin|usdt|tether|solana|sol|xrp|ripple|binance|sec|etf|fed|fomc|interest rate|hike|cut|inflation|cpi|halving|spot etf|blackrock|grayscale|hack|exploit|liquidat|ban|regulation|reserve|treasury|microstrategy|sbf|ftx|launch|listing|airdrop|upgrade|mainnet|partnership|adoption|institutional|inflow|outflow|whale)\b/i;
const MEDIUM_IMPACT = /\b(defi|nft|web3|blockchain|token|coin|mining|wallet|exchange|bull|bear|rally|surge|dump|pump|crash|marketcap|dominance|funding|long|short|position|leverage|perpetual|futures|spot|trade|volume|sentiment)\b/i;

export function newsImpactScore(title: string, summary: string): number {
  const text = `${title} ${summary}`;
  let score = 0;
  const high = text.match(new RegExp(HIGH_IMPACT.source, "gi"));
  const med = text.match(new RegExp(MEDIUM_IMPACT.source, "gi"));
  score += (high?.length ?? 0) * 3;
  score += (med?.length ?? 0) * 1;
  return score;
}

async function fetchNews(): Promise<NewsItem[]> {
  const batches = await Promise.all(FEEDS.map(fetchFeed));
  const all = batches.flat();
  // newest first
  all.sort((a, b) => (b.pubDate ? Date.parse(b.pubDate) : 0) - (a.pubDate ? Date.parse(a.pubDate) : 0));
  return all.slice(0, 30);
}

export function getNews(): Promise<NewsItem[]> {
  return fetchNews();
}
