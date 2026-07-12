"use client";

import { useEffect, useState } from "react";
import type { CoinSignal } from "@/lib/scanner";
import { dirBg, fmtPct, fmtPrice } from "@/lib/format";
import { CandleChart } from "./CandleChart";
import { ConfRing } from "./ConfRing";

type ChartCandle = { time: number; open: number; high: number; low: number; close: number };

export function DetailModal({ symbol, onClose, onTrade }: { symbol: string; onClose: () => void; onTrade: (symbol: string) => void }) {
  const [signal, setSignal] = useState<CoinSignal | null>(null);
  const [candles, setCandles] = useState<ChartCandle[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setErr(null);
    const ctrl = new AbortController();
    Promise.all([
      fetch(`/api/coin/${symbol}`, { signal: ctrl.signal }).then((r) => r.json()),
      fetch(`/api/chart/${symbol}`, { signal: ctrl.signal }).then((r) => r.json()),
    ])
      .then(([coin, chart]) => {
        if (!active) return;
        if (coin.ok) setSignal(coin.signal);
        else setErr(coin.error ?? "analysis failed");
        if (chart.ok) setCandles(chart.candles);
      })
      .catch(() => active && setErr("Loading chart data — please retry."))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
      ctrl.abort();
    };
  }, [symbol]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-3 backdrop-blur-sm sm:p-6" onClick={onClose}>
      <div
        className="relative my-4 w-full max-w-4xl rounded-2xl border border-slate-700 bg-slate-950 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-800 bg-slate-950/95 px-5 py-3 backdrop-blur">
          <div className="flex items-center gap-3">
            <span className="text-lg font-bold text-white">{symbol.replace("USDT", "")}</span>
            <span className="text-xs text-slate-500">/USDT · 15m</span>
            {signal && (
              <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-bold uppercase ring-1 ${dirBg(signal.direction)}`}>
                {signal.direction}
              </span>
            )}
          </div>
          <button onClick={onClose} className="rounded-lg px-3 py-1 text-slate-400 hover:bg-slate-800 hover:text-white">
            ✕
          </button>
        </div>

        <div className="space-y-5 p-5">
          {loading && <div className="grid h-64 place-items-center text-slate-400">Analysing {symbol}…</div>}
          {err && <div className="grid h-40 place-items-center text-rose-400">{err}</div>}

          {signal && (
            <>
              <div className="flex items-center gap-4">
                <ConfRing value={signal.confidence} size={64} />
                <div>
                  <div className="font-mono text-2xl font-bold text-white">${fmtPrice(signal.price)}</div>
                  <div className="mt-0.5 flex gap-3 font-mono text-[11px] text-slate-500">
                    <span>Mark: <span className="text-slate-400">—</span></span>
                    <span>Index: <span className="text-slate-400">—</span></span>
                  </div>
                  <div className={`text-sm font-semibold ${signal.change24h >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                    {fmtPct(signal.change24h)} · 24h
                  </div>
                  <div className="text-[11px] text-slate-400">Confluence {signal.agreement}% · {signal.votes.length} indicators</div>
                </div>
                <div className="ml-auto text-right">
                  <div className="text-xs text-slate-500">Trend quality</div>
                  <div className="font-mono text-xl font-bold text-cyan-300">{signal.quality}<span className="text-sm text-slate-500">/100</span></div>
                  <div className="text-[11px] text-slate-400">{signal.adxLabel}</div>
                </div>
              </div>

              {signal.direction !== "neutral" && (
                <button
                  onClick={() => onTrade(symbol)}
                  className="w-full rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 py-2.5 text-sm font-bold text-slate-950 transition hover:opacity-90"
                >
                  ⚡ Trade this setup — size my position
                </button>
              )}

              <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-2">
                <CandleChart candles={candles} />
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Stat label="Entry" value={`$${fmtPrice(signal.entry)}`} />
                <Stat label="Take Profit" value={`$${fmtPrice(signal.takeProfit)}`} sub={`+${signal.rewardPct.toFixed(2)}%`} tone="text-emerald-300" />
                <Stat label="Stop Loss" value={`$${fmtPrice(signal.stopLoss)}`} sub={`-${signal.riskPct.toFixed(2)}%`} tone="text-rose-300" />
                <Stat label="Risk / Reward" value={`1:${signal.riskReward.toFixed(2)}`} tone="text-cyan-300" />
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                <Ind label="RSI (14)" value={signal.indicators.rsi} />
                <Ind label="ADX" value={signal.indicators.adx.adx} />
                <Ind label="+DI" value={signal.indicators.adx.plusDI} />
                <Ind label="-DI" value={signal.indicators.adx.minusDI} />
                <Ind label="MACD" value={signal.indicators.macd.histogram} />
                <Ind label="Stoch %K" value={signal.indicators.stoch.k} />
                <Ind label="EMA 20" value={signal.indicators.ema20} />
                <Ind label="EMA 50" value={signal.indicators.ema50} />
                <Ind label="EMA 200" value={signal.indicators.ema200} />
                <Ind label="ATR" value={signal.indicators.atr} />
                <Ind label="ATR %" value={signal.indicators.atrPct} />
                <Ind label="BB width" value={signal.indicators.bb.bandwidth} />
              </div>

              <div>
                <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Detected patterns</h4>
                {signal.patterns.length ? (
                  <div className="flex flex-wrap gap-2">
                    {signal.patterns.map((p) => (
                      <span key={p.name} className={`rounded px-2 py-1 text-xs ${p.bias === "bull" ? "bg-emerald-500/10 text-emerald-300" : "bg-rose-500/10 text-rose-300"}`}>
                        ⬢ {p.name}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-slate-500">No textbook pattern on the latest candles.</p>
                )}
              </div>

              <div>
                <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Why this signal</h4>
                <ul className="space-y-1.5">
                  {signal.reasons.map((r, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm text-slate-300">
                      <span className={r.bias === "long" ? "text-emerald-400" : r.bias === "short" ? "text-rose-400" : "text-amber-400"}>
                        {r.bias === "long" ? "▲" : r.bias === "short" ? "▼" : "●"}
                      </span>
                      {r.text}
                    </li>
                  ))}
                </ul>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: string }) {
  return (
    <div className="rounded-lg bg-slate-800/40 p-3">
      <div className="text-[10px] uppercase tracking-wide text-slate-500">{label}</div>
      <div className={`font-mono text-base font-semibold ${tone ?? "text-slate-200"}`}>{value}</div>
      {sub && <div className={`text-[11px] ${tone ?? "text-slate-400"}`}>{sub}</div>}
    </div>
  );
}

function Ind({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border border-slate-800 bg-slate-900/40 px-3 py-2">
      <div className="text-[10px] uppercase tracking-wide text-slate-500">{label}</div>
      <div className="font-mono text-sm text-slate-200">{value}</div>
    </div>
  );
}
