"use client";

import { useState, useEffect, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  MapPin,
  Calendar,
  Star,
  Clock,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Navbar } from "@/components/layout/Navbar";
import { SourceComparisonCard } from "@/components/match/SourceComparisonCard";
import { PredictionPanel } from "@/components/match/PredictionPanel";
import { AlertConfigPanel } from "@/components/match/AlertConfigPanel";
import { SeatCategoryBreakdown } from "@/components/match/SeatCategoryBreakdown";
import { PriceHistoryChart } from "@/components/charts/PriceHistoryChart";
import { useAuth } from "@/hooks/useAuth";
import { useWatchlist } from "@/hooks/useWatchlist";
import {
  formatMatchDateTime,
  formatDaysUntil,
  formatPrice,
  formatRelativeTime,
  formatStage,
  getTeamFlag,
  getTrendBgColor,
  getTrendLabel,
  cn,
} from "@/lib/utils";
import type { AlertRule, CombinedPriceHistory, Prediction, TrendDirection } from "@/types";

interface MatchDetail {
  id: string;
  slug: string;
  homeTeam: string;
  awayTeam: string;
  venue: string;
  city: string;
  country: string;
  kickoffAt: string;
  stage: string;
  groupName?: string | null;
  vividSeatsProductionId?: string | null;
  vividSeats?: {
    source: string;
    minPrice: number;
    avgPrice: number;
    medianPrice: number;
    maxPrice: number;
    sampleSize: number;
    collectedAt: string;
    completenessStatus: string;
  } | null;
  stubhub?: {
    source: string;
    minPrice: number;
    avgPrice: number;
    medianPrice: number;
    maxPrice: number;
    sampleSize: number;
    collectedAt: string;
    completenessStatus: string;
  } | null;
  prediction?: Prediction | null;
}

