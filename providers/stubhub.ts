/**
 * StubHub provider adapter.
 *
 * In DEMO_MODE=true, returns realistic mock data.
 * In production, wire to the actual StubHub API.
 *
 * This module is the single integration point for StubHub data.
 */

export interface StubHubListing {
  section: string;
  row: string;
  quantity: number;
  currentPrice: number;
  totalPrice: number;
  currency: string;
  deliveryMethod: string;
}

export interface StubHubMarketSnapshot {
  eventId: string;
  fetchedAt: Date;
  listings: StubHubListing[];
  minPrice: number;
  avgPrice: number;
  medianPrice: number;
  maxPrice: number;
}

const BASE_URL =
  process.env.STUBHUB_API_BASE ?? "https://api.stubhub.com";
const API_KEY = process.env.STUBHUB_API_KEY;

/**
 * Fetch current listings from StubHub for a given event.
 * Falls back to mock data in DEMO_MODE.
 */
export async function fetchStubHubListings(
  eventId: string,
  basePrice: number = 200
): Promise<StubHubMarketSnapshot> {
  if (process.env.DEMO_MODE === "true" || !API_KEY) {
    return generateMockSnapshot(eventId, basePrice);
  }

  try {
    const res = await fetch(
      `${BASE_URL}/sellers/search/events/v3?eventId=${eventId}`,
      {
        headers: {
          Authorization: `Bearer ${API_KEY}`,
          Accept: "application/json",
        },
        next: { revalidate: 3600 },
      }
    );

    if (!res.ok) {
      console.error(`StubHub API error: ${res.status}`);
      return generateMockSnapshot(eventId, basePrice);
    }

    const data = await res.json();
    return parseStubHubResponse(eventId, data);
  } catch (err) {
    console.error("StubHub fetch failed:", err);
    return generateMockSnapshot(eventId, basePrice);
  }
}

function parseStubHubResponse(
  eventId: string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data: any
): StubHubMarketSnapshot {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const listings: StubHubListing[] = (data.listing ?? []).map((l: any) => ({
    section: l.section ?? "",
    row: l.row ?? "",
    quantity: l.quantity ?? 1,
    currentPrice: l.currentPrice?.amount ?? 0,
    totalPrice: l.sellerGrossTrade?.amount ?? l.currentPrice?.amount ?? 0,
    currency: l.currentPrice?.currencyCode ?? "USD",
    deliveryMethod: l.deliveryTypeList?.[0]?.deliveryType ?? "Mobile",
  }));

  return buildSnapshot(eventId, listings);
}

// ─── Mock data ────────────────────────────────

function generateMockSnapshot(
  eventId: string,
  basePrice: number
): StubHubMarketSnapshot {
  // StubHub typically runs slightly higher than Vivid Seats
  const stubhubPremium = 1.05;
  const adjustedBase = basePrice * stubhubPremium;

  const seed = eventId
    .split("")
    .reduce((acc, c) => acc + c.charCodeAt(0), 0);
  const rng = seededRandom(seed + 12345 + Date.now() % 86400000);

  const sections = [
    { name: "Field Level", multiplier: 2.8 },
    { name: "Lower Tier A", multiplier: 1.6 },
    { name: "Lower Tier B", multiplier: 1.3 },
    { name: "Upper Tier", multiplier: 0.85 },
    { name: "Club", multiplier: 2.2 },
    { name: "Premium GA", multiplier: 1.1 },
  ];

  const listings: StubHubListing[] = [];
  const count = 12 + Math.floor(rng() * 25);

  for (let i = 0; i < count; i++) {
    const sec = sections[Math.floor(rng() * sections.length)];
    const price = adjustedBase * sec.multiplier * (0.8 + rng() * 0.4);

    listings.push({
      section: sec.name,
      row: `Row ${1 + Math.floor(rng() * 20)}`,
      quantity: 1 + Math.floor(rng() * 3),
      currentPrice: Math.round(price),
      totalPrice: Math.round(price * 1.3), // StubHub fees ~30%
      currency: "USD",
      deliveryMethod: rng() > 0.5 ? "Mobile" : "eDelivery",
    });
  }

  return buildSnapshot(eventId, listings);
}

function buildSnapshot(
  eventId: string,
  listings: StubHubListing[]
): StubHubMarketSnapshot {
  const prices = listings.map((l) => l.currentPrice).sort((a, b) => a - b);

  if (prices.length === 0) {
    return {
      eventId,
      fetchedAt: new Date(),
      listings: [],
      minPrice: 0,
      avgPrice: 0,
      medianPrice: 0,
      maxPrice: 0,
    };
  }

  const sum = prices.reduce((a, b) => a + b, 0);
  const mid = Math.floor(prices.length / 2);
  const median =
    prices.length % 2 === 0
      ? (prices[mid - 1] + prices[mid]) / 2
      : prices[mid];

  return {
    eventId,
    fetchedAt: new Date(),
    listings,
    minPrice: prices[0],
    avgPrice: Math.round(sum / prices.length),
    medianPrice: Math.round(median),
    maxPrice: prices[prices.length - 1],
  };
}

function seededRandom(seed: number) {
  let s = seed;
  return function () {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}
