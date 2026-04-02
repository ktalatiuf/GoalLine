// ─────────────────────────────────────────────
// Shared application types
// ─────────────────────────────────────────────

export type TicketSource = "VIVID_SEATS" | "STUBHUB";
export type MatchStage =
  | "GROUP"
  | "ROUND_OF_32"
  | "ROUND_OF_16"
  | "QUARTER_FINAL"
  | "SEMI_FINAL"
  | "THIRD_PLACE"
  | "FINAL";
export type TrendDirection = "RISING" | "FALLING" | "STABLE" | "VOLATILE";
export type Recommendation = "BUY_NOW" | "WAIT" | "MONITOR";
export type RiskPreference = "CONSERVATIVE" | "BALANCED" | "AGGRESSIVE";
export type AlertType =
  | "PRICE_TARGET"
  | "PERCENT_DROP"
  | "BUY_SIGNAL"
  | "PRICE_ZONE_ENTRY";
export type DataCompleteness = "FULL" | "PARTIAL" | "SPARSE" | "NONE";
export type DeliveryStatus = "PENDING" | "DELIVERED" | "FAILED";

// ─── Match ───────────────────────────────────

export interface Match {
  id: string;
  slug: string;
  homeTeam: string;
  awayTeam: string;
  venue: string;
  city: string;
  country: string;
  kickoffAt: string; // ISO string
  stage: MatchStage;
  groupName?: string | null;
  imageUrl?: string | null;
}

export interface MatchWithPricing extends Match {
  latestAggregate?: SourcePriceAggregate | null;
  trend?: TrendDirection | null;
  minPrice?: number | null;
  medianPrice?: number | null;
}

// ─── Pricing ─────────────────────────────────

export interface SourcePriceAggregate {
  id: string;
  matchId: string;
  source: TicketSource;
  collectedAt: string;
  minPrice: number;
  avgPrice: number;
  medianPrice: number;
  maxPrice: number;
  sampleSize: number;
  completenessStatus: DataCompleteness;
}

export interface PriceHistoryPoint {
  collectedAt: string;
  minPrice: number;
  avgPrice: number;
  medianPrice: number;
  source: TicketSource;
}

export interface CombinedPriceHistory {
  date: string;
  vividSeatsMin?: number;
  vividSeatsMedian?: number;
  stubhubMin?: number;
  stubhubMedian?: number;
  combinedMin?: number;
  combinedMedian?: number;
}

// ─── Prediction ──────────────────────────────

export interface Prediction {
  id: string;
  matchId: string;
  generatedAt: string;
  confidenceScore: number;
  recommendation: Recommendation;
  predictedLow: number;
  predictedHigh: number;
  currentMedian?: number | null;
  trend: TrendDirection;
  explanation?: string | null;
  modelVersion: string;
}

// ─── Watchlist ───────────────────────────────

export interface WatchlistItem {
  id: string;
  userId: string;
  matchId: string;
  createdAt: string;
  match?: Match;
}

// ─── Alerts ──────────────────────────────────

export interface AlertRule {
  id: string;
  userId: string;
  matchId: string;
  type: AlertType;
  targetPrice?: number | null;
  percentDrop?: number | null;
  enabled: boolean;
  cooldownMinutes: number;
  lastTriggeredAt?: string | null;
  createdAt: string;
  match?: Match;
}

export interface AlertEvent {
  id: string;
  alertRuleId: string;
  triggeredAt: string;
  payloadJson: Record<string, unknown>;
  deliveryStatus: DeliveryStatus;
}

// ─── Auth ─────────────────────────────────────

export interface User {
  id: string;
  email: string;
  displayName?: string | null;
  slackWebhookUrl?: string | null;
  riskPreference: RiskPreference;
  createdAt: string;
}

export interface JWTPayload {
  sub: string; // userId
  email: string;
  iat: number;
  exp: number;
}

export interface AuthResponse {
  token: string;
  user: User;
}

// ─── API Responses ────────────────────────────

export interface ApiResponse<T> {
  data?: T;
  error?: string;
  message?: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
}

// ─── Search ───────────────────────────────────

export interface MatchSearchParams {
  team?: string;
  location?: string;
  dateFrom?: string;
  dateTo?: string;
  stage?: MatchStage;
  page?: number;
  pageSize?: number;
}

// ─── Dashboard ───────────────────────────────

export interface DashboardSummary {
  watchlistCount: number;
  activeAlerts: number;
  buySignals: number;
  watchlistMatches: MatchWithPricing[];
  recentAlertEvents: AlertEvent[];
}

// ─── Trend Analysis ──────────────────────────

export interface TrendAnalysis {
  direction: TrendDirection;
  shortTerm: TrendDirection;
  longTerm: TrendDirection;
  percentChange7d: number;
  percentChange24h: number;
  volatility: number;
  dataPoints: number;
}

// ─── Slack ────────────────────────────────────

export interface SlackAlertPayload {
  matchTitle: string;
  alertType: AlertType;
  currentPrice: number;
  targetPrice?: number;
  percentDrop?: number;
  recommendation?: Recommendation;
  matchSlug: string;
  appUrl: string;
}
