/**
 * StubHub provider adapter.
 * Requires STUBHUB_API_KEY and STUBHUB_API_BASE to be set.
 * Returns an empty snapshot if credentials are missing or the request fails.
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

const BASE_URL = process.env.STUBHUB_API_BASE ?? "https://api.stubhub.com";
const API_KEY = process.env.STUBHUB_API_KEY;

function emptySnapshot(eventId: string): StubHubMarketSnapshot {
  return { eventId, fetchedAt: new Date(), listings: [], minPrice: 0, avgPrice: 0, medianPrice: 0, maxPrice: 0 };
}

export async function fetchStubHubListings(eventId: string): Promise<StubHubMarketSnapshot> {
  if (!API_KEY || !eventId) return emptySnapshot(eventId);

  try {
    const res = await fetch(`${BASE_URL}/sellers/search/events/v3?eventId=${eventId}`, {
      headers: {
        Authorization: `Bearer ${API_KEY}`,
        Accept: "application/json",
      },
      next: { revalidate: 3600 },
    });

    if (!res.ok) {
      console.error(`StubHub API error: ${res.status}`);
      return emptySnapshot(eventId);
    }

    const data = await res.json();
    return parseStubHubResponse(eventId, data);
  } catch (err) {
    console.error("StubHub fetch failed:", err);
    return emptySnapshot(eventId);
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

function buildSnapshot(eventId: string, listings: StubHubListing[]): StubHubMarketSnapshot {
  const prices = listings.map((l) => l.currentPrice).sort((a, b) => a - b);

  if (prices.length === 0) return emptySnapshot(eventId);

  const sum = prices.reduce((a, b) => a + b, 0);
  const mid = Math.floor(prices.length / 2);
  const median = prices.length % 2 === 0 ? (prices[mid - 1] + prices[mid]) / 2 : prices[mid];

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
