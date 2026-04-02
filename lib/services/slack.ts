/**
 * Slack notification service.
 * Sends formatted messages via incoming webhooks.
 * Includes deduplication and cooldown enforcement.
 */

import type { AlertType, Recommendation, SlackAlertPayload } from "@/types";
import { formatPrice } from "@/lib/utils";

// ─── Message builders ─────────────────────────

function buildPriceTargetMessage(payload: SlackAlertPayload): object {
  const { matchTitle, currentPrice, targetPrice, matchSlug, appUrl } = payload;

  return {
    blocks: [
      {
        type: "header",
        text: {
          type: "plain_text",
          text: "🎯 Price Target Reached",
          emoji: true,
        },
      },
      {
        type: "section",
        text: {
          type: "mrkdwn",
          text: `*${matchTitle}*\n\nTicket prices have dropped to your target zone.\n\n*Current Price:* ${formatPrice(currentPrice)}\n*Your Target:* ${formatPrice(targetPrice ?? 0)}`,
        },
      },
      {
        type: "actions",
        elements: [
          {
            type: "button",
            text: { type: "plain_text", text: "View Match →", emoji: true },
            url: `${appUrl}/matches/${matchSlug}`,
            style: "primary",
          },
        ],
      },
      buildFooter(),
    ],
  };
}

function buildPercentDropMessage(payload: SlackAlertPayload): object {
  const { matchTitle, currentPrice, percentDrop, matchSlug, appUrl } = payload;

  return {
    blocks: [
      {
        type: "header",
        text: {
          type: "plain_text",
          text: "📉 Price Drop Alert",
          emoji: true,
        },
      },
      {
        type: "section",
        text: {
          type: "mrkdwn",
          text: `*${matchTitle}*\n\nTicket prices have dropped by ${percentDrop?.toFixed(1)}%.\n\n*Current Price:* ${formatPrice(currentPrice)}`,
        },
      },
      {
        type: "actions",
        elements: [
          {
            type: "button",
            text: { type: "plain_text", text: "View Match →", emoji: true },
            url: `${appUrl}/matches/${matchSlug}`,
            style: "primary",
          },
        ],
      },
      buildFooter(),
    ],
  };
}

function buildBuySignalMessage(payload: SlackAlertPayload): object {
  const { matchTitle, currentPrice, recommendation, matchSlug, appUrl } = payload;

  const recLabel =
    recommendation === "BUY_NOW"
      ? "🟢 BUY NOW"
      : recommendation === "MONITOR"
      ? "🟡 MONITOR"
      : "🔴 WAIT";

  return {
    blocks: [
      {
        type: "header",
        text: {
          type: "plain_text",
          text: "🤖 AI Buy Signal",
          emoji: true,
        },
      },
      {
        type: "section",
        text: {
          type: "mrkdwn",
          text: `*${matchTitle}*\n\nOur AI model has updated its recommendation.\n\n*Recommendation:* ${recLabel}\n*Current Price:* ${formatPrice(currentPrice)}`,
        },
      },
      {
        type: "context",
        elements: [
          {
            type: "mrkdwn",
            text: "⚠️ _This is an AI estimate, not financial advice. Prices can change rapidly._",
          },
        ],
      },
      {
        type: "actions",
        elements: [
          {
            type: "button",
            text: { type: "plain_text", text: "View Analysis →", emoji: true },
            url: `${appUrl}/matches/${matchSlug}`,
            style: "primary",
          },
        ],
      },
      buildFooter(),
    ],
  };
}

function buildPriceZoneMessage(payload: SlackAlertPayload): object {
  const { matchTitle, currentPrice, matchSlug, appUrl } = payload;

  return {
    blocks: [
      {
        type: "header",
        text: {
          type: "plain_text",
          text: "🎯 Price Zone Entry",
          emoji: true,
        },
      },
      {
        type: "section",
        text: {
          type: "mrkdwn",
          text: `*${matchTitle}*\n\nTicket prices have entered the predicted buy zone.\n\n*Current Price:* ${formatPrice(currentPrice)}`,
        },
      },
      {
        type: "actions",
        elements: [
          {
            type: "button",
            text: { type: "plain_text", text: "View Match →", emoji: true },
            url: `${appUrl}/matches/${matchSlug}`,
            style: "primary",
          },
        ],
      },
      buildFooter(),
    ],
  };
}

function buildFooter() {
  return {
    type: "context",
    elements: [
      {
        type: "mrkdwn",
        text: `Sent by *GoalLine* · <${process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"}/alerts|Manage Alerts>`,
      },
    ],
  };
}

// ─── Delivery ─────────────────────────────────

export async function sendSlackAlert(
  webhookUrl: string,
  payload: SlackAlertPayload
): Promise<{ success: boolean; error?: string }> {
  let message: object;

  switch (payload.alertType) {
    case "PRICE_TARGET":
      message = buildPriceTargetMessage(payload);
      break;
    case "PERCENT_DROP":
      message = buildPercentDropMessage(payload);
      break;
    case "BUY_SIGNAL":
      message = buildBuySignalMessage(payload);
      break;
    case "PRICE_ZONE_ENTRY":
      message = buildPriceZoneMessage(payload);
      break;
    default:
      message = { text: `Alert for ${payload.matchTitle}` };
  }

  try {
    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(message),
    });

    if (!res.ok) {
      const text = await res.text();
      return { success: false, error: `Slack returned ${res.status}: ${text}` };
    }

    return { success: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown error";
    return { success: false, error: msg };
  }
}

/**
 * Check if an alert is still in cooldown.
 * @param lastTriggeredAt - when alert was last triggered (or null)
 * @param cooldownMinutes - cooldown period
 */
export function isInCooldown(
  lastTriggeredAt: Date | null,
  cooldownMinutes: number
): boolean {
  if (!lastTriggeredAt) return false;
  const now = Date.now();
  const triggeredMs = new Date(lastTriggeredAt).getTime();
  const cooldownMs = cooldownMinutes * 60 * 1000;
  return now - triggeredMs < cooldownMs;
}
