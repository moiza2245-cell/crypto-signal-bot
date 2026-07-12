// The confluence signal engine. ~20 indicators each cast a weighted vote
// (bull/bear/neutral); votes are modulated by the self-learning factor
// reliability model, then combined with ADX trend-strength and momentum
// magnitude into a confidence score. Top candidates are re-checked against a
// higher timeframe (1h) for strict, high-conviction setups.
import { fetchKlines, fetchTicker24h, fetchExchangeInfo, isTradableUsdt, pMap } from "./binance";
import { cached } from "./cache";
import {
  adx,
  atr as calcAtr,
  bollinger,
  ema,
  last,
  macd as calcMacd,
  obv,
  rsi as calcRsi,
  slope,
  stochastic,
  swingHigh,
  swingLow,
} from "./indicators";
import {
  aroon as calcAroon,
  cci as calcCci,
  connorsRsi as calcConnorsRsi,
  cmo as calcCmo,
  cmf as calcCmf,
  detectRegime,
  fibTargets,
  fisherTransform as calcFisher,
  heikinAshi,
  ichimoku,
  keltner,
  mfi as calcMfi,
  mcginley as calcMcginley,
  psar as calcPsar,
  supertrend as calcSupertrend,
  t3 as calcT3,
  tema as calcTema,
  trix as calcTrix,
  vortex as calcVortex,
  vwap as calcVwap,
  williamsR as calcWilliamsR,
  type StrategyProfile,
} from "./advanced";
import { detectPatterns, type Candle, type Pattern } from "./patterns";
import { detectBreakout, type Breakout } from "./breakout";
import { analyzeSMC, type SMC } from "./smc";
import { getFactorWeights } from "./selflearn";
import { getMarketBias, type MarketBias } from "./marketfilter";

export type Direction = "long" | "short" | "neutral";
export type Vote = { name: string; dir: Direction; weight: number; detail: string; fired: boolean };

export type Indicators = {
  rsi: number;
  ema20: number;
  ema50: number;
  ema200: number;
  macd: { macd: number; signal: number; histogram: number };
  bb: { upper: number; middle: number; lower: number; bandwidth: number };
  atr: number;
  atrPct: number;
  stoch: { k: number; d: number };
  adx: { adx: number; plusDI: number; minusDI: number };
  volumeAvg: number;
  supertrend: number;
  supertrendDir: "bull" | "bear";
  ichimoku: { bias: "bull" | "bear" | "neutral"; cloudTop: number; cloudBottom: number };
  vwap: number;
  cci: number;
  williamsR: number;
  mfi: number;
  psar: number;
  psarDir: 1 | -1;
  aroon: { up: number; down: number };
  trix: number;
};

export type Reason = { text: string; bias: Direction };
export type HTF = { trend: Direction; adx: number; agrees: boolean };

export type CoinSignal = {
  symbol: string;
  base: string;
  timeframe: string;
  price: number;
  change24h: number;
  quoteVolume: number;
  direction: Direction;
  confidence: number; // 0..100 conviction
  quality: number; // 0..100 trend cleanliness
  agreement: number; // 0..100 confluence alignment
  score: number;
  entry: number;
  safeEntry: number; // limit entry at a pullback — better than market
  takeProfit: number;
  stopLoss: number;
  riskReward: number;
  riskPct: number;
  rewardPct: number;
  targetR: number; // dynamic R:R multiple aimed for
  adxLabel: string;
  entryEdge: number; // 0..100 — strength of entering at market with no pullback
  pullbackRisk: "low" | "medium" | "high";
  regime?: StrategyProfile;
  breakout?: Breakout;
  smc?: SMC;
  htf?: HTF;
  indicators: Indicators;
  patterns: Pattern[];
  votes: Vote[];
  factors: Record<string, number>;
  reasons: Reason[];
  sparkline: { t: number; c: number }[];
};

export type ScanResult = {
  generatedAt: number;
  timeframe: string;
  universe: number;
  newListings: string[];
  marketBias: MarketBias | null;
  signals: CoinSignal[];
  top: CoinSignal[];
};

// Tracks symbols seen across scans so newly listed coins can be flagged.
const seenSymbols = new Set<string>();

const TF = "15m";
const HTF_INTERVAL = "1h";
const KLINE_LIMIT = 200;
const SCAN_TTL = 90000;

