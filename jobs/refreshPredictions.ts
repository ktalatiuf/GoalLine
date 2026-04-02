/**
 * Background job: Refresh AI predictions for all upcoming matches.
 * Run: npm run job:predict
 * Schedule: every 6 hours
 */

import { db } from "@/lib/db";
import { generatePrediction } from "@/lib/services/prediction";
import type { MatchStage } from "@prisma/client";

async function run() {
  console.log(`[${new Date().toISOString()}] Refreshing predictions...`);

  const matches = await db.match.findMany({
    where: { kickoffAt: { gte: new Date() } },
    include: {
      priceAggregates: {
        orderBy: { collectedAt: "desc" },
        take: 60,
      },
    },
  });

  console.log(`Processing ${matches.length} matches...`);

  let generated = 0;
  let skipped = 0;

  for (const match of matches) {
    if (match.priceAggregates.length < 2) {
      console.log(`  - Skipping ${match.homeTeam} vs ${match.awayTeam} (insufficient data)`);
      skipped++;
      continue;
    }

    const prediction = generatePrediction({
      matchId: match.id,
      kickoffAt: match.kickoffAt,
      stage: match.stage as MatchStage,
      recentAggregates: match.priceAggregates.map((a) => ({
        collectedAt: a.collectedAt,
        minPrice: a.minPrice,
        avgPrice: a.avgPrice,
        medianPrice: a.medianPrice,
        maxPrice: a.maxPrice,
        source: a.source,
        sampleSize: a.sampleSize,
      })),
      riskPreference: "BALANCED",
    });

    await db.prediction.create({
      data: {
        matchId: match.id,
        generatedAt: new Date(),
        confidenceScore: prediction.confidenceScore,
        recommendation: prediction.recommendation,
        predictedLow: prediction.predictedLow,
        predictedHigh: prediction.predictedHigh,
        currentMedian: prediction.currentMedian,
        trend: prediction.trend,
        explanation: prediction.explanation,
        modelVersion: prediction.modelVersion,
      },
    });

    console.log(
      `  ✓ ${match.homeTeam} vs ${match.awayTeam} — ${prediction.recommendation} (${prediction.confidenceScore}%)`
    );
    generated++;
  }

  console.log(`\nPredictions refreshed: ${generated} generated, ${skipped} skipped`);
  await db.$disconnect();
}

run().catch(console.error);
