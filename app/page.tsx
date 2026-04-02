import Link from "next/link";
import {
  Trophy,
  TrendingDown,
  Brain,
  Bell,
  Star,
  BarChart3,
  Shield,
  ArrowRight,
  ChevronRight,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Navbar } from "@/components/layout/Navbar";
import { db } from "@/lib/db";
import { formatPrice, formatMatchDate, formatDaysUntil, getTeamFlag, formatStage, getTrendBgColor, getRecommendationBg, getRecommendationLabel } from "@/lib/utils";

async function getFeaturedMatches() {
  try {
    return await db.match.findMany({
      where: { kickoffAt: { gte: new Date() } },
      orderBy: { kickoffAt: "asc" },
      take: 6,
      include: {
        priceAggregates: { orderBy: { collectedAt: "desc" }, take: 1 },
        predictions: { orderBy: { generatedAt: "desc" }, take: 1 },
      },
    });
  } catch {
    return [];
  }
}

export default async function LandingPage() {
  const featuredMatches = await getFeaturedMatches();

  return (
    <div className="min-h-screen bg-background">
      <Navbar />

      {/* Hero */}
      <section className="relative overflow-hidden">
        {/* Background mesh */}
        <div className="absolute inset-0 bg-gradient-mesh opacity-60" />
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-background" />

        {/* Decorative elements */}
        <div className="absolute top-20 left-10 h-64 w-64 rounded-full bg-brand-500/5 blur-3xl" />
        <div className="absolute top-40 right-10 h-96 w-96 rounded-full bg-violet-500/5 blur-3xl" />

        <div className="relative container mx-auto px-4 py-20 md:py-28">
          <div className="max-w-4xl mx-auto text-center">
            {/* Top badge */}
            <div className="inline-flex items-center gap-2 rounded-full border border-brand-400/30 bg-brand-400/10 px-4 py-1.5 text-sm text-brand-400 mb-6 animate-fade-in">
              <Zap className="h-3.5 w-3.5" />
              World Cup 2026 · AI-Powered Ticket Intelligence
            </div>

            {/* Headline */}
            <h1 className="text-4xl md:text-6xl font-bold tracking-tight mb-6 animate-fade-in">
              Never Overpay for
              <br />
              <span className="gradient-text">World Cup Tickets</span>
            </h1>

            {/* Subheadline */}
            <p className="text-lg md:text-xl text-muted-foreground max-w-2xl mx-auto mb-10 leading-relaxed animate-fade-in">
              Track real-time resale prices from StubHub and Vivid Seats.
              Get AI-powered buy/wait recommendations backed by historical trends,
              volatility analysis, and time-to-kickoff signals.
            </p>

            {/* CTAs */}
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 animate-fade-in">
              <Button size="lg" asChild className="group">
                <Link href="/matches/search">
                  Browse All Matches
                  <ArrowRight className="ml-1 h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </Link>
              </Button>
              <Button variant="outline" size="lg" asChild>
                <Link href="/register">
                  <Star className="mr-1 h-4 w-4" />
                  Create Free Account
                </Link>
              </Button>
            </div>

            {/* Trust badges */}
            <div className="flex items-center justify-center gap-6 mt-10 text-xs text-muted-foreground">
              <div className="flex items-center gap-1.5">
                <Shield className="h-3.5 w-3.5 text-brand-400" />
                Secure JWT auth
              </div>
              <div className="flex items-center gap-1.5">
                <Bell className="h-3.5 w-3.5 text-brand-400" />
                Slack alerts
              </div>
              <div className="flex items-center gap-1.5">
                <Brain className="h-3.5 w-3.5 text-brand-400" />
                AI predictions
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Feature cards */}
      <section className="container mx-auto px-4 py-16">
        <h2 className="text-2xl font-bold text-center mb-10">
          Everything you need to{" "}
          <span className="gradient-text">time your purchase</span>
        </h2>
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
          {FEATURES.map((f) => {
            const Icon = f.icon;
            return (
              <Card key={f.title} glow>
                <CardContent className="pt-6">
                  <div className="flex items-start gap-4">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-400/20 to-brand-600/20 border border-brand-400/20">
                      <Icon className="h-5 w-5 text-brand-400" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-sm mb-1">{f.title}</h3>
                      <p className="text-xs text-muted-foreground leading-relaxed">
                        {f.description}
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>

      {/* Featured matches */}
      {featuredMatches.length > 0 && (
        <section className="container mx-auto px-4 py-8 pb-20">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl font-bold">Upcoming Matches</h2>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/matches/search">
                View all <ChevronRight className="ml-1 h-4 w-4" />
              </Link>
            </Button>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {featuredMatches.map((match) => {
              const agg = match.priceAggregates[0];
              const pred = match.predictions[0];

              return (
                <Link key={match.id} href={`/matches/${match.slug}`}>
                  <Card glow className="hover:translate-y-[-2px] transition-all duration-300 cursor-pointer h-full">
                    <CardContent className="p-4">
                      <div className="flex items-center justify-between mb-3">
                        <Badge variant="secondary" className="text-xs">
                          {match.groupName ?? formatStage(match.stage)}
                        </Badge>
                        <span className="text-xs text-muted-foreground">
                          {formatMatchDate(match.kickoffAt)}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2 mb-3">
                        <div className="flex items-center gap-1.5">
                          <span className="text-lg">{getTeamFlag(match.homeTeam)}</span>
                          <span className="font-semibold text-sm">{match.homeTeam}</span>
                        </div>
                        <span className="text-xs text-muted-foreground font-bold">vs</span>
                        <div className="flex items-center gap-1.5 flex-row-reverse">
                          <span className="text-lg">{getTeamFlag(match.awayTeam)}</span>
                          <span className="font-semibold text-sm text-right">{match.awayTeam}</span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between">
                        {agg ? (
                          <div>
                            <p className="text-[10px] text-muted-foreground">Get-in price</p>
                            <p className="font-bold">{formatPrice(agg.minPrice)}</p>
                          </div>
                        ) : (
                          <p className="text-xs text-muted-foreground">Pricing TBD</p>
                        )}

                        <div className="flex items-center gap-1.5">
                          {pred?.trend && (
                            <Badge
                              variant="outline"
                              className={`text-[10px] ${getTrendBgColor(pred.trend as "RISING" | "FALLING" | "STABLE" | "VOLATILE")}`}
                            >
                              {pred.trend === "RISING" ? "Rising ↑" : pred.trend === "FALLING" ? "Falling ↓" : pred.trend === "VOLATILE" ? "Volatile ↕" : "Stable →"}
                            </Badge>
                          )}
                          {pred?.recommendation && (
                            <Badge
                              variant="outline"
                              className={`text-[10px] ${getRecommendationBg(pred.recommendation)}`}
                            >
                              {getRecommendationLabel(pred.recommendation)}
                            </Badge>
                          )}
                        </div>
                      </div>

                      <p className="text-[10px] text-muted-foreground mt-2">
                        {match.venue}, {match.city} · {formatDaysUntil(match.kickoffAt)}
                      </p>
                    </CardContent>
                  </Card>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* CTA banner */}
      <section className="border-t border-border">
        <div className="container mx-auto px-4 py-16 text-center">
          <Trophy className="h-10 w-10 text-gold-400 mx-auto mb-4" />
          <h2 className="text-2xl font-bold mb-3">
            Ready to track your match?
          </h2>
          <p className="text-muted-foreground mb-6 max-w-md mx-auto">
            Create a free account to save matches, set price alerts, and receive
            AI-powered buy recommendations directly to your Slack.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <Button size="lg" asChild>
              <Link href="/register">
                Start for free
                <ArrowRight className="ml-1 h-4 w-4" />
              </Link>
            </Button>
            <Button variant="outline" size="lg" asChild>
              <Link href="/matches/search">Explore matches</Link>
            </Button>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border py-8">
        <div className="container mx-auto px-4">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-muted-foreground">
            <div className="flex items-center gap-2">
              <Trophy className="h-4 w-4 text-primary" />
              <span className="font-medium text-foreground">GoalLine</span>
              <span>· 2026</span>
            </div>
            <p>
              Data sourced from StubHub and Vivid Seats. AI predictions are
              estimates only — not financial advice.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}

const FEATURES = [
  {
    icon: BarChart3,
    title: "Historical Price Trends",
    description:
      "See how resale prices have moved over the past 30–90 days for every World Cup match. Powered by real StubHub and Vivid Seats data.",
  },
  {
    icon: Brain,
    title: "AI Buy/Wait Recommendation",
    description:
      "Our prediction engine analyzes momentum, volatility, time-to-kickoff, and source spread to tell you when to buy and when to wait.",
  },
  {
    icon: TrendingDown,
    title: "Trend Indicators",
    description:
      "At-a-glance rising, falling, stable, and volatile labels backed by consistent statistical logic across all matches.",
  },
  {
    icon: Bell,
    title: "Slack Price Alerts",
    description:
      "Set a target price, percent-drop threshold, or AI buy signal trigger. Get notified in Slack with cooldown protection.",
  },
  {
    icon: Star,
    title: "Match Watchlist",
    description:
      "Bookmark your target matches and track them from a single dashboard. Your watchlist persists across sessions.",
  },
  {
    icon: Shield,
    title: "Two Data Sources",
    description:
      "StubHub and Vivid Seats side-by-side. Compare prices and spread to find the best deal on each platform.",
  },
];
