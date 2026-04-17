/**
 * Vivid Seats provider — uses the public hermes API.
 * Live endpoint: https://www.vividseats.com/hermes/api/v1/listings?productionId={id}
 */

export interface VividSeatsListing {
  section: string;
  row: string;
  quantity: number;
  listedPrice: number;
  totalPrice: number;
  currency: string;
  seatCategory: string;
  dealScore?: number;
}

export interface SeatCategoryBreakdown {
  categoryName: string;
  minPrice: number;
  avgPrice: number;
  medianPrice: number;
  maxPrice: number;
  listingCount: number;
  totalTickets: number;
}

export interface VividSeatsMarketSnapshot {
  productionId: string;
  fetchedAt: Date;
  listings: VividSeatsListing[];
  minPrice: number;
  avgPrice: number;
  medianPrice: number;
  maxPrice: number;
  listingCount: number;
  ticketCount: number;
  categories: SeatCategoryBreakdown[];
}

export interface MatchPriceSummary {
  productionId: string;
  minPrice: number;
  avgPrice: number;
  medianPrice: number;
  maxPrice: number;
  listingCount: number;
}

const HERMES_BASE = "https://www.vividseats.com/hermes/api/v1/listings";
const SEARCH_SUGGESTIONS_BASE = "https://www.vividseats.com/hermes/api/v1/search-suggestions";

const VS_API_HEADERS = {
  accept: "application/json",
  "brand-name": "vs",
  "user-agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36",
};

function emptySnapshot(productionId: string): VividSeatsMarketSnapshot {
  return {
    productionId,
    fetchedAt: new Date(),
    listings: [],
    minPrice: 0,
    avgPrice: 0,
    medianPrice: 0,
    maxPrice: 0,
    listingCount: 0,
    ticketCount: 0,
    categories: [],
  };
}

// ─── Category normalisation ───────────────────────────────────────────────────

function normalizeCategoryName(section: string): string {
  const s = (section ?? "").toLowerCase();
  if (s.includes("vip") || s.includes("hospitality") || s.includes("executive")) return "VIP / Hospitality";
  if (s.includes("club")) return "Club";
  if (s.includes("category 1") || s.includes("cat 1") || s.includes("cat1") || s.includes("premium")) return "Category 1";
  if (s.includes("category 2") || s.includes("cat 2") || s.includes("cat2")) return "Category 2";
  if (s.includes("category 3") || s.includes("cat 3") || s.includes("cat3")) return "Category 3";
  return "General";
}

// ─── Public API ───────────────────────────────────────────────────────────────

export async function fetchVividSeatsListings(
  productionId: string | null | undefined
): Promise<VividSeatsMarketSnapshot> {
  if (!productionId) return emptySnapshot("none");

  try {
    const url = `${HERMES_BASE}?productionId=${productionId}`;
    const res = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
        Accept: "application/json",
        Referer: "https://www.vividseats.com/",
      },
      next: { revalidate: 1800 },
    });

    if (!res.ok) {
      console.error(`Vivid Seats hermes API error: ${res.status} for productionId ${productionId}`);
      return emptySnapshot(productionId);
    }

    const data = await res.json();
    return parseHermesResponse(productionId, data);
  } catch (err) {
    console.error("Vivid Seats fetch failed:", err);
    return emptySnapshot(productionId);
  }
}

// ─── Response parsing ─────────────────────────────────────────────────────────

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function parseHermesResponse(productionId: string, data: any): VividSeatsMarketSnapshot {
  const agg = Array.isArray(data.global) ? data.global[0] : null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rawTickets: any[] = Array.isArray(data.tickets) ? data.tickets : [];

  const listings: VividSeatsListing[] = rawTickets.map((t) => ({
    section: t.s ?? "",
    row: t.r ?? "",
    quantity: t.q ?? 1,
    listedPrice: t.p ?? 0,
    totalPrice: t.allInPricePerTicket ?? t.p ?? 0,
    currency: "USD",
    seatCategory: normalizeCategoryName(t.s ?? ""),
    dealScore: t.dealScore,
  }));

  const snapshot = buildSnapshot(productionId, listings);

  if (agg) {
    snapshot.minPrice = agg.lp ?? snapshot.minPrice;
    snapshot.medianPrice = agg.mp ?? snapshot.medianPrice;
    snapshot.maxPrice = agg.hp ?? snapshot.maxPrice;
    snapshot.avgPrice = agg.atp ?? snapshot.avgPrice;
    snapshot.listingCount = agg.listingCount ?? snapshot.listingCount;
    snapshot.ticketCount = agg.ticketCount ?? snapshot.ticketCount;
  }

  return snapshot;
}

// ─── Snapshot builder ─────────────────────────────────────────────────────────

