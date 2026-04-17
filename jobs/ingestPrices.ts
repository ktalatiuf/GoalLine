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
        fetchVividSeatsListings(match.vividSeatsProductionId),
        fetchStubHubListings(match.id),
      ]);

      // Skip if we got no data from either source
      if (vs.listingCount === 0 && sh.listings.length === 0) {
        console.log(`  - ${match.homeTeam} vs ${match.awayTeam} — no data available`);
        continue;
      }

      const now = new Date();
      const rows = [];

      if (vs.listingCount > 0) {
        rows.push({
          matchId: match.id,
          source: "VIVID_SEATS" as const,
          collectedAt: now,
          minPrice: vs.minPrice,
          avgPrice: vs.avgPrice,
          medianPrice: vs.medianPrice,
          maxPrice: vs.maxPrice,
          sampleSize: vs.listingCount,
          completenessStatus:
            vs.listingCount >= 10 ? "FULL" : vs.listingCount >= 3 ? "PARTIAL" : "SPARSE",
        });
      }

      if (sh.listings.length > 0) {
        rows.push({
          matchId: match.id,
          source: "STUBHUB" as const,
          collectedAt: now,
          minPrice: sh.minPrice,
          avgPrice: sh.avgPrice,
          medianPrice: sh.medianPrice,
          maxPrice: sh.maxPrice,
          sampleSize: sh.listings.length,
          completenessStatus:
            sh.listings.length >= 10 ? "FULL" : sh.listings.length >= 3 ? "PARTIAL" : "SPARSE",
        });
      }

      await db.sourcePriceAggregate.createMany({ data: rows });

      console.log(
        `  ✓ ${match.homeTeam} vs ${match.awayTeam} — VS: $${vs.medianPrice}, SH: $${sh.medianPrice}`
      );
      success++;
    } catch (err) {
      console.error(`  ✗ ${match.homeTeam} vs ${match.awayTeam} — ${err}`);
      failed++;
    }
  }

  console.log(`\nIngestion complete: ${success} succeeded, ${failed} failed`);
  await db.$disconnect();
}

run().catch(console.error);
