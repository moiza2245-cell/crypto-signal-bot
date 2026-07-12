"use client";

import { useEffect, useMemo, useState } from "react";
import type { CoinSignal, ScanResult } from "@/lib/scanner";
import type { MarketOverview } from "@/lib/market";
import type { NewsItem } from "@/lib/news";
import type { Signal } from "@/db/schema";
import { fmtCompact, fmtPct, fmtUsd } from "@/lib/format";
import { NewsTicker } from "./NewsTicker";
import { TopCard } from "./TopCard";
import { RankTable } from "./RankTable";
import { NewsFeed } from "./NewsFeed";
import { HistoryTable } from "./HistoryTable";
import { DetailModal } from "./DetailModal";
import { SearchBar } from "./SearchBar";
import { TradePlanner } from "./TradePlanner";
import { PerfBadge } from "./PerfBadge";
import { ActiveTrades } from "./ActiveTrades";
import { StableCoins } from "./StableCoins";
import { BacktestPanel } from "./BacktestPanel";
import { TradeHistory } from "./TradeHistory";
import { Logo, Wordmark } from "./Logo";
import { WelcomeScreen, type TradeStyle, STYLE_LABELS } from "./WelcomeScreen";
import type { Trade } from "@/db/schema";

type Live = { last: number; change: number; mark: number | null; index: number | null };

