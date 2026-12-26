import { NextResponse } from "next/server";
import { ingestBookingComEmail } from "@/lib/ota-sync";

export async function POST(req: Request) {
  const secret = process.env.OTA_WEBHOOK_SECRET || process.env.CRON_SECRET;
  if (secret) {
    const url = new URL(req.url);
    const token = req.headers.get("x-webhook-secret") || url.searchParams.get("secret");
    if (token !== secret) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  const body = (await req.json().catch(() => ({}))) as {
    bookingNumber?: string;
    guestName?: string;
    guestPhone?: string;
    guestEmail?: string;
    checkIn?: string;
    checkOut?: string;
    roomId?: string;
    roomTitle?: string;
    totalAmount?: number;
    subject?: string;
    text?: string;
  };

  const result = await ingestBookingComEmail(body);
  if ("error" in result) {
    return NextResponse.json(result, { status: 400 });
  }
  return NextResponse.json(result);
}
