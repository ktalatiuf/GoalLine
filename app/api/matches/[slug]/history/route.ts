import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import type { CombinedPriceHistory } from "@/types";

export async function GET(
  req: NextRequest,
  { params }: { params: { slug: string } }
) {
  try {
    const { searchParams } = new URL(req.url);
    const days = Math.min(parseInt(searchParams.get("days") ?? "30"), 90);

    const match = await db.match.findUnique({
      where: { slug: params.slug },
      select: { id: true },
    });

    if (!match) {
      return NextResponse.json({ error: "Match not found" }, { status: 404 });
    }

    const since = new Date();
    since.setDate(since.getDate() - days);

    const aggregates = await db.sourcePriceAggregate.findMany({
      where: {
        matchId: match.id,
        collectedAt: { gte: since },
      },
      orderBy: { collectedAt: "asc" },
    });

    // Group by date (truncate to day) and build combined history
    const byDate = new Map<
      string,
      { vs?: { min: number; median: number; avg: number }; sh?: { min: number; median: number; avg: number } }
    >();

    for (const agg of aggregates) {
      // Use ISO date string (YYYY-MM-DD) as key
      const dateKey = agg.collectedAt.toISOString().slice(0, 10);
      const entry = byDate.get(dateKey) ?? {};

      if (agg.source === "VIVID_SEATS") {
        entry.vs = {
          min: agg.minPrice,
          median: agg.medianPrice,
          avg: agg.avgPrice,
        };
      } else {
        entry.sh = {
          min: agg.minPrice,
          median: agg.medianPrice,
          avg: agg.avgPrice,
        };
      }

      byDate.set(dateKey, entry);
    }

    // Convert to sorted array
    const history: CombinedPriceHistory[] = Array.from(byDate.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, data]) => {
        const vsMed = data.vs?.median;
        const shMed = data.sh?.median;
        const vsMin = data.vs?.min;
        const shMin = data.sh?.min;

        let combinedMedian: number | undefined;
        let combinedMin: number | undefined;

        if (vsMed !== undefined && shMed !== undefined) {
          combinedMedian = Math.round((vsMed + shMed) / 2);
        } else {
          combinedMedian = vsMed ?? shMed;
        }

        if (vsMin !== undefined && shMin !== undefined) {
          combinedMin = Math.min(vsMin, shMin);
        } else {
          combinedMin = vsMin ?? shMin;
        }

        return {
          date,
          vividSeatsMin: vsMin,
          vividSeatsMedian: vsMed,
          stubhubMin: shMin,
          stubhubMedian: shMed,
          combinedMin,
          combinedMedian,
        };
      });

    return NextResponse.json({ data: history });
  } catch (err) {
    console.error("History error:", err);
    return NextResponse.json(
      { error: "Failed to load price history" },
      { status: 500 }
    );
  }
}
