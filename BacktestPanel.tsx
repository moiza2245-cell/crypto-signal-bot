"use client";

import { useState } from "react";

type BacktestCoin = {
  symbol: string;
  totalTrades: number;
  wins: number;
  losses: number;
  winRate: number;
  expectancyR: number;
  profitable: boolean;
  maxConsecutiveLosses: number;
};

type BacktestData = {
  ok: boolean;
  results: BacktestCoin[];
  aggregateWinRate: number;
  aggregateExpectancy: number;
  totalTrades: number;
  error?: string;
};

export function BacktestPanel() {
  const [data, setData] = useState<BacktestData | null>(null);
  const [loading, setLoading] = useState(false);

  const run = async () => {
    setLoading(true);
    try {
      const r = await fetch("/api/backtest").then((r) => r.json());
      setData(r);
    } catch {
      setData({ ok: false, results: [], aggregateWinRate: 0, aggregateExpectancy: 0, totalTrades: 0, error: "Failed to run backtest." });
    }
    setLoading(false);
  };

  return (
    <section className="mt-6">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-lg font-bold text-white">
          📊 Strategy Backtest
          <span className="text-xs font-normal text-slate-500">— real historical accuracy</span>
        </h2>
        <button
          onClick={run}
          disabled={loading}
          className="rounded-lg bg-cyan-500/20 px-4 py-1.5 text-xs font-bold text-cyan-300 ring-1 ring-cyan-500/30 transition hover:bg-cyan-500/30 disabled:opacity-50"
        >
          {loading ? "Testing 500 candles × 10 coins…" : "▶ Run Backtest"}
        </button>
      </div>

      {data && !data.ok && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-300">
          {data.error}
        </div>
      )}

      {data && data.ok && (
        <div className="space-y-4">
          {/* Aggregate stats */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="Total Trades" value={String(data.totalTrades)} tone="text-white" />
            <Stat label="Win Rate" value={`${data.aggregateWinRate}%`} tone={data.aggregateWinRate >= 50 ? "text-emerald-400" : "text-rose-400"} />
            <Stat label="Expectancy (R)" value={`${data.aggregateExpectancy > 0 ? "+" : ""}${data.aggregateExpectancy}R`} tone={data.aggregateExpectancy > 0 ? "text-emerald-400" : "text-rose-400"} />
            <Stat label="Profitable?" value={data.aggregateExpectancy > 0 ? "✅ YES" : "❌ NO"} tone={data.aggregateExpectancy > 0 ? "text-emerald-400" : "text-rose-400"} />
          </div>

          <div className="text-xs text-slate-400">
            <strong>Expectancy</strong> = average profit/loss per trade in R multiples (risk units).
            Positive = strategy is profitable over time. This is based on {data.totalTrades} simulated trades across {data.results.length} coins over the last ~5 days.
          </div>

          {/* Per-coin breakdown */}
          <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-950/60">
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead className="bg-slate-900/80 text-[11px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">Coin</th>
                  <th className="px-3 py-2.5 text-right">Trades</th>
                  <th className="px-3 py-2.5 text-right">Wins</th>
                  <th className="px-3 py-2.5 text-right">Losses</th>
                  <th className="px-3 py-2.5 text-right">Win Rate</th>
                  <th className="px-3 py-2.5 text-right">Expectancy</th>
                  <th className="px-3 py-2.5 text-right">Max Loss Streak</th>
                </tr>
              </thead>
              <tbody>
                {data.results.map((r) => (
                  <tr key={r.symbol} className="border-t border-slate-800/70">
                    <td className="px-3 py-2 font-semibold text-white">{r.symbol.replace("USDT", "")}</td>
                    <td className="px-3 py-2 text-right font-mono text-slate-300">{r.totalTrades}</td>
                    <td className="px-3 py-2 text-right font-mono text-emerald-400">{r.wins}</td>
                    <td className="px-3 py-2 text-right font-mono text-rose-400">{r.losses}</td>
                    <td className={`px-3 py-2 text-right font-mono font-semibold ${r.winRate >= 50 ? "text-emerald-400" : "text-rose-400"}`}>{r.winRate}%</td>
                    <td className={`px-3 py-2 text-right font-mono font-semibold ${r.expectancyR > 0 ? "text-emerald-400" : "text-rose-400"}`}>
                      {r.expectancyR > 0 ? "+" : ""}{r.expectancyR}R
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-slate-400">{r.maxConsecutiveLosses}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {data.aggregateExpectancy <= 0 && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-200">
              ⚠️ The backtest shows this strategy is currently <strong>NOT profitable</strong> in recent market conditions.
              This means signals will lose money over time right now. Consider:
              <ul className="mt-2 space-y-1 text-amber-100/70">
                <li>• Waiting for better market conditions (trending BTC)</li>
                <li>• Using tighter position sizes (0.5% risk)</li>
                <li>• Paper-trading until expectancy turns positive</li>
              </ul>
            </div>
          )}
        </div>
      )}

      {!data && !loading && (
        <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-6 text-center text-sm text-slate-500">
          Click <strong className="text-cyan-300">"Run Backtest"</strong> to test the signal strategy against the last 5 days of historical data.
          This shows the REAL win rate and whether the strategy is profitable.
        </div>
      )}
    </section>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone: string }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-center">
      <div className="text-[10px] uppercase tracking-wide text-slate-500">{label}</div>
      <div className={`mt-1 font-mono text-xl font-bold ${tone}`}>{value}</div>
    </div>
  );
}
