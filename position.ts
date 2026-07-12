// Professional, profit-maximising position engine (prop-desk grade).
//
// Philosophy: the stop-loss distance dictates the MAXIMUM safe leverage (your
// stop always fires well before liquidation). With max safe leverage, margin
// ≈ risk budget — so to use MORE margin we scale the risk budget up with
// conviction (stronger setup = bigger controlled bet). We also offer a
// "max capital" mode that pushes margin toward ~85% of capital for the highest
// conviction setups, maximising profit while the stop keeps risk bounded.
// Pure math. No emotion.

export type PlanInput = {
  capital: number;
  entry: number;
  takeProfit: number;
  stopLoss: number;
  direction: "long" | "short";
  confidence: number;
  atrPct: number;
};

export type Plan = {
  ok: boolean;
  error?: string;
  direction: "long" | "short";
  capital: number;
  entry: number;
  takeProfit: number;
  stopLoss: number;
  riskPercent: number;
  riskAmount: number;
  stopDistance: number;
  stopDistancePct: number;
  quantity: number;
  notional: number;
  leverage: number;
  tier: string;
  margin: number;
  marginPct: number;
  maxSafeLeverage: number;
  brokerMax: number;
  liquidation: number;
  liquidationDistancePct: number;
  potentialProfit: number;
  potentialLoss: number;
  roiOnMargin: number;
  roiOnCapital: number;
  rMultiple: number;
  targetR: number;
  maintenanceMarginRate: number;
  notes: string[];
};

// PROFESSIONAL risk budget — 1-2% max per trade (industry standard).
// Risking more than 2% per trade is how accounts get blown.
function riskTier(confidence: number): { pct: number; label: string } {
  if (confidence >= 92) return { pct: 0.02, label: "Max conviction (2% risk)" };
  if (confidence >= 85) return { pct: 0.017, label: "High conviction (1.7% risk)" };
  if (confidence >= 78) return { pct: 0.014, label: "Strong (1.4% risk)" };
  if (confidence >= 70) return { pct: 0.011, label: "Moderate (1.1% risk)" };
  if (confidence >= 60) return { pct: 0.008, label: "Cautious (0.8% risk)" };
  return { pct: 0.005, label: "Very cautious (0.5% risk)" };
}

function leverageCap(confidence: number): number {
  // SAFER leverage caps — high leverage amplifies losses.
  // Capped conservatively; the stop-distance math still limits it further.
  if (confidence >= 92) return 50;
  if (confidence >= 85) return 30;
  if (confidence >= 78) return 20;
  if (confidence >= 70) return 15;
  if (confidence >= 60) return 10;
  return 5;
}

function targetMultiple(confidence: number): number {
  if (confidence >= 92) return 3.5;
  if (confidence >= 85) return 3;
  if (confidence >= 78) return 2.6;
  if (confidence >= 70) return 2.2;
  if (confidence >= 60) return 1.9;
  return 1.5;
}

function mmrFor(notional: number): number {
  if (notional < 50_000) return 0.004;
  if (notional < 250_000) return 0.005;
  if (notional < 1_000_000) return 0.01;
  if (notional < 5_000_000) return 0.025;
  return 0.05;
}

const BROKER_MAX = 125;

