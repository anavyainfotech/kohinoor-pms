import { LinkPending } from "@/components/link-pending";
import { ReportDownload } from "@/components/report-download";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { currentIstMonth, getDailyReport, getMonthlyGstReport, todayIstDay } from "@/lib/reports";
import { DayPicker } from "./day-picker";
import { MonthPicker } from "./month-picker";
import styles from "./reports.module.css";

const currency = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
});

const money = (paise: number) => currency.format(paise / 100);

const timeFmt = new Intl.DateTimeFormat("en-IN", {
  timeStyle: "short",
  timeZone: "Asia/Kolkata",
});

const dateFmt = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeZone: "Asia/Kolkata",
});

export default async function ReportsPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const view = params.view === "gst" ? "gst" : "daily";
  const requestedDay = typeof params.day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(params.day)
    ? params.day
    : todayIstDay();
  const requestedMonth = typeof params.month === "string" && /^\d{4}-\d{2}$/.test(params.month)
    ? params.month
    : currentIstMonth();

  const [report, gstReport] = await Promise.all([
    view === "daily"
      ? getDailyReport(requestedDay).catch((error: unknown) => {
          console.error("Could not load daily report", error);
          return null;
        })
      : Promise.resolve(null),
    view === "gst"
      ? getMonthlyGstReport(requestedMonth).catch((error: unknown) => {
          console.error("Could not load monthly GST report", error);
          return null;
        })
      : Promise.resolve(null),
  ]);

  if ((view === "daily" && !report) || (view === "gst" && !gstReport)) {
    return (
      <section className={styles.page} aria-label="Reports">
        <p role="alert">Report could not be loaded. Refresh to retry.</p>
      </section>
    );
  }

  return (
    <section className={styles.page} aria-label="Daily collection and balance report">
      <div className={styles.toolbar}>
        <nav className={styles.tabs} aria-label="Report type">
          <Link
            href={"/reports?view=daily&day=" + requestedDay}
            className={view === "daily" ? styles.tabActive : styles.tab}
          >
            Daily collection
            <LinkPending />
          </Link>
          <Link
            href={"/reports?view=gst&month=" + requestedMonth}
            className={view === "gst" ? styles.tabActive : styles.tab}
          >
            Monthly GST
            <LinkPending />
          </Link>
        </nav>

        {view === "daily" ? (
          <div className={styles.filter}>
            <DayPicker key={requestedDay} day={requestedDay} />
          </div>
        ) : (
          <div className={styles.filter}>
            <MonthPicker key={requestedMonth} month={requestedMonth} />
            <ReportDownload className={"button " + styles.button} href={"/api/reports/gst?month=" + requestedMonth} />
          </div>
        )}
      </div>

      {view === "daily" && report && (
        <>

      <div className={styles.metrics}>
        <div className={styles.metric}>
          <small>Net collected ({report.totals.count} entries)</small>
          <strong>{money(report.totals.totalPaise)}</strong>
          <small>Received {money(report.totals.receivedPaise)} | Refunds {money(report.totals.refundedPaise)}</small>
        </div>
        <div className={styles.metric}>
          <small>Cash</small>
          <strong>{money(report.totals.cashPaise)}</strong>
        </div>
        <div className={styles.metric}>
          <small>UPI</small>
          <strong>{money(report.totals.upiPaise)}</strong>
        </div>
        <div className={styles.metric}>
          <small>Card</small>
          <strong>{money(report.totals.cardPaise)}</strong>
        </div>
      </div>

      <section className={styles.section} aria-labelledby="payments-heading">
        <h2 id="payments-heading">Payments on {report.day}</h2>
        {report.payments.length === 0 ? (
          <p className={styles.empty}>No payments recorded on {report.day}.</p>
        ) : (
          <div className={styles.scroll} tabIndex={0} role="region" aria-label="Daily payments">
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">Time</th>
                  <th scope="col">Booking</th>
                  <th scope="col">Guest</th>
                  <th scope="col">Mode</th>
                  <th scope="col">Reference</th>
                  <th scope="col">Amount</th>
                  <th scope="col">Bill</th>
                </tr>
              </thead>
              <tbody>
                {report.payments.map((p) => (
                  <tr key={p.id}>
                    <td>{timeFmt.format(new Date(p.recorded_at))}</td>
                    <td>{p.booking_number}</td>
                    <td>{p.guest_name || "Guest"}</td>
                    <td>{p.refund_of ? "Refund - " : ""}{p.mode}</td>
                    <td>{p.reference ?? "—"}</td>
                    <td>{money(p.amount_paise)}</td>
                    <td><Link className={styles.link} href={"/billing?bill=" + p.booking_id}>Open<LinkPending /></Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className={styles.section} aria-labelledby="pending-heading">
        <h2 id="pending-heading">Pending balances</h2>
        {report.pending.length === 0 ? (
          <p className={styles.empty}>No pending balances on active or completed bookings.</p>
        ) : (
          <div className={styles.scroll} tabIndex={0} role="region" aria-label="Pending booking balances">
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">Booking</th>
                  <th scope="col">Guest</th>
                  <th scope="col">Check-out</th>
                  <th scope="col">Total</th>
                  <th scope="col">Received</th>
                  <th scope="col">Balance</th>
                  <th scope="col">Bill</th>
                </tr>
              </thead>
              <tbody>
                {report.pending.map((row) => (
                  <tr key={row.booking_id}>
                    <td>{row.booking_number}</td>
                    <td>{row.guest_name || "Guest"}</td>
                    <td>{row.check_out}</td>
                    <td>{money(row.total_paise)}</td>
                    <td>{money(row.received_paise)}</td>
                    <td>{money(row.balance_paise)}</td>
                    <td><Link className={styles.link} href={"/billing?bill=" + row.booking_id}>Open<LinkPending /></Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
        </>
      )}

      {view === "gst" && gstReport && (
        <section className={styles.section} aria-labelledby="gst-heading">
          <h2 id="gst-heading">Monthly GST ({gstReport.month})</h2>
            <div className={styles.metrics}>
              <div className={styles.metric}>
                <small>Invoices ({gstReport.totals.count})</small>
                <strong>{money(gstReport.totals.totalPaise)}</strong>
              </div>
              <div className={styles.metric}>
                <small>Taxable subtotal</small>
                <strong>{money(gstReport.totals.subtotalPaise)}</strong>
              </div>
              <div className={styles.metric}>
                <small>CGST + SGST</small>
                <strong>{money(gstReport.totals.totalGstPaise)}</strong>
              </div>
              <div className={styles.metric}>
                <small>CGST / SGST each</small>
                <strong>{money(gstReport.totals.cgstPaise)}</strong>
              </div>
            </div>

            {gstReport.invoices.length === 0 ? (
              <p className={styles.empty}>No finalized invoices in {gstReport.month}.</p>
            ) : (
              <div className={styles.scroll} tabIndex={0} role="region" aria-label="Monthly GST invoices">
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th scope="col">Invoice</th>
                      <th scope="col">Issued</th>
                      <th scope="col">Booking / Guest</th>
                      <th scope="col">GSTIN</th>
                      <th scope="col">Subtotal</th>
                      <th scope="col">CGST</th>
                      <th scope="col">SGST</th>
                      <th scope="col">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {gstReport.invoices.map((inv) => (
                      <tr key={inv.invoice_number}>
                        <td><Link className={styles.link} href={"/billing?bill=" + inv.booking_id}>{inv.invoice_number}<LinkPending /></Link></td>
                        <td>{dateFmt.format(new Date(inv.issued_at))}</td>
                        <td>{inv.booking_number} · {inv.company_name || inv.guest_name || "Guest"}</td>
                        <td>{inv.gstin ?? "B2C"}</td>
                        <td>{money(inv.subtotal_paise)}</td>
                        <td>{money(inv.cgst_paise)}</td>
                        <td>{money(inv.sgst_paise)}</td>
                        <td>{money(inv.total_paise)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
        </section>
      )}
    </section>
  );
}
