import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getAuthFromRequest, formatUser } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const auth = await getAuthFromRequest(req);
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const user = await db.user.findUnique({ where: { id: auth.sub } });
  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  return NextResponse.json({ user: formatUser(user) });
}

export async function PATCH(req: NextRequest) {
  const auth = await getAuthFromRequest(req);
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const { displayName, slackWebhookUrl, riskPreference } = body;

  const user = await db.user.update({
    where: { id: auth.sub },
    data: {
      ...(displayName !== undefined && { displayName }),
      ...(slackWebhookUrl !== undefined && { slackWebhookUrl }),
      ...(riskPreference !== undefined && { riskPreference }),
    },
  });

  return NextResponse.json({ user: formatUser(user) });
}
