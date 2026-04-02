"use client";

import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine,
} from "recharts";
import { format } from "date-fns";
import type { CombinedPriceHistory } from "@/types";
import { formatPrice } from "@/lib/utils";

interface PriceHistoryChartProps {
  data: CombinedPriceHistory[];
  showSources?: boolean;
  predictedLow?: number;
  predictedHigh?: number;
}

function CustomTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ name: string; value: number; color: string }>;
  label?: string;
}) {
  if (!active || !payload?.length) return null;

  // label is a raw YYYY-MM-DD string (XAxis dataKey="date")
  let displayLabel = "";
  if (label) {
    try {
      displayLabel = format(new Date(label + "T12:00:00"), "MMM d, yyyy");
    } catch {
      displayLabel = label;
    }
  }

  return (
    <div className="rounded-xl border border-border bg-card p-3 shadow-xl text-sm">
      <p className="font-medium text-foreground mb-2">{displayLabel}</p>
      {payload.map((entry) => (
        <div key={entry.name} className="flex items-center gap-2">
          <div
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: entry.color }}
          />
          <span className="text-muted-foreground">{entry.name}:</span>
          <span className="font-semibold text-foreground">
            {formatPrice(entry.value)}
          </span>
        </div>
      ))}
    </div>
  );
}

export function PriceHistoryChart({
  data,
  showSources = true,
  predictedLow,
  predictedHigh,
}: PriceHistoryChartProps) {
  if (!data || data.length === 0) {
    return (
      <div className="flex h-64 items-center justify-center rounded-xl bg-muted/30 border border-border/50">
        <p className="text-muted-foreground text-sm">No price history available</p>
      </div>
    );
  }

  // Pass data through unchanged — XAxis will use raw date strings and tickFormatter
  const formattedData = data;

  // Calculate y-axis domain with padding
  const allPrices = data
    .flatMap((d) => [
      d.vividSeatsMedian,
      d.stubhubMedian,
      d.combinedMedian,
    ])
    .filter((p): p is number => p !== undefined && p > 0);

  const minP = Math.min(...allPrices);
  const maxP = Math.max(...allPrices);
  const padding = (maxP - minP) * 0.15;
  const yMin = Math.max(0, Math.floor((minP - padding) / 50) * 50);
  const yMax = Math.ceil((maxP + padding) / 50) * 50;

  return (
    <div className="w-full h-72">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart
          data={formattedData}
          margin={{ top: 8, right: 16, left: 8, bottom: 8 }}
        >
          <defs>
            <linearGradient id="vsGrad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#38bdf8" stopOpacity={0.8} />
              <stop offset="100%" stopColor="#0ea5e9" stopOpacity={1} />
            </linearGradient>
            <linearGradient id="shGrad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#a78bfa" stopOpacity={0.8} />
              <stop offset="100%" stopColor="#8b5cf6" stopOpacity={1} />
            </linearGradient>
          </defs>

          <CartesianGrid
            strokeDasharray="3 3"
            stroke="rgba(255,255,255,0.05)"
            vertical={false}
          />

          <XAxis
            dataKey="date"
            tickFormatter={(v: string) => {
              try { return format(new Date(v + "T12:00:00"), "MMM d"); } catch { return v; }
            }}
            tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            interval="preserveStartEnd"
          />

          <YAxis
            tickFormatter={(v) => `$${v}`}
            tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            domain={[yMin, yMax]}
            width={48}
          />

          <Tooltip
            content={<CustomTooltip />}
            cursor={{ stroke: "rgba(255,255,255,0.1)", strokeWidth: 1 }}
          />

          {/* Predicted price zone reference lines */}
          {predictedLow && (
            <ReferenceLine
              y={predictedLow}
              stroke="#34d399"
              strokeDasharray="4 4"
              strokeWidth={1.5}
              label={{
                value: `Target: ${formatPrice(predictedLow)}`,
                fill: "#34d399",
                fontSize: 10,
                position: "insideBottomLeft",
              }}
            />
          )}

          {showSources ? (
            <>
              <Line
                type="monotone"
                dataKey="vividSeatsMedian"
                name="Vivid Seats"
                stroke="#38bdf8"
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 4, fill: "#38bdf8" }}
                connectNulls
              />
              <Line
                type="monotone"
                dataKey="stubhubMedian"
                name="StubHub"
                stroke="#a78bfa"
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 4, fill: "#a78bfa" }}
                connectNulls
              />
            </>
          ) : (
            <Line
              type="monotone"
              dataKey="combinedMedian"
              name="Median Price"
              stroke="#38bdf8"
              strokeWidth={2.5}
              dot={false}
              activeDot={{ r: 5, fill: "#38bdf8" }}
              connectNulls
            />
          )}

          {showSources && (
            <Legend
              wrapperStyle={{
                fontSize: "12px",
                paddingTop: "8px",
                color: "hsl(var(--muted-foreground))",
              }}
            />
          )}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

// Mini sparkline for match cards
export function PriceSparkline({ data }: { data: CombinedPriceHistory[] }) {
  if (!data || data.length < 3) return null;

  const lastN = data.slice(-14);
  const prices = lastN.map((d) => d.combinedMedian ?? d.vividSeatsMedian ?? 0);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const range = max - min || 1;

  const width = 80;
  const height = 30;
  const points = prices
    .map((p, i) => {
      const x = (i / (prices.length - 1)) * width;
      const y = height - ((p - min) / range) * height;
      return `${x},${y}`;
    })
    .join(" ");

  const isRising = prices[prices.length - 1] > prices[0];

  return (
    <svg width={width} height={height} className="opacity-80">
      <polyline
        fill="none"
        stroke={isRising ? "#fb7185" : "#34d399"}
        strokeWidth="1.5"
        points={points}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
