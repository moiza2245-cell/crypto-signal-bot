"use client";

import { useEffect, useState } from "react";
import type { Trade } from "@/db/schema";
import { dirColor, fmtPrice, timeAgo } from "@/lib/format";

export function TradeHistory({ onClose }: { onClose: () => void }) {
  const [trades, setTrades] = useState<Trade[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, []);

  useEffect(() => {
    fetch("/api/trades?status=closed")
      .then((r) => r.json())
      .then((d) => d.ok && setTrades(d.trades))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const totalPnl = trades.reduce((s, t) => s + Number(t.realizedPnl ?? 0), 0);
  const wins = trades.filter((t) => Number(t.realizedPnl ?? 0) > 0).length;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/75 p-3 backdrop-blur-sm sm:p-6" onClick={onClose}>
      <div className="my-4 w-full max-w-3xl rounded-2xl border border-slate-700 bg-slate-950 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="sticky top-0 flex items-center justify-between border-b border-slate-800 bg-slate-950/95 px-5 py-3 backdrop-blur">
          <div>
            <h3 className="text-base font-bold text-white">📒 Trade History</h3>
            {!loading && trades.length > 0 && (
              <p className="text-xs text-slate-500">
                {trades.length} closed · {wins}W / {trades.length - wins}L · net{" "}
                <span className={totalPnl >= 0 ? "text-emerald-400" : "text-rose-400"}>{totalPnl >= 0 ? "+" : ""}${totalPnl.toFixed(2)}</span>
              </p>
            )}
          </div>
          <button onClick={onClose} className="rounded-lg px-3 py-1 text-slate-400 hover:bg-slate-800 hover:text-white">✕</button>
        </div>
        <div className="max-h-[70vh] overflow-y-auto p-4">
          {loading && <div className="grid h-40 place-items-center text-slate-400">Loading history…</div>}
          {!loading && trades.length === 0 && (
            <div className="grid h-40 place-items-center text-center text-slate-500">
              No closed trades yet.<br />Open a trade and close it to build your track record.
            </div>
          )}
          <div className="space-y-2">
            {trades.map((t) => {
              const pnl = Number(t.realizedPnl ?? 0);
              const pnlPct = Number(t.realizedPnlPct ?? 0);
              const up = pnl >= 0;
              return (
                <div key={t.id} className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/40 p-3">
                  <div className="flex items-center gap-3">
                    <div>
                      <span className="font-semibold text-white">{t.base}</span>
                      <span className={`ml-2 text-[11px] font-bold uppercase ${dirColor(t.direction)}`}>{t.direction}</span>
                      <span className="ml-2 text-[10px] text-slate-500">{t.leverage}×</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-4 text-right text-xs">
                    <div className="hidden sm:block">
                      <div className="text-slate-500">{t.closedAt ? timeAgo(t.closedAt) : ""}</div>
                      <div className="text-slate-500">${fmtPrice(Number(t.entry))} → ${fmtPrice(Number(t.exitPrice ?? 0))}</div>
                    </div>
                    <div className="rounded bg-slate-800/60 px-2 py-0.5 text-[10px] uppercase text-slate-400">{t.closeReason ?? "manual"}</div>
                    <div>
                      <div className={`font-mono font-bold ${up ? "text-emerald-400" : "text-rose-400"}`}>{up ? "+" : ""}${pnl.toFixed(2)}</div>
                      <div className={`text-[10px] ${up ? "text-emerald-400" : "text-rose-400"}`}>{up ? "+" : ""}{pnlPct.toFixed(1)}%</div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