export default function MatchDetailPage() {
  const params = useParams();
  const slug = params.slug as string;
  const router = useRouter();
  const { user } = useAuth();
  const { isWatched, toggle } = useWatchlist();

  const [match, setMatch] = useState<MatchDetail | null>(null);
  const [history, setHistory] = useState<CombinedPriceHistory[]>([]);
  const [prediction, setPrediction] = useState<Prediction | null>(null);
  const [alertRules, setAlertRules] = useState<AlertRule[]>([]);
  const [loadingMatch, setLoadingMatch] = useState(true);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [loadingPrediction, setLoadingPrediction] = useState(false);
  const [historyDays, setHistoryDays] = useState(30);

  const loadMatch = useCallback(async () => {
    try {
      const res = await fetch(`/api/matches/${slug}`);
      if (!res.ok) {
        router.push("/matches/search");
        return;
      }
      const data = await res.json();
      setMatch(data.data);
      setPrediction(data.data.prediction);
    } catch {
      router.push("/matches/search");
    } finally {
      setLoadingMatch(false);
    }
  }, [slug, router]);

  const loadHistory = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const res = await fetch(`/api/matches/${slug}/history?days=${historyDays}`);
      const data = await res.json();
      setHistory(data.data ?? []);
    } catch {
      setHistory([]);
    } finally {
      setLoadingHistory(false);
    }
  }, [slug, historyDays]);

  const loadAlerts = useCallback(async () => {
    if (!user || !match) return;
    try {
      const res = await fetch("/api/alerts");
      const data = await res.json();
      const matchAlerts = (data.data ?? []).filter(
        (r: AlertRule) => r.matchId === match.id
      );
      setAlertRules(matchAlerts);
    } catch {}
  }, [user, match]);

  const refreshPrediction = useCallback(async () => {
    setLoadingPrediction(true);
    try {
      const res = await fetch(`/api/matches/${slug}/prediction`);
      const data = await res.json();
      setPrediction(data.data);
    } catch {}
    finally {
      setLoadingPrediction(false);
    }
  }, [slug]);

  useEffect(() => { loadMatch(); }, [loadMatch]);
  useEffect(() => { if (match) loadHistory(); }, [loadHistory, match, historyDays]);
  useEffect(() => { if (match) loadAlerts(); }, [loadAlerts, match, user]);

  if (loadingMatch) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <div className="container mx-auto px-4 py-8 space-y-6">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-32 w-full rounded-xl" />
          <div className="grid lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-6">
              <Skeleton className="h-64 w-full rounded-xl" />
              <Skeleton className="h-48 w-full rounded-xl" />
            </div>
            <div className="space-y-4">
              <Skeleton className="h-64 w-full rounded-xl" />
              <Skeleton className="h-48 w-full rounded-xl" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!match) return null;

  const watched = isWatched(match.id);
  const currentMedian =
    match.vividSeats?.medianPrice ?? match.stubhub?.medianPrice;

  const getInPrice = Math.min(
    match.vividSeats?.minPrice ?? Infinity,
    match.stubhub?.minPrice ?? Infinity
  );

  const trendDir = prediction?.trend as TrendDirection | undefined;

  return (
    <div className="min-h-screen bg-background">
      <Navbar />

      <div className="container mx-auto px-4 py-6 max-w-7xl">
        {/* Back */}
        <Button variant="ghost" size="sm" asChild className="mb-4 -ml-2">
          <Link href="/matches/search">
            <ArrowLeft className="h-4 w-4" /> All matches
          </Link>
        </Button>

        {/* Match hero */}
        <div className="rounded-2xl border border-border bg-gradient-to-br from-card via-card to-muted/20 p-6 mb-6 card-shine">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex-1">
              <div className="flex items-center gap-2 mb-3">
                <Badge variant="secondary">
                  {match.groupName ?? formatStage(match.stage as Parameters<typeof formatStage>[0])}
                </Badge>
                {trendDir && (
                  <Badge
                    variant="outline"
                    className={getTrendBgColor(trendDir)}
                  >
                    {getTrendLabel(trendDir)}
                  </Badge>
                )}
              </div>

              {/* Teams */}
              <div className="flex items-center gap-4 mb-4">
                <div className="flex items-center gap-2">
                  <span className="text-4xl">{getTeamFlag(match.homeTeam)}</span>
                  <span className="text-2xl font-bold">{match.homeTeam}</span>
                </div>
                <span className="text-muted-foreground font-bold text-lg">vs</span>
                <div className="flex items-center gap-2">
                  <span className="text-2xl font-bold">{match.awayTeam}</span>
                  <span className="text-4xl">{getTeamFlag(match.awayTeam)}</span>
                </div>
              </div>

              {/* Details */}
              <div className="flex flex-wrap gap-4 text-sm text-muted-foreground">
                <div className="flex items-center gap-1.5">
                  <Calendar className="h-4 w-4" />
                  {formatMatchDateTime(match.kickoffAt)}
                </div>
                <div className="flex items-center gap-1.5">
                  <Clock className="h-4 w-4 text-brand-400" />
                  <span className="text-brand-400 font-medium">
                    {formatDaysUntil(match.kickoffAt)}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <MapPin className="h-4 w-4" />
                  {match.venue}, {match.city}, {match.country}
                </div>
              </div>
            </div>

            {/* Price summary + actions */}
            <div className="flex items-center gap-4 md:flex-col md:items-end">
              {getInPrice !== Infinity && (
                <div className="text-right">
                  <p className="text-xs text-muted-foreground uppercase tracking-wide">
                    Get-in price
                  </p>
                  <p className="text-3xl font-bold gradient-text">
                    {formatPrice(getInPrice)}
                  </p>
                  {currentMedian && (
                    <p className="text-sm text-muted-foreground">
                      Median: {formatPrice(currentMedian)}
                    </p>
                  )}
                </div>
              )}

              {user && (
                <Button
                  variant={watched ? "secondary" : "outline"}
                  size="sm"
                  onClick={() => toggle(match.id)}
                  className={cn(
                    "gap-1.5",
                    watched && "border-gold-400/30 bg-gold-400/10 text-gold-400 hover:bg-gold-400/20"
                  )}
                >
                  <Star
                    className="h-4 w-4"
                    fill={watched ? "currentColor" : "none"}
                  />
                  {watched ? "Watching" : "Watch"}
                </Button>
              )}
            </div>
          </div>
        </div>

        {/* Main content grid */}
        <div className="grid lg:grid-cols-3 gap-6">
          {/* Left: charts and source comparison */}
          <div className="lg:col-span-2 space-y-6">
            {/* Price history chart */}
            <div className="rounded-xl border border-border bg-card p-5">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="font-semibold">Price History</h2>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Historical resale price trends
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {[7, 30, 60, 90].map((d) => (
                    <button
                      key={d}
                      onClick={() => setHistoryDays(d)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                        historyDays === d
                          ? "bg-primary/10 text-primary border border-primary/30"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {d}D
                    </button>
                  ))}
                </div>
              </div>

              <Tabs defaultValue="combined">
                <TabsList className="mb-4">
                  <TabsTrigger value="combined">Combined</TabsTrigger>
                  <TabsTrigger value="sources">By Source</TabsTrigger>
                </TabsList>
                <TabsContent value="combined">
                  {loadingHistory ? (
                    <Skeleton className="h-72 w-full" />
                  ) : (
                    <PriceHistoryChart
                      data={history}
                      showSources={false}
                      predictedLow={prediction?.predictedLow}
                    />
                  )}
                </TabsContent>
                <TabsContent value="sources">
                  {loadingHistory ? (
                    <Skeleton className="h-72 w-full" />
                  ) : (
                    <PriceHistoryChart
                      data={history}
                      showSources={true}
                    />
                  )}
                </TabsContent>
              </Tabs>

              {/* Last updated */}
              {match.vividSeats?.collectedAt && (
                <p className="text-[10px] text-muted-foreground/50 text-right mt-2">
                  Data updated {formatRelativeTime(match.vividSeats.collectedAt)}
                </p>
              )}
            </div>

            {/* Source comparison */}
            <SourceComparisonCard
              vividSeats={match.vividSeats as Parameters<typeof SourceComparisonCard>[0]["vividSeats"]}
              stubhub={match.stubhub as Parameters<typeof SourceComparisonCard>[0]["stubhub"]}
              homeTeam={match.homeTeam}
              awayTeam={match.awayTeam}
            />
          </div>

          {/* Right: prediction + alerts */}
          <div className="space-y-4">
            <PredictionPanel
              prediction={prediction}
              onRefresh={refreshPrediction}
              loading={loadingPrediction}
            />

            <SeatCategoryBreakdown
              matchSlug={slug}
              homeTeam={match.homeTeam}
              awayTeam={match.awayTeam}
            />

            <AlertConfigPanel
              matchId={match.id}
              matchTitle={`${match.homeTeam} vs ${match.awayTeam}`}
              currentPrice={currentMedian}
              alertRules={alertRules}
              onRuleCreated={loadAlerts}
              onRuleDeleted={(id) =>
                setAlertRules((prev) => prev.filter((r) => r.id !== id))
              }
              onRuleToggled={(id, enabled) =>
                setAlertRules((prev) =>
                  prev.map((r) => (r.id === id ? { ...r, enabled } : r))
                )
              }
            />
          </div>
        </div>
      </div>
    </div>
  );
}
