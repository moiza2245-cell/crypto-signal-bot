"use client";

import { useEffect, useState } from "react";
import { dirBg, fmtPrice } from "@/lib/format";

type Signal = {
  direction: string;
  entry: number;
  takeProfit: number;
  stopLoss: number;
  confidence: number;
  riskReward: number;
  rewardPct: number;
  riskPct: number;
  indicators: { atrPct: number };
  reasons: { text: string; bias: string }[];
};

type Plan = {
  ok: boolean;
  error?: string;
  mode: string;
  direction: string;
  capital: number;
  entry: number;
  takeProfit: number;
  stopLoss: number;
  riskPercent: number;
  riskAmount: number;
  stopDistancePct: number;
  quantity: number;
  notional: number;
  leverage: number;
  tier: string;
  margin: number;
  marginPct: number;
  liquidation: number;
  liquidationDistancePct: number;
  potentialProfit: number;
  potentialLoss: number;
  roiOnMargin: number;
  roiOnCapital: number;
  rMultiple: number;
  targetR: number;
  notes: string[];
};

export function TradePlanner({ symbol, onClose, onOpened }: { symbol: string; onClose: () => void; onOpened: () => void }) {
  const [step, setStep] = useState<"capital" | "plan">("capital");
  const [capital, setCapital] = useState("");
  const [loading, setLoading] = useState(false);
  const [opening, setOpening] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [signal, setSignal] = useState<Signal | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);

  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const compute = async () => {
    const cap = Number(capital);
    if (!isFinite(cap) || cap <= 0) {
      setErr("Please enter a valid capital amount.");
      return;
    }
    setLoading(true);
    setErr(null);
    try {
      const ctrl = new AbortController();
      const to = setTimeout(() => ctrl.abort(), 25000);
      const res = await fetch("/api/plan", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ symbol, capital: cap }),
        signal: ctrl.signal,
      });
      clearTimeout(to);
      const r = await res.json();
      if (!r.ok) {
        setErr(r.error ?? "Could not build a plan.");
        setLoading(false);
        return;
      }
      setSignal(r.signal);
      setPlan(r.plan);
      setStep("plan");
    } catch (e) {
      setErr(e instanceof DOMException && e.name === "AbortError"
        ? "Analysis timed out — server is busy. Please retry."
        : "Connection issue — please check your network and retry.");
    }
    setLoading(false);
  };

  const openTrade = async () => {
    const cap = Number(capital);
    setOpening(true);
    setErr(null);
    try {
      const ctrl = new AbortController();
      const to = setTimeout(() => ctrl.abort(), 25000);
      const res = await fetch("/api/trades", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ symbol, capital: cap }),
        signal: ctrl.signal,
      });
      clearTimeout(to);
      const r = await res.json();
      if (!r.ok) {
        setErr(r.error ?? "Could not open trade.");
        setOpening(false);
        return;
      }
      onOpened();
      onClose();
    } catch {
      setErr("Connection issue — please retry.");
    }
    setOpening(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/75 p-3 backdrop-blur-sm sm:p-6" onClick={onClose}>
      <div className="my-4 w-full max-w-lg rounded-2xl border border-slate-700 bg-slate-950 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3">
          <div className="flex items-center gap-2">
            <span className="text-lg font-bold text-white">{symbol.replace("USDT", "")}</span>
            <span className="text-xs text-slate-500">/USDT · Position Planner</span>
          </div>
          <button onClick={onClose} className="rounded-lg px-3 py-1 text-slate-400 hover:bg-slate-800 hover:text-white">✕</button>
        </div>

        <div className="space-y-4 p-5">
          {step === "capital" && (
            <div>
              <div className="mb-4 flex items-center gap-2 text-xs">
                <span className="rounded-full bg-cyan-500/15 px-2 py-0.5 font-semibold text-cyan-300 ring-1 ring-cyan-500/30">Step 1</span>
                <span className="text-slate-400">Enter your total trading capital</span>
              </div>
              <label className="text-xs font-medium text-slate-400">Total capital (USDT)</label>
              <div className="mt-1 flex items-center rounded-xl border border-slate-700 bg-slate-900 px-3 focus-within:border-cyan-500">
                <span className="text-slate-500">$</span>
                <input
                  autoFocus
                  type="number"
                  inputMode="decimal"
                  value={capital}
                  onChange={(e) => setCapital(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && compute()}
                  placeholder="e.g. 1000"
                  className="w-full bg-transparent py-3 text-lg font-semibold text-white placeholder-slate-600 outline-none"
                />
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {[10, 50, 100, 500, 1000, 5000, 10000].map((v) => (
                  <button key={v} onClick={() => setCapital(String(v))} className="rounded-lg bg-slate-800 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-700">
                    ${v.toLocaleString()}
                  </button>
                ))}
              </div>
              {err && <p className="mt-2 text-sm text-rose-400">{err}</p>}
              <button
                onClick={compute}
                disabled={loading}
                className="mt-4 w-full rounded-xl bg-gradient-to-r from-emerald-400 to-cyan-500 py-3 text-sm font-bold text-slate-950 transition hover:opacity-90 disabled:opacity-50"
              >
                {loading ? "Calculating optimal plan…" : "Build position plan →"}
              </button>
              <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
                The engine sizes your position by risk, then pushes leverage to the maximum that keeps your stop firing before liquidation — maximising profit while staying mathematically safe. This is risk math, not financial advice.
              </p>
            </div>
          )}

          {step === "plan" && plan && signal && (
            <div>
              <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
                <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-semibold text-emerald-300 ring-1 ring-emerald-500/30">Step 2</span>
                <span className={`rounded-full px-2 py-0.5 font-bold uppercase ring-1 ${dirBg(signal.direction)}`}>{signal.direction} · {signal.confidence}% conf</span>
                <span className="rounded-full bg-amber-500/15 px-2 py-0.5 font-semibold text-amber-300 ring-1 ring-amber-500/30">{plan.tier}</span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <Big label="Max Leverage" value={`${plan.leverage}×`} sub={`ceiling ${plan.rMultiple > 0 ? "" : ""}safe up to liq`} tone="text-cyan-300" highlight />
                <Big label="Required Margin" value={`$${fmtPrice(plan.margin)}`} sub={`${plan.marginPct.toFixed(1)}% of capital`} tone="text-amber-300" />
                <Big label="Position Size" value={plan.quantity < 1 ? plan.quantity.toPrecision(4) : plan.quantity.toLocaleString("en-US", { maximumFractionDigits: 3 })} sub={`Notional $${fmtPrice(plan.notional)}`} tone="text-slate-200" />
                <Big label="Max Risk" value={`$${fmtPrice(plan.potentialLoss)}`} sub={`${plan.riskPercent.toFixed(2)}% · SL ${plan.stopDistancePct.toFixed(2)}%`} tone="text-rose-300" />
                <Big label="Target Profit" value={`$${fmtPrice(plan.potentialProfit)}`} sub={`1:${plan.rMultiple.toFixed(1)} · aim ${plan.targetR}R`} tone="text-emerald-300" />
                <Big label="ROI" value={`+${plan.roiOnMargin.toFixed(0)}%`} sub={`+${plan.roiOnCapital.toFixed(1)}% on capital`} tone="text-emerald-300" />
              </div>

              <div className="mt-3 rounded-xl border border-slate-800 bg-slate-900/40 p-3">
                <div className="grid grid-cols-3 gap-2 text-center text-xs">
                  <Lvl label="Entry" value={fmtPrice(signal.entry)} />
                  <Lvl label="Take Profit" value={fmtPrice(plan.takeProfit)} tone="text-emerald-300" />
                  <Lvl label="Stop Loss" value={fmtPrice(signal.stopLoss)} tone="text-rose-300" />
                </div>
                <div className="mt-2 border-t border-slate-800 pt-2 text-center text-xs text-slate-400">
                  ≈ Liquidation <span className="font-mono text-amber-300">${fmtPrice(plan.liquidation)}</span> ({plan.liquidationDistancePct.toFixed(1)}% away) — stop fires first
                </div>
              </div>

              {plan.notes.length > 0 && (
                <ul className="mt-3 space-y-1">
                  {plan.notes.map((n, i) => (
                    <li key={i} className="flex items-start gap-2 text-xs text-slate-400">
                      <span className="text-cyan-400">▸</span> {n}
                    </li>
                  ))}
                </ul>
              )}

              {err && <p className="mt-2 text-sm text-rose-400">{err}</p>}

              <button
                onClick={openTrade}
                disabled={opening}
                className="mt-4 w-full rounded-xl bg-gradient-to-r from-emerald-400 to-cyan-500 py-3 text-sm font-bold text-slate-950 transition hover:opacity-90 disabled:opacity-50"
              >
                {opening ? "Opening trade…" : "✓ Confirm & open trade → Active Trades"}
              </button>
              <div className="mt-2 flex gap-2">
                <button onClick={() => setStep("capital")} className="flex-1 rounded-lg bg-slate-800 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700">
                  ← Change capital
                </button>
                <button onClick={compute} className="flex-1 rounded-lg bg-slate-800 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700">
                  ↻ Recalc (live)
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Big({ label, value, sub, tone, highlight }: { label: string; value: string; sub?: string; tone: string; highlight?: boolean }) {
  return (
    <div className={`rounded-xl border bg-slate-900/40 p-3 ${highlight ? "border-cyan-500/40 ring-1 ring-cyan-500/20" : "border-slate-800"}`}>
      <div className="text-[10px] uppercase tracking-wide text-slate-500">{label}</div>
      <div className={`mt-0.5 font-mono text-xl font-bold ${tone}`}>{value}</div>
      {sub && <div className="text-[10px] text-slate-500">{sub}</div>}
    </div>
  );
}
function Lvl({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div>
      <div className="text-[10px] uppercase text-slate-500">{label}</div>
      <div className={`font-mono font-semibold ${tone ?? "text-slate-200"}`}>${value}</div>
    </div>
  );
}
