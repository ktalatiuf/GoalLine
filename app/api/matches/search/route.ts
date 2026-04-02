import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { fetchAllMatchesPricing } from "@/providers/vividSeats";
import type { MatchStage } from "@prisma/client";

const LIVE_MODE = process.env.DEMO_MODE !== "true";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const team = searchParams.get("team");
    const location = searchParams.get("location");
    const dateFrom = searchParams.get("dateFrom");
    const dateTo = searchParams.get("dateTo");
    const stage = searchParams.get("stage") as MatchStage | null;
    const page = parseInt(searchParams.get("page") ?? "1");
    const pageSize = Math.min(parseInt(searchParams.get("pageSize") ?? "12"), 50);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const where: any = {};

    if (team) {
      where.OR = [
        { homeTeam: { contains: team, mode: "insensitive" } },
        { awayTeam: { contains: team, mode: "insensitive" } },
      ];
    }
    if (location) {
      where.AND = [
        ...(where.AND ?? []),
        {
          OR: [
            { city: { contains: location, mode: "insensitive" } },
            { country: { contains: location, mode: "insensitive" } },
            { venue: { contains: location, mode: "insensitive" } },
          ],
        },
      ];
    }
    if (dateFrom || dateTo) {
      where.kickoffAt = {
        ...(dateFrom && { gte: new Date(dateFrom) }),
        ...(dateTo && { lte: new Date(dateTo) }),
      };
    }
    if (stage) where.stage = stage;

    const [matches, total] = await Promise.all([
      db.match.findMany({
        where,
        orderBy: { kickoffAt: "asc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          priceAggregates: { orderBy: { collectedAt: "desc" }, take: 1 },
          predictions: { orderBy: { generatedAt: "desc" }, take: 1 },
        },
      }),
      db.match.count({ where }),
    ]);

    // In live mode, fetch real prices for all matches in one search call
    let livePriceMap = new Map<string, { minPrice: number; medianPrice: number }>();
    if (LIVE_MODE) {
      const allPrices = await fetchAllMatchesPricing();
      Array.from(allPrices.entries()).forEach(([pid, summary]) => {
        livePriceMap.set(pid, {
          minPrice: summary.minPrice,
          medianPrice: summary.medianPrice,
        });
      });
    }

    const result = matches.map((m) => {
      const agg = m.priceAggregates[0] ?? null;
      const prediction = m.predictions[0] ?? null;

      // Use live price if available, otherwise fall back to seeded aggregate
      const livePrice = m.vividSeatsProductionId
        ? livePriceMap.get(m.vividSeatsProductionId)
        : null;

      return {
        id: m.id,
        slug: m.slug,
        homeTeam: m.homeTeam,
        awayTeam: m.awayTeam,
        venue: m.venue,
        city: m.city,
        country: m.country,
        kickoffAt: m.kickoffAt.toISOString(),
        stage: m.stage,
        groupName: m.groupName,
        imageUrl: m.imageUrl,
        vividSeatsProductionId: m.vividSeatsProductionId,
        minPrice: livePrice?.minPrice ?? agg?.minPrice ?? null,
        medianPrice: livePrice?.medianPrice ?? agg?.medianPrice ?? null,
        trend: prediction?.trend ?? null,
        recommendation: prediction?.recommendation ?? null,
        confidenceScore: prediction?.confidenceScore ?? null,
        isLive: !!livePrice,
      };
    });

    return NextResponse.json({ data: result, total, page, pageSize });
  } catch (err) {
    console.error("Match search error:", err);
    return NextResponse.json({ error: "Search failed" }, { status: 500 });
  }
}
