"use client";

import { Brain, TrendingDown, TrendingUp, Minus, AlertCircle, RefreshCw } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  formatPrice,
  formatRelativeTime,
  getRecommendationBg,
  getRecommendationLabel,
  getTrendBgColor,
  getTrendLabel,
} from "@/lib/utils";
import type { Prediction } from "@/types";

interface PredictionPanelProps {
  prediction: Prediction | null;
  onRefresh?: () => void;
  loading?: boolean;
}

function ConfidenceBar({ score }: { score: number }) {
  const clampedScore = Math.min(Math.max(score, 0), 100);
  const color =
    clampedScore >= 70
      ? "bg-emerald-400"
      : clampedScore >= 50
      ? "bg-gold-400"
      : "bg-rose-400";

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted-foreground">Confidence</span>
        <span className="font-bold text-foreground">{Math.round(clampedScore)}%</span>
      </div>
      <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-700 ${color}`}
          style={{ width: `${clampedScore}%` }}
        />
      </div>
    </div>
  );
}

export function PredictionPanel({
  prediction,
  onRefresh,
  loading = false,
}: PredictionPanelProps) {
  if (!prediction) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Brain className="h-4 w-4 text-primary" />
            AI Price Prediction
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col items-center justify-center py-8 text-center gap-3">
            <AlertCircle className="h-8 w-8 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">
              No prediction available yet.
            </p>
            {onRefresh && (
              <Button variant="outline" size="sm" onClick={onRefresh}>
                Generate prediction
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    );
  }

  const recBg = getRecommendationBg(prediction.recommendation);
  const trendBg = getTrendBgColor(prediction.trend);

  return (
    <Card className="overflow-hidden">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center justify-between text-base">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/20 border border-primary/30">
              <Brain className="h-3.5 w-3.5 text-primary" />
            </div>
            AI Price Prediction
          </div>
          {onRefresh && (
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={onRefresh}
              disabled={loading}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            </Button>
          )}
        </CardTitle>
      </CardHeader>

      <CardContent className="space-y-5">
        {/* Recommendation + confidence */}
        <div className="flex items-start gap-4">
          <div
            className={`flex-1 rounded-xl border p-4 text-center ${recBg}`}
          >
            <p className="text-xs uppercase tracking-widest opacity-70 mb-1">
              Recommendation
            </p>
            <p className="text-2xl font-bold">
              {getRecommendationLabel(prediction.recommendation)}
            </p>
          </div>

          <div className="flex-1 rounded-xl border border-border p-4 bg-muted/20">
            <ConfidenceBar score={prediction.confidenceScore} />
            <div className="mt-3 pt-3 border-t border-border/50 flex items-center justify-center">
              <Badge variant="outline" className={trendBg}>
                {getTrendLabel(prediction.trend)}
              </Badge>
            </div>
          </div>
        </div>

        {/* Price forecast */}
        {prediction.predictedLow > 0 && (
          <div className="space-y-2">
            <p className="text-xs text-muted-foreground uppercase tracking-wide">
              Price Forecast Range
            </p>
            <div className="flex items-center gap-3">
              <div className="flex-1 text-center">
                <p className="text-[10px] text-emerald-400 uppercase tracking-wide mb-0.5">
                  Predicted Low
                </p>
                <p className="text-xl font-bold text-emerald-400">
                  {formatPrice(prediction.predictedLow)}
                </p>
              </div>
              <div className="h-8 w-px bg-border" />
              <div className="flex-1 text-center">
                <p className="text-[10px] text-muted-foreground uppercase tracking-wide mb-0.5">
                  Current
                </p>
                <p className="text-xl font-bold">
                  {formatPrice(prediction.currentMedian ?? 0)}
                </p>
              </div>
              <div className="h-8 w-px bg-border" />
              <div className="flex-1 text-center">
                <p className="text-[10px] text-rose-400 uppercase tracking-wide mb-0.5">
                  Predicted High
                </p>
                <p className="text-xl font-bold text-rose-400">
                  {formatPrice(prediction.predictedHigh)}
                </p>
              </div>
            </div>

            {/* Visual price bar */}
            <div className="relative h-2 rounded-full bg-muted overflow-visible">
              <div
                className="absolute h-full rounded-full bg-gradient-to-r from-emerald-400/50 to-rose-400/50"
                style={{ left: "10%", right: "10%", width: "80%" }}
              />
              {/* Current price marker */}
              {prediction.currentMedian &&
                prediction.predictedLow > 0 &&
                prediction.predictedHigh > 0 && (
                  <div
                    className="absolute top-1/2 -translate-y-1/2 h-4 w-1 rounded-full bg-foreground shadow-sm"
                    style={{
                      left: `${Math.min(
                        Math.max(
                          ((prediction.currentMedian - prediction.predictedLow) /
                            (prediction.predictedHigh - prediction.predictedLow)) *
                            80 +
                            10,
                          5
                        ),
                        95
                      )}%`,
                    }}
                  />
                )}
            </div>
          </div>
        )}

        {/* Explanation */}
        {prediction.explanation && (
          <div className="rounded-lg bg-muted/30 border border-border/50 p-3">
            <p className="text-xs text-muted-foreground leading-relaxed">
              {prediction.explanation}
            </p>
          </div>
        )}

        {/* Disclaimer + timestamp */}
        <div className="flex items-start gap-2 text-[10px] text-muted-foreground/60">
          <AlertCircle className="h-3 w-3 shrink-0 mt-0.5" />
          <span>
            AI estimates only — not financial advice. Ticket prices can change
            rapidly. Generated {formatRelativeTime(prediction.generatedAt)} ·{" "}
            {prediction.modelVersion}
          </span>
        </div>
      </CardContent>
    </Card>
  );
}
