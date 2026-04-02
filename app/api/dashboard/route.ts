import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getAuthFromRequest } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const auth = await getAuthFromRequest(req);
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [watchlistItems, alertRules, alertEvents] = await Promise.all([
    db.watchlistItem.findMany({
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
    }),
    db.alertRule.findMany({
      where: { userId: auth.sub, enabled: true },
    }),
    db.alertEvent.findMany({
      where: {
        alertRule: { userId: auth.sub },
      },
      orderBy: { triggeredAt: "desc" },
      take: 5,
      include: {
        alertRule: {
          include: {
            match: {
              select: { homeTeam: true, awayTeam: true, slug: true },
            },
          },
        },
      },
    }),
  ]);

  const buySignals = watchlistItems.filter(
    (item) =>
      item.match.predictions[0]?.recommendation === "BUY_NOW"
  ).length;

  const watchlistMatches = watchlistItems.map((item) => {
    const m = item.match;
    const agg = m.priceAggregates[0];
    const pred = m.predictions[0];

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
      minPrice: agg?.minPrice ?? null,
      medianPrice: agg?.medianPrice ?? null,
      trend: pred?.trend ?? null,
      recommendation: pred?.recommendation ?? null,
      confidenceScore: pred?.confidenceScore ?? null,
    };
  });

  return NextResponse.json({
    data: {
      watchlistCount: watchlistItems.length,
      activeAlerts: alertRules.length,
      buySignals,
      watchlistMatches,
      recentAlertEvents: alertEvents.map((e) => ({
        id: e.id,
        triggeredAt: e.triggeredAt.toISOString(),
        deliveryStatus: e.deliveryStatus,
        matchTitle: `${e.alertRule.match.homeTeam} vs ${e.alertRule.match.awayTeam}`,
        matchSlug: e.alertRule.match.slug,
        alertType: e.alertRule.type,
      })),
    },
  });
}
