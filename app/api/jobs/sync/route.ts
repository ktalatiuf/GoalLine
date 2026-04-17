/**
 * POST /api/jobs/sync
 *
 * Triggers a full sync of all World Cup matches and prices from TicketData.com.
 * Protected by x-job-secret header.
 * Called automatically every 30 minutes from instrumentation.ts.
 */

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { scrapeTicketData, parseMatchTitle, matchSlug, TicketDataEvent } from "@/scraper/ticketDataScraper";
import type { MatchStageKey } from "@/scraper/ticketDataScraper";

function isAuthorized(req: NextRequest): boolean {
  const token = req.headers.get("x-job-secret");
  return token === (process.env.JOB_SECRET ?? "local-dev-secret");
}

const STAGE_MAP: Record<MatchStageKey, "GROUP" | "ROUND_OF_32" | "ROUND_OF_16" | "QUARTER_FINAL" | "SEMI_FINAL" | "THIRD_PLACE" | "FINAL"> = {
  GROUP: "GROUP",
  ROUND_OF_32: "ROUND_OF_32",
  ROUND_OF_16: "ROUND_OF_16",
  QUARTER_FINAL: "QUARTER_FINAL",
  SEMI_FINAL: "SEMI_FINAL",
  THIRD_PLACE: "THIRD_PLACE",
  FINAL: "FINAL",
};

function estimatePriceStats(getInPrice: number) {
  return {
    minPrice: getInPrice,
    avgPrice: Math.round(getInPrice * 1.55),
    medianPrice: Math.round(getInPrice * 1.30),
    maxPrice: Math.round(getInPrice * 3.2),
  };
}

async function processEvent(event: TicketDataEvent) {
  const parsed = parseMatchTitle(event.title);
  const slug = matchSlug(event);
  const stage = STAGE_MAP[parsed.stage];
  const kickoffAt = new Date(event.event_datetime);
  const prices = estimatePriceStats(event.get_in_price);

  const country =
    event.country === "CA" ? "Canada" : event.country === "MX" ? "Mexico" : "USA";

  const match = await db.match.upsert({
    where: { slug },
    create: {
      slug,
      homeTeam: parsed.homeTeam,
      awayTeam: parsed.awayTeam,
      venue: event.venue,
      city: event.city,
      country,
      kickoffAt,
      stage,
      groupName: parsed.groupName,
      ticketDataEventId: event.id,
    },
    update: {
      homeTeam: parsed.homeTeam,
      awayTeam: parsed.awayTeam,
      venue: event.venue,
      city: event.city,
      kickoffAt,
      groupName: parsed.groupName,
      ticketDataEventId: event.id,
    },
  });

  await db.sourcePriceAggregate.create({
    data: {
      matchId: match.id,
      source: "VIVID_SEATS",
      collectedAt: new Date(),
      ...prices,
      sampleSize: Math.max(event.total_tickets, 1),
      completenessStatus:
        event.total_tickets >= 10 ? "FULL" : event.total_tickets >= 3 ? "PARTIAL" : "SPARSE",
    },
  });

  return { slug, matchNumber: parsed.matchNumber, getInPrice: event.get_in_price };
}

export async function POST(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const startedAt = new Date().toISOString();
  console.log(`[${startedAt}] TicketData sync triggered via API`);

  let scrapeResult;
  try {
    scrapeResult = await scrapeTicketData();
  } catch (err) {
    console.error("TicketData scrape failed:", err);
    return NextResponse.json(
      { error: "Scrape failed", detail: String(err) },
      { status: 502 }
    );
  }

  const results: Array<{ slug: string; matchNumber: number; getInPrice: number; status: string }> = [];

  for (const event of scrapeResult.events) {
    try {
      const r = await processEvent(event);
      results.push({ ...r, status: "ok" });
    } catch (err) {
      console.error(`Sync failed for event ${event.id}:`, err);
      results.push({
        slug: event.venue_slug,
        matchNumber: 0,
        getInPrice: 0,
        status: "error",
      });
    }
  }

  const ok = results.filter((r) => r.status === "ok").length;
  const errors = results.filter((r) => r.status === "error").length;

  console.log(`[sync] Complete: ${ok} synced, ${errors} errors`);

  return NextResponse.json({
    scrapedAt: scrapeResult.scrapedAt,
    total: scrapeResult.events.length,
    synced: ok,
    errors,
    results,
  });
}
