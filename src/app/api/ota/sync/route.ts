import { NextResponse } from "next/server";
import { syncBookingComIcal } from "@/lib/ota-sync";

export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET || process.env.OTA_WEBHOOK_SECRET;
  const authHeader = req.headers.get("authorization");
  if (secret && authHeader && authHeader !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as { roomId?: string };
  const results = await syncBookingComIcal(body.roomId);
  return NextResponse.json({ ok: true, results });
}
