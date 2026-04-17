import { db } from "@/lib/db";
import type { AlertType, Recommendation } from "@/types";

interface EvaluationContext {
  matchId: string;
  currentMedianPrice: number;
  previousMedianPrice: number | null;
  currentRecommendation: Recommendation | null;
  predictedLow: number | null;
  predictedHigh: number | null;
  matchSlug: string;
  matchTitle: string;
}

// ─── Condition checkers ───────────────────────

function checkPriceTarget(ctx: EvaluationContext, targetPrice: number | null): boolean {
  if (!targetPrice) return false;
  return ctx.currentMedianPrice <= targetPrice;
}

function checkPercentDrop(ctx: EvaluationContext, percentDrop: number | null): boolean {
  if (!percentDrop || !ctx.previousMedianPrice) return false;
  const actualDrop =
    ((ctx.previousMedianPrice - ctx.currentMedianPrice) / ctx.previousMedianPrice) * 100;
  return actualDrop >= percentDrop;
}

function checkBuySignal(ctx: EvaluationContext): boolean {
  return ctx.currentRecommendation === "BUY_NOW";
}

function checkPriceZoneEntry(ctx: EvaluationContext): boolean {
  if (!ctx.predictedLow) return false;
  return ctx.currentMedianPrice <= ctx.predictedLow * 1.05;
}

export function isInCooldown(lastTriggeredAt: Date | null, cooldownMinutes: number): boolean {
  if (!lastTriggeredAt) return false;
  const elapsed = (Date.now() - lastTriggeredAt.getTime()) / (1000 * 60);
  return elapsed < cooldownMinutes;
}

// ─── Main evaluator ───────────────────────────

export async function evaluateAlertsForMatch(context: EvaluationContext): Promise<void> {
  const alertRules = await db.alertRule.findMany({
    where: { matchId: context.matchId, enabled: true },
  });

  for (const rule of alertRules) {
    if (isInCooldown(rule.lastTriggeredAt, rule.cooldownMinutes)) continue;

    let conditionMet = false;

    switch (rule.type as AlertType) {
      case "PRICE_TARGET":     conditionMet = checkPriceTarget(context, rule.targetPrice); break;
      case "PERCENT_DROP":     conditionMet = checkPercentDrop(context, rule.percentDrop); break;
      case "BUY_SIGNAL":       conditionMet = checkBuySignal(context); break;
      case "PRICE_ZONE_ENTRY": conditionMet = checkPriceZoneEntry(context); break;
    }

    if (!conditionMet) continue;

    const payload = {
      matchTitle: context.matchTitle,
      alertType: rule.type as AlertType,
      currentPrice: context.currentMedianPrice,
      targetPrice: rule.targetPrice ?? undefined,
      percentDrop: rule.percentDrop ?? undefined,
      recommendation: context.currentRecommendation ?? undefined,
      matchSlug: context.matchSlug,
    };

    await Promise.all([
      db.alertEvent.create({
        data: {
          alertRuleId: rule.id,
          triggeredAt: new Date(),
          payloadJson: payload,
        },
      }),
      db.alertRule.update({
        where: { id: rule.id },
        data: { lastTriggeredAt: new Date() },
      }),
    ]);

    console.log(`Alert triggered: ${rule.type} for ${context.matchTitle} @ $${Math.round(context.currentMedianPrice)}`);
  }
}

export async function runAlertEvaluation(): Promise<void> {
  const matches = await db.match.findMany({
    include: {
      priceAggregates: {
        orderBy: { collectedAt: "desc" },
        take: 2,
        distinct: ["source"],
      },
      predictions: {
        orderBy: { generatedAt: "desc" },
        take: 1,
      },
    },
    where: {
      kickoffAt: { gte: new Date() },
      alertRules: { some: { enabled: true } },
    },
  });

  for (const match of matches) {
    const aggregates = match.priceAggregates;
    if (aggregates.length === 0) continue;

    const currentMedian =
      aggregates.reduce((sum, a) => sum + a.medianPrice, 0) / aggregates.length;

    const latestPrediction = match.predictions[0] ?? null;

    await evaluateAlertsForMatch({
      matchId: match.id,
      currentMedianPrice: currentMedian,
      previousMedianPrice: null,
      currentRecommendation: (latestPrediction?.recommendation as Recommendation) ?? null,
      predictedLow: latestPrediction?.predictedLow ?? null,
      predictedHigh: latestPrediction?.predictedHigh ?? null,
      matchSlug: match.slug,
      matchTitle: `${match.homeTeam} vs ${match.awayTeam}`,
    });
  }
}
