import type { CoinSignal } from "@/lib/scanner";
import { dirBg, fmtPct, fmtPrice } from "@/lib/format";
import { ConfRing } from "./ConfRing";
import { Sparkline } from "./Sparkline";

export function TopCard({
  signal,
  rank,
  livePrice,
  markPrice,
  indexPrice,
  onOpen,
  onTrade,
}: {
  signal: CoinSignal;
  rank: number;
  livePrice?: number;
  markPrice?: number | null;
  indexPrice?: number | null;
  onOpen: (s: CoinSignal) => void;
  onTrade: (s: CoinSignal) => void;
}) {
  const long = signal.direction === "long";
  const price = livePrice ?? signal.price;
  const accent = long ? "emerald" : signal.direction === "short" ? "rose" : "amber";
  const rankBadge = ["🥇", "🥈", "🥉"][rank - 1] ?? `#${rank}`;
  const ind = signal.indicators;
  const bo = signal.breakout;

  return (
    <div
      className={`group relative overflow-hidden rounded-2xl border bg-gradient-to-b from-slate-900/80 to-slate-950 p-5 shadow-xl ring-1 ${
        accent === "emerald"
          ? "border-emerald-500/30 ring-emerald-500/10"
          : accent === "rose"
            ? "border-rose-500/30 ring-rose-500/10"
            : "border-amber-500/30 ring-amber-500/10"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="text-2xl">{rankBadge}</div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-lg font-bold text-white">{signal.base}</span>
              <span className="text-[10px] font-medium text-slate-500">USDT · {signal.timeframe}</span>
            </div>
            <div className={`mt-0.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold uppercase ring-1 ${dirBg(signal.direction)}`}>
              {signal.direction === "long" ? "▲ Long" : signal.direction === "short" ? "▼ Short" : "● Neutral"}
            </div>
          </div>
        </div>
        <ConfRing value={signal.confidence} />
      </div>

      {bo && bo.state !== "trending" && (
        <div className={`mt-2 rounded-lg px-3 py-1.5 text-[11px] font-semibold ring-1 ${
          bo.state === "breaking" ? "bg-emerald-500/10 text-emerald-300 ring-emerald-500/30" : bo.state === "squeezing" ? "bg-amber-500/10 text-amber-300 ring-amber-500/30" : "bg-slate-700/40 text-slate-300 ring-slate-600"
        }`}>
          {bo.label}
        </div>
      )}

      <div className="mt-3 flex items-end justify-between">
        <div>
          <div className="font-mono text-2xl font-bold text-white">${fmtPrice(price)}</div>
          <div className="mt-0.5 flex gap-2 font-mono text-[10px] text-slate-500">
            <span title="Mark price">M: ${markPrice != null ? fmtPrice(markPrice) : "—"}</span>
            <span title="Index price">I: ${indexPrice != null ? fmtPrice(indexPrice) : "—"}</span>
          </div>
          <div className={`mt-0.5 text-xs font-semibold ${signal.change24h >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
            {fmtPct(signal.change24h)} · 24h
          </div>
        </div>
        <Sparkline data={signal.sparkline} width={130} height={42} />
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2 text-center">
        <Plan label="Market" value={`$${fmtPrice(signal.entry)}`} tone="text-slate-400" sub="current price" />
        <Plan label="Take Profit" value={`$${fmtPrice(signal.takeProfit)}`} tone="text-emerald-300" sub={`+${signal.rewardPct.toFixed(2)}%`} />
        <Plan label="Stop Loss" value={`$${fmtPrice(signal.stopLoss)}`} tone="text-rose-300" sub={`-${signal.riskPct.toFixed(2)}%`} />
      </div>
      <div className="mt-2 rounded-lg border border-cyan-500/20 bg-cyan-500/5 px-3 py-1.5 text-center text-xs">
        <span className="text-slate-400">⬇ Safe Limit Entry: </span>
        <span className="font-mono font-bold text-cyan-300">${fmtPrice(signal.safeEntry)}</span>
        <span className="ml-1 text-[10px] text-slate-500">(set limit order here)</span>
      </div>

      <div className="mt-3 flex items-center justify-between rounded-lg bg-slate-800/40 px-3 py-1.5 text-xs">
        <span className="text-slate-400">Risk / Reward</span>
        <span className="font-mono font-semibold text-cyan-300">1 : {signal.riskReward.toFixed(2)}</span>
        <span className="text-slate-400">Quality</span>
        <span className="font-mono font-semibold text-slate-200">{signal.quality}/100</span>
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {signal.smc && signal.smc.smcScore > 0 && (
          <span className={`rounded px-2 py-0.5 font-mono text-[10px] ring-1 ${
            signal.smc.smcSignal === signal.direction
              ? "bg-emerald-500/10 text-emerald-300 ring-emerald-500/30"
              : signal.smc.smcSignal === "neutral"
                ? "bg-slate-700/40 text-slate-300 ring-slate-600"
                : "bg-rose-500/10 text-rose-300 ring-rose-500/30"
          }`} title={signal.smc.smcReasons.join(", ")}>
            🏛️ SMC {signal.smc.smcScore}/100
          </span>
        )}
        {signal.regime && (
          <span className="rounded bg-violet-500/10 px-2 py-0.5 font-mono text-[10px] text-violet-300 ring-1 ring-violet-500/20" title={signal.regime.description}>
            🧠 {signal.regime.regime}
          </span>
        )}
        <Chip label={`Confluence ${signal.agreement}%`} tone="cyan" />
        <Chip label={`Entry edge ${signal.entryEdge}`} tone={signal.entryEdge >= 70 ? "emerald" : signal.entryEdge >= 50 ? "cyan" : "rose"} />
        {signal.pullbackRisk === "high" && <Chip label="pullback risk" tone="rose" />}
        {signal.htf && (
          <span
            className={`rounded px-2 py-0.5 font-mono text-[10px] ring-1 ${
              signal.htf.agrees ? "bg-emerald-500/10 text-emerald-300 ring-emerald-500/30" : "bg-rose-500/10 text-rose-300 ring-rose-500/30"
            }`}
          >
            1h {signal.htf.agrees ? "✓ aligned" : "✗ conflict"}
          </span>
        )}
        <Chip label={`RSI ${ind.rsi}`} tone={ind.rsi > 70 ? "rose" : ind.rsi < 30 ? "emerald" : "slate"} />
        <Chip label={`ADX ${ind.adx.adx}`} tone="cyan" />
        <Chip label={signal.adxLabel} tone="slate" />
        <Chip label={`MACD ${ind.macd.histogram >= 0 ? "▲" : "▼"}`} tone={ind.macd.histogram >= 0 ? "emerald" : "rose"} />
        <span className="rounded px-2 py-0.5 font-mono text-[10px] text-slate-400 ring-1 ring-slate-700">{signal.votes.length} indicators</span>
      </div>

      {signal.patterns.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {signal.patterns.slice(0, 2).map((p) => (
            <span key={p.name} className="rounded bg-slate-800/60 px-2 py-0.5 text-[10px] text-slate-300">
              ⬢ {p.name}
            </span>
          ))}
        </div>
      )}

      <div className="mt-4 grid grid-cols-2 gap-2">
        <button
          onClick={() => onOpen(signal)}
          className="rounded-lg bg-slate-800/70 py-2 text-xs font-semibold text-slate-200 transition hover:bg-slate-700"
        >
          Full analysis →
        </button>
        <button
          onClick={() => onTrade(signal)}
          className="rounded-lg bg-gradient-to-r from-cyan-500 to-emerald-500 py-2 text-xs font-bold text-slate-950 transition hover:opacity-90"
        >
          ⚡ Trade this
        </button>
      </div>
    </div>
  );
}

function Plan({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone: string }) {
  return (
    <div className="rounded-lg bg-slate-800/40 py-2">
      <div className="text-[10px] uppercase tracking-wide text-slate-500">{label}</div>
      <div className={`font-mono text-sm font-semibold ${tone}`}>{value}</div>
      {sub && <div className={`text-[10px] ${tone}`}>{sub}</div>}
    </div>
  );
}

function Chip({ label, tone }: { label: string; tone: string }) {
  const cls =
    tone === "emerald"
      ? "bg-emerald-500/10 text-emerald-300"
      : tone === "rose"
        ? "bg-rose-500/10 text-rose-300"
        : tone === "cyan"
          ? "bg-cyan-500/10 text-cyan-300"
          : "bg-slate-700/40 text-slate-300";
  return <span className={`rounded px-2 py-0.5 font-mono text-[10px] ${cls}`}>{label}</span>;
}