function buildSnapshot(productionId: string, listings: VividSeatsListing[]): VividSeatsMarketSnapshot {
  const prices = listings.map((l) => l.listedPrice).sort((a, b) => a - b);

  const baseStats =
    prices.length === 0
      ? { minPrice: 0, avgPrice: 0, medianPrice: 0, maxPrice: 0 }
      : (() => {
          const sum = prices.reduce((a, b) => a + b, 0);
          const mid = Math.floor(prices.length / 2);
          const median =
            prices.length % 2 === 0 ? (prices[mid - 1] + prices[mid]) / 2 : prices[mid];
          return {
            minPrice: prices[0],
            avgPrice: Math.round(sum / prices.length),
            medianPrice: Math.round(median),
            maxPrice: prices[prices.length - 1],
          };
        })();

  const catMap = new Map<string, VividSeatsListing[]>();
  for (const l of listings) {
    const existing = catMap.get(l.seatCategory) ?? [];
    existing.push(l);
    catMap.set(l.seatCategory, existing);
  }

  const CATEGORY_ORDER = ["Category 1", "VIP / Hospitality", "Club", "Category 2", "Category 3", "General"];

  const categories: SeatCategoryBreakdown[] = Array.from(catMap.entries())
    .map(([categoryName, items]) => {
      const catPrices = items.map((i) => i.listedPrice).sort((a, b) => a - b);
      const sum = catPrices.reduce((a, b) => a + b, 0);
      const mid = Math.floor(catPrices.length / 2);
      const median =
        catPrices.length % 2 === 0 ? (catPrices[mid - 1] + catPrices[mid]) / 2 : catPrices[mid];
      return {
        categoryName,
        minPrice: catPrices[0],
        avgPrice: Math.round(sum / catPrices.length),
        medianPrice: Math.round(median),
        maxPrice: catPrices[catPrices.length - 1],
        listingCount: items.length,
        totalTickets: items.reduce((a, i) => a + i.quantity, 0),
      };
    })
    .sort((a, b) => {
      const ai = CATEGORY_ORDER.indexOf(a.categoryName);
      const bi = CATEGORY_ORDER.indexOf(b.categoryName);
      if (ai === -1 && bi === -1) return a.categoryName.localeCompare(b.categoryName);
      if (ai === -1) return 1;
      if (bi === -1) return -1;
      return ai - bi;
    });

  return {
    productionId,
    fetchedAt: new Date(),
    listings,
    ...baseStats,
    listingCount: listings.length,
    ticketCount: listings.reduce((a, l) => a + l.quantity, 0),
    categories,
  };
}

// ─── Live price fetch helpers ──────────────────────────────────────────────────

export async function fetchMatchPrice(productionId: string): Promise<MatchPriceSummary | null> {
  if (!productionId) return null;
  try {
    const url = `${HERMES_BASE}?productionId=${productionId}&includeIpAddress=true&currency=USD&localizeCurrency=true`;
    const res = await fetch(url, {
      headers: VS_API_HEADERS,
      next: { revalidate: 1800 },
    });
    if (!res.ok) return null;
    const data = await res.json();
    const agg = Array.isArray(data.global) ? data.global[0] : null;
    if (!agg) return null;
    return {
      productionId,
      minPrice: parseFloat(agg.lp ?? "0"),
      avgPrice: parseFloat(agg.atp ?? "0"),
      medianPrice: parseFloat(agg.mp ?? "0"),
      maxPrice: parseFloat(agg.hp ?? "0"),
      listingCount: parseInt(agg.listingCount ?? "0", 10),
    };
  } catch {
    return null;
  }
}

export async function fetchAllMatchesPricing(): Promise<Map<string, MatchPriceSummary>> {
  try {
    const url = `${SEARCH_SUGGESTIONS_BASE}?query=World+Cup+Soccer&includeIpAddress=false&radius=8045000`;
    const res = await fetch(url, {
      headers: VS_API_HEADERS,
      next: { revalidate: 1800 },
    });
    if (!res.ok) return new Map();
    const data = await res.json();
    const productions: Array<{
      id: number;
      minPrice?: number;
      avgPrice?: number;
      medianPrice?: number;
      maxPrice?: number;
      listingCount?: number;
    }> = data.productions ?? [];

    const map = new Map<string, MatchPriceSummary>();
    for (const p of productions) {
      if (!p.id) continue;
      map.set(String(p.id), {
        productionId: String(p.id),
        minPrice: p.minPrice ?? 0,
        avgPrice: p.avgPrice ?? 0,
        medianPrice: p.medianPrice ?? 0,
        maxPrice: p.maxPrice ?? 0,
        listingCount: p.listingCount ?? 0,
      });
    }
    return map;
  } catch {
    return new Map();
  }
}
