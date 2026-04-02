"use client";

import { useState, useEffect } from "react";
import { ExternalLink, RefreshCw } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { formatPrice, getVividSeatsSearchUrl } from "@/lib/utils";

interface CategoryData {
  categoryName: string;
  minPrice: number;
  avgPrice: number;
  medianPrice: number;
  maxPrice: number;
  listingCount: number;
  totalTickets: number;
}

interface SeatCategoryBreakdownProps {
  matchSlug: string;
  homeTeam: string;
  awayTeam: string;
}

// ─── Category styling ─────────────────────────────────────────────────────────

const CATEGORY_STYLES: Record<
  string,
  { badge: string; bar: string; label: string }
> = {
  "Category 1": {
    badge: "bg-gold-400/15 text-gold-400 border-gold-400/30",
    bar: "bg-gold-400",
    label: "Premium",
  },
  "VIP / Hospitality": {
    badge: "bg-violet-400/15 text-violet-400 border-violet-400/30",
    bar: "bg-violet-400",
    label: "VIP",
  },
  Club: {
    badge: "bg-purple-400/15 text-purple-400 border-purple-400/30",
    bar: "bg-purple-400",
    label: "Club",
  },
  "Category 2": {
    badge: "bg-brand-400/15 text-brand-400 border-brand-400/30",
    bar: "bg-brand-400",
    label: "Mid-tier",
  },
  "Category 3": {
    badge: "bg-emerald-400/15 text-emerald-400 border-emerald-400/30",
    bar: "bg-emerald-400",
    label: "Value",
  },
  General: {
    badge: "bg-muted text-muted-foreground border-border",
    bar: "bg-muted-foreground",
    label: "General",
  },
};

function getCategoryStyle(name: string) {
  return (
    CATEGORY_STYLES[name] ?? {
      badge: "bg-muted text-muted-foreground border-border",
      bar: "bg-muted-foreground",
      label: name,
    }
  );
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function CategoryRow({
  cat,
  maxMedian,
}: {
  cat: CategoryData;
  maxMedian: number;
}) {
  const style = getCategoryStyle(cat.categoryName);
  const barPct = maxMedian > 0 ? (cat.medianPrice / maxMedian) * 100 : 0;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Badge
            variant="outline"
            className={`text-[10px] px-1.5 py-0 shrink-0 ${style.badge}`}
          >
            {style.label}
          </Badge>
          <span className="text-xs text-muted-foreground truncate">
            {cat.listingCount} listings · {cat.totalTickets} tickets
          </span>
        </div>
        <div className="text-right shrink-0">
          <span className="text-sm font-semibold">
            {formatPrice(cat.medianPrice)}
          </span>
          <span className="text-[10px] text-muted-foreground ml-1">med.</span>
        </div>
      </div>

      {/* Price bar */}
      <div className="flex items-center gap-2">
        <div className="flex-1 h-1.5 bg-muted/40 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${style.bar}`}
            style={{ width: `${barPct}%` }}
          />
        </div>
        <span className="text-[10px] text-muted-foreground w-16 text-right">
          {formatPrice(cat.minPrice)} – {formatPrice(cat.maxPrice)}
        </span>
      </div>
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export function SeatCategoryBreakdown({
  matchSlug,
  homeTeam,
  awayTeam,
}: SeatCategoryBreakdownProps) {
  const [categories, setCategories] = useState<CategoryData[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [cached, setCached] = useState(false);

  const vsUrl = getVividSeatsSearchUrl(homeTeam, awayTeam);

  const load = async (showRefresh = false) => {
    if (showRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await fetch(`/api/matches/${matchSlug}/categories`);
      const data = await res.json();
      setCategories(data.data ?? []);
      setCached(data.cached ?? false);
    } catch {
      setCategories([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchSlug]);

  const maxMedian = Math.max(...categories.map((c) => c.medianPrice), 1);
  const totalListings = categories.reduce((a, c) => a + c.listingCount, 0);

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center justify-between">
          <span>Seat Categories</span>
          <div className="flex items-center gap-2">
            {cached && (
              <span className="text-[10px] text-muted-foreground">cached</span>
            )}
            <button
              onClick={() => load(true)}
              disabled={refreshing}
              className="p-1 rounded hover:bg-muted/50 transition-colors disabled:opacity-50"
              title="Refresh"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 text-muted-foreground ${
                  refreshing ? "animate-spin" : ""
                }`}
              />
            </button>
          </div>
        </CardTitle>
        {!loading && totalListings > 0 && (
          <p className="text-xs text-muted-foreground mt-0.5">
            {totalListings} listings across {categories.length} categories
          </p>
        )}
      </CardHeader>

      <CardContent className="space-y-4">
        {loading ? (
          <>
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </>
        ) : categories.length === 0 ? (
          <p className="text-xs text-muted-foreground text-center py-4">
            No category data available
          </p>
        ) : (
          <>
            {categories.map((cat) => (
              <CategoryRow
                key={cat.categoryName}
                cat={cat}
                maxMedian={maxMedian}
              />
            ))}

            <a
              href={vsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 flex items-center justify-center gap-1.5 w-full py-2 rounded-lg border border-border/50 text-xs text-muted-foreground hover:text-foreground hover:border-border transition-colors"
            >
              Browse all seats on Vivid Seats
              <ExternalLink className="h-3 w-3" />
            </a>

            <p className="text-[10px] text-muted-foreground/50 text-center leading-relaxed">
              {process.env.NEXT_PUBLIC_DEMO_MODE === "true"
                ? "Category data is simulated in demo mode."
                : "Live data from Vivid Seats. Prices update every 2 hours."}
            </p>
          </>
        )}
      </CardContent>
    </Card>
  );
}
