// KAIRON brand mark — redesigned.
// A precision crosshair converging on an ascending vertex: represents
// timing the market perfectly (Greek: Kairos = the opportune moment).
// Minimal, geometric, unique. Pure SVG.
export function Logo({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg" aria-label="KAIRON logo">
      <defs>
        <linearGradient id="kairon-g2" x1="6" y1="34" x2="34" y2="6" gradientUnits="userSpaceOnUse">
          <stop stopColor="#10b981" />
          <stop offset="0.5" stopColor="#06b6d4" />
          <stop offset="1" stopColor="#3b82f6" />
        </linearGradient>
      </defs>
      {/* Rounded square base */}
      <rect width="40" height="40" rx="12" fill="#070d16" />
      <rect x="0.5" y="0.5" width="39" height="39" rx="11.5" stroke="url(#kairon-g2)" strokeOpacity="0.25" />
      {/* Precision crosshair lines (faint) */}
      <line x1="20" y1="6" x2="20" y2="34" stroke="url(#kairon-g2)" strokeWidth="0.5" strokeOpacity="0.2" />
      <line x1="6" y1="20" x2="34" y2="20" stroke="url(#kairon-g2)" strokeWidth="0.5" strokeOpacity="0.2" />
      {/* Ascending K structure — two strokes converging to the top-right */}
      <path d="M13 30 L13 10 M13 22 L27 10 M13 22 L27 30" stroke="url(#kairon-g2)" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
      {/* Target vertex — the precise strike point */}
      <circle cx="27" cy="10" r="3" fill="url(#kairon-g2)" />
      <circle cx="27" cy="10" r="1.2" fill="#070d16" />
    </svg>
  );
}

export function Wordmark() {
  return (
    <span className="font-extrabold tracking-tight text-white">
      KAIR<span className="bg-gradient-to-r from-emerald-400 via-cyan-400 to-blue-400 bg-clip-text text-transparent">ON</span>
    </span>
  );
}
