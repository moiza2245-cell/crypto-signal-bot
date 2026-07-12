// Self-improvement layer.
// 1) Records every top pick with its factor votes.
// 2) Reconciles outcomes (WIN/LOSS) as price hits TP/SL.
// 3) Computes per-factor reliability from history and nudges indicator
//    weights accordingly — so the model literally retrains itself over time.
import { db } from "@/db";
import { signals } from "@/db/schema";
import { and, eq, isNull, desc, inArray, sql } from "drizzle-orm";
import { fetchTicker24h } from "./binance";
import { cached } from "./cache";
import type { CoinSignal } from "./scanner";

const BASE_WEIGHTS: Record<string, number> = {
  "EMA Stack": 3,
  "EMA Cross": 1,
  RSI: 2,
  MACD: 2,
  Stochastic: 1.5,
  "ADX/DI": 2.5,
  Supertrend: 2.5,
  Ichimoku: 2,
  VWAP: 1.5,
  Bollinger: 1,
  CCI: 1.5,
  "Williams %R": 1,
  "Parabolic SAR": 2,
  MFI: 1.5,
  Aroon: 1.5,
  TRIX: 1,
  OBV: 1,
  "Heikin-Ashi": 1.5,
  "Candle Patterns": 2,
  Vortex: 1.5,
  CMO: 1.5,
  CMF: 1.5,
  ConnorsRSI: 1,
  Fisher: 1,
  TEMA: 1.5,
  McGinley: 1,
  T3: 1.5,
  "SMC Liquidity Sweep": 5,
  "SMC CHoCH": 4.5,
  "SMC BOS": 3,
  "SMC FVG": 2.5,
  "SMC Order Block": 3.5,
};

type Perf = { correct: number; total: number; winrate: number };

async function computeFactorPerformance(): Promise<Record<string, Perf>> {
  const rows = await db
    .select({ factors: signals.factors, direction: signals.direction, status: signals.status })
    .from(signals)
    .where(inArray(signals.status, ["win", "loss"]));

  const stats: Record<string, { correct: number; total: number }> = {};
  for (const r of rows) {
    const factors = (r.factors ?? {}) as Record<string, number>;
    const dirVal = r.direction === "long" ? 1 : -1;
    const won = r.status === "win";
    for (const [name, val] of Object.entries(factors)) {
      if (!BASE_WEIGHTS[name]) continue;
      stats[name] ??= { correct: 0, total: 0 };
      stats[name].total++;
      // factor "agreed" with the eventual outcome?
      const agreedWithTrade = val === dirVal;
      if ((won && agreedWithTrade) || (!won && !agreedWithTrade)) stats[name].correct++;
    }
  }
  const out: Record<string, Perf> = {};
  for (const [k, v] of Object.entries(stats)) out[k] = { ...v, winrate: v.total ? v.correct / v.total : 0.5 };
  return out;
}

// Modulated weights = base × learned reliability multiplier (cached 2 min).
export function getFactorWeights(): Record<string, number> {
  // Synchronous accessor backed by a cached async computation.
  return WEIGHTS_CACHE;
}

let WEIGHTS_CACHE: Record<string, number> = { ...BASE_WEIGHTS };
let MODEL_GEN = 1;
let MODEL_LOG: string[] = [];

export function getModelMeta() {
  return { generation: MODEL_GEN, log: MODEL_LOG.slice(0, 6) };
}

export async function refreshWeights(): Promise<void> {
  try {
    const perf = await cached("selflearn:perf", 60000, computeFactorPerformance);
    const next: Record<string, number> = {};
    for (const [name, base] of Object.entries(BASE_WEIGHTS)) {
      const p = perf[name];
      let mult = 1;
      // Adapt faster: only 3 resolved samples needed, wider modulation range.
      if (p && p.total >= 3) mult = Math.max(0.4, Math.min(1.7, 0.45 + p.winrate * 1.15));
      next[name] = Math.round(base * mult * 100) / 100;
    }
    const gen = MODEL_GEN + 1;
    MODEL_GEN = gen;
    MODEL_LOG.unshift(`Gen ${gen}: re-tuned ${Object.keys(next).length} factors from ${Object.values(perf).reduce((s, p) => s + p.total, 0)} outcomes`);
    if (MODEL_LOG.length > 12) MODEL_LOG.pop();
    WEIGHTS_CACHE = next;
  } catch {
    /* keep previous weights */
  }
}

// Record the scanner's top picks (throttled).
let lastPersistedGen = 0;
let lastPersistedAt = 0;
export async function recordTop(generatedAt: number, top: CoinSignal[]): Promise<void> {
  const now = Date.now();
  if (generatedAt === lastPersistedGen) return;
  if (now - lastPersistedAt < 180000) return; // ~3 min
  lastPersistedAt = now;
  lastPersistedGen = generatedAt;
  try {
    await db.insert(signals).values(
      top.map((s, i) => ({
        symbol: s.symbol,
        timeframe: s.timeframe,
        direction: s.direction,
        price: String(s.price),
        entry: String(s.entry),
        takeProfit: String(s.takeProfit),
        stopLoss: String(s.stopLoss),
        confidence: s.confidence,
        score: String(s.score),
        rank: i + 1,
        reasons: s.reasons,
        indicators: s.indicators,
        votes: s.votes,
        factors: s.factors,
        htfAgrees: s.htf?.agrees ?? null,
        status: "active",
      })),
    );
  } catch {
    /* best-effort */
  }
}

