import type { CoinSignal } from "@/lib/scanner";
import { dirBg, dirColor, fmtCompact, fmtPct, fmtPrice } from "@/lib/format";

export function RankTable({
  signals,
  livePrices,
  onSelect,
  onTrade,
  limit,
}: {
  signals: CoinSignal[];
  livePrices: Record<string, { last: number; change: number; mark: number | null; index: number | null }>;
  onSelect: (s: CoinSignal) => void;
  onTrade: (s: CoinSignal) => void;
  limit?: number;
}) {
  const shown = limit ? signals.slice(0, limit) : signals;
  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-950/60">
      <table className="w-full min-w-[940px] text-left text-sm">
        <thead className="bg-slate-900/80 text-[11px] uppercase tracking-wide text-slate-500">
          <tr>
            <th className="px-3 py-2.5">#</th>
            <th className="px-3 py-2.5">Coin</th>
            <th className="px-3 py-2.5 text-right">Price</th>
            <th className="px-3 py-2.5 text-right">24h</th>
            <th className="px-3 py-2.5 text-center">Signal</th>
            <th className="px-3 py-2.5 text-center">BO</th>
            <th className="px-3 py-2.5 text-right">Conf</th>
            <th className="px-3 py-2.5 text-right">Agree</th>
            <th className="px-3 py-2.5 text-center">1h</th>
            <th className="px-3 py-2.5 text-right">ADX</th>
            <th className="px-3 py-2.5 text-right">RSI</th>
            <th className="px-3 py-2.5 text-right">Entry</th>
            <th className="px-3 py-2.5 text-right">TP</th>
            <th className="px-3 py-2.5 text-right">SL</th>
            <th className="px-3 py-2.5 text-right">R:R</th>
            <th className="px-3 py-2.5 text-right">Vol</th>
            <th className="px-3 py-2.5"></th>
          </tr>
        </thead>
        <tbody>
          {shown.map((s, i) => {
            const live = livePrices[s.symbol];
            const price = live?.last ?? s.price;
            const change = live?.change ?? s.change24h;
            return (
              <tr key={s.symbol} className="cursor-pointer border-t border-slate-800/70 transition hover:bg-slate-800/40" onClick={() => onSelect(s)}>
                <td className="px-3 py-2 text-slate-500">{i + 1}</td>
                <td className="px-3 py-2">
                  <span className="font-semibold text-white">{s.base}</span>
                  <span className="text-[10px] text-slate-500">/USDT</span>
                </td>
                <td className="px-3 py-2 text-right font-mono text-slate-200">${fmtPrice(price)}</td>
                <td className={`px-3 py-2 text-right font-mono ${change >= 0 ? "text-emerald-400" : "text-rose-400"}`}>{fmtPct(change)}</td>
                <td className="px-3 py-2 text-center">
                  <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ring-1 ${dirBg(s.direction)}`}>
                    {s.direction === "long" ? "Long" : s.direction === "short" ? "Short" : "Neutral"}
                  </span>
                </td>
                <td className="px-3 py-2 text-center">
                  {s.breakout?.state === "breaking" ? (
                    <span className="text-emerald-400" title={s.breakout.label}>🟢</span>
                  ) : s.breakout?.state === "squeezing" ? (
                    <span className="text-amber-400" title={s.breakout.label}>🟡</span>
                  ) : s.breakout?.state === "consolidating" ? (
                    <span className="text-slate-600" title={s.breakout.label}>⚪</span>
                  ) : (
                    <span className="text-slate-700" title="Trending">🔵</span>
                  )}
                </td>
                <td className={`px-3 py-2 text-right font-mono font-semibold ${dirColor(s.direction)}`}>{s.confidence}</td>
                <td className="px-3 py-2 text-right font-mono text-cyan-300">{s.agreement}</td>
                <td className="px-3 py-2 text-center">
                  {s.htf ? (
                    <span className={s.htf.agrees ? "text-emerald-400" : "text-rose-400"}>{s.htf.agrees ? "✓" : "✗"}</span>
                  ) : (
                    <span className="text-slate-600">–</span>
                  )}
                </td>
                <td className="px-3 py-2 text-right font-mono text-cyan-300">{s.indicators.adx.adx}</td>
                <td className={`px-3 py-2 text-right font-mono ${s.indicators.rsi > 70 ? "text-rose-400" : s.indicators.rsi < 30 ? "text-emerald-400" : "text-slate-300"}`}>{s.indicators.rsi}</td>
                <td className="px-3 py-2 text-right font-mono text-slate-400">${fmtPrice(s.entry)}</td>
                <td className="px-3 py-2 text-right font-mono text-emerald-400">${fmtPrice(s.takeProfit)}</td>
                <td className="px-3 py-2 text-right font-mono text-rose-400">${fmtPrice(s.stopLoss)}</td>
                <td className="px-3 py-2 text-right font-mono text-cyan-300">{s.riskReward.toFixed(2)}</td>
                <td className="px-3 py-2 text-right font-mono text-slate-500">{fmtCompact(s.quoteVolume)}</td>
                <td className="px-3 py-2 text-right">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onTrade(s);
                    }}
                    className="rounded bg-cyan-500/20 px-2 py-1 text-[10px] font-bold text-cyan-300 hover:bg-cyan-500/30"
                  >
                    ⚡
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
