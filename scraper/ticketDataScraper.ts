/**
 * TicketData.com scraper — World Cup Soccer events
 *
 * Uses Playwright to load the performer page and intercept the
 * data.ticketdata.com JSON API response (which is behind Cloudflare).
 *
 * Returns all upcoming events with pricing data.
 */

import { chromium } from "playwright";

// ─── Types ────────────────────────────────────────────────────────────────────

export interface TicketDataEvent {
  id: number;
  title: string;
  venue: string;
  venue_slug: string;
  city: string;
  state: string;
  country: string;
  event_datetime: string; // ISO UTC
  event_timezone: string;
  get_in_price: number; // lowest available ticket price in USD
  price_change_percent: number; // 3-day change %
  price_change_direction: "up" | "down" | "flat";
  total_tickets: number;
}

export interface TicketDataScrapeResult {
  events: TicketDataEvent[];
  scrapedAt: string;
}

// ─── Constants ────────────────────────────────────────────────────────────────

const PERFORMER_URL =
  "https://www.ticketdata.com/performer/world-cup-soccer";
const API_PATTERN = "data.ticketdata.com/api/search";

// ─── Public API ───────────────────────────────────────────────────────────────

export async function scrapeTicketData(): Promise<TicketDataScrapeResult> {
  const browser = await chromium.launch({
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });

  try {
    const context = await browser.newContext({
      userAgent:
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 " +
        "(KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
      viewport: { width: 1280, height: 800 },
    });

    const page = await context.newPage();
    let rawJson: string | null = null;

    page.on("response", async (response) => {
      if (response.url().includes(API_PATTERN)) {
        try {
          rawJson = await response.text();
        } catch {
          // ignore read errors
        }
      }
    });

    await page.goto(PERFORMER_URL, {
      waitUntil: "domcontentloaded",
      timeout: 60_000,
    });

    // Wait for the API call to complete
    await page.waitForTimeout(8_000);

    await context.close();

    if (!rawJson) {
      throw new Error("TicketData API response not captured");
    }

    const parsed = JSON.parse(rawJson);
    const upcoming: unknown[] =
      parsed?.data?.events?.upcoming ?? [];

    const events: TicketDataEvent[] = (upcoming as Record<string, unknown>[]).map((e) => {
      const change = (e["3day_price_change"] as Record<string, unknown>) ?? {};
      return {
        id: e.id as number,
        title: e.title as string,
        venue: e.venue as string,
        venue_slug: e.venue_slug as string,
        city: e.city as string,
        state: (e.state as string) ?? "",
        country: (e.country as string) ?? "US",
        event_datetime: e.event_utc_datetime as string,
        event_timezone: (e.event_timezone as string) ?? "EDT",
        get_in_price: e.get_in_price as number,
        price_change_percent: Math.abs((change.percent as number) ?? 0),
        price_change_direction: ((change.direction as string) ?? "flat") as TicketDataEvent["price_change_direction"],
        total_tickets: (e.stats_total_quantity_of_tickets as number) ?? 0,
      };
    });

    return { events, scrapedAt: new Date().toISOString() };
  } finally {
    await browser.close();
  }
}

// ─── Match parsing helpers ────────────────────────────────────────────────────

export interface ParsedMatchTitle {
  matchNumber: number;
  homeTeam: string;
  awayTeam: string;
  groupName: string | null;
  stage: MatchStageKey;
}

export type MatchStageKey =
  | "GROUP"
  | "ROUND_OF_32"
  | "ROUND_OF_16"
  | "QUARTER_FINAL"
  | "SEMI_FINAL"
  | "THIRD_PLACE"
  | "FINAL";

/**
 * Parse a TicketData event title into structured match data.
 *
 * Examples:
 *   "[M3] Canada v Bosnia-Herzegovina (Group B - World Cup)"
 *   "[M73] World Cup Match 73"
 *   "[M97] Quarter-Final - World Cup Match 97"
 *   "[M103] Bronze Final - World Cup Match 103"
 *   "[M104] Final - World Cup Match 104"
 */
export function parseMatchTitle(title: string): ParsedMatchTitle {
  // Extract match number
  const numMatch = title.match(/\[M(\d+)\]/);
  const matchNumber = numMatch ? parseInt(numMatch[1], 10) : 0;

  // Determine stage by match number and title keywords
  // Order matters: check specific terms before generic "Final"
  let stage: MatchStageKey;
  if (title.includes("Bronze Final") || title.includes("Third Place")) {
    stage = "THIRD_PLACE";
  } else if (title.includes("Quarter-Final")) {
    stage = "QUARTER_FINAL";
  } else if (title.includes("Semi-Final")) {
    stage = "SEMI_FINAL";
  } else if (title.includes("Final") && !title.includes("Bronze")) {
    stage = "FINAL";
  } else if (matchNumber >= 89 && matchNumber <= 96) {
    stage = "ROUND_OF_16";
  } else if (matchNumber >= 73 && matchNumber <= 88) {
    stage = "ROUND_OF_32";
  } else {
    stage = "GROUP";
  }

  // Extract group name for group stage
  let groupName: string | null = null;
  const groupMatch = title.match(/Group ([A-Z])/);
  if (groupMatch && stage === "GROUP") {
    groupName = `Group ${groupMatch[1]}`;
  }

  // Extract team names for group stage
  let homeTeam = "TBD";
  let awayTeam = "TBD";

  if (stage === "GROUP") {
    // Pattern: "[M3] Canada v Bosnia-Herzegovina (Group B - World Cup)"
    const teamsMatch = title.match(/\[M\d+\]\s+(.+?)\s+v\s+(.+?)\s*\(/);
    if (teamsMatch) {
      homeTeam = teamsMatch[1].trim();
      awayTeam = teamsMatch[2].trim();
    }
  }

  return { matchNumber, homeTeam, awayTeam, groupName, stage };
}

/**
 * Generate a URL slug for a match.
 */
export function matchSlug(event: TicketDataEvent): string {
  const parsed = parseMatchTitle(event.title);
  const year = new Date(event.event_datetime).getFullYear();
  const parts =
    parsed.homeTeam !== "TBD"
      ? `${parsed.homeTeam}-v-${parsed.awayTeam}-${event.venue}-${year}`
      : `world-cup-match-${parsed.matchNumber}-${event.venue}-${year}`;
  return parts
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}
