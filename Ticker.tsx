import { fmtPrice, fmtPct } from "@/lib/format";

type Row = { symbol: string; price: number; change: number };

export function Ticker({ rows }: { rows: Row[] }) {
  if (!rows.length) {
    return <div className="h-9 animate-pulse rounded bg-slate-800/40" />;
  }
  const doubled = [...rows, ...rows];
  return (
    <div className="relative overflow-hidden border-y border-slate-800 bg-slate-950/60">
      <div className="ticker-track flex w-max gap-6 py-2">
        {doubled.map((r, i) => {
          const up = r.change >= 0;
          return (
            <span key={`${r.symbol}-${i}`} className="flex items-center gap-2 whitespace-nowrap text-xs">
              <span className="font-semibold text-slate-200">{r.symbol.replace("USDT", "")}</span>
              <span className="font-mono text-slate-400">{fmtPrice(r.price)}</span>
              <span className={`font-mono ${up ? "text-emerald-400" : "text-rose-400"}`}>{fmtPct(r.change)}</span>
            </span>
          );
        })}
      </div>
    </div>
  );
}