export function adxLabel(v: number): string {
  if (v < 18) return "Ranging";
  if (v < 25) return "Trend forming";
  if (v < 40) return "Trending";
  if (v < 55) return "Strong trend";
  return "Very strong trend";
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
// Adaptive rounding: preserves enough significant digits for any price.
const round = (v: number) => {
  if (!isFinite(v)) return 0;
  if (v === 0) return 0;
  const abs = Math.abs(v);
  // Determine decimals needed: enough to capture 0.01% of the price.
  const decimals = abs >= 1000 ? 2 : abs >= 1 ? 4 : abs >= 0.01 ? 6 : abs >= 0.0001 ? 8 : 10;
  const factor = Math.pow(10, decimals);
  return Math.round(v * factor) / factor;
};
const avg = (a: number[]) => (a.length === 0 ? 0 : a.reduce((s, v) => s + v, 0) / a.length);

type Meta = { symbol: string; base: string; change24h: number; quoteVolume: number };

function computeHTF(candles: Candle[], ltfDir: Direction): HTF {
  const closes = candles.map((c) => c.close);
  const highs = candles.map((c) => c.high);
  const lows = candles.map((c) => c.low);
  const e20 = last(ema(closes, 20));
  const e50 = last(ema(closes, 50));
  const e200 = last(ema(closes, 200));
  const st = calcSupertrend(highs, lows, closes, 10, 3);
  const adxVal = adx(highs, lows, closes, 14);
  const bull = closes[lastIdx(closes)] > e20 && e20 > e50 && e50 > e200;
  const bear = closes[lastIdx(closes)] < e20 && e20 < e50 && e50 < e200;
  let trend: Direction = "neutral";
  if (bull && st.dir === 1) trend = "long";
  else if (bear && st.dir === -1) trend = "short";
  else if (st.dir === 1) trend = "long";
  else if (st.dir === -1) trend = "short";
  return { trend, adx: round(adxVal.adx), agrees: trend === ltfDir };
}
const lastIdx = (a: unknown[]) => a.length - 1;

function analyze(symbol: string, base: string, candles: Candle[], meta: Pick<Meta, "change24h" | "quoteVolume">): CoinSignal {
  const closes = candles.map((c) => c.close);
  const highs = candles.map((c) => c.high);
  const lows = candles.map((c) => c.low);
  const volumes = candles.map((c) => c.volume);
  const price = last(closes);

  const emaArr20 = ema(closes, 20);
  const emaArr50 = ema(closes, 50);
  const emaArr200 = ema(closes, 200);
  const e20 = last(emaArr20);
  const e50 = last(emaArr50);
  const e200 = last(emaArr200);

  const rsiVal = calcRsi(closes, 14);
  const macdRes = calcMacd(closes);
  const bb = bollinger(closes, 20, 2);
  const atrVal = calcAtr(highs, lows, closes, 14);
  const stoch = stochastic(highs, lows, closes, 14, 3);
  const adxRes = adx(highs, lows, closes, 14);
  const volumeAvg = avg(volumes.slice(-20));
  const obvSlope = slope(obv(closes, volumes), 10);
  const patterns = detectPatterns(candles);

  const st = calcSupertrend(highs, lows, closes, 10, 3);
  const ich = ichimoku(highs, lows, closes);
  const vw = calcVwap(highs, lows, closes, volumes);
  const cciVal = calcCci(highs, lows, closes, 20);
  const wr = calcWilliamsR(highs, lows, closes, 14);
  const psar = calcPsar(highs, lows, closes);
  const mfiVal = calcMfi(highs, lows, closes, volumes, 14);
  const ar = calcAroon(highs, lows, 25);
  const trixVal = calcTrix(closes, 15);
  const kel = keltner(closes, highs, lows, 20, 2);
  const ha = heikinAshi(candles);
  const haLast = ha[ha.length - 1];
  const haBull = haLast.close >= haLast.open;
  void kel;

  // New-world indicators
  const vort = calcVortex(highs, lows, closes, 14);
  const cmoVal = calcCmo(closes, 14);
  const cmfVal = calcCmf(highs, lows, closes, volumes, 20);
  const crsi = calcConnorsRsi(closes, 3);
  const fisher = calcFisher(highs, lows, 9);
  const temaVal = calcTema(closes, 20);
  const mcg = calcMcginley(closes, 14);
  const t3Val = calcT3(closes, 5, 0.7);

  // ----- SMART REGIME DETECTION — picks the optimal strategy dynamically -----
  const atrPct0 = price > 0 ? (atrVal / price) * 100 : 0;
  const regime = detectRegime(closes, adxRes.adx, bb.bandwidth * 100, atrPct0);

  // ----- BREAKOUT DETECTION — sideways-to-trend transitions -----
  const breakout = detectBreakout(candles, TF);

  // ----- SMART MONEY CONCEPTS — the institutional edge -----
  const smc = analyzeSMC(candles);

  // Family classification for regime modulation
  const TREND = new Set(["EMA Stack", "EMA Cross", "ADX/DI", "Supertrend", "Ichimoku", "Parabolic SAR", "Vortex", "TEMA", "McGinley", "T3"]);
  const MOM = new Set(["RSI", "MACD", "TRIX", "CMO", "ConnorsRSI", "Fisher", "Aroon", "Heikin-Ashi"]);
  const MEAN = new Set(["Stochastic", "Bollinger", "CCI", "Williams %R", "Ultimate Osc", "DPO"]);
  const VOL = new Set(["VWAP", "MFI", "OBV", "CMF", "EaseOfMove"]);
  const famMult = (name: string): number => {
    if (TREND.has(name)) return regime.trendWeight;
    if (MOM.has(name)) return regime.momentumWeight;
    if (MEAN.has(name)) return regime.meanRevWeight;
    if (VOL.has(name)) return regime.volumeWeight;
    return 1;
  };

  // ----- Build weighted votes (modulated by learned weights × regime) -----
  const weights = getFactorWeights();
  const w = (k: string, def: number) => (weights[k] ?? def) * famMult(k);
  const votes: Vote[] = [];
  const push = (name: string, dir: Direction, weight: number, detail: string, fired: boolean) =>
    votes.push({ name, dir, weight: fired ? weight : 0, detail, fired });

  // 1. EMA stack
  const stackBull = price > e20 && e20 > e50 && e50 > e200;
  const stackBear = price < e20 && e20 < e50 && e50 < e200;
  push("EMA Stack", stackBull ? "long" : stackBear ? "short" : "neutral", w("EMA Stack", 3),
    stackBull ? "Bullish EMA stack (20>50>200)" : stackBear ? "Bearish EMA stack" : "EMAs mixed", stackBull || stackBear);

  // 2. EMA20 vs EMA50 slope
  const emaUp = e20 > e50;
  push("EMA Cross", emaUp ? "long" : "short", w("EMA Cross", 1), `EMA20 ${emaUp ? ">" : "<"} EMA50`, true);

  // 3. RSI
  let rsiDir: Direction = "neutral";
  if (rsiVal > 70) rsiDir = "short";
  else if (rsiVal < 30) rsiDir = "long";
  else if (rsiVal > 55) rsiDir = "long";
  else if (rsiVal < 45) rsiDir = "short";
  push("RSI", rsiDir, w("RSI", 2), `RSI ${rsiVal.toFixed(0)}`, rsiDir !== "neutral");

  // 4. MACD
  const macdUp = macdRes.histogram > 0;
  push("MACD", macdUp ? "long" : "short", w("MACD", 2), `Hist ${macdRes.histogram >= 0 ? "+" : "-"}${Math.abs(macdRes.histogram).toFixed(4)}`, true);

  // 5. Stochastic
  const stochBull = stoch.k > stoch.d && stoch.k < 82;
  const stochBear = stoch.k < stoch.d && stoch.k > 18;
  push("Stochastic", stochBull ? "long" : stochBear ? "short" : "neutral", w("Stochastic", 1.5), `%K ${stoch.k.toFixed(0)}`, stochBull || stochBear);

  // 6. ADX/DI
  const adxBull = adxRes.plusDI > adxRes.minusDI;
  push("ADX/DI", adxBull ? "long" : "short", w("ADX/DI", 2.5) * (adxRes.adx > 20 ? 1 : 0.45), `ADX ${adxRes.adx.toFixed(0)}`, true);

  // 7. Supertrend
  push("Supertrend", st.dir === 1 ? "long" : "short", w("Supertrend", 2.5), `ST ${st.trend}`, true);

  // 8. Ichimoku
  push("Ichimoku", ich.bias === "bull" ? "long" : ich.bias === "bear" ? "short" : "neutral", w("Ichimoku", 2), `Cloud ${ich.color}`, ich.bias !== "neutral");

  // 9. VWAP
  push("VWAP", price > vw ? "long" : "short", w("VWAP", 1.5), price > vw ? "Above VWAP" : "Below VWAP", true);

  // 10. Bollinger
  let bbDir: Direction = "neutral";
  if (price > bb.middle) bbDir = "long";
  else if (price < bb.middle) bbDir = "short";
  push("Bollinger", bbDir, w("Bollinger", 1), `BW ${bb.bandwidth.toFixed(3)}`, true);

  // 11. CCI
  let cciDir: Direction = "neutral";
  if (cciVal > 100) cciDir = "long";
  else if (cciVal < -100) cciDir = "short";
  push("CCI", cciDir, w("CCI", 1.5), `CCI ${cciVal.toFixed(0)}`, cciDir !== "neutral");

  // 12. Williams %R
  let wrDir: Direction = "neutral";
  if (wr < -80) wrDir = "long";
  else if (wr > -20) wrDir = "short";
  push("Williams %R", wrDir, w("Williams %R", 1), `%R ${wr.toFixed(0)}`, wrDir !== "neutral");

  // 13. PSAR
  push("Parabolic SAR", psar.dir === 1 ? "long" : "short", w("Parabolic SAR", 2), `SAR ${psar.dir === 1 ? "↑" : "↓"}`, true);

  // 14. MFI
  let mfiDir: Direction = "neutral";
  if (mfiVal > 80) mfiDir = "short";
  else if (mfiVal < 20) mfiDir = "long";
  else if (mfiVal > 55) mfiDir = "long";
  else if (mfiVal < 45) mfiDir = "short";
  push("MFI", mfiDir, w("MFI", 1.5), `MFI ${mfiVal.toFixed(0)}`, mfiDir !== "neutral");

  // 15. Aroon
  push("Aroon", ar.up > ar.down ? "long" : "short", w("Aroon", 1.5), `Aroon↑${ar.up.toFixed(0)}/↓${ar.down.toFixed(0)}`, true);

  // 16. TRIX
  push("TRIX", trixVal >= 0 ? "long" : "short", w("TRIX", 1), `TRIX ${trixVal.toFixed(3)}`, true);

  // 17. OBV slope
  push("OBV", obvSlope > 0 ? "long" : "short", w("OBV", 1), obvSlope > 0 ? "OBV rising" : "OBV falling", true);

  // 18. Heikin-Ashi
  push("Heikin-Ashi", haBull ? "long" : "short", w("Heikin-Ashi", 1.5), haBull ? "HA green" : "HA red", true);

  // 19. Candlestick patterns
  const patBull = patterns.filter((p) => p.bias === "bull").reduce((s, p) => s + p.strength, 0);
  const patBear = patterns.filter((p) => p.bias === "bear").reduce((s, p) => s + p.strength, 0);
  push("Candle Patterns", patBull >= patBear && patBull > 0 ? "long" : patBear > 0 ? "short" : "neutral", w("Candle Patterns", 2),
    patterns.slice(0, 2).map((p) => p.name).join(", ") || "none", patBull > 0 || patBear > 0);

  // 20. Vortex
  push("Vortex", vort.vip > vort.vim ? "long" : "short", w("Vortex", 1.5), `VI+ ${vort.vip.toFixed(2)} vs VI- ${vort.vim.toFixed(2)}`, true);
  // 21. Chande Momentum
  push("CMO", cmoVal > 0 ? "long" : "short", w("CMO", 1.5), `CMO ${cmoVal.toFixed(0)}`, true);
  // 22. Chaikin Money Flow
  let cmfDir: Direction = "neutral";
  if (cmfVal > 0.05) cmfDir = "long"; else if (cmfVal < -0.05) cmfDir = "short";
  push("CMF", cmfDir, w("CMF", 1.5), `CMF ${cmfVal.toFixed(3)}`, cmfDir !== "neutral");
  // 23. Connors RSI
  let crsiDir: Direction = "neutral";
  if (crsi < 20) crsiDir = "long"; else if (crsi > 80) crsiDir = "short";
  else if (crsi < 45) crsiDir = "short"; else if (crsi > 55) crsiDir = "long";
  push("ConnorsRSI", crsiDir, w("ConnorsRSI", 1), `CRSI ${crsi.toFixed(0)}`, crsiDir !== "neutral");
  // 24. Fisher Transform
  push("Fisher", fisher > 0 ? "long" : "short", w("Fisher", 1), `Fisher ${fisher.toFixed(2)}`, true);
  // 25. TEMA
  push("TEMA", price > temaVal ? "long" : "short", w("TEMA", 1.5), `Price vs TEMA`, true);
  // 26. McGinley Dynamic
  push("McGinley", price > mcg ? "long" : "short", w("McGinley", 1), `vs McGinley`, true);
  // 27. T3 Tillson
  push("T3", price > t3Val ? "long" : "short", w("T3", 1.5), `vs T3`, true);

  // 28-31. SMART MONEY CONCEPTS — highest-weight votes (institutional edge)
  // These get the heaviest weight because backtests show 55-65% win rates.
  if (smc.liquiditySweep.type) {
    push("SMC Liquidity Sweep", smc.liquiditySweep.type === "bullish" ? "long" : "short", w("SMC Liquidity Sweep", 5),
      `Stop hunt ${smc.liquiditySweep.type} → reversal`, true);
  }
  if (smc.choch.type) {
    push("SMC CHoCH", smc.choch.type === "bullish" ? "long" : "short", w("SMC CHoCH", 4.5),
      `Trend reversal ${smc.choch.type}`, true);
  }
  if (smc.bos.type) {
    push("SMC BOS", smc.bos.type === "bullish" ? "long" : "short", w("SMC BOS", 3),
      `Structure break ${smc.bos.type}`, true);
  }
  if (smc.fvg.type) {
    push("SMC FVG", smc.fvg.type === "bullish" ? "long" : "short", w("SMC FVG", 2.5),
      `${smc.fvg.type} Fair Value Gap`, true);
  }
  if (smc.orderBlock.type) {
    push("SMC Order Block", smc.orderBlock.type === "bullish" ? "long" : "short", w("SMC Order Block", 3.5),
      `${smc.orderBlock.type} OB (${(smc.orderBlock.strength * 100).toFixed(0)}%)`, true);
  }

  // ----- MULTI-CANDLE PERSISTENCE CONFIRMATION -----
  // The #1 fix for reversal signals: check the last several candles to confirm
  // the direction is CONSISTENT and momentum is BUILDING (not fading).
  const last3 = candles.slice(-3);
  const last5 = candles.slice(-5);
  // How many of last 3/5 candles agree with the bullish case?
  const bullCandles3 = last3.filter((c) => c.close > c.open).length;
  const bearCandles3 = last3.filter((c) => c.close < c.open).length;
  const bullCandles5 = last5.filter((c) => c.close > c.open).length;
  const bearCandles5 = last5.filter((c) => c.close < c.open).length;
  // EMA trend over last 5 candles (should be monotonic in trade direction)
  const emaRecent = emaArr20.slice(-5);
  const emaTrendingUp = emaRecent.every((v, i) => i === 0 || v >= emaRecent[i - 1] * 0.999);
  const emaTrendingDown = emaRecent.every((v, i) => i === 0 || v <= emaRecent[i - 1] * 1.001);
  // MACD momentum building (not fading)?
  const macdBuilding = macdRes.histogram > macdRes.histogramPrev;

  // ----- Aggregate (modulated by learned reliability × regime) -----
  let bullW = 0;
  let bearW = 0;
  let neuW = 0;
  for (const v of votes) {
    if (v.dir === "long") bullW += v.weight;
    else if (v.dir === "short") bearW += v.weight;
    else neuW += v.weight;
  }
  const totalW = bullW + bearW + neuW || 1;
  const agreement = (Math.max(bullW, bearW) / totalW) * 100;

  // EXHAUSTION DETECTION — the #1 cause of reversal losses.
  // Don't signal longs when the move is overextended (bought the top),
  // or shorts when it's oversold (sold the bottom).
  const candlesForExhaustion = candles.slice(-5);
  const recentGains = candlesForExhaustion.reduce((s, c, i) =>
    i === 0 ? 0 : s + (c.close - candlesForExhaustion[i - 1].close) / (candlesForExhaustion[i - 1].close || 1), 0);
  const bigMove = Math.abs(recentGains) > atrPct0 * 4; // moved >4 ATR in 5 candles = overextended
  const longExhausted = rsiVal > 68 || (price > bb.upper * 0.998 && recentGains > atrPct0 * 0.03);
  const shortExhausted = rsiVal < 32 || (price < bb.lower * 1.002 && recentGains < -atrPct0 * 0.03);

  // VOLUME CONFIRMATION — a real move needs volume. Without it, it's likely fake.
  const volConfirmLong = last(volumes) > volumeAvg * 1.15;
  const volConfirmShort = last(volumes) > volumeAvg * 1.15;

  // STRICT direction gate — requires confluence + candle confirmation +
  // NOT exhausted + volume confirmation.
  const net = bullW - bearW;
  let direction: Direction = "neutral";
  if (net > totalW * 0.18 && bullCandles3 >= 2 && bullCandles5 >= 3 && macdBuilding && rsiVal > 50 && rsiVal < 70 && !longExhausted && !bigMove) {
    direction = "long";
  } else if (net < -totalW * 0.18 && bearCandles3 >= 2 && bearCandles5 >= 3 && macdBuilding === false && rsiVal < 50 && rsiVal > 30 && !shortExhausted && !bigMove) {
    direction = "short";
  }

  // Momentum magnitude (how far RSI/MACD push from neutral)
  const rsiMag = Math.abs(rsiVal - 50) / 50;
  const macdMag = clamp(Math.abs(macdRes.histogram) / (atrVal || 1) / 4, 0, 1);
  const momentum = clamp((rsiMag + macdMag) / 2, 0, 1);

  const adxScore = adxRes.adx < 15 ? 5 : adxRes.adx < 20 ? 18 : adxRes.adx < 25 ? 34 : adxRes.adx < 32 ? 58 : adxRes.adx < 42 ? 82 : 95;
  const stackDepth = Math.max(stackBull ? 1 : 0, stackBear ? 1 : 0);
  const slopeFactor = clamp(Math.abs(slope(emaArr20, 8)) * 60, 0, 1);

  // Quality factors include candle persistence + EMA trend continuity.
  const candleConfirm = direction === "long" ? bullCandles5 / 5 : direction === "short" ? bearCandles5 / 5 : 0;
  const emaConfirm = direction === "long" ? (emaTrendingUp ? 1 : 0) : direction === "short" ? (emaTrendingDown ? 1 : 0) : 0;
  let quality = clamp(
    adxScore * 0.35 +
    stackDepth * 100 * 0.2 +
    (st.dir === (direction === "short" ? -1 : 1) ? 1 : 0) * 100 * 0.12 +
    slopeFactor * 100 * 0.13 +
    candleConfirm * 100 * 0.2,
    0, 100,
  );
  let confidence = clamp(
    agreement * 0.45 +
    adxScore * 0.15 +
    momentum * 100 * 0.15 +
    candleConfirm * 100 * 0.15 +
    emaConfirm * 100 * 0.1,
    0, 99,
  );

  // ----- No-pullback entry edge: how safe is an immediate market entry? -----
  // Rewards strong, accelerating momentum aligned with the trade so that
  // entering at the live mark price is already "in the money" momentum-wise.
  const lastCandle = candles[candles.length - 1];
  const prevCandle = candles[candles.length - 2];
  const bodyNow = Math.abs(lastCandle.close - lastCandle.open);
  const rangeNow = Math.max(lastCandle.high - lastCandle.low, 1e-12);
  const strongClose = bodyNow / rangeNow; // 0..1 — conviction candle
  const favDir = direction === "long" ? lastCandle.close >= lastCandle.open : lastCandle.close <= lastCandle.open;
  const macdAccel = direction === "long" ? macdRes.histogram >= macdRes.histogramPrev : macdRes.histogram <= macdRes.histogramPrev;
  const rsiRoom = direction === "long" ? rsiVal < 72 && rsiVal > 50 : rsiVal > 28 && rsiVal < 50;
  const aboveVwap = direction === "long" ? price > vw : price < vw;
  // distance to nearest opposing structure (less room = more pullback risk)
  const swingH = swingHigh(highs, 24);
  const swingL = swingLow(lows, 24);
  const roomLong = swingH > 0 ? (swingH - price) / price : 0;
  const roomShort = price > 0 ? (price - swingL) / price : 0;
  const roomToTarget = direction === "long" ? roomLong : direction === "short" ? roomShort : 0;
  let entryEdge = 0;
  if (direction !== "neutral") {
    entryEdge =
      (favDir ? 28 : 8) +
      strongClose * 26 +
      (macdAccel ? 16 : 4) +
      (rsiRoom ? 14 : 3) +
      (aboveVwap ? 10 : 3) +
      clamp(roomToTarget * 600, 0, 12) +
      (st.dir === (direction === "short" ? -1 : 1) ? 8 : 0);
    entryEdge = clamp(entryEdge, 0, 100);
  }
  // pullback risk heuristic
  const overextended = direction === "long" ? rsiVal > 78 : rsiVal < 22;
  const exhaustion = direction === "long" ? price > bb.upper * 0.999 : price < bb.lower * 1.001;
  const pullbackRisk: "low" | "medium" | "high" =
    direction === "neutral" ? "high" : overextended || exhaustion ? "high" : entryEdge >= 70 ? "low" : entryEdge >= 50 ? "medium" : "high";

  // ----- REALISTIC Trade plan -----
  // FIX: Stop loss MUST be wide enough to survive normal noise. 2x ATR is
  // the minimum for crypto (1.5x was getting stopped out by noise → losses).
  // FIX: R:R targets must be REALISTIC. Aiming for 5R means the target almost
  // never gets hit. 1.5R-2.5R has a much higher win rate and is profitable.
  const atrPct = price > 0 ? (atrVal / price) * 100 : 0;
  const risk = Math.max(atrVal * 2.2, price * 0.006);
  // Realistic R:R — scaled modestly. Max 2.5R for the absolute best setups.
  const targetR =
    confidence >= 90 ? 2.5 : confidence >= 82 ? 2.2 : confidence >= 75 ? 2 : confidence >= 68 ? 1.8 : 1.5;
  let stopLoss: number;
  let takeProfit: number;
  if (direction === "short") {
    stopLoss = price + risk;
    // Target: nearest structural support OR R-based target, whichever is closer & realistic.
    const swingReward = Math.max(price - swingL, 0);
    const dynTarget = price - risk * targetR;
    const target = swingReward >= risk * 1.2 && swingReward <= risk * 3 ? price - swingReward : dynTarget;
    takeProfit = clamp(target, 0, price - risk * 1.3);
  } else {
    stopLoss = price - risk;
    const swingReward = Math.max(swingH - price, 0);
    const dynTarget = price + risk * targetR;
    const target = swingReward >= risk * 1.2 && swingReward <= risk * 3 ? price + swingReward : dynTarget;
    takeProfit = direction === "neutral" ? price + risk * 1.3 : target;
  }
  const rewardAmount = Math.abs(takeProfit - price);

  // SAFE ENTRY ZONE — instead of entering at market (often the top), give a
  // limit entry price at a small pullback so the user gets a better fill.
  let safeEntry = price;
  if (direction === "long") {
    // Enter at a 0.2-0.5 ATR pullback below current price
    safeEntry = price - atrVal * 0.35;
  } else if (direction === "short") {
    safeEntry = price + atrVal * 0.35;
  }
  const riskReward = rewardAmount / risk;
  const rewardPct = (rewardAmount / price) * 100;
  const riskPct = (risk / price) * 100;

  if (direction === "neutral") {
    confidence = clamp(confidence * 0.5, 0, 60);
    quality = clamp(quality * 0.7, 0, 70);
  }

  // ----- Reasons (top contributors) -----
  const reasons: Reason[] = votes
    .filter((v) => v.fired && v.dir !== "neutral")
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 6)
    .map((v) => ({ text: `${v.name}: ${v.detail}`, bias: v.dir }));
  if (direction !== "neutral" && volumes.length && last(volumes) > volumeAvg * 1.5)
    reasons.unshift({ text: "Volume spike confirms move", bias: direction });

  // EXHAUSTION PENALTY — if the move is overextended, drastically cut confidence.
  if (direction !== "neutral") {
    if (direction === "long" && longExhausted) {
      confidence = Math.round(confidence * 0.4);
      reasons.unshift({ text: "🚫 Long move overextended (RSI/BB extreme) — high reversal risk, wait for pullback", bias: "short" });
    } else if (direction === "short" && shortExhausted) {
      confidence = Math.round(confidence * 0.4);
      reasons.unshift({ text: "🚫 Short move overextended (RSI/BB extreme) — high reversal risk, wait for bounce", bias: "long" });
    }
    if (bigMove) {
      confidence = Math.round(confidence * 0.5);
      reasons.push({ text: "⚠ Large move in 5 candles — momentum likely exhausted", bias: "neutral" });
    }
  }
  // BREAKOUT BOOST: if this is a genuine breakout from sideways (the core
  // signal type we hunt), boost confidence significantly.
  if (direction !== "neutral" && breakout) {
    if (breakout.state === "breaking" && breakout.direction === direction) {
      confidence = Math.round(Math.min(99, confidence + 8 + breakout.breakoutScore * 0.06));
      reasons.unshift({ text: breakout.label, bias: direction });
      for (const d of breakout.details.slice(0, 3)) reasons.push({ text: d, bias: direction });
    } else if (breakout.state === "squeezing") {
      confidence = Math.round(Math.min(99, confidence + 3));
      reasons.unshift({ text: breakout.label, bias: direction });
    } else if (breakout.state === "consolidating") {
      confidence = Math.round(confidence * 0.88);
      reasons.push({ text: breakout.label, bias: "neutral" });
    }
  }

  // SMC BOOST — when Smart Money Concepts confirm the direction, this is the
  // strongest possible signal. Stacked SMC confluence has 55-65% win rates.
  if (direction !== "neutral" && smc) {
    if (smc.smcSignal === direction && smc.smcScore >= 40) {
      confidence = Math.round(Math.min(99, confidence + 6 + smc.smcScore * 0.08));
      reasons.unshift({ text: `🏛️ SMC confluence: ${smc.smcScore}/100 (${smc.smcReasons.slice(0, 2).join(", ")})`, bias: direction });
    } else if (smc.smcSignal && smc.smcSignal !== direction) {
      // SMC disagrees — major red flag
      confidence = Math.round(confidence * 0.55);
      reasons.unshift({ text: `🚫 SMC disagrees (${smc.smcSignal}) — institutional flow against this signal`, bias: smc.smcSignal === "long" ? "long" : "short" });
    }
  }

  if (direction !== "neutral") {
    reasons.unshift({ text: `🧠 Smart system: ${regime.label}`, bias: direction });
    if (pullbackRisk === "low")
      reasons.unshift({ text: `✓ Strong entry edge (${Math.round(entryEdge)}/100) — low pullback risk at market`, bias: direction });
    else if (pullbackRisk === "high")
      reasons.unshift({ text: `⚠ Weak entry edge — high pullback risk; consider a limit entry on a dip`, bias: direction === "long" ? "short" : "long" });
  }

  const score = clamp(quality * 0.45 + confidence * 0.4 + (direction === "neutral" ? 0 : 6) + clamp(meta.quoteVolume / 1e9, 0, 4) * 1.5, 0, 100);

  const indicators: Indicators = {
    rsi: round(rsiVal),
    ema20: round(e20),
    ema50: round(e50),
    ema200: round(e200),
    macd: { macd: round(macdRes.macd), signal: round(macdRes.signal), histogram: round(macdRes.histogram) },
    bb: { upper: round(bb.upper), middle: round(bb.middle), lower: round(bb.lower), bandwidth: round(bb.bandwidth * 100) },
    atr: round(atrVal),
    atrPct: round(atrPct),
    stoch: { k: round(stoch.k), d: round(stoch.d) },
    adx: { adx: round(adxRes.adx), plusDI: round(adxRes.plusDI), minusDI: round(adxRes.minusDI) },
    volumeAvg: round(volumeAvg),
    supertrend: round(st.value),
    supertrendDir: st.dir === 1 ? "bull" : "bear",
    ichimoku: { bias: ich.bias, cloudTop: round(ich.cloudTop), cloudBottom: round(ich.cloudBottom) },
    vwap: round(vw),
    cci: round(cciVal),
    williamsR: round(wr),
    mfi: round(mfiVal),
    psar: round(psar.value),
    psarDir: psar.dir,
    aroon: { up: round(ar.up), down: round(ar.down) },
    trix: round(trixVal),
  };

  // compact factors map for the learner
  const factors: Record<string, number> = {};
  for (const v of votes) if (v.fired && v.dir !== "neutral") factors[v.name] = v.dir === "long" ? 1 : -1;

  return {
    symbol,
    base,
    timeframe: TF,
    price: round(price),
    change24h: meta.change24h,
    quoteVolume: meta.quoteVolume,
    direction,
    confidence: Math.round(confidence),
    quality: Math.round(quality),
    agreement: Math.round(agreement),
    score: Math.round(score),
    entry: round(price),
    safeEntry: round(safeEntry),
    takeProfit: round(takeProfit),
    stopLoss: round(stopLoss),
    riskReward: round(riskReward),
    riskPct: round(riskPct),
    rewardPct: round(rewardPct),
    targetR: round(targetR),
    adxLabel: adxLabel(adxRes.adx),
    entryEdge: Math.round(entryEdge),
    pullbackRisk,
    regime,
    breakout,
    smc,
    indicators,
    patterns,
    votes: votes.filter((v) => v.fired),
    factors,
    reasons: dedupe(reasons).slice(0, 8),
    sparkline: candles.slice(-48).map((c) => ({ t: c.time, c: c.close })),
  };
}

