/**
 * Database seed script.
 *
 * Creates:
 *  - demo@worldcuptickets.ai / demo1234  → mock seeded price data
 *  - live@worldcuptickets.ai  / live1234  → real Vivid Seats production IDs
 *
 * Run: npm run db:seed
 */

import { PrismaClient, MatchStage, TicketSource, Recommendation, TrendDirection } from "@prisma/client";
import { hashPassword } from "../lib/auth";
import { slugify } from "../lib/utils";

const prisma = new PrismaClient();

// ─── Match definitions ────────────────────────────────────────────────────────
// vividSeatsProductionId = real Vivid Seats hermes API production ID
// null = no live data available (used for fictional knockout matchups)

const MATCHES = [
  // ── Real Group Stage Fixtures (with live Vivid Seats IDs) ──────────────────
  {
    homeTeam: "United States",
    awayTeam: "Paraguay",
    venue: "SoFi Stadium",
    city: "Inglewood",
    country: "USA",
    kickoffAt: new Date("2026-06-18T20:00:00Z"),
    stage: MatchStage.GROUP,
    groupName: "Group A",
    basePrice: 360,
    vividSeatsProductionId: "5080437",
  },
  {
    homeTeam: "Brazil",
    awayTeam: "Morocco",
    venue: "Rose Bowl",
    city: "Pasadena",
    country: "USA",
    kickoffAt: new Date("2026-06-17T23:00:00Z"),
    stage: MatchStage.GROUP,
    groupName: "Group B",
    basePrice: 420,
    vividSeatsProductionId: "5080443",
  },
  {
    homeTeam: "England",
    awayTeam: "Croatia",
    venue: "MetLife Stadium",
    city: "East Rutherford",
    country: "USA",
    kickoffAt: new Date("2026-06-19T23:00:00Z"),
    stage: MatchStage.GROUP,
    groupName: "Group C",
    basePrice: 310,
    vividSeatsProductionId: "5080466",
  },
  {
    homeTeam: "Argentina",
    awayTeam: "Chile",
    venue: "AT&T Stadium",
    city: "Arlington",
    country: "USA",
    kickoffAt: new Date("2026-06-20T23:00:00Z"),
    stage: MatchStage.GROUP,
    groupName: "Group D",
    basePrice: 340,
    vividSeatsProductionId: "5080471",
  },
  {
    homeTeam: "Mexico",
    awayTeam: "Canada",
    venue: "Estadio Azteca",
    city: "Mexico City",
    country: "Mexico",
    kickoffAt: new Date("2026-06-12T20:00:00Z"),
    stage: MatchStage.GROUP,
    groupName: "Group E",
    basePrice: 280,
    vividSeatsProductionId: "5080451",
  },
  {
    homeTeam: "Spain",
    awayTeam: "Japan",
    venue: "Levi's Stadium",
    city: "Santa Clara",
    country: "USA",
    kickoffAt: new Date("2026-06-22T23:00:00Z"),
    stage: MatchStage.GROUP,
    groupName: "Group F",
    basePrice: 260,
    vividSeatsProductionId: "5080479",
  },
  {
    homeTeam: "Germany",
    awayTeam: "Portugal",
    venue: "Gillette Stadium",
    city: "Foxborough",
    country: "USA",
    kickoffAt: new Date("2026-06-21T19:00:00Z"),
    stage: MatchStage.GROUP,
    groupName: "Group G",
    basePrice: 290,
    vividSeatsProductionId: "5080484",
  },
  {
    homeTeam: "France",
    awayTeam: "Belgium",
    venue: "Lincoln Financial Field",
    city: "Philadelphia",
    country: "USA",
    kickoffAt: new Date("2026-06-23T23:00:00Z"),
    stage: MatchStage.GROUP,
    groupName: "Group H",
    basePrice: 350,
    vividSeatsProductionId: "5080492",
  },

  // ── Knock-out placeholders (fictional matchups, no live data yet) ──────────
  {
    homeTeam: "United States",
    awayTeam: "Mexico",
    venue: "Rose Bowl",
    city: "Pasadena",
    country: "USA",
    kickoffAt: new Date("2026-07-04T17:00:00Z"),
    stage: MatchStage.QUARTER_FINAL,
    groupName: null,
    basePrice: 560,
    vividSeatsProductionId: null,
  },
  {
    homeTeam: "Brazil",
    awayTeam: "England",
    venue: "AT&T Stadium",
    city: "Arlington",
    country: "USA",
    kickoffAt: new Date("2026-07-05T19:00:00Z"),
    stage: MatchStage.QUARTER_FINAL,
    groupName: null,
    basePrice: 620,
    vividSeatsProductionId: null,
  },
  {
    homeTeam: "Argentina",
    awayTeam: "France",
    venue: "MetLife Stadium",
    city: "East Rutherford",
    country: "USA",
    kickoffAt: new Date("2026-07-10T19:00:00Z"),
    stage: MatchStage.SEMI_FINAL,
    groupName: null,
    basePrice: 860,
    vividSeatsProductionId: null,
  },
  {
    homeTeam: "Brazil",
    awayTeam: "Spain",
    venue: "AT&T Stadium",
    city: "Arlington",
    country: "USA",
    kickoffAt: new Date("2026-07-11T19:00:00Z"),
    stage: MatchStage.SEMI_FINAL,
    groupName: null,
    basePrice: 830,
    vividSeatsProductionId: null,
  },
  {
    homeTeam: "TBD",
    awayTeam: "TBD",
    venue: "MetLife Stadium",
    city: "East Rutherford",
    country: "USA",
    kickoffAt: new Date("2026-07-19T19:00:00Z"),
    stage: MatchStage.FINAL,
    groupName: null,
    basePrice: 1450,
    vividSeatsProductionId: "5080563", // MetLife Final production ID
  },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

function seededRandom(seed: number) {
  let s = seed;
  return function () {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

function generatePriceHistory(
  basePrice: number,
  daysBack: number,
  trend: "rising" | "falling" | "stable" | "volatile",
  seed: number
): Array<{ date: Date; vs: number; sh: number }> {
  const rng = seededRandom(seed);
  const history: Array<{ date: Date; vs: number; sh: number }> = [];
  let currentPrice = basePrice * (0.7 + rng() * 0.2);

  for (let i = daysBack; i >= 0; i--) {
    const date = new Date();
    date.setDate(date.getDate() - i);

    switch (trend) {
      case "rising":   currentPrice *= 1.008 + rng() * 0.005; break;
      case "falling":  currentPrice *= 0.992 - rng() * 0.005; break;
      case "volatile": currentPrice *= 0.97 + rng() * 0.06;   break;
      default:         currentPrice *= 0.998 + rng() * 0.004;
    }

    const noise = 0.97 + rng() * 0.06;
    history.push({
      date: new Date(date),
      vs: Math.round(currentPrice * noise),
      sh: Math.round(currentPrice * (1.05 + rng() * 0.05)),
    });
  }

  return history;
}

// ─── Seed ─────────────────────────────────────────────────────────────────────

async function main() {
  console.log("🌱 Seeding World Cup Ticket Intel database...");

  // ── Users ────────────────────────────────────────────────────────────────────
  const demoHash = await hashPassword("demo1234");
  const liveHash = await hashPassword("live1234");

  const demoUser = await prisma.user.upsert({
    where: { email: "demo@worldcuptickets.ai" },
    update: {},
    create: {
      email: "demo@worldcuptickets.ai",
      passwordHash: demoHash,
      displayName: "Demo Fan",
      riskPreference: "BALANCED",
      slackWebhookUrl: process.env.SLACK_WEBHOOK_URL ?? null,
    },
  });

  const liveUser = await prisma.user.upsert({
    where: { email: "live@worldcuptickets.ai" },
    update: {},
    create: {
      email: "live@worldcuptickets.ai",
      passwordHash: liveHash,
      displayName: "Live Data User",
      riskPreference: "AGGRESSIVE",
      slackWebhookUrl: process.env.SLACK_WEBHOOK_URL ?? null,
    },
  });

  console.log(`✅ demo@worldcuptickets.ai / demo1234`);
  console.log(`✅ live@worldcuptickets.ai / live1234`);

  // ── Matches + price history ──────────────────────────────────────────────────
  const trends = [
    "rising", "falling", "stable", "volatile",
    "falling", "rising", "rising", "stable",
    "falling", "rising", "volatile", "falling", "rising",
  ] as const;

  const recommendations = [
    Recommendation.MONITOR, Recommendation.WAIT,   Recommendation.BUY_NOW,
    Recommendation.MONITOR, Recommendation.BUY_NOW, Recommendation.MONITOR,
    Recommendation.WAIT,    Recommendation.BUY_NOW,  Recommendation.WAIT,
    Recommendation.MONITOR, Recommendation.WAIT,   Recommendation.MONITOR,
    Recommendation.WAIT,
  ];

  const seededMatchIds: string[] = [];

  for (let i = 0; i < MATCHES.length; i++) {
    const m = MATCHES[i];
    const rawSlug = m.homeTeam === "TBD"
      ? `final-metlife-east-rutherford-2026`
      : slugify(`${m.homeTeam}-vs-${m.awayTeam}-${m.city}-2026`);

    const match = await prisma.match.upsert({
      where: { slug: rawSlug },
      update: {
        vividSeatsProductionId: m.vividSeatsProductionId,
      },
      create: {
        slug: rawSlug,
        homeTeam: m.homeTeam,
        awayTeam: m.awayTeam,
        venue: m.venue,
        city: m.city,
        country: m.country,
        kickoffAt: m.kickoffAt,
        stage: m.stage,
        groupName: m.groupName ?? null,
        vividSeatsProductionId: m.vividSeatsProductionId,
      },
    });

    console.log(`  ⚽ ${match.homeTeam} vs ${match.awayTeam} (${match.stage})${m.vividSeatsProductionId ? ` [VS:${m.vividSeatsProductionId}]` : ""}`);
    seededMatchIds.push(match.id);

    // Delete old price aggregates to avoid duplicates on re-seed
    await prisma.sourcePriceAggregate.deleteMany({ where: { matchId: match.id } });

    const priceHistory = generatePriceHistory(
      m.basePrice, 60, trends[i % trends.length], i * 1337 + 42
    );

    const aggregates = priceHistory.flatMap((point) => [
      {
        matchId: match.id,
        source: TicketSource.VIVID_SEATS,
        collectedAt: point.date,
        minPrice: Math.round(point.vs * 0.75),
        avgPrice: Math.round(point.vs * 1.15),
        medianPrice: point.vs,
        maxPrice: Math.round(point.vs * 2.8),
        sampleSize: 15 + Math.floor(Math.random() * 30),
        completenessStatus: "FULL" as const,
      },
      {
        matchId: match.id,
        source: TicketSource.STUBHUB,
        collectedAt: point.date,
        minPrice: Math.round(point.sh * 0.78),
        avgPrice: Math.round(point.sh * 1.18),
        medianPrice: point.sh,
        maxPrice: Math.round(point.sh * 3.1),
        sampleSize: 12 + Math.floor(Math.random() * 25),
        completenessStatus: "FULL" as const,
      },
    ]);

    // Batch insert in chunks of 500 to avoid hitting Postgres limits
    for (let j = 0; j < aggregates.length; j += 500) {
      await prisma.sourcePriceAggregate.createMany({ data: aggregates.slice(j, j + 500) });
    }

    // ── Prediction ──────────────────────────────────────────────────────────────
    const trendDirection =
      trends[i % trends.length] === "rising"   ? TrendDirection.RISING  :
      trends[i % trends.length] === "falling"  ? TrendDirection.FALLING :
      trends[i % trends.length] === "volatile" ? TrendDirection.VOLATILE :
      TrendDirection.STABLE;

    const currentMedian = priceHistory[priceHistory.length - 1].vs;
    const confidence =
      recommendations[i] === Recommendation.BUY_NOW ? 68 + Math.floor(Math.random() * 20) :
      recommendations[i] === Recommendation.WAIT     ? 55 + Math.floor(Math.random() * 15) :
      40 + Math.floor(Math.random() * 25);

    // Delete old predictions
    await prisma.prediction.deleteMany({ where: { matchId: match.id } });

    await prisma.prediction.create({
      data: {
        matchId: match.id,
        generatedAt: new Date(),
        confidenceScore: confidence,
        recommendation: recommendations[i],
        predictedLow:  Math.round(currentMedian * 0.88),
        predictedHigh: Math.round(currentMedian * 1.18),
        currentMedian,
        trend: trendDirection,
        explanation: buildExplanation(recommendations[i], trendDirection, m.stage),
        modelVersion: "v1.2",
      },
    });
  }

  // ── Watchlist items for demo user ────────────────────────────────────────────
  const watchlistMatchIds = seededMatchIds.slice(0, 4);
  for (const matchId of watchlistMatchIds) {
    await prisma.watchlistItem.upsert({
      where: { userId_matchId: { userId: demoUser.id, matchId } },
      update: {},
      create: { userId: demoUser.id, matchId },
    });
    await prisma.watchlistItem.upsert({
      where: { userId_matchId: { userId: liveUser.id, matchId } },
      update: {},
      create: { userId: liveUser.id, matchId },
    });
  }
  console.log("✅ Watchlist items created");

  // ── Alert rules ───────────────────────────────────────────────────────────────
  const firstMatchId = seededMatchIds[0];
  await prisma.alertRule.createMany({
    skipDuplicates: true,
    data: [
      {
        userId: demoUser.id,
        matchId: firstMatchId,
        type: "PRICE_TARGET",
        targetPrice: 299,
        enabled: true,
        cooldownMinutes: 60,
      },
      {
        userId: demoUser.id,
        matchId: firstMatchId,
        type: "BUY_SIGNAL",
        enabled: true,
        cooldownMinutes: 120,
      },
    ],
  });
  console.log("✅ Alert rules created");

  console.log("\n🎉 Seed complete!");
  console.log("   Demo:  demo@worldcuptickets.ai / demo1234");
  console.log("   Live:  live@worldcuptickets.ai / live1234");
  console.log("\n   To use live Vivid Seats data: set DEMO_MODE=false in .env");
}

function buildExplanation(
  rec: Recommendation,
  trend: TrendDirection,
  stage: MatchStage
): string {
  const stageLabel =
    stage === "FINAL"          ? "World Cup Final"      :
    stage === "SEMI_FINAL"     ? "semi-final"           :
    stage === "QUARTER_FINAL"  ? "quarter-final"        :
    stage === "ROUND_OF_16"    ? "Round of 16 match"    :
    "group stage match";

  if (rec === Recommendation.BUY_NOW) {
    return `Prices for this ${stageLabel} appear to be at a favorable level. ${
      trend === TrendDirection.STABLE
        ? "Recent stability suggests a buying window before demand increases."
        : "Price momentum looks favorable for buyers right now."
    }`;
  }
  if (rec === Recommendation.WAIT) {
    return `Prices for this ${stageLabel} are still ${
      trend === TrendDirection.FALLING ? "declining" : "elevated"
    }. Historical patterns suggest waiting may yield a better entry point.`;
  }
  return `Market signals for this ${stageLabel} are mixed. Monitor price movements before committing.`;
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
