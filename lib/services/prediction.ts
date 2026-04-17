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

  // ── 9. Price position in historical range (0 = all-time low, 100 = all-time high)
  const allMedians = sorted.map((r) => r.medianPrice);
  const historicalMin = Math.min(...allMedians);
  const historicalMax = Math.max(...allMedians);
  const priceRange = historicalMax - historicalMin;
  const pricePercentile =
    priceRange === 0
      ? 50
      : Math.round(((currentMedian - historicalMin) / priceRange) * 100);

  // ── 10. Composite confidence score ────────────
  // Start from base 50, apply adjustments
  let confidence = 50;

  // More data = higher confidence
  const dataBonus = Math.min(sorted.length * 2, 20);
  confidence += dataBonus;

  // Trend confidence adjustments
  if (trend === "STABLE") confidence += 5;
  if (trend === "VOLATILE") confidence -= 10;

  // High volatility hurts confidence
  confidence -= volatilityScore * 0.2;

  // Cross-source spread hurts confidence
  confidence -= spreadPenalty;

  // Urgency: when kickoff is very close, confidence rises (prices won't drop)
  confidence += urgencyFactor * 10;

  // Stage importance: high-stakes games = demand premium; harder to predict dips
  confidence += stageMultiplier * 8;

  confidence = Math.min(Math.max(Math.round(confidence), 10), 95);

  // ── 11. Price range forecast ──────────────────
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

  // ── 12. Recommendation — price position is the primary signal ─────────────
  // pricePercentile tells us where we are in the historical range.
  // Trend tells us direction. Together they give a clear buy/wait signal.
  const buyThreshold = BUY_THRESHOLDS[riskPreference];
  const waitThreshold = WAIT_THRESHOLDS[riskPreference];

  let recommendation: Recommendation;

  if (daysLeft <= 3) {
    // Kickoff imminent — buy regardless of price position (last chance)
    recommendation = "BUY_NOW";
  } else if (pricePercentile >= 80) {
    // Near all-time highs — always wait, even if trend is stable
    recommendation = daysLeft <= 7 ? "MONITOR" : "WAIT";
  } else if (pricePercentile <= 20) {
    // Near all-time lows — strong buy signal regardless of trend direction
    // Exception: still falling fast with lots of time left → hold off briefly
    if (trend === "FALLING" && daysLeft > 21) {
      recommendation = "MONITOR"; // may go even lower
    } else {
      recommendation = confidence >= buyThreshold ? "BUY_NOW" : "MONITOR";
    }
  } else if (pricePercentile <= 40) {
    // Below midpoint — lean buy, trend is the tiebreaker
    if (trend === "RISING") {
      recommendation = "BUY_NOW"; // low price and rising — act now before it climbs further
    } else if (trend === "FALLING") {
      recommendation = daysLeft > 14 ? "MONITOR" : "BUY_NOW"; // wait a bit if time allows
    } else {
      recommendation = confidence >= buyThreshold ? "BUY_NOW" : "MONITOR";
    }
  } else if (pricePercentile >= 60) {
    // Above midpoint — lean wait, trend is the tiebreaker
    if (trend === "FALLING") {
      recommendation = daysLeft <= 7 ? "BUY_NOW" : "MONITOR"; // falling from high, nearly game time = buy
    } else if (trend === "RISING") {
      recommendation = "WAIT"; // high and rising — bad time to buy
    } else {
      recommendation = confidence >= waitThreshold ? "WAIT" : "MONITOR";
    }
  } else {
    // Mid-range (40–60%) — use trend + urgency
    if (trend === "FALLING" && daysLeft > 14) {
      recommendation = "MONITOR"; // middle of range, still falling, wait for lower
    } else if (trend === "RISING" && daysLeft > 7) {
      recommendation = "WAIT"; // rising from middle, prices likely to peak
    } else if (daysLeft <= 7) {
      recommendation = "BUY_NOW"; // time pressure takes over
    } else {
      recommendation = "MONITOR";
    }
  }

  // ── 13. Explanation text ──────────────────────
  const explanation = buildExplanation({
    trend,
    daysLeft,
    confidence,
    recommendation,
    volatilityScore,
    spreadPenalty,
    stageMultiplier,
    riskPreference,
    pricePercentile,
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
  pricePercentile: number;
}): string {
  const { trend, daysLeft, recommendation, volatilityScore, riskPreference, pricePercentile } = params;

  // Price position context
  const pricePositionText =
    pricePercentile >= 85
      ? "Current prices are near their all-time high for this match"
      : pricePercentile >= 65
      ? "Prices are above the historical midpoint for this match"
      : pricePercentile <= 15
      ? "Prices are near their all-time low for this match"
      : pricePercentile <= 35
      ? "Prices are below the historical midpoint — a relatively favorable level"
      : "Prices are in the mid-range of historical levels";

  const trendText =
    trend === "FALLING"
      ? "and have been trending downward recently"
      : trend === "RISING"
      ? "and have been climbing recently"
      : trend === "VOLATILE"
      ? "with high day-to-day volatility"
      : "with relatively stable momentum";

  const urgencyText =
    daysLeft <= 3
      ? "Kickoff is imminent — prices are unlikely to drop further."
      : daysLeft <= 7
      ? `Only ${daysLeft} days until kickoff — the buying window is closing fast.`
      : daysLeft <= 14
      ? `${daysLeft} days until kickoff — demand typically spikes in the final two weeks.`
      : `${daysLeft} days until kickoff — there is still time to watch for movement.`;

  const volatilityText =
    volatilityScore > 50
      ? "High price volatility reduces forecast reliability."
      : volatilityScore > 25
      ? "Moderate volatility noted in recent price history."
      : "";

  const riskText =
    riskPreference === "CONSERVATIVE"
      ? "Conservative thresholds applied — requires stronger signals to recommend buying."
      : riskPreference === "AGGRESSIVE"
      ? "Aggressive thresholds applied — acting on moderate buy signals."
      : "";

  const recText =
    recommendation === "BUY_NOW"
      ? "This combination of price level and timing makes now a favorable buying window."
      : recommendation === "WAIT"
      ? "Given current price levels, waiting for a better entry point is advisable."
      : "Signals are mixed — monitor for clearer direction before committing.";

  return [`${pricePositionText} ${trendText}.`, urgencyText, volatilityText, riskText, recText]
    .filter(Boolean)
    .join(" ");
}
