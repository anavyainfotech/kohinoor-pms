import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { readLimitedBody } from "@/lib/request-body";
import { getAdmin } from "@/lib/auth";
import { getFrontDesk } from "@/lib/front-desk";
import { listHousekeepingRooms } from "@/lib/housekeeping";
import { currentIstMonth, getMonthlyGstReport } from "@/lib/reports";

export const runtime = "nodejs";

const messageSchema = z.object({ message: z.string().trim().min(1).max(500) });
const currency = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });

export async function POST(request: NextRequest) {
  if (!await getAdmin()) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await readLimitedBody(request, 4096).catch(() => null);
  const input = messageSchema.safeParse(await body?.json().catch(() => null));
  if (!input.success) return NextResponse.json({ error: "Enter a question up to 500 characters." }, { status: 400 });
  const message = input.data.message.toLowerCase();

  try {
    if (/\b(gst|revenue|invoice|invoices)\b/.test(message)) {
      const report = await getMonthlyGstReport(currentIstMonth());
      return NextResponse.json({
        reply: `This month: ${report.totals.count} invoices, ${currency.format(report.totals.totalPaise / 100)} invoiced, and ${currency.format(report.totals.totalGstPaise / 100)} GST.`,
      });
    }
    if (/\b(clean|dirty|housekeeping|inspected)\b/.test(message)) {
      const rooms = await listHousekeepingRooms();
      const dirty = rooms.filter((room) => room.status === "DIRTY").length;
      return NextResponse.json({ reply: `Housekeeping: ${dirty} dirty rooms, ${rooms.length - dirty} clean or inspected.` });
    }
    if (/\b(room|rooms|availability|available|occupancy|arrivals?|departures?|check.?in|check.?out|bookings?)\b/.test(message)) {
      const desk = await getFrontDesk();
      const available = desk.availability.reduce((total, room) => total + room.available, 0);
      return NextResponse.json({
        reply: `Today: ${desk.arrivals.length} arrivals, ${desk.departures.length} departures, ${desk.ongoing.length} ongoing stays, and ${available} rooms available tonight.`,
      });
    }
    return NextResponse.json({
      reply: "Ask about today's arrivals, departures, room availability, housekeeping or this month's GST. Open Reservations or Billing for guest details and changes.",
    });
  } catch {
    return NextResponse.json({ error: "Unable to read the PMS summary. Try again." }, { status: 503 });
  }
}
