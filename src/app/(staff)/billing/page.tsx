import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { getBillingSettings, getDraftBill, listBillBookings } from "@/lib/billing";
import { DraftBillModal } from "./draft-bill-modal";
import styles from "./billing.module.css";

export default async function BillingPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const bookingId = typeof params.bill === "string" && /^[a-zA-Z0-9_-]{1,160}$/.test(params.bill) ? params.bill : "";
  const [data, bill] = await Promise.all([
    Promise.all([listBillBookings(), getBillingSettings()]).catch(() => null),
    bookingId ? getDraftBill(bookingId).catch(() => null) : Promise.resolve(null),
  ]);

  return (
    <section className={styles.page} aria-label="Billing and payments">
      {!data ? <p role="alert">Billing could not be loaded. Refresh to retry.</p> : (
        <>
          {!data[1] && <p className={styles.notice}>Add approved GST rates in <Link className={styles.link} href="/settings#billing-settings">Settings</Link> to calculate draft GST.</p>}
          {data[0].length === 0 ? <p className="panel empty-state">No bookings available.</p> : (
            <div className={styles.scroll} tabIndex={0} role="region" aria-label="Recent booking bills">
              <table className={styles.table}>
                <thead><tr><th scope="col">Booking</th><th scope="col">Guest</th><th scope="col">Check-out</th><th scope="col">Payment</th><th scope="col">Bill</th></tr></thead>
                <tbody>
                  {data[0].map((booking) => (
                    <tr key={booking.id}>
                      <td>{booking.booking_number}</td>
                      <td>{booking.guest_name}</td>
                      <td>{booking.check_out}</td>
                      <td>{booking.payment_status === "PAID" ? "Paid" : "Pending"}</td>
                      <td><Link className={styles.link} href={"/billing?bill=" + encodeURIComponent(booking.id)} scroll={false} prefetch={false}>
                        {booking.invoice_number ?? "View Bill"}
                      </Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
      {bookingId && <DraftBillModal key={bookingId} bill={bill} closeHref="/billing" />}
    </section>
  );
}
