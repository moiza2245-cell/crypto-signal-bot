"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { fmtPrice, fmtPct } from "@/lib/format";

type Coin = { symbol: string; base: string; price: number; change24h: number; quoteVolume: number };

export function SearchBar({
  onSelect,
  onTrade,
}: {
  onSelect: (symbol: string) => void;
  onTrade: (symbol: string) => void;
}) {
  const [q, setQ] = useState("");
  const [coins, setCoins] = useState<Coin[]>([]);
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(-1);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/universe")
      .then((r) => r.json())
      .then((d) => d.ok && setCoins(d.coins))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("mousedown", onClick);
    return () => window.removeEventListener("mousedown", onClick);
  }, []);

  const results = useMemo(() => {
    const term = q.trim().toUpperCase();
    if (!term) return [];
    return coins
      .filter((c) => c.base.includes(term) || c.symbol.includes(term))
      .sort((a, b) => b.quoteVolume - a.quoteVolume)
      .slice(0, 8);
  }, [q, coins]);

  const pick = (c: Coin) => {
    setQ(c.base);
    setOpen(false);
    onSelect(c.symbol);
  };

  return (
    <div ref={boxRef} className="relative w-full max-w-xs">
      <div className="flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/80 px-3 py-2 focus-within:border-cyan-500">
        <span className="text-slate-500">🔍</span>
        <input
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
            setHi(-1);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setHi((h) => Math.min(h + 1, results.length - 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setHi((h) => Math.max(h - 1, 0));
            } else if (e.key === "Enter" && results[hi]) {
              pick(results[hi]);
            }
          }}
          placeholder="Search any coin…"
          className="w-full bg-transparent text-sm text-white placeholder-slate-500 outline-none"
        />
      </div>

      {open && results.length > 0 && (
        <div className="absolute z-40 mt-1 w-full overflow-hidden rounded-xl border border-slate-700 bg-slate-950 shadow-2xl">
          {results.map((c, i) => (
            <div
              key={c.symbol}
              onMouseEnter={() => setHi(i)}
              onClick={() => pick(c)}
              className={`flex cursor-pointer items-center justify-between px-3 py-2 text-sm ${i === hi ? "bg-slate-800" : ""}`}
            >
              <div>
                <span className="font-semibold text-white">{c.base}</span>
                <span className="ml-1 text-[10px] text-slate-500">/USDT</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-mono text-xs text-slate-400">${fmtPrice(c.price)}</span>
                <span className={`font-mono text-xs ${c.change24h >= 0 ? "text-emerald-400" : "text-rose-400"}`}>{fmtPct(c.change24h)}</span>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onTrade(c.symbol);
                    setOpen(false);
                  }}
                  className="rounded bg-cyan-500/20 px-2 py-0.5 text-[10px] font-semibold text-cyan-300 hover:bg-cyan-500/30"
                >
                  Trade
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
