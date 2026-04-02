"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Bell,
  BellOff,
  CheckCircle2,
  XCircle,
  Clock,
  Trash2,
  Settings2,
  Plus,
  ExternalLink,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Navbar } from "@/components/layout/Navbar";
import { useAuth } from "@/hooks/useAuth";
import {
  formatPrice,
  formatRelativeTime,
  formatMatchDate,
  getTeamFlag,
} from "@/lib/utils";
import type { AlertType } from "@/types";

interface AlertRuleWithMatch {
  id: string;
  matchId: string;
  type: AlertType;
  targetPrice?: number | null;
  percentDrop?: number | null;
  enabled: boolean;
  cooldownMinutes: number;
  lastTriggeredAt?: string | null;
  createdAt: string;
  match: {
    id: string;
    slug: string;
    homeTeam: string;
    awayTeam: string;
    kickoffAt: string;
    stage: string;
  };
  recentEvents: Array<{
    id: string;
    triggeredAt: string;
    deliveryStatus: string;
  }>;
}

const ALERT_TYPE_LABELS: Record<AlertType, string> = {
  PRICE_TARGET: "Price Target",
  PERCENT_DROP: "Price Drop",
  BUY_SIGNAL: "AI Buy Signal",
  PRICE_ZONE_ENTRY: "Buy Zone Entry",
};

