/**
 * Vivid Seats – World Cup event scraper
 *
 * Entry point: getWorldCupEventsFromVivid()
 *
 * Flow:
 *  1. Fetch performer page and extract /production/<id> links
 *  2. Deduplicate by production_id
 *  3. Fetch each event page and parse metadata + pricing
 *  4. Return structured array ready for storage
 */

import axios, { AxiosError } from "axios";
import * as cheerio from "cheerio";

// ─── Types ────────────────────────────────────────────────────────────────────

export interface VividSeatsEvent {
  production_id: string;
  event_url: string;
  event_name: string | null;
  event_date: string | null;
  event_time: string | null;
  venue: string | null;
  city: string | null;
  state_or_country: string | null;
  lowest_price: number | null;
  average_price: number | null;
  price_refresh_utc: string | null;
  scraped_at: string;
}

// ─── Constants ────────────────────────────────────────────────────────────────

const BASE_URL = "https://www.vividseats.com";
const PERFORMER_URL =
  "https://www.vividseats.com/world-cup-soccer-tickets--sports-soccer/performer/944";

const HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
  Accept:
    "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
  "Accept-Language": "en-US,en;q=0.9",
  "Accept-Encoding": "gzip, deflate, br",
  Connection: "keep-alive",
  "Upgrade-Insecure-Requests": "1",
  "Sec-Fetch-Dest": "document",
  "Sec-Fetch-Mode": "navigate",
  "Sec-Fetch-Site": "none",
  "Cache-Control": "max-age=0",
};

const RETRY_STATUSES = new Set([403, 429, 500, 502, 503, 504]);
const MAX_RETRIES = 3;

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Extract production ID from a Vivid Seats URL */
export function extractProductionId(url: string): string | null {
  const match = url.match(/\/production\/(\d+)/);
  return match ? match[1] : null;
}

/** Convert a relative href to an absolute Vivid Seats URL */
export function normalizeEventUrl(href: string, baseUrl: string = BASE_URL): string {
  if (href.startsWith("http://") || href.startsWith("https://")) return href;
  const base = new URL(baseUrl);
  return `${base.protocol}//${base.host}${href.startsWith("/") ? "" : "/"}${href}`;
}

/** Strip $ signs, commas and parse a price string to a number */
export function parsePrice(text: string): number | null {
  const clean = text.replace(/[$,\s]/g, "");
  const n = parseFloat(clean);
  return isNaN(n) ? null : n;
}

/** Extract lowest price from body text — "tickets start at $1,531" */
export function parseLowestPrice(bodyText: string): number | null {
  const patterns = [
    /tickets?\s+(?:start(?:ing)?|from|as\s+low\s+as)\s+(?:at\s+)?\$([0-9,]+(?:\.[0-9]{1,2})?)/i,
    /get\s+in\s+for\s+\$([0-9,]+(?:\.[0-9]{1,2})?)/i,
    /from\s+\$([0-9,]+(?:\.[0-9]{1,2})?)\s+per\s+ticket/i,
    /lowest\s+(?:listed\s+)?price[:\s]+\$([0-9,]+(?:\.[0-9]{1,2})?)/i,
    /min(?:imum)?\s+price[:\s]+\$([0-9,]+(?:\.[0-9]{1,2})?)/i,
  ];
  for (const re of patterns) {
    const m = bodyText.match(re);
    if (m) return parsePrice(m[1]);
  }
  return null;
}

/** Extract average price — "average ticket price ... is $7,253" */
export function parseAveragePrice(bodyText: string): number | null {
  const patterns = [
    /average\s+(?:ticket\s+)?price\s+(?:for[^$]*?)(?:is\s+)?\$([0-9,]+(?:\.[0-9]{1,2})?)/i,
    /avg(?:erage)?\s+price[:\s]+\$([0-9,]+(?:\.[0-9]{1,2})?)/i,
    /average\s+resale[^$]*?\$([0-9,]+(?:\.[0-9]{1,2})?)/i,
  ];
  for (const re of patterns) {
    const m = bodyText.match(re);
    if (m) return parsePrice(m[1]);
  }
  return null;
}

/** Extract UTC refresh timestamp — "Prices refreshed on 2026-03-14 21:16:06 UTC" */
export function parseRefreshTimestamp(bodyText: string): string | null {
  const m = bodyText.match(
    /[Pp]rices?\s+refreshed\s+(?:on\s+)?(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2}\s+UTC)/
  );
  return m ? m[1] : null;
}

