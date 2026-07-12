type Pt = { t: number; c: number };

export function Sparkline({
  data,
  width = 140,
  height = 40,
  color,
}: {
  data: Pt[] | number[];
  width?: number;
  height?: number;
  color?: string;
}) {
  const closes = Array.isArray(data) && data.length && typeof data[0] === "object" ? (data as Pt[]).map((d) => d.c) : (data as number[]);
  if (!closes || closes.length < 2) return <svg width={width} height={height} />;
  const min = Math.min(...closes);
  const max = Math.max(...closes);
  const span = max - min || 1;
  const stepX = width / (closes.length - 1);
  const up = closes[closes.length - 1] >= closes[0];
  const stroke = color ?? (up ? "#34d399" : "#fb7185");
  const pts = closes.map((c, i) => [i * stepX, height - ((c - min) / span) * (height - 4) - 2]);
  const line = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
  const area = `${line} L${width},${height} L0,${height} Z`;
  const id = `sp-${Math.round(pts[0][1] * 1000)}-${closes.length}`;
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.35" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${id})`} />
      <path d={line} fill="none" stroke={stroke} strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}
