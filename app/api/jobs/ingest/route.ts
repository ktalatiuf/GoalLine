import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { fetchVividSeatsListings } from "@/providers/vividSeats";
import { fetchStubHubListings } from "@/providers/stubhub";

// Simple shared secret to protect job endpoints
function isAuthorized(req: NextRequest): boolean {
  const token = req.headers.get("x-job-secret");
  return token === (process.env.JOB_SECRET ?? "local-dev-secret");
}

export async function POST(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const matches = await db.match.findMany({
    where: { kickoffAt: { gte: new Date() } },
    orderBy: { kickoffAt: "asc" },
  });

  const results: Array<{ matchId: string; status: string }> = [];

  for (const match of matches) {
    try {
      // Fetch from both sources
      const [vs, sh] = await Promise.all([
        fetchVividSeatsListings(match.id, match.id.length * 10 + 150),
        fetchStubHubListings(match.id, match.id.length * 10 + 150),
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
            completenessStatus: vs.listings.length >= 5 ? "FULL" : "SPARSE",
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
            completenessStatus: sh.listings.length >= 5 ? "FULL" : "SPARSE",
          },
        ],
      });

      results.push({ matchId: match.id, status: "ok" });
    } catch (err) {
      console.error(`Ingest failed for ${match.id}:`, err);
      results.push({ matchId: match.id, status: "error" });
    }
  }

  return NextResponse.json({ results });
}
