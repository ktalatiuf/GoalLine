import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getAuthFromRequest } from "@/lib/auth";

const createAlertSchema = z.object({
  matchId: z.string(),
  type: z.enum(["PRICE_TARGET", "PERCENT_DROP", "BUY_SIGNAL", "PRICE_ZONE_ENTRY"]),
  targetPrice: z.number().positive().optional(),
  percentDrop: z.number().min(1).max(100).optional(),
  cooldownMinutes: z.number().min(5).max(1440).default(60),
  enabled: z.boolean().default(true),
});

// GET /api/alerts
export async function GET(req: NextRequest) {
  const auth = await getAuthFromRequest(req);
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rules = await db.alertRule.findMany({
    where: { userId: auth.sub },
    include: {
      match: {
        select: {
          id: true,
          slug: true,
          homeTeam: true,
          awayTeam: true,
          kickoffAt: true,
          stage: true,
        },
      },
      events: {
        orderBy: { triggeredAt: "desc" },
        take: 3,
      },
    },
    orderBy: { createdAt: "desc" },
  });

  const data = rules.map((r) => ({
    id: r.id,
    matchId: r.matchId,
    type: r.type,
    targetPrice: r.targetPrice,
    percentDrop: r.percentDrop,
    enabled: r.enabled,
    cooldownMinutes: r.cooldownMinutes,
    lastTriggeredAt: r.lastTriggeredAt?.toISOString() ?? null,
    createdAt: r.createdAt.toISOString(),
    match: {
      ...r.match,
      kickoffAt: r.match.kickoffAt.toISOString(),
    },
    recentEvents: r.events.map((e) => ({
      id: e.id,
      triggeredAt: e.triggeredAt.toISOString(),
      deliveryStatus: e.deliveryStatus,
    })),
  }));

  return NextResponse.json({ data });
}

// POST /api/alerts
export async function POST(req: NextRequest) {
  const auth = await getAuthFromRequest(req);
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const parsed = createAlertSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.errors[0].message },
      { status: 400 }
    );
  }

  const { matchId, type, targetPrice, percentDrop, cooldownMinutes, enabled } =
    parsed.data;

  // Validate business rules
  if (type === "PRICE_TARGET" && !targetPrice) {
    return NextResponse.json(
      { error: "targetPrice is required for PRICE_TARGET alerts" },
      { status: 400 }
    );
  }

  if (type === "PERCENT_DROP" && !percentDrop) {
    return NextResponse.json(
      { error: "percentDrop is required for PERCENT_DROP alerts" },
      { status: 400 }
    );
  }

  const match = await db.match.findUnique({ where: { id: matchId } });
  if (!match) {
    return NextResponse.json({ error: "Match not found" }, { status: 404 });
  }

  const rule = await db.alertRule.create({
    data: {
      userId: auth.sub,
      matchId,
      type,
      targetPrice: targetPrice ?? null,
      percentDrop: percentDrop ?? null,
      cooldownMinutes,
      enabled,
    },
  });

  return NextResponse.json({ data: rule }, { status: 201 });
}
