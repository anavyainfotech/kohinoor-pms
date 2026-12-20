import { NextRequest } from "next/server";
import { getAdmin } from "@/lib/auth";
import { currentIstMonth, getMonthlyGstReport } from "@/lib/reports";

const dateFmt = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeZone: "Asia/Kolkata",
});

function esc(value: string | number | null | undefined): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function rupees(paise: number): string {
  return (paise / 100).toFixed(2);
}

export async function GET(request: NextRequest) {
  if (!await getAdmin()) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const param = request.nextUrl.searchParams.get("month");
  const month = param && /^\d{4}-\d{2}$/.test(param) ? param : currentIstMonth();

  const report = await getMonthlyGstReport(month);

  const rowsHtml = report.invoices
    .map(
      (inv) => `<tr>
        <td>${esc(inv.invoice_number)}</td>
        <td>${esc(dateFmt.format(new Date(inv.issued_at)))}</td>
        <td>${esc(inv.booking_number)}</td>
        <td>${esc(inv.company_name || inv.guest_name || "Guest")}</td>
        <td>${esc(inv.gstin ?? "")}</td>
        <td>${inv.gstin ? "B2B" : "B2C"}</td>
        <td>${rupees(inv.subtotal_paise)}</td>
        <td>${rupees(inv.cgst_paise)}</td>
        <td>${rupees(inv.sgst_paise)}</td>
        <td>${rupees(inv.total_gst_paise)}</td>
        <td>${rupees(inv.total_paise)}</td>
      </tr>`,
    )
    .join("");

  const html = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8" /></head>
<body>
  <table border="1">
    <thead>
      <tr>
        <th>Invoice Number</th>
        <th>Issued Date</th>
        <th>Booking Number</th>
        <th>Guest / Company</th>
        <th>GSTIN</th>
        <th>Supply Type</th>
        <th>Subtotal (INR)</th>
        <th>CGST (INR)</th>
        <th>SGST (INR)</th>
        <th>Total GST (INR)</th>
        <th>Invoice Total (INR)</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
    </tbody>
    <tfoot>
      <tr>
        <th colspan="6">Total (${report.totals.count} invoices)</th>
        <th>${rupees(report.totals.subtotalPaise)}</th>
        <th>${rupees(report.totals.cgstPaise)}</th>
        <th>${rupees(report.totals.sgstPaise)}</th>
        <th>${rupees(report.totals.totalGstPaise)}</th>
        <th>${rupees(report.totals.totalPaise)}</th>
      </tr>
    </tfoot>
  </table>
</body>
</html>`;

  return new Response(html, {
    headers: {
      "Content-Type": "application/vnd.ms-excel; charset=utf-8",
      "Content-Disposition": `attachment; filename="gst-report-${month}.xls"`,
      "Cache-Control": "no-store",
    },
  });
}
