import { NextRequest, NextResponse } from "next/server";
import { runAlertEvaluation } from "@/lib/services/alert";

function isAuthorized(req: NextRequest): boolean {
  const token = req.headers.get("x-job-secret");
  return token === (process.env.JOB_SECRET ?? "local-dev-secret");
}

export async function POST(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await runAlertEvaluation();
  return NextResponse.json({ message: "Alert evaluation complete" });
}
