"use client";

import Link from "next/link";
import { MapPin, Calendar, Star } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useWatchlist } from "@/hooks/useWatchlist";
import { useAuth } from "@/hooks/useAuth";
import {
  formatPrice,
  formatMatchDate,
  formatDaysUntil,
  formatStage,
  getTrendLabel,
  getRecommendationLabel,
  getTeamFlag,
  cn,
} from "@/lib/utils";
import type { TrendDirection, Recommendation } from "@/types";

interface MatchCardProps {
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
  matchNumber?: number | null;
  minPrice?: number | null;
  medianPrice?: number | null;
  trend?: TrendDirection | null;
  recommendation?: Recommendation | null;
  confidenceScore?: number | null;
}

export function MatchCard({
  id,
  slug,
  homeTeam,
  awayTeam,
  venue,
  city,
  country,
  kickoffAt,
  stage,
  groupName,
  matchNumber,
  minPrice,
  medianPrice,
  trend,
  recommendation,
  confidenceScore,
}: MatchCardProps) {
  const { user } = useAuth();
  const { isWatched, toggle } = useWatchlist();
  const watched = isWatched(id);

  const trendVariant =
    trend === "RISING"
      ? "rising"
      : trend === "FALLING"
      ? "falling"
      : trend === "VOLATILE"
      ? "volatile"
      : "stable";

  const recVariant =
    recommendation === "BUY_NOW"
      ? "buy"
      : recommendation === "WAIT"
      ? "wait"
      : "monitor";

  return (
    <Card
      glow
      className="group overflow-hidden hover:translate-y-[-2px] transition-all duration-300"
    >
      <CardContent className="p-0">
        {/* Header */}
        <div className="relative p-4 pb-3 border-b border-border/50 bg-gradient-to-b from-card to-muted/20">
          {/* Match number + stage */}
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              {matchNumber && (
                <span className="text-xs font-bold text-primary/80 bg-primary/10 border border-primary/20 rounded px-1.5 py-0.5 font-mono">
                  #{matchNumber}
                </span>
              )}
              <Badge variant="secondary" className="text-xs">
                {groupName ?? formatStage(stage as Parameters<typeof formatStage>[0])}
              </Badge>
            </div>
            {user && (
              <Button
                variant="ghost"
                size="icon"
                className={cn(
                  "h-7 w-7 transition-colors",
                  watched
                    ? "text-gold-400 hover:text-gold-500"
                    : "text-muted-foreground hover:text-gold-400"
                )}
                onClick={(e) => {
                  e.preventDefault();
                  toggle(id);
                }}
                title={watched ? "Remove from watchlist" : "Add to watchlist"}
              >
                <Star
                  className="h-4 w-4"
                  fill={watched ? "currentColor" : "none"}
                />
              </Button>
            )}
          </div>

          {/* Teams */}
          <Link href={`/matches/${slug}`} className="block">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-xl">{getTeamFlag(homeTeam)}</span>
                <span className="font-semibold text-sm truncate text-foreground group-hover:text-primary transition-colors">
                  {homeTeam}
                </span>
              </div>
              <span className="text-xs font-bold text-muted-foreground shrink-0 px-2 py-0.5 bg-muted rounded">
                vs
              </span>
              <div className="flex items-center gap-2 min-w-0 flex-row-reverse">
                <span className="text-xl">{getTeamFlag(awayTeam)}</span>
                <span className="font-semibold text-sm truncate text-right text-foreground group-hover:text-primary transition-colors">
                  {awayTeam}
                </span>
              </div>
            </div>
          </Link>
        </div>

        {/* Match info */}
        <div className="p-4 pt-3 space-y-2">
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Calendar className="h-3 w-3 shrink-0" />
            <span>{formatMatchDate(kickoffAt)}</span>
            <span className="text-muted-foreground/50">·</span>
            <span className="text-brand-400">{formatDaysUntil(kickoffAt)}</span>
          </div>

          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <MapPin className="h-3 w-3 shrink-0" />
            <span className="truncate">
              {venue}, {city}
            </span>
          </div>

          {/* Pricing row */}
          {minPrice !== null && minPrice !== undefined ? (
            <div className="flex items-center justify-between pt-1">
              <div>
                <p className="text-[10px] text-muted-foreground uppercase tracking-wide">
                  Get-in price
                </p>
                <p className="text-lg font-bold text-foreground leading-none mt-0.5">
                  {formatPrice(minPrice)}
                </p>
              </div>
              {medianPrice && (
                <div className="text-right">
                  <p className="text-[10px] text-muted-foreground uppercase tracking-wide">
                    Median
                  </p>
                  <p className="text-sm font-semibold text-muted-foreground leading-none mt-0.5">
                    {formatPrice(medianPrice)}
                  </p>
                </div>
              )}
            </div>
          ) : (
            <div className="pt-1">
              <p className="text-xs text-muted-foreground">
                Price data pending
              </p>
            </div>
          )}

          {/* Badges row */}
          <div className="flex items-center gap-1.5 pt-0.5 flex-wrap">
            {trend && (
              <Badge variant={trendVariant} className="text-[10px]">
                {getTrendLabel(trend)}
              </Badge>
            )}
            {recommendation && (
              <Badge variant={recVariant} className="text-[10px]">
                {getRecommendationLabel(recommendation)}
                {confidenceScore && ` ${Math.round(confidenceScore)}%`}
              </Badge>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
