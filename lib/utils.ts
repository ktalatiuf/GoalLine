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
// Direct production URLs for each match on Vivid Seats.
// Falls back to search when no production URL is available.

const VIVID_SEATS_PRODUCTION_URLS: Record<number, string> = {
  3: "https://www.vividseats.com/world-cup-soccer-tickets-bmo-field-6-12-2026--sports-soccer/production/5080436",
  4: "https://www.vividseats.com/world-cup-soccer-tickets-sofi-stadium-6-12-2026--sports-soccer/production/5080437",
  5: "https://www.vividseats.com/world-cup-soccer-tickets-gillette-stadium-6-13-2026--sports-soccer/production/5080438",
  6: "https://www.vividseats.com/world-cup-soccer-tickets-bc-place-stadium-6-13-2026--sports-soccer/production/5080441",
  7: "https://www.vividseats.com/world-cup-soccer-tickets-metlife-stadium-6-13-2026--sports-soccer/production/5080443",
  8: "https://www.vividseats.com/world-cup-soccer-tickets-levis-stadium-6-13-2026--sports-soccer/production/5080444",
  9: "https://www.vividseats.com/world-cup-soccer-tickets-lincoln-financial-field-6-14-2026--sports-soccer/production/5080446",
  10: "https://www.vividseats.com/world-cup-soccer-tickets-nrg-stadium-6-14-2026--sports-soccer/production/5080447",
  11: "https://www.vividseats.com/world-cup-soccer-tickets-att-stadium-6-14-2026--sports-soccer/production/5080449",
  13: "https://www.vividseats.com/world-cup-soccer-tickets-hard-rock-stadium-6-15-2026--sports-soccer/production/5080453",
  14: "https://www.vividseats.com/world-cup-soccer-tickets-mercedes-benz-stadium-6-15-2026--sports-soccer/production/5080454",
  15: "https://www.vividseats.com/world-cup-soccer-tickets-sofi-stadium-6-15-2026--sports-soccer/production/5080456",
  16: "https://www.vividseats.com/world-cup-soccer-tickets-lumen-field-6-15-2026--sports-soccer/production/5080457",
  17: "https://www.vividseats.com/world-cup-soccer-tickets-metlife-stadium-6-16-2026--sports-soccer/production/5080458",
  18: "https://www.vividseats.com/world-cup-soccer-tickets-gillette-stadium-6-16-2026--sports-soccer/production/5080460",
  19: "https://www.vividseats.com/world-cup-soccer-tickets-geha-field-at-arrowhead-stadium-6-16-2026--sports-soccer/production/5080461",
  20: "https://www.vividseats.com/world-cup-soccer-tickets-levis-stadium-6-16-2026--sports-soccer/production/5080463",
  21: "https://www.vividseats.com/world-cup-soccer-tickets-bmo-field-6-17-2026--sports-soccer/production/5080464",
  22: "https://www.vividseats.com/world-cup-soccer-tickets-att-stadium-6-17-2026--sports-soccer/production/5080466",
  23: "https://www.vividseats.com/world-cup-soccer-tickets-nrg-stadium-6-17-2026--sports-soccer/production/5080468",
  25: "https://www.vividseats.com/world-cup-soccer-tickets-mercedes-benz-stadium-6-18-2026--sports-soccer/production/5080471",
  26: "https://www.vividseats.com/world-cup-soccer-tickets-sofi-stadium-6-18-2026--sports-soccer/production/5080473",
  27: "https://www.vividseats.com/world-cup-soccer-tickets-bc-place-stadium-6-18-2026--sports-soccer/production/5080475",
  29: "https://www.vividseats.com/world-cup-soccer-tickets-lincoln-financial-field-6-19-2026--sports-soccer/production/5080479",
  30: "https://www.vividseats.com/world-cup-soccer-tickets-gillette-stadium-6-19-2026--sports-soccer/production/5080481",
  31: "https://www.vividseats.com/world-cup-soccer-tickets-levis-stadium-6-19-2026--sports-soccer/production/5080482",
  32: "https://www.vividseats.com/world-cup-soccer-tickets-lumen-field-6-19-2026--sports-soccer/production/5080483",
  33: "https://www.vividseats.com/world-cup-soccer-tickets-bmo-field-6-20-2026--sports-soccer/production/5080485",
  34: "https://www.vividseats.com/world-cup-soccer-tickets-geha-field-at-arrowhead-stadium-6-20-2026--sports-soccer/production/5080488",
  36: "https://www.vividseats.com/world-cup-soccer-tickets-nrg-stadium-6-20-2026--sports-soccer/production/5080490",
  37: "https://www.vividseats.com/world-cup-soccer-tickets-hard-rock-stadium-6-21-2026--sports-soccer/production/5080494",
  38: "https://www.vividseats.com/world-cup-soccer-tickets-mercedes-benz-stadium-6-21-2026--sports-soccer/production/5080496",
  39: "https://www.vividseats.com/world-cup-soccer-tickets-sofi-stadium-6-21-2026--sports-soccer/production/5080498",
  40: "https://www.vividseats.com/world-cup-soccer-tickets-bc-place-stadium-6-21-2026--sports-soccer/production/5080499",
  41: "https://www.vividseats.com/world-cup-soccer-tickets-metlife-stadium-6-22-2026--sports-soccer/production/5080500",
  42: "https://www.vividseats.com/world-cup-soccer-tickets-lincoln-financial-field-6-22-2026--sports-soccer/production/5080513",
  43: "https://www.vividseats.com/world-cup-soccer-tickets-att-stadium-6-22-2026--sports-soccer/production/5080516",
  44: "https://www.vividseats.com/world-cup-soccer-tickets-levis-stadium-6-22-2026--sports-soccer/production/5080518",
  45: "https://www.vividseats.com/world-cup-soccer-tickets-gillette-stadium-6-23-2026--sports-soccer/production/5080521",
  46: "https://www.vividseats.com/world-cup-soccer-tickets-bmo-field-6-23-2026--sports-soccer/production/5080525",
  47: "https://www.vividseats.com/world-cup-soccer-tickets-nrg-stadium-6-23-2026--sports-soccer/production/5080529",
  49: "https://www.vividseats.com/world-cup-soccer-tickets-hard-rock-stadium-6-24-2026--sports-soccer/production/5080601",
  50: "https://www.vividseats.com/world-cup-soccer-tickets-mercedes-benz-stadium-6-24-2026--sports-soccer/production/5080602",
  51: "https://www.vividseats.com/world-cup-soccer-tickets-bc-place-stadium-6-24-2026--sports-soccer/production/5080604",
  52: "https://www.vividseats.com/world-cup-soccer-tickets-lumen-field-6-24-2026--sports-soccer/production/5080607",
  55: "https://www.vividseats.com/world-cup-soccer-tickets-lincoln-financial-field-6-25-2026--sports-soccer/production/5080643",
  56: "https://www.vividseats.com/world-cup-soccer-tickets-metlife-stadium-6-25-2026--sports-soccer/production/5080645",
  57: "https://www.vividseats.com/world-cup-soccer-tickets-att-stadium-6-25-2026--sports-soccer/production/5080649",
  58: "https://www.vividseats.com/world-cup-soccer-tickets-geha-field-at-arrowhead-stadium-6-25-2026--sports-soccer/production/5080653",
  59: "https://www.vividseats.com/world-cup-soccer-tickets-sofi-stadium-6-25-2026--sports-soccer/production/5080656",
  60: "https://www.vividseats.com/world-cup-soccer-tickets-levis-stadium-6-25-2026--sports-soccer/production/5080661",
  61: "https://www.vividseats.com/world-cup-soccer-tickets-gillette-stadium-6-26-2026--sports-soccer/production/5080674",
  62: "https://www.vividseats.com/world-cup-soccer-tickets-bmo-field-6-26-2026--sports-soccer/production/5080677",
  63: "https://www.vividseats.com/world-cup-soccer-tickets-lumen-field-6-26-2026--sports-soccer/production/5080680",
  64: "https://www.vividseats.com/world-cup-soccer-tickets-bc-place-stadium-6-26-2026--sports-soccer/production/5080683",
  65: "https://www.vividseats.com/world-cup-soccer-tickets-nrg-stadium-6-26-2026--sports-soccer/production/5080689",
  67: "https://www.vividseats.com/world-cup-soccer-tickets-metlife-stadium-6-27-2026--sports-soccer/production/5080698",
  68: "https://www.vividseats.com/world-cup-soccer-tickets-lincoln-financial-field-6-27-2026--sports-soccer/production/5080700",
  69: "https://www.vividseats.com/world-cup-soccer-tickets-geha-field-at-arrowhead-stadium-6-27-2026--sports-soccer/production/5080707",
  70: "https://www.vividseats.com/world-cup-soccer-tickets-att-stadium-6-27-2026--sports-soccer/production/5080712",
  71: "https://www.vividseats.com/world-cup-soccer-tickets-hard-rock-stadium-6-27-2026--sports-soccer/production/5080718",
  72: "https://www.vividseats.com/world-cup-soccer-tickets-mercedes-benz-stadium-6-27-2026--sports-soccer/production/5080721",
  73: "https://www.vividseats.com/world-cup-soccer-tickets-sofi-stadium-6-28-2026--sports-soccer/production/5080724",
  74: "https://www.vividseats.com/world-cup-soccer-tickets-gillette-stadium-6-29-2026--sports-soccer/production/5080727",
  76: "https://www.vividseats.com/world-cup-soccer-tickets-nrg-stadium-6-29-2026--sports-soccer/production/5080729",
  77: "https://www.vividseats.com/world-cup-soccer-tickets-metlife-stadium-6-30-2026--sports-soccer/production/5080730",
  78: "https://www.vividseats.com/world-cup-soccer-tickets-att-stadium-6-30-2026--sports-soccer/production/5080731",
  80: "https://www.vividseats.com/world-cup-soccer-tickets-mercedes-benz-stadium-7-1-2026--sports-soccer/production/5080828",
  81: "https://www.vividseats.com/world-cup-soccer-tickets-levis-stadium-7-1-2026--sports-soccer/production/5080829",
  82: "https://www.vividseats.com/world-cup-soccer-tickets-lumen-field-7-1-2026--sports-soccer/production/5080832",
  83: "https://www.vividseats.com/world-cup-soccer-tickets-bmo-field-7-2-2026--sports-soccer/production/5080833",
  84: "https://www.vividseats.com/world-cup-soccer-tickets-sofi-stadium-7-2-2026--sports-soccer/production/5080836",
  85: "https://www.vividseats.com/world-cup-soccer-tickets-bc-place-stadium-7-2-2026--sports-soccer/production/5080838",
  86: "https://www.vividseats.com/world-cup-soccer-tickets-hard-rock-stadium-7-3-2026--sports-soccer/production/5080839",
  87: "https://www.vividseats.com/world-cup-soccer-tickets-geha-field-at-arrowhead-stadium-7-3-2026--sports-soccer/production/5080842",
  88: "https://www.vividseats.com/world-cup-soccer-tickets-att-stadium-7-3-2026--sports-soccer/production/5080843",
  89: "https://www.vividseats.com/world-cup-soccer-tickets-lincoln-financial-field-7-4-2026--sports-soccer/production/5080845",
  90: "https://www.vividseats.com/world-cup-soccer-tickets-nrg-stadium-7-4-2026--sports-soccer/production/5080848",
  91: "https://www.vividseats.com/world-cup-soccer-tickets-metlife-stadium-7-5-2026--sports-soccer/production/5080851",
  93: "https://www.vividseats.com/world-cup-soccer-tickets-att-stadium-7-6-2026--sports-soccer/production/5080855",
  94: "https://www.vividseats.com/world-cup-soccer-tickets-lumen-field-7-6-2026--sports-soccer/production/5080857",
  95: "https://www.vividseats.com/world-cup-soccer-tickets-mercedes-benz-stadium-7-7-2026--sports-soccer/production/5080860",
  96: "https://www.vividseats.com/world-cup-soccer-tickets-bc-place-stadium-7-7-2026--sports-soccer/production/5080861",
  97: "https://www.vividseats.com/world-cup-soccer-tickets-gillette-stadium-7-9-2026--sports-soccer/production/5080863",
  98: "https://www.vividseats.com/world-cup-soccer-tickets-sofi-stadium-7-10-2026--sports-soccer/production/5080864",
  99: "https://www.vividseats.com/world-cup-soccer-tickets-hard-rock-stadium-7-11-2026--sports-soccer/production/5080865",
  100: "https://www.vividseats.com/world-cup-soccer-tickets-geha-field-at-arrowhead-stadium-7-11-2026--sports-soccer/production/5080868",
  101: "https://www.vividseats.com/world-cup-soccer-tickets-att-stadium-7-14-2026--sports-soccer/production/5080869",
  102: "https://www.vividseats.com/world-cup-soccer-tickets-mercedes-benz-stadium-7-15-2026--sports-soccer/production/5080871",
  103: "https://www.vividseats.com/world-cup-soccer-tickets-hard-rock-stadium-7-18-2026--sports-soccer/production/5080873",
  104: "https://www.vividseats.com/world-cup-soccer-tickets-hard-rock-stadium-7-19-2026--sports-soccer/production/5080877",
};

export function getVividSeatsSearchUrl(matchNumber: number | null | undefined, homeTeam: string, awayTeam: string): string {
  if (matchNumber && VIVID_SEATS_PRODUCTION_URLS[matchNumber]) {
    return VIVID_SEATS_PRODUCTION_URLS[matchNumber];
  }
  const query = matchNumber
    ? encodeURIComponent(`FIFA World Cup 2026 Match ${matchNumber}`)
    : encodeURIComponent(`${homeTeam} vs ${awayTeam} FIFA World Cup 2026`);
  return `https://www.vividseats.com/search?searchTerm=${query}`;
}
