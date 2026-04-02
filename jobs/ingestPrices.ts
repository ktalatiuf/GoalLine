/**
 * Background job: Ingest latest prices from Vivid Seats and StubHub.
 * Run: npm run job:ingest
 * Schedule: every 60 minutes via cron/task scheduler
 */

import { db } from "@/lib/db";
import { fetchVividSeatsListings } from "@/providers/vividSeats";
import { fetchStubHubListings } from "@/providers/stubhub";

async function run() {
  console.log(`[${new Date().toISOString()}] Starting price ingestion...`);

  const matches = await db.match.findMany({
    where: { kickoffAt: { gte: new Date() } },
    orderBy: { kickoffAt: "asc" },
  });

  console.log(`Processing ${matches.length} upcoming matches...`);

  let success = 0;
  let failed = 0;

  for (const match of matches) {
    try {
      const [vs, sh] = await Promise.all([
        fetchVividSeatsListings(match.id, estimateBasePrice(match)),
        fetchStubHubListings(match.id, estimateBasePrice(match)),
      ]);

      const now = new Date();

      await db.sourcePriceAggregate.createMany({
        data: [
          {
            matchId: match.id,
            source: "VIVID_SEATS",
            collectedAt: now,
            minPrice: vs.minPrice,
            avgPrice: vs.avgPrice,
            medianPrice: vs.medianPrice,
            maxPrice: vs.maxPrice,
            sampleSize: vs.listings.length,
            completenessStatus:
              vs.listings.length >= 10
                ? "FULL"
                : vs.listings.length >= 3
                ? "PARTIAL"
                : "SPARSE",
          },
          {
            matchId: match.id,
            source: "STUBHUB",
            collectedAt: now,
            minPrice: sh.minPrice,
            avgPrice: sh.avgPrice,
            medianPrice: sh.medianPrice,
            maxPrice: sh.maxPrice,
            sampleSize: sh.listings.length,
            completenessStatus:
              sh.listings.length >= 10
                ? "FULL"
                : sh.listings.length >= 3
                ? "PARTIAL"
                : "SPARSE",
          },
        ],
      });

      console.log(
        `  ✓ ${match.homeTeam} vs ${match.awayTeam} — VS: $${vs.medianPrice}, SH: $${sh.medianPrice}`
      );
      success++;
    } catch (err) {
      console.error(
        `  ✗ ${match.homeTeam} vs ${match.awayTeam} — ${err}`
      );
      failed++;
    }
  }

  console.log(`\nIngestion complete: ${success} succeeded, ${failed} failed`);
  await db.$disconnect();
}

/**
 * Estimate a base price for mock data generation based on match stage.
 * This is only used when DEMO_MODE=true.
 */
function estimateBasePrice(match: { stage: string }): number {
  const prices: Record<string, number> = {
    GROUP: 200,
    ROUND_OF_32: 280,
    ROUND_OF_16: 350,
    QUARTER_FINAL: 500,
    SEMI_FINAL: 700,
    THIRD_PLACE: 400,
    FINAL: 1200,
  };
  return prices[match.stage] ?? 250;
}

run().catch(console.error);
