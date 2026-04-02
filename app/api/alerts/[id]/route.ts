import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getAuthFromRequest } from "@/lib/auth";

// PATCH /api/alerts/[id] — update enabled status or config
export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await getAuthFromRequest(req);
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rule = await db.alertRule.findUnique({ where: { id: params.id } });
  if (!rule || rule.userId !== auth.sub) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const body = await req.json();
  const { enabled, targetPrice, percentDrop, cooldownMinutes } = body;

  const updated = await db.alertRule.update({
    where: { id: params.id },
    data: {
      ...(enabled !== undefined && { enabled }),
      ...(targetPrice !== undefined && { targetPrice }),
      ...(percentDrop !== undefined && { percentDrop }),
      ...(cooldownMinutes !== undefined && { cooldownMinutes }),
    },
  });

  return NextResponse.json({ data: updated });
}

// DELETE /api/alerts/[id]
export async function DELETE(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await getAuthFromRequest(req);
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rule = await db.alertRule.findUnique({ where: { id: params.id } });
  if (!rule || rule.userId !== auth.sub) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  await db.alertRule.delete({ where: { id: params.id } });

  return NextResponse.json({ message: "Alert deleted" });
}
