"use client";

import { useEffect, useState } from "react";
import type { NewsItem } from "@/lib/news";
import { timeAgo } from "@/lib/format";

const HIGH_IMPACT =
  /\b(bitcoin|btc|ethereum|eth|crypto|altcoin|stablecoin|usdt|solana|xrp|ripple|binance|sec|etf|fed|fomc|rate|hike|cut|inflation|cpi|halving|spot etf|blackrock|grayscale|hack|exploit|liquidat|ban|regulation|reserve|treasury|microstrategy|ftx|launch|listing|airdrop|upgrade|mainnet|partnership|adoption|inflow|outflow|whale)\b/i;

function impactScore(n: NewsItem): number {
  const text = `${n.title} ${n.summary}`;
  const high = text.match(new RegExp(HIGH_IMPACT.source, "gi"));
  return (high?.length ?? 0) * 3 + (n.summary ? 1 : 0);
}

export function NewsTicker() {
  const [items, setItems] = useState<NewsItem[]>([]);

  useEffect(() => {
    const poll = async () => {
      try {
        const r = await fetch("/api/news").then((r) => r.json());
        if (r.ok) {
          // rank by market impact, then freshness; take top 14
          const ranked = [...(r.news as NewsItem[])].sort((a, b) => impactScore(b) - impactScore(a)).slice(0, 14);
          setItems(ranked);
        }
      } catch {
        /* ignore */
      }
    };
    poll();
    const id = setInterval(poll, 240000);
    return () => clearInterval(id);
  }, []);

  if (!items.length) {
    return (
      <div className="border-b border-slate-800 bg-slate-950/60">
        <div className="mx-auto flex h-9 max-w-7xl items-center gap-2 px-4 text-xs text-slate-500">Loading breaking news…</div>
      </div>
    );
  }

  const doubled = [...items, ...items];
  return (
    <div className="overflow-hidden border-b border-slate-800 bg-slate-950/70">
      <div className="mx-auto flex max-w-7xl items-stretch">
        <div className="flex shrink-0 items-center gap-1.5 border-r border-slate-800 bg-rose-500/10 px-3 text-[11px] font-bold uppercase tracking-wide text-rose-300">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-400 opacity-75" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-rose-400" />
          </span>
          Breaking
        </div>
        <div className="relative flex-1 overflow-hidden">
          <div className="news-track flex w-max items-center gap-8 py-2 pl-4">
            {doubled.map((n, i) => {
              const impact = impactScore(n) >= 6;
              return (
                <a
                  key={`${n.link}-${i}`}
                  href={n.link}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="flex items-center gap-2 whitespace-nowrap text-xs text-slate-300 transition hover:text-cyan-300"
                  title={n.summary}
                >
                  {impact && <span className="rounded bg-amber-500/15 px-1 text-[9px] font-bold uppercase text-amber-300">market</span>}
                  <span className="rounded bg-slate-800/70 px-1 text-[9px] font-semibold text-slate-400">{n.source}</span>
                  <span className="font-medium">{n.title}</span>
                  {n.pubDate && <span className="text-[10px] text-slate-600">{timeAgo(n.pubDate)}</span>}
                </a>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