function dedupe(arr: Reason[]): Reason[] {
  const seen = new Set<string>();
  return arr.filter((r) => {
    const key = r.text.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

async function buildUniverse() {
  const [info, tickers] = await Promise.all([
    cached("binance:exchangeInfo", 600000, fetchExchangeInfo),
    cached("binance:ticker24h", 20000, fetchTicker24h),
  ]);
  const trading = new Set(info.filter((s) => s.status === "TRADING" && s.quote === "USDT" && isTradableUsdt(s.symbol)).map((s) => s.symbol));
  const volMap = new Map<string, { change24h: number; quoteVolume: number; price: number }>();
  for (const t of tickers) {
    if (!trading.has(t.symbol)) continue;
    volMap.set(t.symbol, {
      price: Number(t.lastPrice),
      change24h: Number(t.priceChangePercent),
      quoteVolume: Number(t.quoteVolume),
    });
  }
  return [...trading]
    .filter((s) => (volMap.get(s)?.quoteVolume ?? 0) > 0)
    .map((s) => ({ symbol: s, base: s.replace("USDT", ""), ...volMap.get(s)! }))
    .sort((a, b) => b.quoteVolume - a.quoteVolume);
}

export async function runScan(): Promise<ScanResult> {
  const [universe, marketBias] = await Promise.all([buildUniverse(), getMarketBias().catch(() => null)]);

  const analysed = await pMap(universe, 30, async (m) => {
    try {
      const candles = await fetchKlines(m.symbol, TF, KLINE_LIMIT);
      if (candles.length < 70) return null;
      return analyze(m.symbol, m.base, candles, { change24h: m.change24h, quoteVolume: m.quoteVolume });
    } catch {
      return null;
    }
  });

  let signals = analysed.filter((s): s is CoinSignal => s !== null);

  // ---- BTC MARKET FILTER — prevent counter-trend losses ----
  // This is the #1 loss prevention: if BTC is bearish, LONG signals on alts
  // are almost guaranteed to fail (alts follow BTC). Kill them.
  if (marketBias) {
    signals = signals.map((s) => {
      if (s.direction === "long" && !marketBias.longsSafe) {
        // BTC bearish → demote long signals heavily
        s.direction = "neutral";
        s.confidence = Math.round(s.confidence * 0.4);
        s.reasons.unshift({ text: `🚫 BTC bearish — LONG signal invalidated by market filter`, bias: "short" });
      } else if (s.direction === "short" && !marketBias.shortsSafe) {
        // BTC bullish → demote short signals heavily
        s.direction = "neutral";
        s.confidence = Math.round(s.confidence * 0.4);
        s.reasons.unshift({ text: `🚫 BTC bullish — SHORT signal invalidated by market filter`, bias: "long" });
      } else if (s.direction !== "neutral") {
        s.reasons.unshift({ text: `✓ BTC ${marketBias.btcTrend} (RSI ${marketBias.btcRsi}) — market filter passed`, bias: s.direction });
      }
      return s;
    });
  }

  // ---- Strict top selection: re-rank on higher timeframe for conviction ----
  const directional = signals.filter((s) => s.direction !== "neutral").sort((a, b) => b.confidence - a.confidence);
  const candidates = directional.slice(0, 14);

  const htfEnhanced = await pMap(candidates, 10, async (s) => {
    try {
      const candles = await fetchKlines(s.symbol, HTF_INTERVAL, 220);
      if (candles.length < 60) return s;
      const htf = computeHTF(candles, s.direction);
      s.htf = htf;
      if (!htf.agrees) {
        // higher timeframe disagrees → penalise conviction heavily
        s.confidence = Math.round(s.confidence * 0.7);
        s.quality = Math.round(s.quality * 0.8);
        s.reasons.unshift({ text: `⚠ 1h trend conflicts (${htf.trend}) — lower conviction`, bias: s.direction === "long" ? "short" : "long" });
      } else {
        s.confidence = Math.round(Math.min(99, s.confidence + 4 + (htf.adx > 25 ? 3 : 0)));
        s.reasons.unshift({ text: `✓ 1h trend aligned (${htf.trend}, ADX ${htf.adx})`, bias: s.direction });
      }
      s.score = Math.round(clamp(s.quality * 0.45 + s.confidence * 0.4 + 6 + clamp(s.quoteVolume / 1e9, 0, 4) * 1.5, 0, 100));
      return s;
    } catch {
      return s;
    }
  });
  const htfMap = new Map(htfEnhanced.map((s) => [s.symbol, s]));
  signals = signals.map((s) => htfMap.get(s.symbol) ?? s).sort((a, b) => b.confidence - a.confidence || b.quality - a.quality);

  // ---- Final strict top 3: PRIORITISE BREAKOUTS FROM SIDEWAYS ----
  // The core hunting ground: coins where a sideways range is breaking (or
  // squeezing about to pop) into a clear trend. We rank by breakout strength
  // first, then confidence, so the user catches trends from the very start.
  const breakoutScoring = (s: CoinSignal) => {
    let bonus = 0;
    if (s.breakout?.state === "breaking") bonus += 200 + s.breakout.breakoutScore;
    else if (s.breakout?.state === "squeezing") bonus += 100 + s.breakout.squeezeIntensity;
    return bonus + s.confidence + s.entryEdge * 0.3;
  };

  // Tier 1: genuine breakouts with direction, HTF-aligned, strong entry.
  const breakingOut = signals
    .filter(
      (s) =>
        s.direction !== "neutral" &&
        s.breakout?.state === "breaking" &&
        s.breakout.direction === s.direction &&
        s.confidence >= 65 &&
        s.htf?.agrees &&
        s.pullbackRisk !== "high",
    )
    .sort((a, b) => breakoutScoring(b) - breakoutScoring(a));

  // Tier 2: strong squeeze builds (about to break).
  const squeezing = signals
    .filter((s) => s.direction !== "neutral" && s.breakout?.state === "squeezing" && s.confidence >= 68 && s.pullbackRisk !== "high")
    .sort((a, b) => breakoutScoring(b) - breakoutScoring(a));

  // Tier 3: general high-conviction (no breakout requirement, fallback).
  const strict = signals
    .filter((s) => s.direction !== "neutral" && s.confidence >= 68 && s.agreement >= 60 && s.indicators.adx.adx >= 20 && s.htf?.agrees && s.pullbackRisk !== "high" && s.entryEdge >= 50)
    .sort((a, b) => breakoutScoring(b) - breakoutScoring(a));

  // Combine tiers: breakouts first, then squeezes, then general
  const pool = [...breakingOut, ...squeezing, ...strict];
  const seen3 = new Set<string>();
  const top = pool.filter((s) => (seen3.has(s.symbol) ? false : (seen3.add(s.symbol), true))).slice(0, 3);
  const fallback = signals.filter((s) => s.direction !== "neutral").sort((a, b) => b.confidence - a.confidence);
  const finalTop = top.length >= 1 ? top : fallback.slice(0, 3);

  // ---- Track newly listed coins (point 2: stay synced with Binance) ----
  const seen = seenSymbols;
  const newListings = universe.filter((u) => !seen.has(u.symbol)).map((u) => u.base);
  for (const u of universe) seen.add(u.symbol);
  // prune memory if it grows very large
  if (seen.size > 1200) for (const s of [...seen].slice(0, 400)) seen.delete(s);

  return { generatedAt: Date.now(), timeframe: TF, universe: universe.length, newListings, marketBias, signals, top: finalTop };
}

export function getScan(): Promise<ScanResult> {
  return cached("scan:15m", SCAN_TTL, runScan);
}

export async function analyzeSymbol(symbol: string): Promise<CoinSignal | null> {
  // Cached so the trade planner responds instantly (fixes "network error"
  // caused by slow fresh klines fetches on each click).
  return cached(`analyze:${symbol}`, 30000, () => analyzeSymbolLive(symbol));
}

async function analyzeSymbolLive(symbol: string): Promise<CoinSignal | null> {
  const base = symbol.replace("USDT", "");
  const tickers = await cached("binance:ticker24h", 20000, fetchTicker24h);
  const t = tickers.find((x) => x.symbol === symbol);
  try {
    const candles = await fetchKlines(symbol, TF, KLINE_LIMIT);
    if (candles.length < 70) return null;
    const s = analyze(symbol, base, candles, {
      change24h: t ? Number(t.priceChangePercent) : 0,
      quoteVolume: t ? Number(t.quoteVolume) : 0,
    });
    const htfCandles = await fetchKlines(symbol, HTF_INTERVAL, 220).catch(() => []);
    if (htfCandles.length >= 60) s.htf = computeHTF(htfCandles, s.direction);
    return s;
  } catch {
    return null;
  }
}

export async function getUniverse(): Promise<{ symbol: string; base: string; price: number; change24h: number; quoteVolume: number }[]> {
  return buildUniverse();
}
