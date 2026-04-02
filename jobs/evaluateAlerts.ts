/**
 * Background job: Evaluate all alert rules against current market data.
 * Run: npm run job:alerts
 * Schedule: every 15 minutes
 */

import { runAlertEvaluation } from "@/lib/services/alert";
import { db } from "@/lib/db";

async function run() {
  console.log(`[${new Date().toISOString()}] Running alert evaluation...`);
  await runAlertEvaluation();
  console.log("Alert evaluation complete");
  await db.$disconnect();
}

run().catch(console.error);
