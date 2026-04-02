/**
 * Vivid Seats provider — uses the public hermes API.
 *
 * Live endpoint: https://www.vividseats.com/hermes/api/v1/listings?productionId={id}
 * Falls back to seeded mock data when DEMO_MODE=true or productionId is absent.
 */

export interface VividSeatsListing {
  section: string;
  row: string;
  quantity: number;
  listedPrice: number;
  totalPrice: number;   // all-in per ticket
  currency: string;
  seatCategory: string; // normalised category name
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

const HERMES_BASE = "https://www.vividseats.com/hermes/api/v1/listings";
const SEARCH_SUGGESTIONS_BASE = "https://www.vividseats.com/hermes/api/v1/search-suggestions";

/** Aggregate price summary returned by fetchMatchPrice */
export interface MatchPriceSummary {
  productionId: string;
  minPrice: number;
  avgPrice: number;
  medianPrice: number;
  maxPrice: number;
  listingCount: number;
}

// ─── Category normalisation ───────────────────────────────────────────────────

/**
 * Maps raw Vivid Seats section names to a canonical FIFA category label.
 * FIFA World Cup tickets are sold in Category 1 / 2 / 3 / VIP tiers.
 */
function normalizeCategoryName(section: string): string {
  const s = (section ?? "").toLowerCase();
  if (s.includes("vip") || s.includes("hospitality") || s.includes("executive")) return "VIP / Hospitality";
  if (s.includes("club")) return "Club";
  if (s.includes("category 1") || s.includes("cat 1") || s.includes("cat1") || s.includes("premium")) return "Category 1";
  if (s.includes("category 2") || s.includes("cat 2") || s.includes("cat2")) return "Category 2";
  if (s.includes("category 3") || s.includes("cat 3") || s.includes("cat3")) return "Category 3";
  if (s.includes("general")) return "General";
  return "General";
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Fetch current listings for a Vivid Seats production ID.
 * Falls back to mock data when DEMO_MODE=true or productionId is absent.
 */
export async function fetchVividSeatsListings(
  productionId: string | null | undefined,
  basePrice: number = 200
): Promise<VividSeatsMarketSnapshot> {
  if (process.env.DEMO_MODE === "true" || !productionId) {
    return generateMockSnapshot(productionId ?? "demo", basePrice);
  }

  try {
    const url = `${HERMES_BASE}?productionId=${productionId}`;
    const res = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
        Accept: "application/json",
        Referer: "https://www.vividseats.com/",
      },
      // cache 30 min in Next.js
      next: { revalidate: 1800 },
    });

    if (!res.ok) {
      console.error(`Vivid Seats hermes API error: ${res.status} for productionId ${productionId}`);
      return generateMockSnapshot(productionId, basePrice);
    }

    const data = await res.json();
    return parseHermesResponse(productionId, data);
  } catch (err) {
    console.error("Vivid Seats fetch failed:", err);
    return generateMockSnapshot(productionId, basePrice);
  }
}

// ─── Response parsing ─────────────────────────────────────────────────────────

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function parseHermesResponse(productionId: string, data: any): VividSeatsMarketSnapshot {
  // global[0] has aggregate stats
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

  // Override aggregates with server-provided values if available (more accurate)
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

function buildSnapshot(
  productionId: string,
  listings: VividSeatsListing[]
): VividSeatsMarketSnapshot {
  const prices = listings.map((l) => l.listedPrice).sort((a, b) => a - b);

  const baseStats =
    prices.length === 0
      ? { minPrice: 0, avgPrice: 0, medianPrice: 0, maxPrice: 0 }
      : (() => {
          const sum = prices.reduce((a, b) => a + b, 0);
          const mid = Math.floor(prices.length / 2);
          const median =
            prices.length % 2 === 0
              ? (prices[mid - 1] + prices[mid]) / 2
              : prices[mid];
          return {
            minPrice: prices[0],
            avgPrice: Math.round(sum / prices.length),
            medianPrice: Math.round(median),
            maxPrice: prices[prices.length - 1],
          };
        })();

  // Build per-category breakdown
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
        catPrices.length % 2 === 0
          ? (catPrices[mid - 1] + catPrices[mid]) / 2
          : catPrices[mid];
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

// ─── Mock data ────────────────────────────────────────────────────────────────

function generateMockSnapshot(
  productionId: string,
  basePrice: number
): VividSeatsMarketSnapshot {
  const seed = productionId
    .split("")
    .reduce((acc, c) => acc + c.charCodeAt(0), 0);
  const rng = seededRandom(seed + (Date.now() % 86400000));

  const MOCK_CATEGORIES = [
    { label: "Category 1", priceMultiplier: 2.4, count: 8 },
    { label: "Category 2", priceMultiplier: 1.5, count: 15 },
    { label: "Category 3", priceMultiplier: 1.0, count: 20 },
    { label: "VIP / Hospitality", priceMultiplier: 5.5, count: 5 },
    { label: "Club", priceMultiplier: 3.2, count: 6 },
  ];

  const listings: VividSeatsListing[] = [];

  for (const cat of MOCK_CATEGORIES) {
    const listingCount = Math.floor(cat.count * (0.6 + rng() * 0.8));
    for (let i = 0; i < listingCount; i++) {
      const price = basePrice * cat.priceMultiplier * (0.85 + rng() * 0.3);
      const quantity = 1 + Math.floor(rng() * 4);
      listings.push({
        section: `${cat.label} - Sec ${100 + Math.floor(rng() * 50)}`,
        row: String.fromCharCode(65 + Math.floor(rng() * 20)),
        quantity,
        listedPrice: Math.round(price),
        totalPrice: Math.round(price * 1.22),
        currency: "USD",
        seatCategory: cat.label,
        dealScore: Math.round(rng() * 100),
      });
    }
  }

  return buildSnapshot(productionId, listings);
}

/** Simple seeded PRNG for reproducible mock data */
function seededRandom(seed: number) {
  let s = seed;
  return function () {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

// ─── Live price fetch helpers (used when DEMO_MODE=false) ─────────────────────

const VS_API_HEADERS = {
  "accept": "application/json",
  "brand-name": "vs",
  "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36",
};

/**
 * Fetch live price summary for a single match from the hermes API.
 * Uses global[0] aggregate — fast, no need to process all tickets.
 * Returns null on failure.
 */
export async function fetchMatchPrice(
  productionId: string
): Promise<MatchPriceSummary | null> {
  if (process.env.DEMO_MODE === "true" || !productionId) return null;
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

/**
 * Fetch price summaries for all World Cup matches in one call
 * via the search-suggestions endpoint.
 * Returns a Map of productionId → MatchPriceSummary.
 */
export async function fetchAllMatchesPricing(): Promise<Map<string, MatchPriceSummary>> {
  if (process.env.DEMO_MODE === "true") return new Map();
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
