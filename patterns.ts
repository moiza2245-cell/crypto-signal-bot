// Classic candlestick pattern recognition over the most recent candles.
// Returns detected setups with a bullish / bearish bias and a 0-1 strength.

export type Candle = {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
};

export type Pattern = {
  name: string;
  bias: "bull" | "bear";
  strength: number; // 0..1
};

const body = (c: Candle) => Math.abs(c.close - c.open);
const range = (c: Candle) => Math.max(c.high - c.low, 1e-12);
const upperWick = (c: Candle) => c.high - Math.max(c.open, c.close);
const lowerWick = (c: Candle) => Math.min(c.open, c.close) - c.low;
const isGreen = (c: Candle) => c.close >= c.open;

export function detectPatterns(candles: Candle[]): Pattern[] {
  const out: Pattern[] = [];
  if (candles.length < 3) return out;
  const c = candles[candles.length - 1];
  const p = candles[candles.length - 2];
  const pp = candles[candles.length - 3];
  const b = body(c);
  const r = range(c);

  // Doji — indecision (weak, contextual)
  if (r > 0 && b / r < 0.1) {
    out.push({ name: "Doji", bias: "bull", strength: 0.15 });
  }

  // Hammer — bullish reversal
  if (lowerWick(c) > 2 * b && upperWick(c) < b && b > 0) {
    out.push({ name: "Hammer", bias: "bull", strength: 0.6 });
  }
  // Shooting star — bearish reversal
  if (upperWick(c) > 2 * b && lowerWick(c) < b && b > 0) {
    out.push({ name: "Shooting Star", bias: "bear", strength: 0.6 });
  }

  // Bullish engulfing
  if (!isGreen(p) && isGreen(c) && c.close >= p.open && c.open <= p.close && b > body(p)) {
    out.push({ name: "Bullish Engulfing", bias: "bull", strength: 0.8 });
  }
  // Bearish engulfing
  if (isGreen(p) && !isGreen(c) && c.open >= p.close && c.close <= p.open && b > body(p)) {
    out.push({ name: "Bearish Engulfing", bias: "bear", strength: 0.8 });
  }

  // Piercing line
  if (!isGreen(p) && isGreen(c) && c.open < p.low && c.close > (p.open + p.close) / 2 && c.close < p.open) {
    out.push({ name: "Piercing Line", bias: "bull", strength: 0.6 });
  }
  // Dark cloud cover
  if (isGreen(p) && !isGreen(c) && c.open > p.high && c.close < (p.open + p.close) / 2 && c.close > p.open) {
    out.push({ name: "Dark Cloud Cover", bias: "bear", strength: 0.6 });
  }

  // Morning star
  const midPp = (pp.open + pp.close) / 2;
  if (
    !isGreen(pp) &&
    body(p) < body(pp) * 0.6 &&
    isGreen(c) &&
    c.close > midPp
  ) {
    out.push({ name: "Morning Star", bias: "bull", strength: 0.85 });
  }
  // Evening star
  if (
    isGreen(pp) &&
    body(p) < body(pp) * 0.6 &&
    !isGreen(c) &&
    c.close < midPp
  ) {
    out.push({ name: "Evening Star", bias: "bear", strength: 0.85 });
  }

  // Three white soldiers
  if (isGreen(pp) && isGreen(p) && isGreen(c) && c.close > p.close && p.close > pp.close && b > body(p) * 0.8) {
    out.push({ name: "Three White Soldiers", bias: "bull", strength: 0.75 });
  }
  // Three black crows
  if (!isGreen(pp) && !isGreen(p) && !isGreen(c) && c.close < p.close && p.close < pp.close && b > body(p) * 0.8) {
    out.push({ name: "Three Black Crows", bias: "bear", strength: 0.75 });
  }

  return out;
}
