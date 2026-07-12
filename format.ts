// Shared formatting helpers for prices, percentages and large numbers.

export function fmtPrice(v: number | null | undefined): string {
  if (v == null || !isFinite(v)) return "—";
  if (v >= 1000) return v.toLocaleString("en-US", { maximumFractionDigits: 2 });
  if (v >= 1) return v.toFixed(3);
  if (v >= 0.01) return v.toFixed(5);
  return v.toPrecision(4);
}

export function fmtPct(v: number, withSign = true): string {
  if (!isFinite(v)) return "—";
  const s = `${v >= 0 ? "+" : ""}${v.toFixed(2)}%`;
  return withSign ? s : s.replace("+", "");
}

export function fmtCompact(v: number): string {
  if (!isFinite(v)) return "—";
  if (v >= 1e12) return `${(v / 1e12).toFixed(2)}T`;
  if (v >= 1e9) return `${(v / 1e9).toFixed(2)}B`;
  if (v >= 1e6) return `${(v / 1e6).toFixed(2)}M`;
  if (v >= 1e3) return `${(v / 1e3).toFixed(2)}K`;
  return v.toFixed(0);
}

export function fmtUsd(v: number): string {
  return `$${fmtCompact(v)}`;
}

export function timeAgo(ts: number | string | Date): string {
  const t = typeof ts === "object" || typeof ts === "string" ? new Date(ts).getTime() : ts;
  const s = Math.max(0, Math.floor((Date.now() - t) / 1000));
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

export function dirColor(d: string): string {
  if (d === "long") return "text-emerald-400";
  if (d === "short") return "text-rose-400";
  return "text-amber-400";
}

export function dirBg(d: string): string {
  if (d === "long") return "bg-emerald-500/15 text-emerald-300 ring-emerald-500/30";
  if (d === "short") return "bg-rose-500/15 text-rose-300 ring-rose-500/30";
  return "bg-amber-500/15 text-amber-300 ring-amber-500/30";
}
