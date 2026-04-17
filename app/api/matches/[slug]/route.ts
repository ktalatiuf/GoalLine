import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { fetchMatchPrice } from "@/providers/vividSeats";

export async function GET(
  _req: NextRequest,
  { params }: { params: { slug: string } }
) {
  try {
    const match = await db.match.findUnique({
      where: { slug: params.slug },
      include: {
        priceAggregates: {
          orderBy: { collectedAt: "desc" },
          take: 2,
        },
        predictions: {
          orderBy: { generatedAt: "desc" },
          take: 1,
        },
      },
    });

    if (!match) {
      return NextResponse.json({ error: "Match not found" }, { status: 404 });
    }

    let vividSeatsData = null;

    // Try live Vivid Seats price first
    if (match.vividSeatsProductionId) {
      const live = await fetchMatchPrice(match.vividSeatsProductionId);
      if (live) {
        vividSeatsData = {
          source: "VIVID_SEATS",
          minPrice: live.minPrice,
          avgPrice: live.avgPrice,
          medianPrice: live.medianPrice,
          maxPrice: live.maxPrice,
          sampleSize: live.listingCount,
          collectedAt: new Date().toISOString(),
          completenessStatus: "FULL",
        };
      }
    }

    // Fall back to stored aggregate if live fetch unavailable
    if (!vividSeatsData) {
      const vsAgg = match.priceAggregates.find((a) => a.source === "VIVID_SEATS");
      if (vsAgg) {
        vividSeatsData = {
          source: "VIVID_SEATS",
          minPrice: vsAgg.minPrice,
          avgPrice: vsAgg.avgPrice,
          medianPrice: vsAgg.medianPrice,
          maxPrice: vsAgg.maxPrice,
          sampleSize: vsAgg.sampleSize,
          collectedAt: vsAgg.collectedAt.toISOString(),
          completenessStatus: vsAgg.completenessStatus,
        };
      }
    }

    return NextResponse.json({
      data: {
        id: match.id,
        slug: match.slug,
        homeTeam: match.homeTeam,
        awayTeam: match.awayTeam,
        venue: match.venue,
        city: match.city,
        country: match.country,
        kickoffAt: match.kickoffAt.toISOString(),
        stage: match.stage,
        groupName: match.groupName,
        imageUrl: match.imageUrl,
        vividSeatsProductionId: match.vividSeatsProductionId,
        matchNumber: match.matchNumber,
        vividSeats: vividSeatsData,
        prediction: match.predictions[0]
          ? {
              ...match.predictions[0],
              generatedAt: match.predictions[0].generatedAt.toISOString(),
            }
          : null,
      },
    });
  } catch (err) {
    console.error("Match detail error:", err);
    return NextResponse.json({ error: "Failed to load match" }, { status: 500 });
  }
}