// Mark active signals WIN/LOSS/EXPIRED based on the latest price.
export async function reconcile(): Promise<void> {
  let rows: { id: number; symbol: string; direction: string; entry: string; takeProfit: string; stopLoss: string; peak: string | null; trough: string | null; createdAt: Date }[];
  try {
    rows = await db
      .select({
        id: signals.id,
        symbol: signals.symbol,
        direction: signals.direction,
        entry: signals.entry,
        takeProfit: signals.takeProfit,
        stopLoss: signals.stopLoss,
        peak: signals.peak,
        trough: signals.trough,
        createdAt: signals.createdAt,
      })
      .from(signals)
      .where(eq(signals.status, "active"))
      .limit(120);
  } catch {
    return;
  }
  if (rows.length === 0) return;

  const tickers = await cached("binance:ticker24h", 20000, fetchTicker24h);
  const priceMap = new Map<string, number>();
  for (const t of tickers) priceMap.set(t.symbol, Number(t.lastPrice));

  const now = Date.now();
  for (const r of rows) {
    const price = priceMap.get(r.symbol);
    if (price == null) continue;
    const tp = Number(r.takeProfit);
    const sl = Number(r.stopLoss);
    const long = r.direction === "long";
    const peak = Math.max(Number(r.peak ?? r.entry), price);
    const trough = Math.min(Number(r.trough ?? r.entry), price);
    const expired = now - r.createdAt.getTime() > 6 * 3600 * 1000;
    let status: "win" | "loss" | "expired" | null = null;
    let exitPrice: number | null = null;
    if ((long && price >= tp) || (!long && price <= tp)) {
      status = "win";
      exitPrice = tp;
    } else if ((long && price <= sl) || (!long && price >= sl)) {
      status = "loss";
      exitPrice = sl;
    } else if (expired) {
      status = "expired";
      exitPrice = price;
    }
    try {
      if (status) {
        await db
          .update(signals)
          .set({ status, exitPrice: exitPrice != null ? String(exitPrice) : null, resolvedAt: new Date(), peak: String(peak), trough: String(trough) })
          .where(eq(signals.id, r.id));
      } else {
        await db.update(signals).set({ peak: String(peak), trough: String(trough) }).where(eq(signals.id, r.id));
      }
    } catch {
      /* ignore */
    }
  }
}

export type Accuracy = {
  tracked: number;
  active: number;
  resolved: number;
  wins: number;
  losses: number;
  winrate: number;
  recentWinrate: number;
};

export async function getAccuracy(): Promise<Accuracy> {
  try {
    const [totalRow] = await db.select({ n: sql<number>`count(*)::int` }).from(signals);
    const [activeRow] = await db.select({ n: sql<number>`count(*)::int` }).from(signals).where(eq(signals.status, "active"));
    const [winRow] = await db.select({ n: sql<number>`count(*)::int` }).from(signals).where(eq(signals.status, "win"));
    const [lossRow] = await db.select({ n: sql<number>`count(*)::int` }).from(signals).where(eq(signals.status, "loss"));
    const recent = await db
      .select({ status: signals.status })
      .from(signals)
      .where(and(isNull(sql`false`), inArray(signals.status, ["win", "loss"])))
      .orderBy(desc(signals.resolvedAt))
      .limit(20);
    const recentWins = recent.filter((r) => r.status === "win").length;
    const recentDecided = recent.length;
    const wins = winRow?.n ?? 0;
    const losses = lossRow?.n ?? 0;
    const resolved = wins + losses;
    return {
      tracked: totalRow?.n ?? 0,
      active: activeRow?.n ?? 0,
      resolved,
      wins,
      losses,
      winrate: resolved ? wins / resolved : 0,
      recentWinrate: recentDecided ? recentWins / recentDecided : 0,
    };
  } catch {
    return { tracked: 0, active: 0, resolved: 0, wins: 0, losses: 0, winrate: 0, recentWinrate: 0 };
  }
}

export async function getFactorLeaderboard(): Promise<{ name: string; winrate: number; total: number; weight: number }[]> {
  const perf = await cached("selflearn:perf", 120000, computeFactorPerformance);
  return Object.entries(BASE_WEIGHTS)
    .map(([name, base]) => ({
      name,
      winrate: perf[name]?.winrate ?? 0,
      total: perf[name]?.total ?? 0,
      weight: Math.round(base * 100) / 100,
    }))
    .filter((x) => x.total >= 3)
    .sort((a, b) => b.winrate - a.winrate);
}