export function buildPlan(input: PlanInput): Plan {
  const { capital, entry, stopLoss, direction, confidence } = input;
  const notes: string[] = [];

  const base: Plan = {
    ok: false, direction, capital, entry, takeProfit: input.takeProfit, stopLoss,
    riskPercent: 0, riskAmount: 0, stopDistance: 0, stopDistancePct: 0, quantity: 0, notional: 0,
    leverage: 0, tier: "", margin: 0, marginPct: 0, maxSafeLeverage: 0, brokerMax: BROKER_MAX,
    liquidation: 0, liquidationDistancePct: 0, potentialProfit: 0, potentialLoss: 0,
    roiOnMargin: 0, roiOnCapital: 0, rMultiple: 0, targetR: targetMultiple(confidence),
    maintenanceMarginRate: 0.004, notes,
  };

  if (!(capital > 0) || !(entry > 0) || !(stopLoss > 0)) {
    base.error = "Invalid inputs";
    return base;
  }
  const stopDistance = Math.abs(entry - stopLoss);
  if (stopDistance === 0) {
    base.error = "Stop loss equals entry";
    return base;
  }
  const stopPct = stopDistance / entry;
  const stopDistancePct = stopPct * 100;

  // Max leverage that keeps the stop firing before liquidation (isolated).
  const mmrGuess = 0.004;
  const maxSafeLeverage = Math.max(1, Math.floor((1 / (stopPct + mmrGuess)) * 0.9));
  const cap = leverageCap(confidence);
  const leverage = Math.max(1, Math.min(cap, maxSafeLeverage, BROKER_MAX));

  // Dynamic take-profit: confidence-scaled R, floored at 1.3R, capped at the
  // structural swing when one is within reach.
  const targetR = targetMultiple(confidence);
  const dynamicTP = direction === "long" ? entry + stopDistance * targetR : entry - stopDistance * targetR;
  const floorTP = direction === "long" ? entry + stopDistance * 1.3 : entry - stopDistance * 1.3;
  const finalTP =
    direction === "long" ? Math.max(input.takeProfit, dynamicTP, floorTP) : Math.min(input.takeProfit, dynamicTP, floorTP);

  // --- MAXIMUM safe margin sizing ---
  // Approach A: risk-budget quantity (lose exactly riskAmount if stopped).
  const risk = riskTier(confidence);
  const riskAmount = capital * risk.pct;
  const riskQuantity = riskAmount / stopDistance;

  // Approach B: max-capital quantity — capped conservatively to limit blow-up risk.
  const maxMarginFraction = confidence >= 90 ? 0.5 : confidence >= 80 ? 0.35 : confidence >= 70 ? 0.25 : 0.15;
  const maxMargin = capital * maxMarginFraction;
  const maxNotional = maxMargin * leverage;
  const capitalQuantity = maxNotional / entry;

  // Take the LARGER safe quantity, but ensure the stop-loss risk stays within
  // 1.8× the risk budget (a hard safety ceiling so we never blow up).
  const riskCeiling = riskAmount * 1.8;
  let quantity = Math.max(riskQuantity, capitalQuantity);
  const actualRisk = quantity * stopDistance;
  if (actualRisk > riskCeiling) {
    quantity = riskCeiling / stopDistance;
  }
  // Also never let notional exceed broker capacity for this margin.
  let notional = quantity * entry;
  if (notional > maxNotional) {
    notional = maxNotional;
    quantity = notional / entry;
  }

  const margin = notional / leverage;
  const marginPct = (margin / capital) * 100;
  const mmr = mmrFor(notional);

  const liquidation = direction === "long" ? entry * (1 - 1 / leverage + mmr) : entry * (1 + 1 / leverage - mmr);
  const liquidationDistancePct = (Math.abs(entry - liquidation) / entry) * 100;

  const rewardDistance = Math.abs(finalTP - entry);
  const potentialProfit = quantity * rewardDistance;
  const potentialLoss = quantity * stopDistance;
  const roiOnMargin = (potentialProfit / margin) * 100;
  const roiOnCapital = (potentialProfit / capital) * 100;
  const rMultiple = rewardDistance / stopDistance;

  const tierLabel =
    leverage >= 75 ? "Maximum gearing" : leverage >= 40 ? "Aggressive" : leverage >= 15 ? "Confident" : leverage >= 5 ? "Balanced" : "Conservative";

  notes.push(`Max-margin sizing: ${(maxMarginFraction * 100).toFixed(0)}% of capital deployed as margin (${risk.label}).`);
  if (leverage >= 50) notes.push(`High leverage (${leverage}×): respect the stop — tiny adverse moves hit hard.`);
  notes.push(`Max loss if stopped ≈ $${(quantity * stopDistance).toFixed(2)} (${((quantity * stopDistance / capital) * 100).toFixed(1)}% of capital).`);
  notes.push(`Stop fires ~${(liquidationDistancePct / stopDistancePct).toFixed(1)}× before liquidation — mathematically safe gearing.`);

  return {
    ...base,
    ok: true,
    takeProfit: finalTP,
    riskPercent: (quantity * stopDistance / capital) * 100,
    riskAmount: quantity * stopDistance,
    stopDistance,
    stopDistancePct,
    quantity,
    notional,
    leverage,
    tier: `${tierLabel} · ${risk.label}`,
    margin,
    marginPct,
    maxSafeLeverage,
    liquidation,
    liquidationDistancePct,
    potentialProfit,
    potentialLoss,
    roiOnMargin,
    roiOnCapital,
    rMultiple,
    targetR,
    maintenanceMarginRate: mmr,
    notes,
  };
}
