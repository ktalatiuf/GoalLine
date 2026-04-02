import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { format, formatDistanceToNow, differenceInDays } from "date-fns";
import type { TrendDirection, MatchStage } from "@/types";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// ─── Currency ────────────────────────────────

export function formatPrice(amount: number, currency = "USD"): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatPriceShort(amount: number): string {
  if (amount >= 1000) {
    return `$${(amount / 1000).toFixed(1)}k`;
  }
  return formatPrice(amount);
}

// ─── Dates ────────────────────────────────────

export function formatMatchDate(date: string | Date): string {
  return format(new Date(date), "MMM d, yyyy");
}

export function formatMatchDateTime(date: string | Date): string {
  return format(new Date(date), "MMM d, yyyy 'at' h:mm a");
}

export function formatRelativeTime(date: string | Date): string {
  return formatDistanceToNow(new Date(date), { addSuffix: true });
}

export function getDaysUntilKickoff(kickoffAt: string | Date): number {
  return differenceInDays(new Date(kickoffAt), new Date());
}

export function formatDaysUntil(kickoffAt: string | Date): string {
  const days = getDaysUntilKickoff(kickoffAt);
  if (days < 0) return "Match completed";
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  return `${days} days away`;
}

// ─── Match ────────────────────────────────────

export function getMatchTitle(homeTeam: string, awayTeam: string): string {
  return `${homeTeam} vs ${awayTeam}`;
}

export function formatStage(stage: MatchStage): string {
  const labels: Record<MatchStage, string> = {
    GROUP: "Group Stage",
    ROUND_OF_32: "Round of 32",
    ROUND_OF_16: "Round of 16",
    QUARTER_FINAL: "Quarter-Final",
    SEMI_FINAL: "Semi-Final",
    THIRD_PLACE: "Third Place",
    FINAL: "Final",
  };
  return labels[stage] ?? stage;
}

export function stageImportance(stage: MatchStage): number {
  const weights: Record<MatchStage, number> = {
    GROUP: 1,
    ROUND_OF_32: 2,
    ROUND_OF_16: 3,
    QUARTER_FINAL: 4,
    SEMI_FINAL: 5,
    THIRD_PLACE: 5,
    FINAL: 6,
  };
  return weights[stage] ?? 1;
}

// ─── Trend ────────────────────────────────────

export function getTrendColor(trend: TrendDirection): string {
  switch (trend) {
    case "RISING":
      return "text-rose-400";
    case "FALLING":
      return "text-emerald-400";
    case "STABLE":
      return "text-brand-400";
    case "VOLATILE":
      return "text-gold-400";
    default:
      return "text-muted-foreground";
  }
}

export function getTrendBgColor(trend: TrendDirection): string {
  switch (trend) {
    case "RISING":
      return "bg-rose-400/10 text-rose-400 border-rose-400/20";
    case "FALLING":
      return "bg-emerald-400/10 text-emerald-400 border-emerald-400/20";
    case "STABLE":
      return "bg-brand-400/10 text-brand-400 border-brand-400/20";
    case "VOLATILE":
      return "bg-gold-400/10 text-gold-400 border-gold-400/20";
    default:
      return "bg-muted text-muted-foreground";
  }
}

export function getTrendLabel(trend: TrendDirection): string {
  switch (trend) {
    case "RISING":
      return "Rising ↑";
    case "FALLING":
      return "Falling ↓";
    case "STABLE":
      return "Stable →";
    case "VOLATILE":
      return "Volatile ↕";
    default:
      return "Unknown";
  }
}

export function getTrendIcon(trend: TrendDirection): string {
  switch (trend) {
    case "RISING":
      return "↑";
    case "FALLING":
      return "↓";
    case "STABLE":
      return "→";
    case "VOLATILE":
      return "↕";
    default:
      return "—";
  }
}

// ─── Recommendation ──────────────────────────

