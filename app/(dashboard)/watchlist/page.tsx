"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Star, Search, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Navbar } from "@/components/layout/Navbar";
import { MatchCard } from "@/components/match/MatchCard";
import { useAuth } from "@/hooks/useAuth";
import type { TrendDirection, Recommendation, MatchStage } from "@/types";

interface WatchlistMatch {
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
}

export default function WatchlistPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [matches, setMatches] = useState<WatchlistMatch[]>([]);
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
        const res = await fetch("/api/watchlist");
        const data = await res.json();
        setMatches(data.data?.map((item: { match: WatchlistMatch }) => item.match) ?? []);
      } catch {
        setMatches([]);
      } finally {
        setLoading(false);
      }
    }

    load();
  }, [user]);

  if (authLoading) return null;
  if (!user) return null;

  return (
    <div className="min-h-screen bg-background">
      <Navbar />

      <div className="container mx-auto px-4 py-8">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <Star className="h-6 w-6 text-gold-400" fill="currentColor" />
              My Watchlist
            </h1>
            <p className="text-muted-foreground text-sm mt-1">
              Track price changes for your saved matches
            </p>
          </div>
          <Button variant="outline" size="sm" asChild>
            <Link href="/matches/search">
              <Search className="h-4 w-4" />
              Browse matches
            </Link>
          </Button>
        </div>

        {loading ? (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="rounded-xl border border-border p-4 space-y-3">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-6 w-full" />
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-4 w-28" />
              </div>
            ))}
          </div>
        ) : matches.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 text-center gap-4">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-muted/30 border border-border">
              <Star className="h-8 w-8 text-muted-foreground/40" />
            </div>
            <div>
              <p className="font-semibold text-lg">No matches saved yet</p>
              <p className="text-muted-foreground text-sm mt-1 max-w-xs">
                Browse World Cup matches and click the star icon to save them here
              </p>
            </div>
            <Button asChild>
              <Link href="/matches/search">
                Browse matches
                <ArrowRight className="ml-1 h-4 w-4" />
              </Link>
            </Button>
          </div>
        ) : (
          <>
            <p className="text-sm text-muted-foreground mb-4">
              {matches.length} saved match{matches.length !== 1 ? "es" : ""}
            </p>
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
              {matches.map((match) => (
                <MatchCard key={match.id} {...match} />
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
