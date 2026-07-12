type Candle = { time: number; open: number; high: number; low: number; close: number };

export function CandleChart({
  candles,
  width = 760,
  height = 320,
}: {
  candles: Candle[];
  width?: number;
  height?: number;
}) {
  if (!candles || candles.length < 2) {
    return <div className="grid h-[320px] place-items-center text-slate-500">Loading chart…</div>;
  }
  const padTop = 12;
  const padBot = 24;
  const usableH = height - padTop - padBot;
  const highs = candles.map((c) => c.high);
  const lows = candles.map((c) => c.low);
  const max = Math.max(...highs);
  const min = Math.min(...lows);
  const span = max - min || 1;
  const slot = width / candles.length;
  const bodyW = Math.max(1.5, slot * 0.62);
  const y = (v: number) => padTop + (1 - (v - min) / span) * usableH;

  const gridLines = 4;
  const ticks = Array.from({ length: gridLines + 1 }, (_, i) => min + (span * i) / gridLines);

  return (
    <svg width="100%" viewBox={`0 0 ${width} ${height}`} className="block" preserveAspectRatio="none">
      {ticks.map((tk, i) => (
        <g key={i}>
          <line x1={0} x2={width} y1={y(tk)} y2={y(tk)} stroke="#1e293b" strokeWidth={1} />
          <text x={width - 4} y={y(tk) - 3} textAnchor="end" fontSize={10} fill="#64748b">
            {tk >= 1000 ? tk.toLocaleString("en-US", { maximumFractionDigits: 0 }) : tk.toFixed(tk < 1 ? 5 : 2)}
          </text>
        </g>
      ))}
      {candles.map((c, i) => {
        const cx = i * slot + slot / 2;
        const bull = c.close >= c.open;
        const col = bull ? "#34d399" : "#fb7185";
        const yo = y(c.open);
        const yc = y(c.close);
        const top = Math.min(yo, yc);
        const bh = Math.max(1, Math.abs(yc - yo));
        return (
          <g key={c.time}>
            <line x1={cx} x2={cx} y1={y(c.high)} y2={y(c.low)} stroke={col} strokeWidth={1} />
            <rect x={cx - bodyW / 2} y={top} width={bodyW} height={bh} fill={col} rx={0.5} />
          </g>
        );
      })}
    </svg>
  );
}
