/**
 * Trend calculation service.
 * Computes price trend direction from historical SourcePriceAggregate data.
 * Applied consistently across all matches.
 */

import type { TrendDirection, TrendAnalysis, CombinedPriceHistory } from "@/types";

// ─── Constants ───────────────────────────────

const SHORT_TERM_WINDOW = 3;  // days for short-term trend
const LONG_TERM_WINDOW = 14;  // days for long-term trend
const STABLE_THRESHOLD = 0.03; // 3% change is considered stable
const VOLATILE_THRESHOLD = 0.15; // 15% swing = volatile

// ─── Core Trend Calculator ───────────────────

/**
 * Compute trend from an ordered array of (date, price) points.
 * Uses linear regression slope normalized to percentage change.
 */
export function computeTrendFromPoints(
  prices: number[]
): TrendDirection {
  if (prices.length < 2) return "STABLE";

  // Use simple linear regression
  const n = prices.length;
  const xMean = (n - 1) / 2;
  const yMean = prices.reduce((a, b) => a + b, 0) / n;

  let numerator = 0;
  let denominator = 0;

  for (let i = 0; i < n; i++) {
    numerator += (i - xMean) * (prices[i] - yMean);
    denominator += (i - xMean) ** 2;
  }

  const slope = denominator === 0 ? 0 : numerator / denominator;
  const normalizedSlope = yMean === 0 ? 0 : slope / yMean;

  // Check volatility (std dev / mean)
  const stdDev = Math.sqrt(
    prices.reduce((sum, p) => sum + (p - yMean) ** 2, 0) / n
  );
  const cv = yMean === 0 ? 0 : stdDev / yMean;

  if (cv > VOLATILE_THRESHOLD) return "VOLATILE";
  if (normalizedSlope > STABLE_THRESHOLD) return "RISING";
  if (normalizedSlope < -STABLE_THRESHOLD) return "FALLING";
  return "STABLE";
}

/**
 * Full trend analysis for a match given its combined price history.
 */
export function analyzeTrend(history: CombinedPriceHistory[]): TrendAnalysis {
  if (history.length === 0) {
    return {
      direction: "STABLE",
      shortTerm: "STABLE",
      longTerm: "STABLE",
      percentChange7d: 0,
      percentChange24h: 0,
      volatility: 0,
      dataPoints: 0,
    };
  }

  // Use combined median or fallback to available source
  const prices = history
    .map((h) => {
      if (h.combinedMedian) return h.combinedMedian;
      const bothAvg = h.vividSeatsMedian && h.stubhubMedian
        ? (h.vividSeatsMedian + h.stubhubMedian) / 2
        : null;
      return bothAvg ?? h.vividSeatsMedian ?? h.stubhubMedian ?? 0;
    })
    .filter((p) => p > 0);

  if (prices.length === 0) {
    return {
      direction: "STABLE",
      shortTerm: "STABLE",
      longTerm: "STABLE",
      percentChange7d: 0,
      percentChange24h: 0,
      volatility: 0,
      dataPoints: 0,
    };
  }

  // Short-term: last N points
  const shortPrices = prices.slice(-SHORT_TERM_WINDOW);
  const longPrices =
    prices.length > LONG_TERM_WINDOW
      ? prices.slice(-LONG_TERM_WINDOW)
      : prices;

  const shortTrend = computeTrendFromPoints(shortPrices);
  const longTrend = computeTrendFromPoints(longPrices);

  // Overall direction weights short-term more heavily
  let direction: TrendDirection = shortTrend;
  if (shortTrend === "VOLATILE" || longTrend === "VOLATILE") {
    direction = "VOLATILE";
  }

  // Percent changes
  const latest = prices[prices.length - 1];
  const dayAgo = prices.length >= 2 ? prices[prices.length - 2] : latest;
  const weekAgo = prices.length >= 8 ? prices[prices.length - 8] : prices[0];

  const percentChange24h =
    dayAgo === 0 ? 0 : ((latest - dayAgo) / dayAgo) * 100;
  const percentChange7d =
    weekAgo === 0 ? 0 : ((latest - weekAgo) / weekAgo) * 100;

  // Volatility: coefficient of variation of all prices
  const mean = prices.reduce((a, b) => a + b, 0) / prices.length;
  const variance =
    prices.reduce((sum, p) => sum + (p - mean) ** 2, 0) / prices.length;
  const volatility = mean === 0 ? 0 : Math.sqrt(variance) / mean;

  return {
    direction,
    shortTerm: shortTrend,
    longTerm: longTrend,
    percentChange7d,
    percentChange24h,
    volatility,
    dataPoints: prices.length,
  };
}

/**
 * Simple trend from DB aggregate rows.
 * Takes an array of {collectedAt, medianPrice} sorted ascending.
 */
export function computeTrendFromAggregates(
  rows: Array<{ collectedAt: Date; medianPrice: number }>
): TrendDirection {
  const prices = rows.map((r) => r.medianPrice);
  return computeTrendFromPoints(prices);
}

/**
 * Determine if two trend directions represent a meaningful change.
 * Used for "trend changed" alert type.
 */
export function isTrendChange(
  previous: TrendDirection,
  current: TrendDirection
): boolean {
  if (previous === current) return false;
  // Treat STABLE → RISING or STABLE → FALLING as meaningful
  // but STABLE → VOLATILE and vice versa also meaningful
  return true;
}
