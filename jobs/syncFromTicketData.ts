/**
 * Background job: Sync all World Cup matches and prices from TicketData.com.
 *
 * Run: npm run job:sync
 * Schedule: every 30 minutes (triggered from instrumentation.ts)
 *
 * What it does:
 *  1. Scrapes data.ticketdata.com/api/search via Playwright
 *  2. Upserts all 104 matches (creates new, updates metadata on existing)
 *  3. Creates a fresh SourcePriceAggregate for each match using the live get_in_price
 */

import { db } from "@/lib/db";
import {
  scrapeTicketData,
  parseMatchTitle,
  matchSlug,
  TicketDataEvent,
  MatchStageKey,
} from "../scraper/ticketDataScraper";

// ─── Stage mapping ────────────────────────────────────────────────────────────

const STAGE_MAP: Record<MatchStageKey, "GROUP" | "ROUND_OF_32" | "ROUND_OF_16" | "QUARTER_FINAL" | "SEMI_FINAL" | "THIRD_PLACE" | "FINAL"> = {
  GROUP: "GROUP",
  ROUND_OF_32: "ROUND_OF_32",
  ROUND_OF_16: "ROUND_OF_16",
  QUARTER_FINAL: "QUARTER_FINAL",
  SEMI_FINAL: "SEMI_FINAL",
  THIRD_PLACE: "THIRD_PLACE",
  FINAL: "FINAL",
};

// ─── Price helpers ────────────────────────────────────────────────────────────

/**
 * Estimate avg/median/max from the get-in (minimum) price.
 * World Cup secondary market typically has a 25–40% spread above minimum.
 */
function estimatePriceStats(getInPrice: number) {
  return {
    minPrice: getInPrice,
    avgPrice: Math.round(getInPrice * 1.55),
    medianPrice: Math.round(getInPrice * 1.30),
    maxPrice: Math.round(getInPrice * 3.2),
  };
}

// ─── Main ─────────────────────────────────────────────────────────────────────

async function run() {
  console.log(
    `[${new Date().toISOString()}] Starting TicketData.com sync...`
  );

  let result;
  try {
    result = await scrapeTicketData();
  } catch (err) {
    console.error("Failed to scrape TicketData.com:", err);
    process.exitCode = 1;
    return;
  }

  const { events, scrapedAt } = result;
  console.log(`Fetched ${events.length} events (scraped at ${scrapedAt})`);

  let upserted = 0;
  let pricesCreated = 0;
  let failed = 0;

  for (const event of events) {
    try {
      await processEvent(event);
      upserted++;
      pricesCreated++;
    } catch (err) {
      console.error(`  ✗ Event ${event.id} "${event.title}": ${err}`);
      failed++;
    }
  }

  console.log(
    `\nSync complete: ${upserted} matches upserted, ${pricesCreated} price records created, ${failed} failed`
  );

  await db.$disconnect();
}

async function processEvent(event: TicketDataEvent) {
  const parsed = parseMatchTitle(event.title);
  const slug = matchSlug(event);
  const stage = STAGE_MAP[parsed.stage];
  const kickoffAt = new Date(event.event_datetime);
  const prices = estimatePriceStats(event.get_in_price);

  // Country: ticketdata gives 2-letter country codes (US, CA, etc.)
  const country =
    event.country === "CA"
      ? "Canada"
      : event.country === "MX"
      ? "Mexico"
      : "USA";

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
      matchNumber: parsed.matchNumber || null,
    },
    update: {
      homeTeam: parsed.homeTeam,
      awayTeam: parsed.awayTeam,
      venue: event.venue,
      city: event.city,
      kickoffAt,
      groupName: parsed.groupName,
      ticketDataEventId: event.id,
      matchNumber: parsed.matchNumber || null,
    },
  });

  // Record a fresh price snapshot
  await db.sourcePriceAggregate.create({
    data: {
      matchId: match.id,
      source: "VIVID_SEATS", // TicketData aggregates Vivid Seats prices
      collectedAt: new Date(),
      ...prices,
      sampleSize: Math.max(event.total_tickets, 1),
      completenessStatus:
        event.total_tickets >= 10
          ? "FULL"
          : event.total_tickets >= 3
          ? "PARTIAL"
          : "SPARSE",
    },
  });

  console.log(
    `  ✓ [M${parsed.matchNumber}] ${parsed.homeTeam} v ${parsed.awayTeam} — $${event.get_in_price} get-in (${event.total_tickets} tickets)`
  );
}

run().catch(console.error);