/** Random delay between min–max ms */
function randomDelay(min = 500, max = 1200): Promise<void> {
  const ms = min + Math.floor(Math.random() * (max - min));
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** GET with retry + exponential backoff */
async function fetchWithRetry(url: string, attempt = 1): Promise<string> {
  try {
    const res = await axios.get<string>(url, {
      headers: HEADERS,
      responseType: "text",
      timeout: 15000,
      maxRedirects: 5,
    });
    return res.data;
  } catch (err) {
    const axiosErr = err as AxiosError;
    const status = axiosErr.response?.status;

    if (attempt < MAX_RETRIES && status && RETRY_STATUSES.has(status)) {
      const wait = Math.pow(2, attempt) * 1000 + Math.random() * 500;
      console.warn(`  ⟳  HTTP ${status} for ${url} — retry ${attempt}/${MAX_RETRIES} in ${Math.round(wait)}ms`);
      await new Promise((r) => setTimeout(r, wait));
      return fetchWithRetry(url, attempt + 1);
    }

    throw err;
  }
}

// ─── Performer page: discover event links ─────────────────────────────────────

async function discoverEventLinks(html: string): Promise<Map<string, string>> {
  const $ = cheerio.load(html);
  const events = new Map<string, string>(); // productionId → absolute URL

  // Primary source: anchor tags — these carry the full event slug, which is
  // required for the individual event page URL to resolve correctly.
  // e.g. /world-cup-soccer-usa-vs-paraguay-sofi-stadium/production/5080437
  $("a[href]").each((_, el) => {
    const href = $(el).attr("href") ?? "";
    if (!href.includes("/production/")) return;

    const productionId = extractProductionId(href);
    if (!productionId || events.has(productionId)) return;

    // Only accept URLs that have a real event slug (not bare /production/<id>)
    // A proper slug URL has at least one path segment before /production/
    const normalized = normalizeEventUrl(href);
    const pathSegments = new URL(normalized).pathname
      .split("/")
      .filter(Boolean);
    const productionIndex = pathSegments.indexOf("production");
    if (productionIndex < 1) return; // bare /production/<id> — skip

    events.set(productionId, normalized);
  });

  return events;
}

// ─── Event page: parse metadata and pricing ───────────────────────────────────

function parseEventPage(
  productionId: string,
  eventUrl: string,
  html: string
): VividSeatsEvent {
  const $ = cheerio.load(html);
  const bodyText = $("body").text().replace(/\s+/g, " ");

  // ── Event name ───────────────────────────────────────────────────────────────
  const eventName =
    $("h1").first().text().trim() ||
    $('meta[property="og:title"]').attr("content")?.trim() ||
    $("title").text().split("|")[0].trim() ||
    null;

  // ── Date / time ───────────────────────────────────────────────────────────────
  // Try structured data first
  let eventDate: string | null = null;
  let eventTime: string | null = null;

  const jsonLdScripts = $('script[type="application/ld+json"]');
  jsonLdScripts.each((_, el) => {
    if (eventDate) return;
    try {
      const data = JSON.parse($(el).html() ?? "{}");
      const entries = Array.isArray(data) ? data : [data];
      for (const entry of entries) {
        const startDate =
          entry.startDate ??
          entry.startDateWithoutTimezone ??
          entry?.subEvent?.[0]?.startDate;
        if (startDate) {
          const dt = new Date(startDate);
          if (!isNaN(dt.getTime())) {
            eventDate = dt.toISOString().split("T")[0]; // YYYY-MM-DD
            eventTime = dt.toTimeString().slice(0, 5);   // HH:MM
          }
          break;
        }
      }
    } catch {
      // ignore malformed JSON-LD
    }
  });

  // Fallback: text patterns
  if (!eventDate) {
    // "Saturday, June 21, 2026"  or  "Jun 21, 2026"
    const datePatterns = [
      /(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday),\s+([A-Z][a-z]+\s+\d{1,2},\s+\d{4})/,
      /([A-Z][a-z]+\s+\d{1,2},\s+\d{4})/,
    ];
    for (const re of datePatterns) {
      const m = bodyText.match(re);
      if (m) {
        const parsed = new Date(m[1]);
        if (!isNaN(parsed.getTime())) {
          eventDate = parsed.toISOString().split("T")[0];
          break;
        }
      }
    }
  }

  if (!eventTime) {
    const timePat = bodyText.match(/\b(\d{1,2}:\d{2}\s*(?:AM|PM))\b/i);
    if (timePat) eventTime = timePat[1];
  }

  // ── Venue / location ──────────────────────────────────────────────────────────
  let venue: string | null = null;
  let city: string | null = null;
  let stateOrCountry: string | null = null;

  // Try JSON-LD location
  jsonLdScripts.each((_, el) => {
    if (venue) return;
    try {
      const data = JSON.parse($(el).html() ?? "{}");
      const entries = Array.isArray(data) ? data : [data];
      for (const entry of entries) {
        const loc = entry.location ?? entry.subEvent?.[0]?.location;
        if (loc) {
          venue = loc.name ?? null;
          const addr = loc.address;
          if (addr) {
            city = addr.addressLocality ?? null;
            stateOrCountry =
              addr.addressRegion ?? addr.addressCountry ?? null;
          }
          break;
        }
      }
    } catch {
      // ignore
    }
  });

  // DOM fallback: look for venue-related selectors
  if (!venue) {
    const venueSel = [
      '[data-testid="venue-name"]',
      '[class*="venue"]',
      '[class*="Venue"]',
      '[itemprop="name"]',
    ];
    for (const sel of venueSel) {
      const text = $(sel).first().text().trim();
      if (text && text.length > 3 && text.length < 80) {
        venue = text;
        break;
      }
    }
  }

  if (!city) {
    const locationSel = [
      '[data-testid="venue-location"]',
      '[class*="location"]',
      '[class*="Location"]',
      '[itemprop="addressLocality"]',
    ];
    for (const sel of locationSel) {
      const text = $(sel).first().text().trim();
      if (text) {
        // "East Rutherford, NJ" or "London, UK"
        const parts = text.split(",").map((s) => s.trim());
        city = parts[0] || null;
        stateOrCountry = parts[1] || null;
        break;
      }
    }
  }

  // Textual fallback for city/state
  if (!city) {
    const locPat = bodyText.match(
      /(?:at|in)\s+([A-Z][a-zA-Z\s]+),\s+([A-Z]{2}(?:\s+\d{5})?)/
    );
    if (locPat) {
      city = locPat[1].trim();
      stateOrCountry = locPat[2].trim();
    }
  }

  // ── Pricing ───────────────────────────────────────────────────────────────────
  const lowestPrice = parseLowestPrice(bodyText);
  const averagePrice = parseAveragePrice(bodyText);
  const priceRefreshUtc = parseRefreshTimestamp(bodyText);

  return {
    production_id: productionId,
    event_url: eventUrl,
    event_name: eventName,
    event_date: eventDate,
    event_time: eventTime,
    venue,
    city,
    state_or_country: stateOrCountry,
    lowest_price: lowestPrice,
    average_price: averagePrice,
    price_refresh_utc: priceRefreshUtc,
    scraped_at: new Date().toISOString(),
  };
}

// ─── Main export ──────────────────────────────────────────────────────────────

/**
 * Scrape all World Cup events from Vivid Seats.
 *
 * 1. Fetches the performer page
 * 2. Discovers all /production/<id> links
 * 3. Scrapes each event page for pricing and metadata
 * 4. Returns the full structured dataset
 */
export async function getWorldCupEventsFromVivid(
  options: {
    /** Max events to fetch (useful for testing). Default: all */
    limit?: number;
    /** Log progress to console. Default: true */
    verbose?: boolean;
  } = {}
): Promise<VividSeatsEvent[]> {
  const { limit, verbose = true } = options;

  const log = verbose ? console.log : () => {};

  // Step 1: fetch performer page
  log("🔍 Fetching Vivid Seats performer page…");
  let performerHtml: string;
  try {
    performerHtml = await fetchWithRetry(PERFORMER_URL);
  } catch (err) {
    console.error("❌ Failed to fetch performer page:", err);
    return [];
  }

  // Step 2: discover event links
  const eventMap = await discoverEventLinks(performerHtml);
  log(`✅ Discovered ${eventMap.size} unique events`);

  if (eventMap.size === 0) {
    console.warn("⚠️  No events found — Vivid Seats may have changed their markup");
    return [];
  }

  // Apply limit if set
  const entries = Array.from(eventMap.entries()).slice(0, limit ?? Infinity);

  // Step 3: scrape each event page
  const results: VividSeatsEvent[] = [];

  for (let i = 0; i < entries.length; i++) {
    const [productionId, eventUrl] = entries[i];
    log(`  [${i + 1}/${entries.length}] Scraping production ${productionId}…`);

    try {
      await randomDelay(500, 1200);
      const html = await fetchWithRetry(eventUrl);
      const event = parseEventPage(productionId, eventUrl, html);
      results.push(event);

      if (verbose) {
        const priceStr = event.lowest_price
          ? `$${event.lowest_price}`
          : "no price";
        const nameStr = event.event_name?.slice(0, 60) ?? "(no name)";
        log(`    ✔ ${nameStr} — ${event.event_date ?? "?"} — get-in ${priceStr}`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`    ⚠️  Failed to scrape ${eventUrl}: ${msg}`);
      // Continue with remaining events
    }
  }

  log(`\n🎉 Scraped ${results.length}/${entries.length} events successfully`);
  return results;
}

// ─── CLI runner (ts-node scraper/vividSeatsScraper.ts) ────────────────────────

if (require.main === module) {
  getWorldCupEventsFromVivid({ verbose: true })
    .then((events) => {
      console.log("\n─── Results ──────────────────────────────────────────");
      console.log(JSON.stringify(events, null, 2));
    })
    .catch(console.error);
}
