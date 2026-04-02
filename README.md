# World Cup Ticket Intel

AI-powered resale ticket analytics for World Cup 2026. Track prices from StubHub and Vivid Seats, get buy/wait recommendations, set watchlists, and receive Slack alerts.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 14 (App Router) |
| Language | TypeScript |
| Styling | Tailwind CSS |
| Components | shadcn/ui (Radix-based) |
| Charts | Recharts |
| Database | PostgreSQL + Prisma |
| Auth | JWT (jose) + bcryptjs |
| Alerts | Slack Incoming Webhooks |
| AI/Prediction | Rule-based statistical engine |

---

## Quick Start

### 1. Install dependencies

```bash
cd world-cup-ticket-intel
npm install
```

### 2. Set up environment

```bash
cp .env.example .env
```

Edit `.env` with your database credentials. For local development:

```env
DATABASE_URL="postgresql://postgres:password@localhost:5432/worldcup_tickets"
JWT_SECRET="your-long-random-secret"
DEMO_MODE="true"
```

### 3. Start PostgreSQL

```bash
# Using Docker
docker run --name wc-postgres -e POSTGRES_PASSWORD=password -p 5432:5432 -d postgres

# Or use any local PostgreSQL instance
```

### 4. Set up database

```bash
npm run db:push    # Push schema to DB
npm run db:seed    # Seed with 10 World Cup matches + demo data
```

### 5. Start development server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000)

---

## Demo Login

```
Email:    demo@worldcuptickets.ai
Password: demo1234
```

---

## Features

### Match Search
- Search by team name, city/venue, match stage
- Combinable filters
- Clean empty states

### Historical Price Charts
- 7 / 30 / 60 / 90 day views
- Combined and per-source (Vivid Seats vs StubHub) views
- Real data from PostgreSQL aggregates

### AI Price Prediction
- Prediction engine: `lib/services/prediction.ts`
- Inputs: recent price momentum, volatility, time-to-kickoff, cross-source spread, stage importance
- Outputs: predicted price range, confidence score (0–100), recommendation (BUY_NOW / WAIT / MONITOR)
- User risk preference (conservative / balanced / aggressive) adjusts thresholds
- Cached for 6 hours, regenerated on demand

### Trend Indicators
- Consistent algorithm across all matches (`lib/services/trend.ts`)
- Uses linear regression slope on historical median prices
- Labels: RISING / FALLING / STABLE / VOLATILE
- Short-term and long-term components

### Watchlist
- Authenticated users can save/remove matches
- Duplicate prevention via DB constraint
- Persisted in PostgreSQL

### Slack Alerts
- 4 alert types: price target, percent drop, AI buy signal, buy zone entry
- Per-rule cooldown (default 60 min)
- Delivery status tracking (PENDING / DELIVERED / FAILED)
- Rich Slack Block Kit messages

### Data Sources
- **Vivid Seats**: `providers/vividSeats.ts`
- **StubHub**: `providers/stubhub.ts`
- Both use `DEMO_MODE=true` mock data by default
- Replace with live API calls by setting API keys and `DEMO_MODE=false`

---

## Background Jobs

| Script | Purpose | Recommended Schedule |
|---|---|---|
| `npm run job:ingest` | Fetch prices from providers | Every 60 minutes |
| `npm run job:aggregate` | Compute aggregates from snapshots | Every 60 minutes (after ingest) |
| `npm run job:predict` | Refresh AI predictions | Every 6 hours |
| `npm run job:alerts` | Evaluate alert rules + send Slack | Every 15 minutes |

Trigger via cron, Railway cron jobs, GitHub Actions scheduled workflows, or Vercel Cron.

---

## Project Structure

```
world-cup-ticket-intel/
├── app/
│   ├── (auth)/login|register        # Auth pages
│   ├── (dashboard)/dashboard|watchlist|alerts  # Protected pages
│   ├── matches/search|[slug]        # Match search + detail
│   ├── api/                         # Route handlers
│   │   ├── auth/login|register|logout|me
│   │   ├── matches/search|[slug]/history|prediction
│   │   ├── watchlist/
│   │   ├── alerts/[id]
│   │   ├── dashboard/
│   │   └── jobs/ingest|evaluate
│   ├── globals.css
│   └── layout.tsx
├── components/
│   ├── ui/                          # Base UI components
│   ├── charts/PriceHistoryChart     # Recharts wrapper
│   ├── match/                       # MatchCard, SourceComparison, Prediction, AlertConfig
│   └── layout/Navbar, Providers
├── lib/
│   ├── auth.ts                      # JWT + bcrypt helpers
│   ├── db.ts                        # Prisma client singleton
│   ├── utils.ts                     # Formatting, cn, flags
│   └── services/
│       ├── trend.ts                 # Trend calculation
│       ├── prediction.ts            # AI prediction engine
│       ├── alert.ts                 # Alert evaluation
│       └── slack.ts                 # Slack delivery
├── providers/
│   ├── vividSeats.ts
│   └── stubhub.ts
├── jobs/                            # Standalone cron scripts
├── hooks/useAuth.tsx|useWatchlist.ts
├── types/index.ts
└── prisma/
    ├── schema.prisma
    └── seed.ts
```

---

## Environment Variables

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | Yes | PostgreSQL connection string |
| `JWT_SECRET` | Yes | Secret for signing JWTs (min 32 chars) |
| `DEMO_MODE` | No | `true` = use mock data (default: true) |
| `SLACK_WEBHOOK_URL` | No | Default Slack webhook for server-level alerts |
| `NEXT_PUBLIC_APP_URL` | No | Public URL for alert links |
| `VIVID_SEATS_API_KEY` | No | Required for live data |
| `STUBHUB_API_KEY` | No | Required for live data |

---

## Database Reset

```bash
npm run db:reset  # Drop + re-migrate + re-seed
```

---

## AI Prediction Model

The prediction engine is in `lib/services/prediction.ts`. It is rule-based and statistical (no LLM calls required):

1. **Momentum scoring** — linear regression slope on recent prices
2. **Volatility score** — coefficient of variation
3. **Time urgency** — exponential weight as kickoff approaches
4. **Cross-source spread penalty** — reduces confidence when VS and SH diverge significantly
5. **Stage importance multiplier** — finals priced differently from group games
6. **Risk preference** — adjusts BUY/WAIT thresholds (conservative=75%, balanced=60%, aggressive=45%)

To integrate an LLM (Claude, GPT-4), replace the `generatePrediction` function body in `lib/services/prediction.ts` with an API call using the computed inputs as context.

---

## License

MIT
