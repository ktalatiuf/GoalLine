"use client";

import { TrendingUp, TrendingDown, Minus, ExternalLink } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  formatPrice,
  formatRelativeTime,
  getVividSeatsSearchUrl,
  getStubHubSearchUrl,
} from "@/lib/utils";

interface SourceData {
  source: "VIVID_SEATS" | "STUBHUB";
  minPrice: number;
  avgPrice: number;
  medianPrice: number;
  maxPrice: number;
  sampleSize: number;
  collectedAt: string;
  completenessStatus: string;
}

interface SourceComparisonCardProps {
  vividSeats?: SourceData | null;
  stubhub?: SourceData | null;
  homeTeam: string;
  awayTeam: string;
}

// Small SVG logo icons — inline so no external image dependency
function VividSeatsIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor">
      <circle cx="12" cy="12" r="10" opacity="0.15" />
      <path d="M8 7l4 10 4-10" strokeWidth="2" stroke="currentColor" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function StubHubIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor">
      <rect x="3" y="6" width="18" height="12" rx="2" opacity="0.15" />
      <path d="M3 10h18M9 6v12" strokeWidth="2" stroke="currentColor" fill="none" strokeLinecap="round" />
    </svg>
  );
}

function SourceColumn({
  data,
  label,
  accentColor,
  searchUrl,
  icon,
}: {
  data: SourceData | null | undefined;
  label: string;
  accentColor: string;
  searchUrl: string;
  icon: React.ReactNode;
}) {
  if (!data) {
    return (
      <div className="flex-1 p-4 rounded-xl bg-muted/30 border border-border/50">
        <div className="flex items-center gap-2 mb-3">
          <div className={`h-2 w-2 rounded-full ${accentColor}`} />
          <span className="font-semibold text-sm">{label}</span>
        </div>
        <p className="text-xs text-muted-foreground">No data available</p>
      </div>
    );
  }

  const completeness = data.completenessStatus;
  const completenessColor =
    completeness === "FULL"
      ? "text-emerald-400"
      : completeness === "PARTIAL"
      ? "text-gold-400"
      : "text-rose-400";

  return (
    <div className="flex-1 p-4 rounded-xl bg-muted/20 border border-border/50 hover:border-border transition-colors">
      {/* Header row: icon + label + link */}
      <div className="flex items-center justify-between mb-3">
        <a
          href={searchUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={`flex items-center gap-1.5 font-semibold text-sm hover:underline group ${accentColor.replace("bg-", "text-").replace("/20", "")}`}
        >
          <span className={`h-4 w-4 ${accentColor.replace("bg-", "text-").replace("/20", "")}`}>
            {icon}
          </span>
          {label}
          <ExternalLink className="h-3 w-3 opacity-0 group-hover:opacity-70 transition-opacity" />
        </a>
        <Badge variant="outline" className={`text-[10px] ${completenessColor}`}>
          {completeness}
        </Badge>
      </div>

      <div className="space-y-2.5">
        <StatRow label="Get-in" value={formatPrice(data.minPrice)} highlight />
        <StatRow label="Median" value={formatPrice(data.medianPrice)} />
        <StatRow label="Average" value={formatPrice(data.avgPrice)} />
        <StatRow label="Max" value={formatPrice(data.maxPrice)} muted />
      </div>

      <div className="mt-3 pt-3 border-t border-border/50 flex items-center justify-between text-[10px] text-muted-foreground">
        <span>{data.sampleSize} listings</span>
        <span>Updated {formatRelativeTime(data.collectedAt)}</span>
      </div>

      {/* CTA link */}
      <a
        href={searchUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-3 flex items-center justify-center gap-1 w-full py-1.5 rounded-lg border border-border/50 text-[11px] text-muted-foreground hover:text-foreground hover:border-border transition-colors"
      >
        View on {label}
        <ExternalLink className="h-3 w-3" />
      </a>
    </div>
  );
}

function StatRow({
  label,
  value,
  highlight,
  muted,
}: {
  label: string;
  value: string;
  highlight?: boolean;
  muted?: boolean;
}) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span
        className={
          highlight
            ? "text-sm font-bold text-foreground"
            : muted
            ? "text-xs text-muted-foreground"
            : "text-sm font-semibold text-foreground"
        }
      >
        {value}
      </span>
    </div>
  );
}

export function SourceComparisonCard({
  vividSeats,
  stubhub,
  homeTeam,
  awayTeam,
}: SourceComparisonCardProps) {
  const vsUrl = getVividSeatsSearchUrl(homeTeam, awayTeam);
  const shUrl = getStubHubSearchUrl(homeTeam, awayTeam);

  // Compute spread if both sources available
  let spreadInfo: {
    amount: number;
    pct: number;
    direction: "higher" | "lower" | "same";
  } | null = null;

  if (vividSeats && stubhub) {
    const diff = stubhub.medianPrice - vividSeats.medianPrice;
    const pct =
      vividSeats.medianPrice === 0
        ? 0
        : (diff / vividSeats.medianPrice) * 100;
    spreadInfo = {
      amount: Math.abs(diff),
      pct: Math.abs(pct),
      direction: diff > 5 ? "higher" : diff < -5 ? "lower" : "same",
    };
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center justify-between flex-wrap gap-2">
          <span>Source Comparison</span>
          <div className="flex items-center gap-3">
            {/* Quick jump links in the header */}
            <a
              href={vsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1 text-xs text-brand-400 hover:underline"
            >
              <VividSeatsIcon className="h-3.5 w-3.5" />
              Vivid Seats
              <ExternalLink className="h-2.5 w-2.5" />
            </a>
            <a
              href={shUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1 text-xs text-violet-400 hover:underline"
            >
              <StubHubIcon className="h-3.5 w-3.5" />
              StubHub
              <ExternalLink className="h-2.5 w-2.5" />
            </a>
          </div>
        </CardTitle>
        {/* Spread summary */}
        {spreadInfo && spreadInfo.direction !== "same" && (
          <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
            StubHub is {formatPrice(spreadInfo.amount)} (
            {spreadInfo.pct.toFixed(1)}%)
            {spreadInfo.direction === "higher" ? (
              <TrendingUp className="h-3 w-3 text-rose-400" />
            ) : (
              <TrendingDown className="h-3 w-3 text-emerald-400" />
            )}
            {spreadInfo.direction} than Vivid Seats
          </p>
        )}
        {spreadInfo && spreadInfo.direction === "same" && (
          <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
            <Minus className="h-3 w-3 text-brand-400" />
            Prices closely aligned across both platforms
          </p>
        )}
      </CardHeader>

      <CardContent>
        <div className="flex gap-3">
          <SourceColumn
            data={vividSeats}
            label="Vivid Seats"
            accentColor="bg-brand-400/20"
            searchUrl={vsUrl}
            icon={<VividSeatsIcon className="h-4 w-4 text-brand-400" />}
          />
          <SourceColumn
            data={stubhub}
            label="StubHub"
            accentColor="bg-violet-400/20"
            searchUrl={shUrl}
            icon={<StubHubIcon className="h-4 w-4 text-violet-400" />}
          />
        </div>

        {/* Demo data notice */}
        <p className="text-[10px] text-muted-foreground/50 text-center mt-3 leading-relaxed">
          Price data is simulated in demo mode. Click &quot;View on&quot; above to see real live listings.
        </p>
      </CardContent>
    </Card>
  );
}
