"use client";

import { useState, useEffect, useCallback } from "react";
import { Search, SlidersHorizontal, X, Trophy } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Navbar } from "@/components/layout/Navbar";
import { MatchCard } from "@/components/match/MatchCard";
import type { MatchStage, TrendDirection, Recommendation } from "@/types";
import { formatStage } from "@/lib/utils";

interface MatchResult {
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
  matchNumber?: number | null;
  minPrice?: number | null;
  medianPrice?: number | null;
  trend?: TrendDirection | null;
  recommendation?: Recommendation | null;
  confidenceScore?: number | null;
}

const STAGES: MatchStage[] = [
  "GROUP",
  "ROUND_OF_32",
  "ROUND_OF_16",
  "QUARTER_FINAL",
  "SEMI_FINAL",
  "THIRD_PLACE",
  "FINAL",
];

export default function SearchPage() {
  const [team, setTeam] = useState("");
  const [location, setLocation] = useState("");
  const [stage, setStage] = useState<MatchStage | "">("");
  const [results, setResults] = useState<MatchResult[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [showFilters, setShowFilters] = useState(false);

  const search = useCallback(async () => {
    setLoading(true);
    setSearched(true);

    const params = new URLSearchParams();
    if (team) params.set("team", team);
    if (location) params.set("location", location);
    if (stage) params.set("stage", stage);
    params.set("pageSize", "200");

    try {
      const res = await fetch(`/api/matches/search?${params.toString()}`);
      const data = await res.json();
      setResults(data.data ?? []);
      setTotal(data.total ?? 0);
    } catch {
      setResults([]);
    } finally {
      setLoading(false);
    }
  }, [team, location, stage]);

  // Search on mount to show all matches
  useEffect(() => {
    search();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function clearFilters() {
    setTeam("");
    setLocation("");
    setStage("");
  }

  const hasFilters = team || location || stage;

  return (
    <div className="min-h-screen bg-background">
      <Navbar />

      <div className="container mx-auto px-4 py-8">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-2xl font-bold mb-1">
            World Cup 2026 Matches
          </h1>
          <p className="text-muted-foreground text-sm">
            Search by team, city, or stage. Click any match for full price analytics.
          </p>
        </div>

        {/* Search bar */}
        <div className="flex flex-col md:flex-row gap-3 mb-4">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search by team (e.g. Brazil, USA)..."
              value={team}
              onChange={(e) => setTeam(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && search()}
              className="pl-9"
            />
          </div>
          <div className="relative flex-1 md:max-w-xs">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="City or venue (e.g. Dallas, Rose Bowl)..."
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && search()}
              className="pl-9"
            />
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={() => setShowFilters(!showFilters)}
              className={showFilters ? "border-primary/50 text-primary" : ""}
            >
              <SlidersHorizontal className="h-4 w-4" />
              Filters
            </Button>
            <Button onClick={search} disabled={loading}>
              {loading ? "Searching..." : "Search"}
            </Button>
          </div>
        </div>

        {/* Advanced filters */}
        {showFilters && (
          <div className="mb-4 p-4 rounded-xl border border-border bg-card/50 animate-fade-in">
            <div className="flex items-center justify-between mb-3">
              <p className="text-sm font-medium">Stage filter</p>
              {hasFilters && (
                <Button variant="ghost" size="sm" onClick={clearFilters}>
                  <X className="h-3.5 w-3.5" /> Clear all
                </Button>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {STAGES.map((s) => (
                <button
                  key={s}
                  onClick={() => setStage(stage === s ? "" : s)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                    stage === s
                      ? "border-primary/50 bg-primary/10 text-primary"
                      : "border-border text-muted-foreground hover:text-foreground hover:border-border/80"
                  }`}
                >
                  {formatStage(s)}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Active filter badges */}
        {hasFilters && (
          <div className="flex items-center gap-2 mb-4 flex-wrap">
            <span className="text-xs text-muted-foreground">Filters:</span>
            {team && (
              <Badge variant="secondary" className="gap-1 text-xs">
                Team: {team}
                <button onClick={() => setTeam("")}>
                  <X className="h-3 w-3" />
                </button>
              </Badge>
            )}
            {location && (
              <Badge variant="secondary" className="gap-1 text-xs">
                Location: {location}
                <button onClick={() => setLocation("")}>
                  <X className="h-3 w-3" />
                </button>
              </Badge>
            )}
            {stage && (
              <Badge variant="secondary" className="gap-1 text-xs">
                Stage: {formatStage(stage as MatchStage)}
                <button onClick={() => setStage("")}>
                  <X className="h-3 w-3" />
                </button>
              </Badge>
            )}
          </div>
        )}

        {/* Results */}
        {loading ? (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="rounded-xl border border-border p-4 space-y-3">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-6 w-full" />
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-6 w-20" />
              </div>
            ))}
          </div>
        ) : searched && results.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center gap-4">
            <Trophy className="h-12 w-12 text-muted-foreground/30" />
            <div>
              <p className="font-semibold text-lg">No matches found</p>
              <p className="text-muted-foreground text-sm mt-1">
                Try adjusting your search terms or clearing filters
              </p>
            </div>
            {hasFilters && (
              <Button variant="outline" onClick={clearFilters}>
                Clear all filters
              </Button>
            )}
          </div>
        ) : (
          <>
            {searched && (
              <p className="text-sm text-muted-foreground mb-4">
                {total} match{total !== 1 ? "es" : ""} found
              </p>
            )}
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
              {results.map((match) => (
                <MatchCard key={match.id} {...match} />
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
