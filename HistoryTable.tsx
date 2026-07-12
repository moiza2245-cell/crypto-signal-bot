import type { Signal } from "@/db/schema";
import { dirColor, fmtPrice, timeAgo } from "@/lib/format";

export function HistoryTable({ history }: { history: Signal[] }) {
  const wins = history.filter((h) => h.status === "win").length;
  const losses = history.filter((h) => h.status === "loss").length;
  const decided = wins + losses;
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-950/60">
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
        <h3 className="text-sm font-semibold text-white">🧾 Signal Journal</h3>
        <span className="text-[10px] uppercase tracking-wide text-slate-500">
          {decided > 0 ? `${wins}W / ${losses}L · ${(wins / decided * 100).toFixed(0)}% hit-rate` : "tracking outcomes…"}
        </span>
      </div>
      <div className="max-h-[360px] overflow-y-auto">
        <table className="w-full text-left text-xs">
          <thead className="sticky top-0 bg-slate-950/95 text-[10px] uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-3 py-2">Time</th>
              <th className="px-3 py-2">Coin</th>
              <th className="px-3 py-2 text-center">Dir</th>
              <th className="px-3 py-2 text-right">Entry</th>
              <th className="px-3 py-2 text-right">TP</th>
              <th className="px-3 py-2 text-right">SL</th>
              <th className="px-3 py-2 text-right">Conf</th>
            </tr>
          </thead>
          <tbody>
            {history.length === 0 && (
              <tr>
                <td colSpan={8} className="px-3 py-6 text-center text-slate-500">
                  First auto-saved signals will appear here within a few minutes…
                </td>
              </tr>
            )}
            {history.map((h) => (
              <tr key={h.id} className="border-t border-slate-800/60">
                <td className="px-3 py-2 text-slate-500">{timeAgo(h.createdAt)}</td>
                <td className="px-3 py-2 font-semibold text-slate-200">{h.symbol.replace("USDT", "")}</td>
                <td className={`px-3 py-2 text-center font-semibold uppercase ${dirColor(h.direction)}`}>{h.direction.slice(0, 4)}</td>
                <td className="px-3 py-2 text-right font-mono text-slate-400">${fmtPrice(Number(h.price))}</td>
                <td className="px-3 py-2 text-right font-mono text-emerald-400">${fmtPrice(Number(h.takeProfit))}</td>
                <td className="px-3 py-2 text-right font-mono text-rose-400">${fmtPrice(Number(h.stopLoss))}</td>
                <td className="px-3 py-2 text-right font-mono text-slate-300">{h.confidence}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
