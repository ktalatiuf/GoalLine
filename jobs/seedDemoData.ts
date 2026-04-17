/**
 * Seed demo price history and predictions for all existing matches.
 *
 * Uses each match's real get-in price (from the latest SourcePriceAggregate)
 * as the base price, then generates 60 days of realistic price history.
 *
 * Run: npm run job:seed-demo
 */

import { PrismaClient, TicketSource, Recommendation, TrendDirection, MatchStage } from "@prisma/client";

const prisma = new PrismaClient();

// ─── Deterministic RNG ────────────────────────────────────────────────────────

function seededRandom(seed: number) {
  let s = seed;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

// ─── Price history generator ──────────────────────────────────────────────────

type Trend = "rising" | "falling" | "stable" | "volatile";

function generatePriceHistory(
  basePrice: number,
  daysBack: number,
  trend: Trend,
  seed: number
): Array<{ date: Date; vs: number; sh: number }> {
  const rng = seededRandom(seed);
  const history: Array<{ date: Date; vs: number; sh: number }> = [];
  let price = basePrice * (0.72 + rng() * 0.18);

  for (let i = daysBack; i >= 0; i--) {
    const date = new Date();
    date.setDate(date.getDate() - i);
    date.setHours(Math.floor(rng() * 23), 0, 0, 0);

    switch (trend) {
      case "rising":   price *= 1.008 + rng() * 0.005; break;
      case "falling":  price *= 0.992 - rng() * 0.005; break;
      case "volatile": price *= 0.97  + rng() * 0.06;  break;
      default:         price *= 0.998 + rng() * 0.004;
    }

    const noise = 0.97 + rng() * 0.06;
    history.push({
      date: new Date(date),
      vs: Math.max(50, Math.round(price * noise)),
      sh: Math.max(55, Math.round(price * (1.05 + rng() * 0.08))),
    });
  }

  return history;
}

// ─── Stage multiplier → trend bias ───────────────────────────────────────────

function trendForIndex(i: number, stage: MatchStage): Trend {
  if (stage === "FINAL" || stage === "SEMI_FINAL") return "rising";
  if (stage === "QUARTER_FINAL")                   return i % 2 === 0 ? "rising" : "volatile";
  const pool: Trend[] = ["rising", "falling", "stable", "volatile", "falling", "rising", "stable", "volatile"];
  return pool[i % pool.length];
}

function recommendationFromPriceAction(
  trend: Trend,
  pricePercentile: number,
  daysUntilKickoff: number
): Recommendation {
  // Price position is the primary signal — trend and urgency modify it
  if (daysUntilKickoff <= 3) return Recommendation.BUY_NOW;

  if (pricePercentile >= 80) {
    // Near all-time highs — wait unless kickoff is very close
    return daysUntilKickoff <= 7 ? Recommendation.MONITOR : Recommendation.WAIT;
  }

  if (pricePercentile <= 20) {
    // Near all-time lows — strong buy signal
    if (trend === "falling" && daysUntilKickoff > 21) {
      return Recommendation.MONITOR; // might go even lower
    }
    return Recommendation.BUY_NOW;
  }

  if (pricePercentile <= 40) {
    // Below midpoint — lean buy
    if (trend === "rising") return Recommendation.BUY_NOW; // low and rising, act now
    if (trend === "falling" && daysUntilKickoff > 14) return Recommendation.MONITOR;
    return Recommendation.BUY_NOW;
  }

  if (pricePercentile >= 60) {
    // Above midpoint — lean wait
    if (trend === "falling" && daysUntilKickoff <= 7) return Recommendation.BUY_NOW;
    if (trend === "rising") return Recommendation.WAIT;
    return Recommendation.MONITOR;
  }

  // Mid-range (40–60%)
  if (trend === "falling" && daysUntilKickoff > 14) return Recommendation.MONITOR;
  if (trend === "rising" && daysUntilKickoff > 7) return Recommendation.WAIT;
  if (daysUntilKickoff <= 7) return Recommendation.BUY_NOW;
  return Recommendation.MONITOR;
}

function trendDirection(trend: Trend): TrendDirection {
  if (trend === "rising")   return TrendDirection.RISING;
  if (trend === "falling")  return TrendDirection.FALLING;
  if (trend === "volatile") return TrendDirection.VOLATILE;
  return TrendDirection.STABLE;
}

function buildExplanation(
  rec: Recommendation,
  trend: TrendDirection,
  stage: MatchStage,
  pricePercentile: number,
  daysUntilKickoff: number
): string {
  const label =
    stage === "FINAL"         ? "World Cup Final"    :
    stage === "SEMI_FINAL"    ? "semi-final"         :
    stage === "QUARTER_FINAL" ? "quarter-final"      :
    stage === "ROUND_OF_16"   ? "Round of 16 match"  :
    stage === "ROUND_OF_32"   ? "Round of 32 match"  :
    "group stage match";

  const posText =
    pricePercentile >= 80 ? "near their all-time high" :
    pricePercentile >= 60 ? "above the historical midpoint" :
    pricePercentile <= 20 ? "near their all-time low — a historically favorable level" :
    pricePercentile <= 40 ? "below the historical midpoint" :
    "in the mid-range of historical levels";

  const trendText =
    trend === TrendDirection.FALLING ? "and trending downward" :
    trend === TrendDirection.RISING  ? "and climbing" :
    trend === TrendDirection.VOLATILE ? "with high volatility" :
    "with stable momentum";

  const urgencyText =
    daysUntilKickoff <= 7
      ? `Only ${daysUntilKickoff} days until kickoff — time is running short.`
      : daysUntilKickoff <= 30
      ? `${daysUntilKickoff} days until kickoff — demand typically spikes in the final weeks.`
      : `${daysUntilKickoff} days until kickoff — monitor for continued movement.`;

  const recText =
    rec === Recommendation.BUY_NOW
      ? "This combination of price position and timing makes now a favorable buying window."
      : rec === Recommendation.WAIT
      ? "Given elevated price levels, waiting for a better entry point is advisable."
      : "Signals are mixed — monitor for clearer direction before committing.";

  return `Prices for this ${label} are ${posText} ${trendText}. ${urgencyText} ${recText}`;
}

// ─── Main ─────────────────────────────────────────────────────────────────────

async function main() {
  console.log(`[${new Date().toISOString()}] Seeding demo data for all matches...`);

  const matches = await prisma.match.findMany({
    orderBy: { kickoffAt: "asc" },
    include: {
      priceAggregates: {
        orderBy: { collectedAt: "desc" },
        take: 1,
      },
    },
  });

  console.log(`Found ${matches.length} matches`);

  for (let i = 0; i < matches.length; i++) {
    const match = matches[i];

    // Use the real get-in price as base, fall back to stage-based estimate
    const latestAggregate = match.priceAggregates[0];
    const basePrice = latestAggregate?.minPrice ?? stageFallbackPrice(match.stage);

    const trend = trendForIndex(i, match.stage);
    const dir   = trendDirection(trend);

    // Clear existing aggregates and predictions to avoid bloat on re-run
    await prisma.sourcePriceAggregate.deleteMany({ where: { matchId: match.id } });
    await prisma.prediction.deleteMany({ where: { matchId: match.id } });

    const history = generatePriceHistory(basePrice, 60, trend, i * 1337 + 42);

    const aggregates = history.flatMap((pt) => [
      {
        matchId: match.id,
        source: TicketSource.VIVID_SEATS,
        collectedAt: pt.date,
        minPrice: Math.round(pt.vs * 0.75),
        avgPrice: Math.round(pt.vs * 1.15),
        medianPrice: pt.vs,
        maxPrice: Math.round(pt.vs * 2.8),
        sampleSize: 15 + Math.floor((i * 7 + 3) % 30),
        completenessStatus: "FULL" as const,
      },
      {
        matchId: match.id,
        source: TicketSource.STUBHUB,
        collectedAt: pt.date,
        minPrice: Math.round(pt.sh * 0.78),
        avgPrice: Math.round(pt.sh * 1.18),
        medianPrice: pt.sh,
        maxPrice: Math.round(pt.sh * 3.1),
        sampleSize: 12 + Math.floor((i * 5 + 7) % 25),
        completenessStatus: "FULL" as const,
      },
    ]);

    // Insert in chunks of 500 to stay within Postgres limits
    for (let j = 0; j < aggregates.length; j += 500) {
      await prisma.sourcePriceAggregate.createMany({ data: aggregates.slice(j, j + 500) });
    }

    const allMedians = history.map((h) => h.vs);
    const currentMedian = allMedians[allMedians.length - 1];
    const histMin = Math.min(...allMedians);
    const histMax = Math.max(...allMedians);
    const priceRange = histMax - histMin;
    const pricePercentile = priceRange === 0 ? 50 : Math.round(((currentMedian - histMin) / priceRange) * 100);

    const daysUntilKickoff = Math.max(0, Math.round((match.kickoffAt.getTime() - Date.now()) / 86400000));
    const rec = recommendationFromPriceAction(trend, pricePercentile, daysUntilKickoff);

    const confidence =
      rec === Recommendation.BUY_NOW ? 65 + (i % 20) :
      rec === Recommendation.WAIT    ? 52 + (i % 18) :
      38 + (i % 28);

    await prisma.prediction.create({
      data: {
        matchId: match.id,
        generatedAt: new Date(),
        confidenceScore: Math.min(confidence, 94),
        recommendation: rec,
        predictedLow:  Math.round(currentMedian * 0.87),
        predictedHigh: Math.round(currentMedian * 1.20),
        currentMedian,
        trend: dir,
        explanation: buildExplanation(rec, dir, match.stage, pricePercentile, daysUntilKickoff),
        modelVersion: "v1.2",
      },
    });

    console.log(`  ✓ [${i + 1}/${matches.length}] ${match.homeTeam} v ${match.awayTeam} — base $${basePrice}, trend: ${trend}, percentile: ${pricePercentile}%, rec: ${rec}`);
  }

  console.log("\nDemo data seeding complete!");
  await prisma.$disconnect();
}

function stageFallbackPrice(stage: MatchStage): number {
  const prices: Record<string, number> = {
    GROUP: 350, ROUND_OF_32: 450, ROUND_OF_16: 600,
    QUARTER_FINAL: 900, SEMI_FINAL: 1400, THIRD_PLACE: 700, FINAL: 3000,
  };
  return prices[stage] ?? 300;
}

main().catch(console.error);
