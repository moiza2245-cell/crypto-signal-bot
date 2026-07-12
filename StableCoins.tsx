"use client";

import { fmtPrice, fmtPct } from "@/lib/format";

type StableCoin = { symbol: string; base: string; price: number; change: number; mark: number | null; index: number | null };

// Top stablecoin pairs (USDT-quoted stablecoins) — monitored for arbitrage
// opportunities and yield plays. These are the most liquid stable pairs.
const STABLE_SYMBOLS = ["USDCUSDT", "FDUSDUSDT", "TUSDUSDT", "DAIUSDT", "BUSDUSDT", "USDPUSDT", "EURUSDT", "AEURUSDT", "EURIUSDT", "PYUSDUSDT"];

export function StableCoins({ livePrices }: { livePrices: Record<string, { last: number; change: number; mark: number | null; index: number | null }> }) {
  // Rank by absolute price deviation from $1 (biggest opportunity first)
  const coins = STABLE_SYMBOLS
    .map((s) => {
      const lp = livePrices[s];
      return {
        symbol: s,
        base: s.replace("USDT", ""),
        price: lp?.last ?? 0,
        change: lp?.change ?? 0,
        mark: lp?.mark ?? null,
        index: lp?.index ?? null,
      };
    })
    .filter((c) => c.price > 0)
    .sort((a, b) => Math.abs(b.price - 1) - Math.abs(a.price - 1))
    .slice(0, 6);

  if (coins.length === 0) return null;

  return (
    <section className="mt-6">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-lg font-bold text-white">
          🛡️ Stablecoins
          <span className="text-xs font-normal text-slate-500">— arbitrage & peg monitoring</span>
        </h2>
        <span className="text-[10px] uppercase tracking-wide text-slate-500">live every second</span>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {coins.map((c) => {
          const deviation = ((c.price - 1) * 100);
          const off = Math.abs(deviation) > 0.1;
          return (
            <div key={c.symbol} className={`rounded-xl border bg-slate-950/60 p-3 ${off ? "border-amber-500/30 ring-1 ring-amber-500/10" : "border-slate-800"}`}>
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-white">{c.base}</span>
                {off && <span className="text-amber-400" title="Deviating from peg">⚡</span>}
              </div>
              <div className="mt-1 font-mono text-lg font-bold text-white">${fmtPrice(c.price)}</div>
              <div className={`text-[10px] font-semibold ${deviation > 0 ? "text-emerald-400" : deviation < 0 ? "text-rose-400" : "text-slate-500"}`}>
                {deviation >= 0 ? "+" : ""}{deviation.toFixed(3)}% peg
              </div>
              {c.mark != null && (
                <div className="mt-1 font-mono text-[9px] text-slate-600">
                  M: ${fmtPrice(c.mark)} · I: ${c.index != null ? fmtPrice(c.index) : "—"}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
