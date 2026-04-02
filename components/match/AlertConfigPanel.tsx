"use client";

import { useState } from "react";
import { Bell, BellOff, Plus, Trash2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/hooks/useAuth";
import type { AlertRule, AlertType } from "@/types";

interface AlertConfigPanelProps {
  matchId: string;
  matchTitle: string;
  currentPrice?: number;
  alertRules: AlertRule[];
  onRuleCreated: () => void;
  onRuleDeleted: (id: string) => void;
  onRuleToggled: (id: string, enabled: boolean) => void;
}

const ALERT_TYPE_LABELS: Record<AlertType, string> = {
  PRICE_TARGET: "Price Target",
  PERCENT_DROP: "Price Drop %",
  BUY_SIGNAL: "AI Buy Signal",
  PRICE_ZONE_ENTRY: "Buy Zone Entry",
};

const ALERT_TYPE_DESCRIPTIONS: Record<AlertType, string> = {
  PRICE_TARGET: "Alert when median price reaches your target",
  PERCENT_DROP: "Alert when price drops by a percentage",
  BUY_SIGNAL: "Alert when AI recommends buying",
  PRICE_ZONE_ENTRY: "Alert when price enters predicted buy zone",
};

export function AlertConfigPanel({
  matchId,
  matchTitle,
  currentPrice,
  alertRules,
  onRuleCreated,
  onRuleDeleted,
  onRuleToggled,
}: AlertConfigPanelProps) {
  const { user } = useAuth();
  const [showForm, setShowForm] = useState(false);
  const [creating, setCreating] = useState(false);
  const [alertType, setAlertType] = useState<AlertType>("PRICE_TARGET");
  const [targetPrice, setTargetPrice] = useState(
    currentPrice ? Math.round(currentPrice * 0.85).toString() : ""
  );
  const [percentDrop, setPercentDrop] = useState("10");
  const [error, setError] = useState("");

  if (!user) {
    return (
      <Card>
        <CardContent className="py-6">
          <div className="flex flex-col items-center gap-3 text-center">
            <Bell className="h-8 w-8 text-muted-foreground" />
            <div>
              <p className="text-sm font-medium">Sign in to set alerts</p>
              <p className="text-xs text-muted-foreground mt-1">
                Get notified when prices drop or match your target
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  async function createAlert() {
    setCreating(true);
    setError("");

    try {
      const body: Record<string, unknown> = {
        matchId,
        type: alertType,
        cooldownMinutes: 60,
      };

      if (alertType === "PRICE_TARGET") {
        body.targetPrice = parseFloat(targetPrice);
      } else if (alertType === "PERCENT_DROP") {
        body.percentDrop = parseFloat(percentDrop);
      }

      const res = await fetch("/api/alerts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error ?? "Failed to create alert");
      }

      setShowForm(false);
      onRuleCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed");
    } finally {
      setCreating(false);
    }
  }

  async function deleteAlert(id: string) {
    await fetch(`/api/alerts/${id}`, { method: "DELETE" });
    onRuleDeleted(id);
  }

  async function toggleAlert(id: string, enabled: boolean) {
    await fetch(`/api/alerts/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled }),
    });
    onRuleToggled(id, enabled);
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center justify-between text-base">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-primary" />
            Price Alerts
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowForm(!showForm)}
            className="h-7 text-xs"
          >
            <Plus className="h-3 w-3" />
            Add alert
          </Button>
        </CardTitle>
      </CardHeader>

      <CardContent className="space-y-3">
        {/* Create form */}
        {showForm && (
          <div className="rounded-xl border border-border/80 bg-muted/20 p-4 space-y-4">
            <p className="text-xs font-medium text-foreground">New alert for {matchTitle}</p>

            {/* Alert type selector */}
            <div className="space-y-1.5">
              <Label className="text-xs">Alert Type</Label>
              <div className="grid grid-cols-2 gap-2">
                {(Object.keys(ALERT_TYPE_LABELS) as AlertType[]).map((type) => (
                  <button
                    key={type}
                    onClick={() => setAlertType(type)}
                    className={`text-left p-2.5 rounded-lg border text-xs transition-colors ${
                      alertType === type
                        ? "border-primary/50 bg-primary/10 text-primary"
                        : "border-border hover:border-border/80 text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <div className="font-medium">{ALERT_TYPE_LABELS[type]}</div>
                    <div className="text-[10px] opacity-70 mt-0.5 leading-relaxed">
                      {ALERT_TYPE_DESCRIPTIONS[type]}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Type-specific inputs */}
            {alertType === "PRICE_TARGET" && (
              <div className="space-y-1.5">
                <Label className="text-xs">Target Price ($)</Label>
                <Input
                  type="number"
                  value={targetPrice}
                  onChange={(e) => setTargetPrice(e.target.value)}
                  placeholder="e.g. 299"
                  className="h-8 text-sm"
                />
                {currentPrice && (
                  <p className="text-[10px] text-muted-foreground">
                    Current median: ${Math.round(currentPrice)}
                  </p>
                )}
              </div>
            )}

            {alertType === "PERCENT_DROP" && (
              <div className="space-y-1.5">
                <Label className="text-xs">Drop Percentage (%)</Label>
                <Input
                  type="number"
                  value={percentDrop}
                  onChange={(e) => setPercentDrop(e.target.value)}
                  placeholder="e.g. 10"
                  min="1"
                  max="50"
                  className="h-8 text-sm"
                />
              </div>
            )}

            {error && (
              <p className="text-xs text-destructive">{error}</p>
            )}

            <div className="flex gap-2">
              <Button
                size="sm"
                className="flex-1 h-8 text-xs"
                onClick={createAlert}
                disabled={creating}
              >
                {creating ? "Creating..." : "Create Alert"}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="h-8 text-xs"
                onClick={() => setShowForm(false)}
              >
                Cancel
              </Button>
            </div>
          </div>
        )}

        {/* Existing rules */}
        {alertRules.length === 0 && !showForm && (
          <div className="flex flex-col items-center gap-2 py-6 text-center">
            <BellOff className="h-6 w-6 text-muted-foreground" />
            <p className="text-xs text-muted-foreground">
              No alerts configured for this match
            </p>
          </div>
        )}

        {alertRules.map((rule) => (
          <div
            key={rule.id}
            className="flex items-center justify-between gap-3 p-3 rounded-lg border border-border/50 bg-muted/10"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 mb-0.5">
                <Badge variant={rule.enabled ? "default" : "secondary"} className="text-[10px]">
                  {ALERT_TYPE_LABELS[rule.type as AlertType]}
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                {rule.type === "PRICE_TARGET" && rule.targetPrice
                  ? `When price ≤ $${rule.targetPrice}`
                  : rule.type === "PERCENT_DROP" && rule.percentDrop
                  ? `When price drops ≥ ${rule.percentDrop}%`
                  : ALERT_TYPE_DESCRIPTIONS[rule.type as AlertType]}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Switch
                checked={rule.enabled}
                onCheckedChange={(v) => toggleAlert(rule.id, v)}
              />
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-muted-foreground hover:text-destructive"
                onClick={() => deleteAlert(rule.id)}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        ))}

        <p className="text-[10px] text-muted-foreground/60 text-center pt-1">
          Alerts delivered to your configured Slack webhook
        </p>
      </CardContent>
    </Card>
  );
}
