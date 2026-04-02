/**
 * Alert evaluation service.
 * Evaluates all enabled alert rules against current market data
 * and triggers Slack delivery when conditions are met.
 */

import { db } from "@/lib/db";
import { sendSlackAlert, isInCooldown } from "./slack";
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

function checkPriceTarget(
  ctx: EvaluationContext,
  targetPrice: number | null
): boolean {
  if (!targetPrice) return false;
  return ctx.currentMedianPrice <= targetPrice;
}

function checkPercentDrop(
  ctx: EvaluationContext,
  percentDrop: number | null
): boolean {
  if (!percentDrop || !ctx.previousMedianPrice) return false;
  const actualDrop =
    ((ctx.previousMedianPrice - ctx.currentMedianPrice) /
      ctx.previousMedianPrice) *
    100;
  return actualDrop >= percentDrop;
}

function checkBuySignal(ctx: EvaluationContext): boolean {
  return ctx.currentRecommendation === "BUY_NOW";
}

function checkPriceZoneEntry(ctx: EvaluationContext): boolean {
  if (!ctx.predictedLow || !ctx.predictedHigh) return false;
  // "Entry" = price is within or below the predicted low range
  return (
    ctx.currentMedianPrice <= ctx.predictedLow * 1.05 // within 5% of predicted low
  );
}

// ─── Main evaluator ───────────────────────────

export async function evaluateAlertsForMatch(
  context: EvaluationContext
): Promise<void> {
  const alertRules = await db.alertRule.findMany({
    where: {
      matchId: context.matchId,
      enabled: true,
    },
    include: {
      user: {
        select: {
          slackWebhookUrl: true,
          email: true,
        },
      },
    },
  });

  for (const rule of alertRules) {
    // Skip if in cooldown
    if (isInCooldown(rule.lastTriggeredAt, rule.cooldownMinutes)) {
      continue;
    }

    let conditionMet = false;

    switch (rule.type as AlertType) {
      case "PRICE_TARGET":
        conditionMet = checkPriceTarget(context, rule.targetPrice);
        break;
      case "PERCENT_DROP":
        conditionMet = checkPercentDrop(context, rule.percentDrop);
        break;
      case "BUY_SIGNAL":
        conditionMet = checkBuySignal(context);
        break;
      case "PRICE_ZONE_ENTRY":
        conditionMet = checkPriceZoneEntry(context);
        break;
    }

    if (!conditionMet) continue;

    // Build payload
    const payload = {
      matchTitle: context.matchTitle,
      alertType: rule.type as AlertType,
      currentPrice: context.currentMedianPrice,
      targetPrice: rule.targetPrice ?? undefined,
      percentDrop: rule.percentDrop ?? undefined,
      recommendation: context.currentRecommendation ?? undefined,
      matchSlug: context.matchSlug,
      appUrl: process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
    };

    // Record event as PENDING
    const event = await db.alertEvent.create({
      data: {
        alertRuleId: rule.id,
        triggeredAt: new Date(),
        payloadJson: payload,
        deliveryStatus: "PENDING",
      },
    });

    // Deliver via Slack
    const webhookUrl = rule.user.slackWebhookUrl;
    let deliveryStatus: "DELIVERED" | "FAILED" = "FAILED";

    if (webhookUrl) {
      const result = await sendSlackAlert(webhookUrl, payload);
      deliveryStatus = result.success ? "DELIVERED" : "FAILED";

      if (!result.success) {
        console.error(`Slack delivery failed for rule ${rule.id}: ${result.error}`);
      }
    } else {
      console.warn(
        `Alert rule ${rule.id} triggered but user has no Slack webhook configured`
      );
      deliveryStatus = "FAILED";
    }

    // Update event and rule
    await Promise.all([
      db.alertEvent.update({
        where: { id: event.id },
        data: { deliveryStatus },
      }),
      db.alertRule.update({
        where: { id: rule.id },
        data: { lastTriggeredAt: new Date() },
      }),
    ]);
  }
}

/**
 * Run alert evaluation across all matches with recent data.
 */
export async function runAlertEvaluation(): Promise<void> {
  // Get all matches with recent aggregates
  const matches = await db.match.findMany({
    include: {
      priceAggregates: {
        orderBy: { collectedAt: "desc" },
        take: 2, // latest + previous
        distinct: ["source"],
      },
      predictions: {
        orderBy: { generatedAt: "desc" },
        take: 1,
      },
    },
    where: {
      kickoffAt: { gte: new Date() }, // only upcoming matches
      alertRules: { some: { enabled: true } },
    },
  });

  for (const match of matches) {
    const aggregates = match.priceAggregates;
    if (aggregates.length === 0) continue;

    // Compute combined current median
    const latestAggregates = aggregates.slice(0, 2);
    const currentMedian =
      latestAggregates.reduce((sum, a) => sum + a.medianPrice, 0) /
      latestAggregates.length;

    // Previous aggregate for percent drop calculation
    const olderAggregates = aggregates.slice(2, 4);
    const previousMedian =
      olderAggregates.length > 0
        ? olderAggregates.reduce((sum, a) => sum + a.medianPrice, 0) /
          olderAggregates.length
        : null;

    const latestPrediction = match.predictions[0] ?? null;

    const context: EvaluationContext = {
      matchId: match.id,
      currentMedianPrice: currentMedian,
      previousMedianPrice: previousMedian,
      currentRecommendation: latestPrediction?.recommendation as Recommendation ?? null,
      predictedLow: latestPrediction?.predictedLow ?? null,
      predictedHigh: latestPrediction?.predictedHigh ?? null,
      matchSlug: match.slug,
      matchTitle: `${match.homeTeam} vs ${match.awayTeam}`,
    };

    await evaluateAlertsForMatch(context);
  }
}