export function Dashboard({
  initialScan,
  initialMarket,
  initialNews,
  initialHistory,
  initialOpenTrades,
  scanError,
}: {
  initialScan: ScanResult | null;
  initialMarket: MarketOverview | null;
  initialNews: NewsItem[];
  initialHistory: Signal[];
  initialOpenTrades: Trade[];
  scanError: string | null;
}) {
  const [scan, setScan] = useState<ScanResult | null>(initialScan);
  const [market, setMarket] = useState<MarketOverview | null>(initialMarket);
  const [news, setNews] = useState<NewsItem[]>(initialNews);
  const [history, setHistory] = useState<Signal[]>(initialHistory);
  const [error, setError] = useState<string | null>(scanError);
  const [livePrices, setLivePrices] = useState<Record<string, Live>>({});
  const [connected, setConnected] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [tradeSymbol, setTradeSymbol] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const [openTrades, setOpenTrades] = useState<Trade[]>(initialOpenTrades);
  const [showAllRanks, setShowAllRanks] = useState(false);
  const [lastPriceUpdate, setLastPriceUpdate] = useState(0);
  const [showHistory, setShowHistory] = useState(false);
  const [style, setStyle] = useState<TradeStyle | null>(null);
  const [showWelcome, setShowWelcome] = useState(false);

  // Load trade style from localStorage on mount
  useEffect(() => {
    const saved = typeof localStorage !== "undefined" ? (localStorage.getItem("kairon-style") as TradeStyle | null) : null;
    if (saved) setStyle(saved);
    else setShowWelcome(true);
  }, []);

  const openTrade = (sym: string) => setTradeSymbol(sym);
  const refreshTrades = async () => {
    try {
      const r = await fetch("/api/trades?status=open").then((r) => r.json());
      if (r.ok) setOpenTrades(r.trades);
    } catch {
      /* ignore */
    }
  };
  const closeTrade = async (id: number) => {
    try {
      const ctrl = new AbortController();
      const to = setTimeout(() => ctrl.abort(), 15000);
      await fetch(`/api/trades/${id}/close`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ reason: "manual" }), signal: ctrl.signal });
      clearTimeout(to);
      await refreshTrades();
    } catch {
      /* ignore — will retry on next poll */
    }
  };

  // Recommend a trading style from current market conditions (regime + volatility)
  const recommendedStyle = useMemo<TradeStyle>(() => {
    if (!scan?.top?.length) return "day";
    const regimes = scan.top.map((s) => s.regime?.regime);
    const trending = regimes.filter((r) => r === "trending").length;
    const volatile = regimes.filter((r) => r === "volatile").length;
    const ranging = regimes.filter((r) => r === "ranging").length;
    if (volatile >= 2 || trending >= 2) return "scalp";
    if (ranging >= 2) return "swing";
    return "day";
  }, [scan]);

  const handleStyleSelect = (s: TradeStyle) => {
    setStyle(s);
    setShowWelcome(false);
    try { localStorage.setItem("kairon-style", s); } catch { /* ignore */ }
  };

  // ─── LIVE PRICE SYSTEM (bulletproof, no buffer) ───
  // Single recursive poller: fetch ALL coin prices every 1 second and
  // DIRECTLY update state. The /api/prices endpoint is kept warm by the
  // server-side background warmer, so each fetch is ~6ms (instant).
  // No buffer, no tick, no race conditions — just direct state updates.
  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      if (!active) return;
      try {
        const ctrl = new AbortController();
        const to = setTimeout(() => ctrl.abort(), 8000);
        const r = await fetch("/api/prices", { signal: ctrl.signal }).then((r) => r.json());
        clearTimeout(to);
        if (r.ok && active) {
          // DIRECT REPLACE — every coin, fresh every second
          setLivePrices(r.prices as Record<string, Live>);
          setLastPriceUpdate(Date.now());
          setConnected(true);
        }
      } catch {
        /* network hiccup — keep the loop alive, try again next second */
        if (active) setConnected(false);
      }
      // schedule next poll 1s after THIS one completes (never overlaps)
      if (active) timer = setTimeout(poll, 1000);
    };
    poll(); // immediate first call — prices load instantly
    // also tick the clock for countdowns
    const clockId = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      active = false;
      clearTimeout(timer);
      clearInterval(clockId);
    };
  }, []);

  // Continuous auto-scan / data refresh — this is the "runs 24/7" loop
  useEffect(() => {
    const pollScan = async () => {
      try {
        const r = await fetch("/api/scan").then((r) => r.json());
        if (r.ok) {
          setScan(r);
          setError(null);
        } else setError(r.error ?? "scan failed");
      } catch {
        /* ignore */
      }
    };
    const pollMarket = async () => {
      try {
        const r = await fetch("/api/market").then((r) => r.json());
        if (r.ok) setMarket(r);
      } catch {
        /* ignore */
      }
    };
    const pollNews = async () => {
      try {
        const r = await fetch("/api/news").then((r) => r.json());
        if (r.ok) setNews(r.news);
      } catch {
        /* ignore */
      }
    };
    const pollHistory = async () => {
      try {
        const r = await fetch("/api/history").then((r) => r.json());
        if (r.ok) setHistory(r.history);
      } catch {
        /* ignore */
      }
    };
    const ids = [
      setInterval(pollScan, 60000),
      setInterval(pollMarket, 120000),
      setInterval(pollNews, 300000),
      setInterval(pollHistory, 60000),
      setInterval(refreshTrades, 15000),
    ];
    return () => ids.forEach(clearInterval);
  }, []);

  const nextScanIn = scan ? Math.max(0, Math.ceil((scan.generatedAt + 90000 - now) / 1000)) : 0;

  if (showWelcome) {
    return <WelcomeScreen recommended={recommendedStyle} onSelect={handleStyleSelect} />;
  }

  return (
    <main className="min-h-screen bg-[#060912] text-slate-200">
      <Header connected={connected} scan={scan} nextScanIn={nextScanIn} market={market} style={style} lastPriceUpdate={lastPriceUpdate} onChangeStyle={() => setShowWelcome(true)} />

      <div className="border-b border-slate-800 bg-slate-950/60">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-end gap-2 px-4 py-2">
          <PerfBadge />
          <button
            onClick={() => setShowHistory(true)}
            className="rounded-full bg-slate-800/70 px-3 py-1 text-xs font-semibold text-slate-200 ring-1 ring-slate-700 transition hover:bg-slate-700"
          >
            📒 Trade History
          </button>
        </div>
      </div>

      <NewsTicker />

      {error && (
        <div className="mx-auto mt-3 max-w-7xl rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-2 text-sm text-rose-300">
          Market data hiccup: {error}. Retrying automatically…
        </div>
      )}

      {scan?.marketBias?.warning && (
        <div className="mx-auto mt-3 max-w-7xl rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm font-medium text-amber-200">
          {scan.marketBias.warning}
        </div>
      )}

      {scan?.marketBias && (
        <div className="mx-auto mt-2 max-w-7xl flex items-center gap-3 px-1 text-xs text-slate-400">
          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-semibold ring-1 ${
            scan.marketBias.btcTrend === "bull" ? "bg-emerald-500/10 text-emerald-300 ring-emerald-500/30"
            : scan.marketBias.btcTrend === "bear" ? "bg-rose-500/10 text-rose-300 ring-rose-500/30"
            : "bg-slate-700/40 text-slate-300 ring-slate-600"
          }`}>
            BTC {scan.marketBias.btcTrend.toUpperCase()} · RSI {scan.marketBias.btcRsi}
          </span>
          <span>{scan.marketBias.summary}</span>
        </div>
      )}

      <div className="mx-auto max-w-7xl px-4 py-6">
        <MarketStrip market={market} />

        {scan?.newListings && scan.newListings.length > 0 && (
          <div className="mt-3 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-4 py-2 text-xs text-cyan-200">
            🆕 Newly listed on Binance: <span className="font-semibold">{scan.newListings.slice(0, 10).join(", ")}</span>{scan.newListings.length > 10 ? ` +${scan.newListings.length - 10} more` : ""}
          </div>
        )}

        {/* STABLECOINS — arbitrage & peg monitoring */}
        <StableCoins livePrices={livePrices} />

        {/* ACTIVE TRADES — tracked, live PnL, closeable */}
        <ActiveTrades trades={openTrades} livePrices={livePrices} onClose={closeTrade} onOpenChart={(sym) => setSelected(sym)} />

        {/* TOP 3 — sweetest clean trends on 15m */}
        <section className="mt-8">
          <SectionTitle
            title="Top 3 Setups — 15m"
            subtitle="Filtered by BTC market trend, multi-candle confirmation & breakout detection. Use the SAFE ENTRY price for limit orders."
            badge={`scanning ${scan?.universe ?? 0} pairs`}
          />
          <div className="mt-4 grid gap-4 lg:grid-cols-3">
            {(scan?.top ?? []).length > 0 ? (
              scan!.top.map((s, i) => (
                <TopCard key={s.symbol} signal={s} rank={i + 1} livePrice={livePrices[s.symbol]?.last} markPrice={livePrices[s.symbol]?.mark} indexPrice={livePrices[s.symbol]?.index} onOpen={(x) => setSelected(x.symbol)} onTrade={(x) => openTrade(x.symbol)} />
              ))
            ) : (
              <div className="col-span-full rounded-2xl border border-slate-800 bg-slate-950/60 p-10 text-center text-slate-500">
                {scan ? "No clean directional setups right now — markets are choppy. Auto-rescanning…" : "Booting scanner…"}
              </div>
            )}
          </div>
        </section>

        {/* Rankings + News */}
        <section className="mt-8 grid gap-4 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2 className="text-xl font-bold text-white">Full Rankings</h2>
                <p className="text-xs text-slate-500">Every scanned pair · {scan?.signals.length ?? 0} coins · live prices</p>
              </div>
              {scan && scan.signals.length > 10 && (
                <button
                  onClick={() => setShowAllRanks((v) => !v)}
                  className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-3 py-1.5 text-xs font-bold text-cyan-300 transition hover:bg-cyan-500/20"
                >
                  {showAllRanks ? "▲ Show less (top 10)" : `▼ Show all ${scan.signals.length} coins`}
                </button>
              )}
            </div>
            <div className="mt-3">
              <SearchBar onSelect={(sym) => setSelected(sym)} onTrade={openTrade} />
            </div>
            <div className="mt-3">
              {scan ? (
                <RankTable signals={scan.signals} livePrices={livePrices} onSelect={(s) => setSelected(s.symbol)} onTrade={(s) => openTrade(s.symbol)} limit={showAllRanks ? undefined : 10} />
              ) : (
                <div className="h-64 animate-pulse rounded-2xl bg-slate-800/40" />
              )}
            </div>
          </div>
          <div className="lg:col-span-1">
            <SectionTitle title="Research & News" subtitle="Trending coins + live headlines." />
            <div className="mt-4">
              <NewsFeed news={news} market={market} />
            </div>
          </div>
        </section>

        {/* Journal */}
        <section className="mt-8">
          {/* BACKTEST — real historical accuracy */}
          <BacktestPanel />

          <SectionTitle title="Signal Journal" subtitle="Auto-saved record of the scanner's top picks — keeps building 24/7." />
          <div className="mt-4">
            <HistoryTable history={history} />
          </div>
        </section>

        <Disclaimer />
      </div>

      {selected && (
        <DetailModal
          symbol={selected}
          onClose={() => setSelected(null)}
          onTrade={(sym) => {
            setSelected(null);
            openTrade(sym);
          }}
        />
      )}
      {tradeSymbol && (
        <TradePlanner
          symbol={tradeSymbol}
          onClose={() => setTradeSymbol(null)}
          onOpened={async () => {
            await refreshTrades();
          }}
        />
      )}
      {showHistory && <TradeHistory onClose={() => setShowHistory(false)} />}
    </main>
  );
}

function Header({ connected, scan, nextScanIn, market, style, lastPriceUpdate, onChangeStyle }: { connected: boolean; scan: ScanResult | null; nextScanIn: number; market: MarketOverview | null; style: TradeStyle | null; lastPriceUpdate: number; onChangeStyle: () => void }) {
  return (
    <header className="border-b border-slate-800 bg-slate-950/80 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-3">
          <Logo size={38} />
          <div>
            <h1 className="flex items-center gap-2 text-lg font-bold leading-tight">
              <Wordmark />
              <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300 ring-1 ring-emerald-500/30">24/7</span>
            </h1>
            <p className="text-[11px] text-slate-500">Precision crypto signal engine · Binance live data</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-semibold ring-1 ${connected ? "bg-emerald-500/10 text-emerald-300 ring-emerald-500/30" : "bg-amber-500/10 text-amber-300 ring-amber-500/30"}`}>
            <span className="relative flex h-2 w-2">
              <span className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${connected ? "bg-emerald-400" : "bg-amber-400"}`} />
              <span className={`relative inline-flex h-2 w-2 rounded-full ${connected ? "bg-emerald-400" : "bg-amber-400"}`} />
            </span>
            {connected ? `LIVE · updated ${lastPriceUpdate > 0 ? Math.max(0, Math.floor((Date.now() - lastPriceUpdate) / 1000)) : 0}s ago` : "connecting…"}
          </span>
          {style && (
            <button onClick={onChangeStyle} className="rounded-full bg-cyan-500/10 px-2.5 py-1 font-semibold text-cyan-300 ring-1 ring-cyan-500/30 transition hover:bg-cyan-500/20" title="Change trading style">
              {STYLE_LABELS[style]} mode ↻
            </button>
          )}
          <span className="rounded-full bg-slate-800/70 px-2.5 py-1 font-medium text-slate-300 ring-1 ring-slate-700">⏱ next scan {nextScanIn}s</span>
          <span className="rounded-full bg-slate-800/70 px-2.5 py-1 font-medium text-slate-300 ring-1 ring-slate-700">🛰 Binance</span>
          {market && (
            <span className={`hidden rounded-full px-2.5 py-1 font-medium ring-1 sm:inline-flex ${market.marketCapChange24h >= 0 ? "bg-emerald-500/10 text-emerald-300 ring-emerald-500/30" : "bg-rose-500/10 text-rose-300 ring-rose-500/30"}`}>
              MCAP {fmtPct(market.marketCapChange24h)}
            </span>
          )}
        </div>
      </div>
    </header>
  );
}

function MarketStrip({ market }: { market: MarketOverview | null }) {
  if (!market) return null;
  const stats = [
    { label: "Total Market Cap", value: fmtUsd(market.totalMarketCap), tone: market.marketCapChange24h >= 0 ? "text-emerald-400" : "text-rose-400", sub: fmtPct(market.marketCapChange24h) },
    { label: "24h Volume", value: fmtUsd(market.totalVolume), tone: "text-slate-200", sub: "" },
    { label: "BTC Dominance", value: `${market.btcDominance.toFixed(1)}%`, tone: "text-amber-300", sub: "" },
    { label: "ETH Dominance", value: `${market.ethDominance.toFixed(1)}%`, tone: "text-cyan-300", sub: "" },
    { label: "Active Coins", value: fmtCompact(market.activeCryptos), tone: "text-slate-200", sub: "" },
  ];
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
      {stats.map((s) => (
        <div key={s.label} className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
          <div className="text-[10px] uppercase tracking-wide text-slate-500">{s.label}</div>
          <div className={`mt-0.5 font-mono text-base font-semibold ${s.tone}`}>{s.value}</div>
          {s.sub && <div className={`text-[11px] ${s.tone}`}>{s.sub}</div>}
        </div>
      ))}
    </div>
  );
}

function SectionTitle({ title, subtitle, badge }: { title: string; subtitle: string; badge?: string }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-2">
      <div>
        <h2 className="text-xl font-bold text-white">{title}</h2>
        <p className="text-xs text-slate-500">{subtitle}</p>
      </div>
      {badge && <span className="rounded-full bg-slate-800/70 px-2.5 py-1 text-[11px] font-medium text-slate-300 ring-1 ring-slate-700">{badge}</span>}
    </div>
  );
}

function Disclaimer() {
  return (
    <footer className="mt-10 space-y-3">
      <div className="rounded-2xl border border-amber-500/40 bg-amber-500/5 p-5 text-xs leading-relaxed">
        <p className="mb-2 font-bold text-amber-300">⚠️ CRITICAL — READ THIS BEFORE TRADING</p>
        <p className="text-amber-100/80">
          <strong>No bot, indicator, or strategy can predict the market with certainty.</strong> Every signal KAIRON generates has a real chance of being wrong —
          sometimes very wrong. Crypto is manipulated, volatile, and unpredictable. You WILL have losing trades. The goal is not to win every trade, but to win more
          than you lose over time with proper risk management.
        </p>
        <ul className="mt-3 space-y-1 text-amber-100/70">
          <li>• <strong>Never risk more than you can afford to lose.</strong> If a $100 loss would hurt you financially, your position is too big.</li>
          <li>• <strong>Always use the stop-loss.</strong> No exceptions. The #1 cause of blown accounts is moving or ignoring stops.</li>
          <li>• <strong>Use the SAFE ENTRY price</strong> (limit order), not market — you get a better fill and avoid buying the top.</li>
          <li>• <strong>If BTC is bearish, do NOT take long signals.</strong> The market filter helps, but always check BTC yourself.</li>
          <li>• <strong>Past performance ≠ future results.</strong> A strategy that worked yesterday may lose tomorrow.</li>
          <li>• <strong>Paper-trade first.</strong> Test signals without real money until you trust the system.</li>
        </ul>
      </div>
      <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-5 text-xs leading-relaxed text-slate-500">
        <p className="mb-1 font-semibold text-slate-400">About KAIRON</p>
        <p>
          KAIRON reads Binance public market data (no keys, no orders placed) and generates signals from 27+ indicators, BTC market filter, breakout detection,
          multi-candle confirmation, and a self-learning weight model. The Active Trades panel tracks YOUR manual positions — it does not execute anything on an exchange.
        </p>
        <p className="mt-2">
          <span className="text-slate-300">Runs 24/7:</span> the server keeps scanning every ~90s, live prices stream every second, and your tracked trades sync across
          devices via the same URL.
        </p>
      </div>
    </footer>
  );
}
