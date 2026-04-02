"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  LayoutDashboard,
  Star,
  Bell,
  TrendingUp,
  ArrowRight,
  CheckCircle2,
  XCircle,
  Zap,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Navbar } from "@/components/layout/Navbar";
import { MatchCard } from "@/components/match/MatchCard";
import { useAuth } from "@/hooks/useAuth";
import {
  formatRelativeTime,
  getTeamFlag,
  getTrendBgColor,
  getRecommendationBg,
} from "@/lib/utils";
import type { TrendDirection, Recommendation, MatchStage } from "@/types";

interface DashboardData {
  watchlistCount: number;
  activeAlerts: number;
  buySignals: number;
  watchlistMatches: Array<{
    id: string;
    slug: string;
    homeTeam: string;
    awayTeam: string;
    venue: string;
    city: string;
    country: string;
    kickoffAt: string;
    stage: MatchStage;
    groupName?: string | null;
    minPrice?: number | null;
    medianPrice?: number | null;
    trend?: TrendDirection | null;
    recommendation?: Recommendation | null;
    confidenceScore?: number | null;
  }>;
  recentAlertEvents: Array<{
    id: string;
    triggeredAt: string;
    deliveryStatus: string;
    matchTitle: string;
    matchSlug: string;
    alertType: string;
  }>;
}

