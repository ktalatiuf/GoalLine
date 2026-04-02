import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { fetchVividSeatsListings } from "@/providers/vividSeats";

const CACHE_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours

export async function GET(
  _req: NextRequest,
  { params }: { params: { slug: string } }
) {
  try {
    const match = await db.match.findUnique({
      where: { slug: params.slug },
      include: {
        seatCategorySnapshots: {
          orderBy: { collectedAt: "desc" },
          take: 20,
        },
      },
    });

    if (!match) {
      return NextResponse.json({ error: "Match not found" }, { status: 404 });
    }

    // Check if we have a fresh cache (within 2h)
    const latestSnapshot = match.seatCategorySnapshots[0];
    const cacheAge = latestSnapshot
      ? Date.now() - new Date(latestSnapshot.collectedAt).getTime()
      : Infinity;

    if (cacheAge < CACHE_TTL_MS && match.seatCategorySnapshots.length > 0) {
      // Return cached category breakdown
      const categories = dedupeCategories(match.seatCategorySnapshots);
      return NextResponse.json({ data: categories, cached: true });
    }

    // Fetch fresh data from Vivid Seats hermes API
    const snapshot = await fetchVividSeatsListings(
      match.vividSeatsProductionId,
      estimateBasePrice(match.stage as string)
    );

    // Persist new category snapshots
    if (snapshot.categories.length > 0) {
      await db.seatCategorySnapshot.createMany({
        data: snapshot.categories.map((cat) => ({
          matchId: match.id,
          categoryName: cat.categoryName,
          collectedAt: snapshot.fetchedAt,
          minPrice: cat.minPrice,
          avgPrice: cat.avgPrice,
          medianPrice: cat.medianPrice,
          maxPrice: cat.maxPrice,
          listingCount: cat.listingCount,
          totalTickets: cat.totalTickets,
          source: "VIVID_SEATS",
        })),
      });
    }

    return NextResponse.json({ data: snapshot.categories, cached: false });
  } catch (err) {
    console.error("Categories route error:", err);
    return NextResponse.json(
      { error: "Failed to load seat categories" },
      { status: 500 }
    );
  }
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function dedupeCategories(
  snapshots: Array<{
    categoryName: string;
    collectedAt: Date;
    minPrice: number;
    avgPrice: number;
    medianPrice: number;
    maxPrice: number;
    listingCount: number;
    totalTickets: number;
  }>
) {
  // Keep only the most recent snapshot per category
  const seen = new Set<string>();
  const result = [];
  for (const s of snapshots) {
    if (!seen.has(s.categoryName)) {
      seen.add(s.categoryName);
      result.push({
        categoryName: s.categoryName,
        minPrice: s.minPrice,
        avgPrice: s.avgPrice,
        medianPrice: s.medianPrice,
        maxPrice: s.maxPrice,
        listingCount: s.listingCount,
        totalTickets: s.totalTickets,
      });
    }
  }

  const ORDER = ["Category 1", "VIP / Hospitality", "Club", "Category 2", "Category 3", "General"];
  return result.sort((a, b) => {
    const ai = ORDER.indexOf(a.categoryName);
    const bi = ORDER.indexOf(b.categoryName);
    if (ai === -1 && bi === -1) return a.categoryName.localeCompare(b.categoryName);
    if (ai === -1) return 1;
    if (bi === -1) return -1;
    return ai - bi;
  });
}

function estimateBasePrice(stage: string): number {
  switch (stage) {
    case "FINAL":       return 1400;
    case "SEMI_FINAL":  return 800;
    case "QUARTER_FINAL": return 500;
    case "ROUND_OF_16": return 350;
    case "ROUND_OF_32": return 250;
    default:            return 200; // GROUP
  }
}
