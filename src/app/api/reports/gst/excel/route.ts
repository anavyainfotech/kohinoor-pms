import writeExcelFile, { type Row } from "write-excel-file/node";
import { NextRequest } from "next/server";
import { getAdmin } from "@/lib/auth";
import { currentIstMonth, getMonthlyGstReport } from "@/lib/reports";

export const runtime = "nodejs";

const columns = [
  ["Invoice Number", 20], ["Issued Date", 16], ["Booking Number", 18], ["Guest / Company", 28],
  ["GSTIN", 18], ["Supply Type", 12], ["Subtotal (INR)", 16], ["CGST (INR)", 14],
  ["SGST (INR)", 14], ["Total GST (INR)", 16], ["Total (INR)", 16],
] as const;

export async function GET(request: NextRequest) {
  if (!await getAdmin()) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const param = request.nextUrl.searchParams.get("month");
  const month = param && /^\d{4}-\d{2}$/.test(param) ? param : currentIstMonth();
  const report = await getMonthlyGstReport(month);

  const rows: Row[] = [
    columns.map(([value]) => ({ value, type: String, fontWeight: "bold" })),
    ...report.invoices.map((invoice): Row => [
      { value: invoice.invoice_number, type: String },
      { value: new Date(invoice.issued_at).toISOString().slice(0, 10), type: String },
      { value: invoice.booking_number, type: String },
      { value: invoice.company_name || invoice.guest_name || "Guest", type: String },
      { value: invoice.gstin ?? "", type: String },
      { value: invoice.gstin ? "B2B" : "B2C", type: String },
      ...[invoice.subtotal_paise, invoice.cgst_paise, invoice.sgst_paise, invoice.total_gst_paise, invoice.total_paise]
        .map((amount) => ({ value: amount / 100, type: Number, format: "0.00" })),
    ]),
  ];
  const file = await writeExcelFile(rows, {
    sheet: `GST ${month}`,
    columns: columns.map(([, width]) => ({ width })),
  }).toBuffer();

  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="gst-report-${month}.xlsx"`,
      "Cache-Control": "private, no-store",
    },
  });
}