function StatCard({
  icon: Icon,
  label,
  value,
  color,
  href,
}: {
  icon: React.ElementType;
  label: string;
  value: number | string;
  color: string;
  href: string;
}) {
  return (
    <Link href={href}>
      <Card glow className="hover:translate-y-[-2px] transition-all duration-300 cursor-pointer">
        <CardContent className="p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">
                {label}
              </p>
              <p className="text-3xl font-bold">{value}</p>
            </div>
            <div
              className={`flex h-10 w-10 items-center justify-center rounded-xl border ${color}`}
            >
              <Icon className="h-5 w-5" />
            </div>
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}

export default function DashboardPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!authLoading && !user) {
      router.push("/login");
    }
  }, [user, authLoading, router]);

  useEffect(() => {
    if (!user) return;

    async function load() {
      setLoading(true);
      try {
        const res = await fetch("/api/dashboard");
        const json = await res.json();
        setData(json.data);
      } catch {
        setData(null);
      } finally {
        setLoading(false);
      }
    }

    load();
  }, [user]);

  if (authLoading || !user) return null;

  return (
    <div className="min-h-screen bg-background">
      <Navbar />

      <div className="container mx-auto px-4 py-8 max-w-7xl">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <LayoutDashboard className="h-6 w-6 text-primary" />
            Dashboard
          </h1>
          <p className="text-muted-foreground text-sm mt-1">
            Welcome back, {user.displayName ?? user.email.split("@")[0]}
          </p>
        </div>

        {loading ? (
          <div className="space-y-6">
            <div className="grid sm:grid-cols-3 gap-4">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-24 rounded-xl" />
              ))}
            </div>
            <Skeleton className="h-64 rounded-xl" />
          </div>
        ) : !data ? (
          <p className="text-muted-foreground">Failed to load dashboard</p>
        ) : (
          <div className="space-y-6">
            {/* Stats row */}
            <div className="grid sm:grid-cols-3 gap-4">
              <StatCard
                icon={Star}
                label="Watched Matches"
                value={data.watchlistCount}
                color="border-gold-400/20 bg-gold-400/10 text-gold-400"
                href="/watchlist"
              />
              <StatCard
                icon={Bell}
                label="Active Alerts"
                value={data.activeAlerts}
                color="border-brand-400/20 bg-brand-400/10 text-brand-400"
                href="/alerts"
              />
              <StatCard
                icon={Zap}
                label="Buy Signals"
                value={data.buySignals}
                color="border-emerald-400/20 bg-emerald-400/10 text-emerald-400"
                href="/watchlist"
              />
            </div>

            {/* Watchlist matches */}
            {data.watchlistMatches.length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-4">
                  <h2 className="font-semibold">Watched Matches</h2>
                  <Button variant="ghost" size="sm" asChild>
                    <Link href="/watchlist">
                      View all <ArrowRight className="ml-1 h-4 w-4" />
                    </Link>
                  </Button>
                </div>
                <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {data.watchlistMatches.map((match) => (
                    <MatchCard key={match.id} {...match} />
                  ))}
                </div>
              </div>
            )}

            {/* Buy signals spotlight */}
            {data.watchlistMatches.some((m) => m.recommendation === "BUY_NOW") && (
              <Card className="border-emerald-400/20 bg-emerald-400/5">
                <CardHeader className="pb-3">
                  <CardTitle className="text-base flex items-center gap-2 text-emerald-400">
                    <Zap className="h-4 w-4" />
                    AI Buy Signals
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    {data.watchlistMatches
                      .filter((m) => m.recommendation === "BUY_NOW")
                      .map((match) => (
                        <Link
                          key={match.id}
                          href={`/matches/${match.slug}`}
                          className="flex items-center justify-between p-3 rounded-lg bg-emerald-400/5 border border-emerald-400/10 hover:border-emerald-400/20 transition-colors"
                        >
                          <div className="flex items-center gap-2">
                            <span>{getTeamFlag(match.homeTeam)}</span>
                            <span className="text-sm font-medium">
                              {match.homeTeam} vs {match.awayTeam}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            {match.trend && (
                              <Badge
                                variant="outline"
                                className={`text-[10px] ${getTrendBgColor(match.trend)}`}
                              >
                                {match.trend === "FALLING" ? "Falling ↓" : match.trend}
                              </Badge>
                            )}
                            <Badge
                              variant="outline"
                              className="text-[10px] border-emerald-400/20 bg-emerald-400/10 text-emerald-400"
                            >
                              {match.confidenceScore?.toFixed(0)}% confident
                            </Badge>
                            <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                          </div>
                        </Link>
                      ))}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Recent alert events */}
            {data.recentAlertEvents.length > 0 && (
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base flex items-center justify-between">
                    <span>Recent Alert Activity</span>
                    <Button variant="ghost" size="sm" asChild>
                      <Link href="/alerts">
                        Manage alerts <ArrowRight className="ml-1 h-3.5 w-3.5" />
                      </Link>
                    </Button>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    {data.recentAlertEvents.map((event) => (
                      <div
                        key={event.id}
                        className="flex items-center justify-between p-3 rounded-lg bg-muted/20 border border-border/50"
                      >
                        <div className="flex items-center gap-2">
                          {event.deliveryStatus === "DELIVERED" ? (
                            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                          ) : (
                            <XCircle className="h-4 w-4 text-rose-400 shrink-0" />
                          )}
                          <div>
                            <p className="text-sm font-medium">
                              {event.matchTitle}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {event.alertType.replace("_", " ")} ·{" "}
                              {formatRelativeTime(event.triggeredAt)}
                            </p>
                          </div>
                        </div>
                        <Button variant="ghost" size="sm" asChild>
                          <Link href={`/matches/${event.matchSlug}`}>
                            View <ArrowRight className="ml-1 h-3 w-3" />
                          </Link>
                        </Button>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Empty state if nothing */}
            {data.watchlistCount === 0 && (
              <div className="flex flex-col items-center justify-center py-16 text-center gap-4 rounded-2xl border border-dashed border-border">
                <TrendingUp className="h-10 w-10 text-muted-foreground/30" />
                <div>
                  <p className="font-semibold">Your dashboard is empty</p>
                  <p className="text-muted-foreground text-sm mt-1">
                    Start by browsing matches and adding them to your watchlist
                  </p>
                </div>
                <Button asChild>
                  <Link href="/matches/search">
                    Browse matches
                    <ArrowRight className="ml-1 h-4 w-4" />
                  </Link>
                </Button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
