/**
 * Background job: Compute/verify price aggregates from raw snapshot data.
 * Run: npm run job:aggregate
 * Schedule: hourly, after ingest
 */

import { db } from "@/lib/db";
import type { TicketSource } from "@prisma/client";

async function computeStats(prices: number[]): Promise<{
  min: number; avg: number; median: number; max: number;
}> {
  if (prices.length === 0) return { min: 0, avg: 0, median: 0, max: 0 };
  const sorted = [...prices].sort((a, b) => a - b);
  const sum = sorted.reduce((a, b) => a + b, 0);
  const mid = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];

  return {
    min: sorted[0],
    avg: sum / sorted.length,
    median,
    max: sorted[sorted.length - 1],
  };
}

async function run() {
  console.log(`[${new Date().toISOString()}] Computing aggregates from snapshots...`);

  // Find recent snapshots (last hour) that don't have a corresponding aggregate
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);

  const recentSnapshots = await db.ticketListingSnapshot.findMany({
    where: { collectedAt: { gte: oneHourAgo } },
    orderBy: { collectedAt: "asc" },
  });

  // Group by matchId + source + hour bucket
  const groups = new Map<string, typeof recentSnapshots>();

  for (const snap of recentSnapshots) {
    const hourBucket = new Date(snap.collectedAt);
    hourBucket.setMinutes(0, 0, 0);
    const key = `${snap.matchId}:${snap.source}:${hourBucket.toISOString()}`;
    const group = groups.get(key) ?? [];
    group.push(snap);
    groups.set(key, group);
  }

  let created = 0;

  for (const [key, snaps] of Array.from(groups.entries())) {
    const [matchId, source, hourStr] = key.split(":");
    const prices = snaps.map((s: { listedPrice: number }) => s.listedPrice).filter((p: number) => p > 0);
    if (prices.length === 0) continue;

    const stats = await computeStats(prices);
    const completeness =
      prices.length >= 10 ? "FULL" : prices.length >= 3 ? "PARTIAL" : "SPARSE";

    await db.sourcePriceAggregate.create({
      data: {
        matchId,
        source: source as TicketSource,
        collectedAt: new Date(hourStr),
        minPrice: stats.min,
        avgPrice: Math.round(stats.avg),
        medianPrice: Math.round(stats.median),
        maxPrice: stats.max,
        sampleSize: prices.length,
        completenessStatus: completeness,
      },
    });

    created++;
  }

  console.log(`Aggregate computation complete: ${created} records created`);
  await db.$disconnect();
}

run().catch(console.error);
