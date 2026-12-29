import PDFDocument from "pdfkit";
import { NextRequest } from "next/server";
import { getAdmin } from "@/lib/auth";
import { currentIstMonth, getMonthlyGstReport } from "@/lib/reports";

export const runtime = "nodejs";

function rupees(paise: number): string {
  return (paise / 100).toFixed(2);
}

export async function GET(request: NextRequest) {
  if (!await getAdmin()) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const param = request.nextUrl.searchParams.get("month");
  const month = param && /^\d{4}-\d{2}$/.test(param) ? param : currentIstMonth();

  const report = await getMonthlyGstReport(month);

  const pdfBuffer = await new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ margin: 40, size: "A4" });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    doc.fontSize(16).text(`Hotel Kohinoor, Bhabhua - GST Report (${month})`);
    doc.moveDown(0.5);
    doc
      .fontSize(10)
      .text(
        `Invoices: ${report.totals.count} | Subtotal: INR ${rupees(report.totals.subtotalPaise)} | CGST: INR ${rupees(report.totals.cgstPaise)} | SGST: INR ${rupees(report.totals.sgstPaise)} | Total GST: INR ${rupees(report.totals.totalGstPaise)} | Grand Total: INR ${rupees(report.totals.totalPaise)}`,
      );
    doc.moveDown(1);

    for (const inv of report.invoices) {
      const party = inv.company_name || inv.guest_name || "Guest";
      const type = inv.gstin ? `B2B (${inv.gstin})` : "B2C";
      doc
        .fontSize(9)
        .text(
          `${inv.invoice_number} | ${inv.issued_date} | ${inv.booking_number} | ${party} | ${type} | Sub: ${rupees(inv.subtotal_paise)} | CGST: ${rupees(inv.cgst_paise)} | SGST: ${rupees(inv.sgst_paise)} | GST: ${rupees(inv.total_gst_paise)} | Total: ${rupees(inv.total_paise)}`,
        );
    }

    doc.end();
  });

  return new Response(new Uint8Array(pdfBuffer), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="gst-report-${month}.pdf"`,
    },
  });
}
