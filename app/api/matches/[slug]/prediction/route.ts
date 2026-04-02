import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { generatePrediction } from "@/lib/services/prediction";
import { getAuthFromRequest } from "@/lib/auth";
import type { RiskPreference } from "@/types";

export async function GET(
  req: NextRequest,
  { params }: { params: { slug: string } }
) {
  try {
    // Get user risk preference if authenticated
    let riskPreference: RiskPreference = "BALANCED";
    const auth = await getAuthFromRequest(req);
    if (auth) {
      const user = await db.user.findUnique({
        where: { id: auth.sub },
        select: { riskPreference: true },
      });
      riskPreference = (user?.riskPreference as RiskPreference) ?? "BALANCED";
    }

    const match = await db.match.findUnique({
      where: { slug: params.slug },
      include: {
        priceAggregates: {
          orderBy: { collectedAt: "desc" },
          take: 60,
        },
        predictions: {
          orderBy: { generatedAt: "desc" },
          take: 1,
        },
      },
    });

    if (!match) {
      return NextResponse.json({ error: "Match not found" }, { status: 404 });
    }

    // Use cached prediction if less than 6 hours old and no risk override
    const cached = match.predictions[0];
    const sixHoursAgo = new Date(Date.now() - 6 * 60 * 60 * 1000);
    if (
      cached &&
      new Date(cached.generatedAt) > sixHoursAgo &&
      riskPreference === "BALANCED"
    ) {
      return NextResponse.json({
        data: {
          ...cached,
          generatedAt: cached.generatedAt.toISOString(),
          cached: true,
        },
      });
    }

    // Generate fresh prediction
    const input = {
      matchId: match.id,
      kickoffAt: match.kickoffAt,
      stage: match.stage as Parameters<typeof generatePrediction>[0]["stage"],
      recentAggregates: match.priceAggregates.map((a) => ({
        collectedAt: a.collectedAt,
        minPrice: a.minPrice,
        avgPrice: a.avgPrice,
        medianPrice: a.medianPrice,
        maxPrice: a.maxPrice,
        source: a.source,
        sampleSize: a.sampleSize,
      })),
      riskPreference,
    };

    const prediction = generatePrediction(input);

    // Persist
    const saved = await db.prediction.create({
      data: {
        matchId: match.id,
        generatedAt: new Date(),
        confidenceScore: prediction.confidenceScore,
        recommendation: prediction.recommendation,
        predictedLow: prediction.predictedLow,
        predictedHigh: prediction.predictedHigh,
        currentMedian: prediction.currentMedian,
        trend: prediction.trend,
        explanation: prediction.explanation,
        modelVersion: prediction.modelVersion,
      },
    });

    return NextResponse.json({
      data: {
        ...saved,
        generatedAt: saved.generatedAt.toISOString(),
        cached: false,
      },
    });
  } catch (err) {
    console.error("Prediction error:", err);
    return NextResponse.json(
      { error: "Failed to generate prediction" },
      { status: 500 }
    );
  }
}
