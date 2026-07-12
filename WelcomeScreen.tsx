"use client";

import { useEffect, useState } from "react";
import { Logo, Wordmark } from "./Logo";

export type TradeStyle = "scalp" | "swing" | "day";
export const STYLE_LABELS: Record<TradeStyle, string> = { scalp: "Scalping", swing: "Swing", day: "Day Trade" };

const STYLES: { id: TradeStyle; emoji: string; title: string; desc: string; tf: string; strategy: string; risk: string; freq: string; color: string }[] = [
  {
    id: "scalp",
    emoji: "⚡",
    title: "Scalping",
    desc: "Profit from tiny price moves using high leverage. Requires strict stop-losses and constant attention.",
    tf: "1m · 5m · 15m",
    strategy: "High-leverage micro-moves",
    risk: "High stress · strict SLs",
    freq: "Dozens–hundreds daily",
    color: "from-amber-400 to-orange-500",
  },
  {
    id: "day",
    emoji: "📊",
    title: "Day Trade",
    desc: "Capitalise on intraday trends. All positions closed before the day ends — no overnight funding fees.",
    tf: "15m · 1h",
    strategy: "Intraday trends & sessions",
    risk: "Moderate stress · no overnight",
    freq: "1–5 trades daily",
    color: "from-cyan-400 to-blue-500",
  },
  {
    id: "swing",
    emoji: "🌊",
    title: "Swing",
    desc: "Ride macro market trends and larger price swings. Lower daily stress but exposed to overnight gaps.",
    tf: "1h · 4h · Daily",
    strategy: "Macro trends & big swings",
    risk: "Low daily stress · overnight gaps",
    freq: "Few trades per month",
    color: "from-emerald-400 to-teal-500",
  },
];

export function WelcomeScreen({
  recommended,
  onSelect,
}: {
  recommended: TradeStyle | null;
  onSelect: (style: TradeStyle) => void;
}) {
  const [picked, setPicked] = useState<TradeStyle | null>(null);
  const [phase, setPhase] = useState<0 | 1>(0);

  useEffect(() => {
    const t = setTimeout(() => setPhase(1), 1600);
    return () => clearTimeout(t);
  }, []);

  const confirm = () => {
    if (picked) onSelect(picked);
  };

  return (
    <div className="fixed inset-0 z-[100] grid place-items-center overflow-y-auto bg-[#060912] p-4">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-40 left-1/2 h-[40rem] w-[40rem] -translate-x-1/2 rounded-full bg-emerald-500/10 blur-3xl" />
        <div className="absolute -bottom-40 right-0 h-[30rem] w-[30rem] rounded-full bg-cyan-500/10 blur-3xl" />
      </div>

      <div className="relative w-full max-w-2xl text-center">
        {phase === 0 ? (
          <div className="animate-fade-in">
            <div className="animate-float mx-auto mb-6 w-fit">
              <Logo size={84} />
            </div>
            <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl">
              <Wordmark />
            </h1>
            <p className="mt-3 text-sm uppercase tracking-[0.25em] text-slate-500">Precision Signal Engine</p>
            <div className="mx-auto mt-6 h-1 w-32 overflow-hidden rounded-full bg-slate-800">
              <div className="h-full w-1/2 animate-pulse rounded-full bg-gradient-to-r from-emerald-400 to-cyan-400" />
            </div>
            <p className="mt-4 text-xs text-slate-600">Initializing market intelligence…</p>
          </div>
        ) : (
          <div className="animate-fade-in">
            <div className="mb-2 flex justify-center">
              <Logo size={52} />
            </div>
            <h2 className="text-2xl font-bold text-white sm:text-3xl">Welcome to KAIRON</h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
              Choose your trading style. KAIRON will tailor its signals, targets & position plans accordingly.
            </p>

            {recommended && (
              <div className="mx-auto mt-4 inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-4 py-1.5 text-xs font-semibold text-emerald-300">
                🧠 KAIRON recommends <span className="font-bold uppercase">{STYLE_LABELS[recommended]}</span> based on current market conditions
              </div>
            )}

            <div className="mt-6 grid gap-3 sm:grid-cols-3">
              {STYLES.map((s) => (
                <button
                  key={s.id}
                  onClick={() => setPicked(s.id)}
                  className={`group relative overflow-hidden rounded-2xl border p-5 text-left transition ${
                    picked === s.id
                      ? "border-cyan-500 bg-slate-900/80 ring-2 ring-cyan-500/40"
                      : "border-slate-800 bg-slate-950/60 hover:border-slate-600 hover:bg-slate-900/50"
                  }`}
                >
                  {recommended === s.id && (
                    <span className="absolute right-2 top-2 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-bold uppercase text-emerald-300">pick</span>
                  )}
                  <div className={`mb-3 grid h-12 w-12 place-items-center rounded-xl bg-gradient-to-br ${s.color} text-2xl`}>{s.emoji}</div>
                  <div className="text-base font-bold text-white">{s.title}</div>
                  <div className="mt-1 text-[11px] leading-relaxed text-slate-400">{s.desc}</div>
                  <div className="mt-2 font-mono text-[10px] text-cyan-400">📈 {s.tf}</div>
                  <div className="mt-1 text-[10px] text-slate-500">{s.strategy}</div>
                  <div className="mt-0.5 text-[10px] text-slate-500">⚠ {s.risk}</div>
                  <div className="mt-0.5 text-[10px] text-slate-500">🔄 {s.freq}</div>
                </button>
              ))}
            </div>

            <button
              onClick={confirm}
              disabled={!picked}
              className="mt-6 w-full max-w-xs rounded-xl bg-gradient-to-r from-emerald-400 to-cyan-500 py-3 text-sm font-bold text-slate-950 transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {picked ? `Start ${STYLE_LABELS[picked]} mode →` : "Select a style to continue"}
            </button>
            <p className="mt-3 text-[11px] text-slate-600">You can change this anytime from the header.</p>
          </div>
        )}
      </div>
    </div>
  );
}
