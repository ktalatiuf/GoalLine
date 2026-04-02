/**
 * AI Prediction Engine — MVP implementation.
 *
 * Uses a rule-based + statistical hybrid approach:
 * 1. Momentum scoring (recent price slope)
 * 2. Volatility weighting
 * 3. Time-to-kickoff urgency factor
 * 4. Cross-source spread penalty
 * 5. Stage importance multiplier
 * 6. Risk preference adjustment
 *
 * Output: predicted price range, confidence score, and BUY/WAIT recommendation.
 */

import { computeTrendFromAggregates } from "./trend";
import { stageImportance, getDaysUntilKickoff } from "@/lib/utils";
import type {
  Recommendation,
  TrendDirection,
  RiskPreference,
  MatchStage,
} from "@/types";

// ─── Thresholds ───────────────────────────────

const BUY_THRESHOLDS: Record<RiskPreference, number> = {
  CONSERVATIVE: 75, // need high confidence to recommend buy
  BALANCED: 60,
  AGGRESSIVE: 45,
};

const WAIT_THRESHOLDS: Record<RiskPreference, number> = {
  CONSERVATIVE: 55,
  BALANCED: 40,
  AGGRESSIVE: 30,
};

// ─── Input types ─────────────────────────────

export interface PredictionInput {
  matchId: string;
  kickoffAt: Date;
  stage: MatchStage;
  recentAggregates: Array<{
    collectedAt: Date;
    minPrice: number;
    avgPrice: number;
    medianPrice: number;
    maxPrice: number;
    source: string;
    sampleSize: number;
  }>;
  riskPreference?: RiskPreference;
}

export interface PredictionOutput {
  confidenceScore: number;
  recommendation: Recommendation;
  predictedLow: number;
  predictedHigh: number;
  currentMedian: number;
  trend: TrendDirection;
  explanation: string;
  modelVersion: string;
}

// ─── Core engine ─────────────────────────────

