"use client";

import { useEffect, useState } from "react";

type Accuracy = {
  tracked: number;
  active: number;
  resolved: number;
  wins: number;
  losses: number;
  winrate: number;
  recentWinrate: number;
};

export function PerfBadge() {
  const [acc, setAcc] = useState<Accuracy | null>(null);
  useEffect(() => {
    const poll = () => fetch("/api/perf").then((r) => r.json()).then((d) => d.ok && setAcc(d.accuracy)).catch(() => {});
    poll();
    const id = setInterval(poll, 60000);
    return () => clearInterval(id);
  }, []);

  if (!acc) return null;
  const wr = acc.recentWinrate;
  const tone = wr >= 0.6 ? "text-emerald-300" : wr >= 0.45 ? "text-amber-300" : "text-rose-300";
  const ring = wr >= 0.6 ? "ring-emerald-500/30 bg-emerald-500/10" : wr >= 0.45 ? "ring-amber-500/30 bg-amber-500/10" : "ring-rose-500/30 bg-rose-500/10";

  return (
    <div className={`flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold ring-1 ${ring}`} title="Rolling accuracy of auto-tracked top picks (last 20 resolved)">
      <span>🧠</span>
      <span className="text-slate-300">Self-learn</span>
      <span className={tone}>{acc.resolved >= 5 ? `${(wr * 100).toFixed(0)}%` : "warming up"}</span>
      <span className="text-slate-500">· {acc.tracked} tracked</span>
    </div>
  );
}
