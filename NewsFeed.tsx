import type { NewsItem } from "@/lib/news";
import type { MarketOverview } from "@/lib/market";
import { timeAgo } from "@/lib/format";

export function NewsFeed({ news, market }: { news: NewsItem[]; market: MarketOverview | null }) {
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-white">📰 Market News</h3>
        <span className="text-[10px] uppercase tracking-wide text-slate-500">live feed</span>
      </div>

      {market && market.trending.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-1.5 border-b border-slate-800 pb-3">
          {market.trending.slice(0, 6).map((t) => (
            <span key={t.id} className="rounded-full bg-slate-800/70 px-2 py-0.5 text-[11px] text-slate-300">
              🔥 {t.symbol}
              {t.rank ? ` · #${t.rank}` : ""}
            </span>
          ))}
        </div>
      )}

      <ul className="max-h-[460px] space-y-3 overflow-y-auto pr-1">
        {news.length === 0 && <li className="text-sm text-slate-500">Loading latest headlines…</li>}
        {news.map((n, i) => (
          <li key={`${n.link}-${i}`} className="border-b border-slate-800/50 pb-2 last:border-0">
            <a href={n.link} target="_blank" rel="noreferrer noopener" className="group block">
              <div className="flex items-center gap-2">
                <span className="rounded bg-cyan-500/10 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-cyan-300">{n.source}</span>
                <span className="text-[10px] text-slate-500">{n.pubDate ? timeAgo(n.pubDate) : ""}</span>
              </div>
              <p className="mt-1 text-sm font-medium text-slate-200 transition group-hover:text-cyan-300">{n.title}</p>
              {n.summary && <p className="mt-0.5 line-clamp-2 text-xs text-slate-500">{n.summary}</p>}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