export function generatePrediction(input: PredictionInput): PredictionOutput {
  const {
    kickoffAt,
    stage,
    recentAggregates,
    riskPreference = "BALANCED",
  } = input;

  const modelVersion = "v1.2";

  // ── 1. Filter and sort data ─────────────────
  const sorted = [...recentAggregates].sort(
    (a, b) =>
      new Date(a.collectedAt).getTime() - new Date(b.collectedAt).getTime()
  );

  if (sorted.length === 0) {
    return insufficientDataPrediction(modelVersion);
  }

  // ── 2. Compute current price stats ──────────
  const latest = sorted[sorted.length - 1];
  const currentMedian = latest.medianPrice;
  const currentMin = latest.minPrice;

  // ── 3. Trend direction ──────────────────────
  const trend = computeTrendFromAggregates(
    sorted.map((r) => ({ collectedAt: r.collectedAt, medianPrice: r.medianPrice }))
  );

  // ── 4. Momentum score (0–100) ────────────────
  // Based on slope of last 7 data points
  const recentWindow = sorted.slice(-7);
  const momentumScore = computeMomentumScore(recentWindow.map((r) => r.medianPrice));

  // ── 5. Volatility score (0–100, higher = more volatile) ─
  const prices = sorted.map((r) => r.medianPrice);
  const volatilityScore = computeVolatilityScore(prices);

  // ── 6. Time urgency factor ───────────────────
  const daysLeft = getDaysUntilKickoff(kickoffAt);
  const urgencyFactor = computeUrgencyFactor(daysLeft);

  // ── 7. Cross-source spread penalty ───────────
  const vividSeats = sorted.filter((r) => r.source === "VIVID_SEATS");
  const stubhub = sorted.filter((r) => r.source === "STUBHUB");
  const spreadPenalty = computeSpreadPenalty(vividSeats, stubhub, currentMedian);

  // ── 8. Stage importance multiplier ───────────
  const stageMultiplier = stageImportance(stage) / 6; // normalize 1–6 → 0.17–1.0

  // ── 9. Composite confidence score ────────────
  // Start from base 50, apply adjustments
  let confidence = 50;

  // More data = higher confidence
  const dataBonus = Math.min(sorted.length * 2, 20);
  confidence += dataBonus;

  // Falling trend + moderate urgency = good buy signal
  if (trend === "FALLING" && daysLeft > 7) {
    confidence += 15;
  } else if (trend === "RISING") {
    confidence -= 10; // prices going up = less confident in "buy now"
  } else if (trend === "STABLE") {
    confidence += 5;
  }

  // High volatility hurts confidence
  confidence -= volatilityScore * 0.2;

  // Cross-source spread hurts confidence
  confidence -= spreadPenalty;

  // Urgency: when kickoff is very close, confidence in "prices won't drop" rises
  confidence += urgencyFactor * 10;

  // Stage importance: high-stakes games = demand premium; harder to predict dips
  confidence += stageMultiplier * 8;

  confidence = Math.min(Math.max(Math.round(confidence), 10), 95);

  // ── 10. Price range forecast ──────────────────
  // Momentum direction + volatility window
  const momentumAdjustment = computeMomentumAdjustment(momentumScore, trend);
  const volatilityWindow = currentMedian * (volatilityScore / 100) * 0.5;

  const predictedLow = Math.max(
    currentMin * 0.85,
    currentMedian + momentumAdjustment - volatilityWindow
  );
  const predictedHigh = Math.max(
    currentMedian + momentumAdjustment + volatilityWindow,
    predictedLow * 1.05
  );

  // ── 11. Recommendation ────────────────────────
  const buyThreshold = BUY_THRESHOLDS[riskPreference];
  const waitThreshold = WAIT_THRESHOLDS[riskPreference];

  let recommendation: Recommendation;

  // If prices are falling and kickoff is far enough away, "WAIT"
  if (trend === "FALLING" && daysLeft > 14 && confidence >= waitThreshold) {
    recommendation = "WAIT";
  } else if (
    (trend === "FALLING" && daysLeft <= 14) ||
    (trend === "STABLE" && daysLeft <= 7) ||
    (daysLeft <= 3 && trend !== "FALLING")
  ) {
    // Near kickoff + prices stable/rising = buy window closing
    recommendation = confidence >= buyThreshold ? "BUY_NOW" : "MONITOR";
  } else if (confidence >= buyThreshold && trend !== "RISING") {
    recommendation = "BUY_NOW";
  } else if (trend === "RISING" && confidence < buyThreshold) {
    recommendation = "WAIT";
  } else {
    recommendation = "MONITOR";
  }

  // ── 12. Explanation text ──────────────────────
  const explanation = buildExplanation({
    trend,
    daysLeft,
    confidence,
    recommendation,
    volatilityScore,
    spreadPenalty,
    stageMultiplier,
    riskPreference,
  });

  return {
    confidenceScore: confidence,
    recommendation,
    predictedLow: Math.round(predictedLow),
    predictedHigh: Math.round(predictedHigh),
    currentMedian: Math.round(currentMedian),
    trend,
    explanation,
    modelVersion,
  };
}

// ─── Helper functions ─────────────────────────

function computeMomentumScore(prices: number[]): number {
  if (prices.length < 2) return 50;

  const first = prices[0];
  const last = prices[prices.length - 1];
  const changePct = first === 0 ? 0 : ((last - first) / first) * 100;

  // Map -30% to +30% range onto 0–100 score
  // Negative momentum (falling) → low score (good for buyers)
  return Math.min(Math.max(50 + changePct * 1.5, 0), 100);
}

function computeMomentumAdjustment(
  momentumScore: number,
  trend: TrendDirection
): number {
  // Positive adjustment = prices expected to rise
  // Returns percent of current median to add/subtract
  switch (trend) {
    case "RISING":
      return (momentumScore / 100) * 0.12; // up to +12%
    case "FALLING":
      return -((100 - momentumScore) / 100) * 0.1; // down to -10%
    case "VOLATILE":
      return 0;
    default:
      return 0;
  }
}

