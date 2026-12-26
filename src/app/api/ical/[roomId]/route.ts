import { NextResponse } from "next/server";
import { buildRoomIcalFeed } from "@/lib/ota-sync";

export async function GET(
  _req: Request,
  context: { params: Promise<{ roomId: string }> },
) {
  const { roomId } = await context.params;
  const ics = await buildRoomIcalFeed(roomId);
  if (!ics) {
    return NextResponse.json({ error: "Unknown room category" }, { status: 404 });
  }
  return new NextResponse(ics, {
    status: 200,
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `inline; filename="${roomId}.ics"`,
      "Cache-Control": "no-store",
    },
  });
}
