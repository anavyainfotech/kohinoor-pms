import { createHash, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { currentIstMonth, getMonthlyGstReport } from "@/lib/reports";

export const runtime = "nodejs";

const digest = (value: string) => createHash("sha256").update(value).digest();

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");
  if (!secret || !authHeader || !timingSafeEqual(digest(authHeader), digest(`Bearer ${secret}`))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const month = currentIstMonth();
  const report = await getMonthlyGstReport(month);
  return NextResponse.json({
    ok: true,
    month,
    invoiceCount: report.totals.count,
    totalPaise: report.totals.totalPaise,
  });
}
