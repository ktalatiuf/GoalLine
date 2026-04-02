import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getAuthFromRequest } from "@/lib/auth";

// GET /api/watchlist — list all watchlist items for current user
export async function GET(req: NextRequest) {
  const auth = await getAuthFromRequest(req);
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const items = await db.watchlistItem.findMany({
    where: { userId: auth.sub },
    include: {
      match: {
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
      },
    },
    orderBy: { createdAt: "desc" },
  });

  const data = items.map((item) => {
    const m = item.match;
    const agg = m.priceAggregates[0];
    const pred = m.predictions[0];

    return {
      id: item.id,
      matchId: item.matchId,
      createdAt: item.createdAt.toISOString(),
      match: {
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
        minPrice: agg?.minPrice ?? null,
        medianPrice: agg?.medianPrice ?? null,
        trend: pred?.trend ?? null,
        recommendation: pred?.recommendation ?? null,
        confidenceScore: pred?.confidenceScore ?? null,
      },
    };
  });

  return NextResponse.json({ data });
}

// POST /api/watchlist — add a match to watchlist
export async function POST(req: NextRequest) {
  const auth = await getAuthFromRequest(req);
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const { matchId } = body;

  if (!matchId) {
    return NextResponse.json({ error: "matchId is required" }, { status: 400 });
  }

  // Verify match exists
  const match = await db.match.findUnique({ where: { id: matchId } });
  if (!match) {
    return NextResponse.json({ error: "Match not found" }, { status: 404 });
  }

  // Upsert to handle duplicate gracefully
  const item = await db.watchlistItem.upsert({
    where: {
      userId_matchId: { userId: auth.sub, matchId },
    },
    update: {},
    create: {
      userId: auth.sub,
      matchId,
    },
  });

  return NextResponse.json({ data: item }, { status: 201 });
}

// DELETE /api/watchlist?matchId=xxx — remove from watchlist
export async function DELETE(req: NextRequest) {
  const auth = await getAuthFromRequest(req);
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const matchId = searchParams.get("matchId");

  if (!matchId) {
    return NextResponse.json({ error: "matchId is required" }, { status: 400 });
  }

  await db.watchlistItem.deleteMany({
    where: { userId: auth.sub, matchId },
  });

  return NextResponse.json({ message: "Removed from watchlist" });
}