export default function AlertsPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [rules, setRules] = useState<AlertRuleWithMatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [slackWebhook, setSlackWebhook] = useState("");
  const [savingWebhook, setSavingWebhook] = useState(false);
  const [webhookSaved, setWebhookSaved] = useState(false);

  useEffect(() => {
    if (!authLoading && !user) {
      router.push("/login");
    }
    if (user) {
      setSlackWebhook(user.slackWebhookUrl ?? "");
    }
  }, [user, authLoading, router]);

  useEffect(() => {
    if (!user) return;
    loadAlerts();
  }, [user]);

  async function loadAlerts() {
    setLoading(true);
    try {
      const res = await fetch("/api/alerts");
      const data = await res.json();
      setRules(data.data ?? []);
    } catch {
      setRules([]);
    } finally {
      setLoading(false);
    }
  }

  async function toggleRule(id: string, enabled: boolean) {
    await fetch(`/api/alerts/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled }),
    });
    setRules((prev) =>
      prev.map((r) => (r.id === id ? { ...r, enabled } : r))
    );
  }

  async function deleteRule(id: string) {
    await fetch(`/api/alerts/${id}`, { method: "DELETE" });
    setRules((prev) => prev.filter((r) => r.id !== id));
  }

  async function saveWebhook() {
    setSavingWebhook(true);
    try {
      await fetch("/api/auth/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slackWebhookUrl: slackWebhook || null }),
      });
      setWebhookSaved(true);
      setTimeout(() => setWebhookSaved(false), 3000);
    } finally {
      setSavingWebhook(false);
    }
  }

  if (authLoading || !user) return null;

  const activeCount = rules.filter((r) => r.enabled).length;

  return (
    <div className="min-h-screen bg-background">
      <Navbar />

      <div className="container mx-auto px-4 py-8 max-w-4xl">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <Bell className="h-6 w-6 text-primary" />
              Price Alerts
            </h1>
            <p className="text-muted-foreground text-sm mt-1">
              {activeCount} active alert{activeCount !== 1 ? "s" : ""}
            </p>
          </div>
          <Button variant="outline" size="sm" asChild>
            <Link href="/matches/search">
              <Plus className="h-4 w-4" /> Add alert
            </Link>
          </Button>
        </div>

        {/* Slack webhook config */}
        <Card className="mb-6">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Settings2 className="h-4 w-4 text-primary" />
              Slack Delivery
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground mb-3">
              Paste your Slack Incoming Webhook URL to receive alerts.{" "}
              <a
                href="https://api.slack.com/messaging/webhooks"
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary hover:underline inline-flex items-center gap-0.5"
              >
                How to create one
                <ExternalLink className="h-3 w-3" />
              </a>
            </p>
            <div className="flex gap-2">
              <input
                type="url"
                value={slackWebhook}
                onChange={(e) => setSlackWebhook(e.target.value)}
                placeholder="https://hooks.slack.com/services/..."
                className="flex-1 h-9 rounded-lg border border-input bg-muted/50 px-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
              />
              <Button size="sm" onClick={saveWebhook} disabled={savingWebhook}>
                {webhookSaved ? "Saved ✓" : savingWebhook ? "Saving..." : "Save"}
              </Button>
            </div>
            {!user.slackWebhookUrl && (
              <p className="text-xs text-gold-400 mt-2">
                ⚠ No webhook configured — alerts will be logged but not delivered
              </p>
            )}
          </CardContent>
        </Card>

        {/* Alert rules */}
        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-24 w-full rounded-xl" />
            ))}
          </div>
        ) : rules.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center gap-4">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-muted/30 border border-border">
              <BellOff className="h-8 w-8 text-muted-foreground/40" />
            </div>
            <div>
              <p className="font-semibold text-lg">No alerts configured</p>
              <p className="text-muted-foreground text-sm mt-1 max-w-xs">
                Open any match detail page to configure price alerts
              </p>
            </div>
            <Button asChild>
              <Link href="/matches/search">Browse matches</Link>
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            {rules.map((rule) => {
              const lastEvent = rule.recentEvents[0];

              return (
                <Card key={rule.id} className={rule.enabled ? "" : "opacity-60"}>
                  <CardContent className="p-4">
                    <div className="flex items-start gap-3">
                      {/* Match info */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <Link
                            href={`/matches/${rule.match.slug}`}
                            className="font-semibold text-sm hover:text-primary transition-colors"
                          >
                            {getTeamFlag(rule.match.homeTeam)}{" "}
                            {rule.match.homeTeam} vs {rule.match.awayTeam}{" "}
                            {getTeamFlag(rule.match.awayTeam)}
                          </Link>
                          <Badge variant="secondary" className="text-[10px]">
                            {ALERT_TYPE_LABELS[rule.type]}
                          </Badge>
                        </div>

                        <p className="text-xs text-muted-foreground mb-2">
                          {rule.type === "PRICE_TARGET" && rule.targetPrice
                            ? `Alert when price ≤ ${formatPrice(rule.targetPrice)}`
                            : rule.type === "PERCENT_DROP" && rule.percentDrop
                            ? `Alert when price drops ≥ ${rule.percentDrop}%`
                            : rule.type === "BUY_SIGNAL"
                            ? "Alert when AI recommends buying"
                            : "Alert when price enters buy zone"}
                          {" · "}
                          {formatMatchDate(rule.match.kickoffAt)}
                        </p>

                        <div className="flex items-center gap-3 text-[10px] text-muted-foreground">
                          <div className="flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            {rule.cooldownMinutes}min cooldown
                          </div>
                          {rule.lastTriggeredAt && (
                            <div className="flex items-center gap-1">
                              <Bell className="h-3 w-3" />
                              Last triggered{" "}
                              {formatRelativeTime(rule.lastTriggeredAt)}
                            </div>
                          )}
                          {lastEvent && (
                            <div
                              className={`flex items-center gap-1 ${
                                lastEvent.deliveryStatus === "DELIVERED"
                                  ? "text-emerald-400"
                                  : "text-rose-400"
                              }`}
                            >
                              {lastEvent.deliveryStatus === "DELIVERED" ? (
                                <CheckCircle2 className="h-3 w-3" />
                              ) : (
                                <XCircle className="h-3 w-3" />
                              )}
                              {lastEvent.deliveryStatus === "DELIVERED"
                                ? "Delivered"
                                : "Failed"}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="flex items-center gap-2 shrink-0">
                        <Switch
                          checked={rule.enabled}
                          onCheckedChange={(v) => toggleRule(rule.id, v)}
                        />
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-muted-foreground hover:text-destructive"
                          onClick={() => deleteRule(rule.id)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