export function getRecommendationColor(rec: string): string {
  switch (rec) {
    case "BUY_NOW":
      return "text-emerald-400";
    case "WAIT":
      return "text-rose-400";
    case "MONITOR":
      return "text-gold-400";
    default:
      return "text-muted-foreground";
  }
}

export function getRecommendationBg(rec: string): string {
  switch (rec) {
    case "BUY_NOW":
      return "bg-emerald-400/10 text-emerald-400 border-emerald-400/20";
    case "WAIT":
      return "bg-rose-400/10 text-rose-400 border-rose-400/20";
    case "MONITOR":
      return "bg-gold-400/10 text-gold-400 border-gold-400/20";
    default:
      return "bg-muted text-muted-foreground";
  }
}

export function getRecommendationLabel(rec: string): string {
  switch (rec) {
    case "BUY_NOW":
      return "Buy Now";
    case "WAIT":
      return "Wait";
    case "MONITOR":
      return "Monitor";
    default:
      return rec;
  }
}

// ─── Number helpers ──────────────────────────

export function formatPercent(value: number, decimals = 1): string {
  const prefix = value > 0 ? "+" : "";
  return `${prefix}${value.toFixed(decimals)}%`;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

// ─── Misc ─────────────────────────────────────

export function slugify(str: string): string {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function capitalize(str: string): string {
  return str.charAt(0).toUpperCase() + str.slice(1).toLowerCase();
}

export function truncate(str: string, maxLength: number): string {
  if (str.length <= maxLength) return str;
  return str.slice(0, maxLength - 3) + "...";
}

export function getCountryFlag(countryCode: string): string {
  return `https://flagcdn.com/w40/${countryCode.toLowerCase()}.png`;
}

// Team to emoji flag mapping
export const TEAM_FLAGS: Record<string, string> = {
  "United States": "🇺🇸",
  USA: "🇺🇸",
  Brazil: "🇧🇷",
  Argentina: "🇦🇷",
  France: "🇫🇷",
  Germany: "🇩🇪",
  Spain: "🇪🇸",
  England: "🏴󠁧󠁢󠁥󠁮󠁧󠁿",
  Portugal: "🇵🇹",
  Netherlands: "🇳🇱",
  Mexico: "🇲🇽",
  Japan: "🇯🇵",
  Morocco: "🇲🇦",
  "South Korea": "🇰🇷",
  Canada: "🇨🇦",
  Australia: "🇦🇺",
  Croatia: "🇭🇷",
  Uruguay: "🇺🇾",
  Colombia: "🇨🇴",
  Italy: "🇮🇹",
  Belgium: "🇧🇪",
  Poland: "🇵🇱",
  Switzerland: "🇨🇭",
  Denmark: "🇩🇰",
  Serbia: "🇷🇸",
  Senegal: "🇸🇳",
  Ghana: "🇬🇭",
  Ecuador: "🇪🇨",
  Cameroon: "🇨🇲",
  "Saudi Arabia": "🇸🇦",
  Tunisia: "🇹🇳",
  "Costa Rica": "🇨🇷",
  Wales: "🏴󠁧󠁢󠁷󠁬󠁳󠁿",
  Qatar: "🇶🇦",
  "Ivory Coast": "🇨🇮",
  Nigeria: "🇳🇬",
};

export function getTeamFlag(teamName: string): string {
  return TEAM_FLAGS[teamName] ?? "🏳️";
}

// ─── Marketplace search URLs ──────────────────
// Constructs live search links to VividSeats and StubHub.
// These are real search pages — users land on actual listings.

export function getVividSeatsSearchUrl(homeTeam: string, awayTeam: string): string {
  const query = encodeURIComponent(`${homeTeam} vs ${awayTeam} FIFA World Cup 2026`);
  return `https://www.vividseats.com/search?searchTerm=${query}`;
}

export function getStubHubSearchUrl(homeTeam: string, awayTeam: string): string {
  const query = encodeURIComponent(`${homeTeam} ${awayTeam} World Cup 2026`);
  return `https://www.stubhub.com/find/s/?q=${query}`;
}
