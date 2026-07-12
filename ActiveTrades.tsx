"use client";

import { useEffect, useState } from "react";
import type { Trade } from "@/db/schema";
import { dirBg, fmtPrice } from "@/lib/format";

type Live = Record<string, { last: number; change: number; mark: number | null; index: number | null }>;

export function ActiveTrades({
  trades,
  livePrices,
  onClose,
  onOpenChart,
}: {
  trades: Trade[];
  livePrices: Live;
  onClose: (id: number) => void;
  onOpenChart: (symbol: string) => void;
}) {
  const [closing, setClosing] = useState<number | null>(null);

  if (trades.length === 0) return null;

  return (
    <section className="mt-6">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-xl font-bold text-white">
          ⚡ Active Trades
          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-semibold text-emerald-300 ring-1 ring-emerald-500/30">{trades.length}</span>
        </h2>
        <span className="text-xs text-slate-500">live PnL · synced across devices</span>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {trades.map((t) => {
          const live = livePrices[t.symbol]?.last ?? Number(t.entry);
          const entry = Number(t.entry);
          const qty = Number(t.quantity);
          const margin = Number(t.margin);
          const long = t.direction === "long";
          const pnl = qty * (long ? live - entry : entry - live);
          const pnlPct = margin > 0 ? (pnl / margin) * 100 : 0;
          const tp = Number(t.takeProfit);
          const sl = Number(t.stopLoss);
          const up = pnl >= 0;
          return (
            <div key={t.id} className={`rounded-2xl border bg-slate-950/60 p-4 ring-1 ${up ? "border-emerald-500/30 ring-emerald-500/10" : "border-rose-500/30 ring-rose-500/10"}`}>
              <div className="flex items-start justify-between">
                <div>
                  <button onClick={() => onOpenChart(t.symbol)} className="text-base font-bold text-white hover:text-cyan-300">
                    {t.base}
                  </button>
                  <span className="ml-1 text-[10px] text-slate-500">/USDT · {t.leverage}×</span>
                  <div className={`mt-0.5 inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ring-1 ${dirBg(t.direction)}`}>
                    {t.direction}
                  </div>
                </div>
                <div className="text-right">
                  <div className={`font-mono text-lg font-bold ${up ? "text-emerald-400" : "text-rose-400"}`}>
                    {up ? "+" : ""}${pnl.toFixed(2)}
                  </div>
                  <div className={`text-[11px] font-semibold ${up ? "text-emerald-400" : "text-rose-400"}`}>
                    {up ? "+" : ""}{pnlPct.toFixed(2)}%
                  </div>
                </div>
              </div>

              <div className="mt-3 grid grid-cols-3 gap-1.5 text-center text-[11px]">
                <Box label="Entry" value={`$${fmtPrice(entry)}`} />
                <Box label="TP" value={`$${fmtPrice(tp)}`} tone="text-emerald-300" />
                <Box label="SL" value={`$${fmtPrice(sl)}`} tone="text-rose-300" />
              </div>
              <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                <span>Live: <span className="font-mono text-slate-300">${fmtPrice(live)}</span></span>
                <span>R:R 1:{Number(t.riskReward).toFixed(1)} · {t.confidence}% conf</span>
              </div>

              <div className="mt-3 flex gap-2">
                <button
                  onClick={() => onOpenChart(t.symbol)}
                  className="flex-1 rounded-lg bg-slate-800/70 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
                >
                  Chart
                </button>
                <button
                  onClick={async () => {
                    setClosing(t.id);
                    await onClose(t.id);
                    setClosing(null);
                  }}
                  disabled={closing === t.id}
                  className="flex-[1.4] rounded-lg bg-rose-500/80 py-1.5 text-xs font-bold text-white hover:bg-rose-500 disabled:opacity-50"
                >
                  {closing === t.id ? "Closing…" : "✕ Close trade"}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function Box({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-lg bg-slate-800/40 py-1.5">
      <div className="text-[9px] uppercase text-slate-500">{label}</div>
      <div className={`font-mono font-semibold ${tone ?? "text-slate-200"}`}>{value}</div>
    </div>
  );
}