function computeVolatilityScore(prices: number[]): number {
  if (prices.length < 2) return 20;
  const mean = prices.reduce((a, b) => a + b, 0) / prices.length;
  if (mean === 0) return 20;
  const variance =
    prices.reduce((sum, p) => sum + (p - mean) ** 2, 0) / prices.length;
  const cv = Math.sqrt(variance) / mean;
  // Map CV to 0–100 score (0.3+ CV = max volatility score)
  return Math.min(cv / 0.3, 1) * 100;
}

function computeUrgencyFactor(daysLeft: number): number {
  if (daysLeft <= 0) return 0;
  if (daysLeft <= 3) return 1.0;   // very urgent
  if (daysLeft <= 7) return 0.7;
  if (daysLeft <= 14) return 0.4;
  if (daysLeft <= 30) return 0.2;
  return 0;
}

function computeSpreadPenalty(
  vividSeats: Array<{ medianPrice: number }>,
  stubhub: Array<{ medianPrice: number }>,
  currentMedian: number
): number {
  if (!vividSeats.length || !stubhub.length) return 0;

  const vsLatest = vividSeats[vividSeats.length - 1].medianPrice;
  const shLatest = stubhub[stubhub.length - 1].medianPrice;

  const spread = Math.abs(vsLatest - shLatest);
  const pct = currentMedian === 0 ? 0 : (spread / currentMedian) * 100;

  // Large spread = uncertain market = lower confidence
  return Math.min(pct * 0.5, 15);
}

function insufficientDataPrediction(modelVersion: string): PredictionOutput {
  return {
    confidenceScore: 20,
    recommendation: "MONITOR",
    predictedLow: 0,
    predictedHigh: 0,
    currentMedian: 0,
    trend: "STABLE",
    explanation:
      "Insufficient historical data to generate a reliable prediction. Check back as more pricing data becomes available.",
    modelVersion,
  };
}

function buildExplanation(params: {
  trend: TrendDirection;
  daysLeft: number;
  confidence: number;
  recommendation: Recommendation;
  volatilityScore: number;
  spreadPenalty: number;
  stageMultiplier: number;
  riskPreference: RiskPreference;
}): string {
  const {
    trend,
    daysLeft,
    confidence,
    recommendation,
    volatilityScore,
    spreadPenalty,
    riskPreference,
  } = params;

  const trendText =
    trend === "FALLING"
      ? "Prices have been trending downward recently"
      : trend === "RISING"
      ? "Prices have been climbing recently"
      : trend === "VOLATILE"
      ? "Prices have been volatile and unpredictable"
      : "Prices have been relatively stable";

  const urgencyText =
    daysLeft <= 3
      ? "Kickoff is imminent — last chance to buy"
      : daysLeft <= 7
      ? `Only ${daysLeft} days until kickoff — limited time remaining`
      : daysLeft <= 14
      ? `${daysLeft} days until kickoff — market approaching peak demand`
      : `${daysLeft} days until kickoff — prices may still move`;

  const volatilityText =
    volatilityScore > 50
      ? "High price volatility reduces forecast reliability."
      : volatilityScore > 25
      ? "Moderate volatility noted in price history."
      : "Price behavior has been consistent.";

  const spreadText =
    spreadPenalty > 8
      ? "Significant pricing divergence between StubHub and Vivid Seats."
      : "";

  const riskText =
    riskPreference === "CONSERVATIVE"
      ? "Using conservative thresholds — recommendation requires stronger signals."
      : riskPreference === "AGGRESSIVE"
      ? "Using aggressive thresholds — willing to act on moderate signals."
      : "";

  const recText =
    recommendation === "BUY_NOW"
      ? "Based on current trends and market conditions, now appears to be a favorable buying window."
      : recommendation === "WAIT"
      ? "Prices may continue to fall — consider waiting for a better entry point."
      : "Market signals are mixed — monitor for clearer direction before committing.";

  return [trendText, urgencyText, volatilityText, spreadText, riskText, recText]
    .filter(Boolean)
    .join(" ");
}
