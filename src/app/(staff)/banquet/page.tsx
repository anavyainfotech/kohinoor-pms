import { PendingSubmit } from "@/components/pending-submit";
import { requireAdmin } from "@/lib/auth";
import { listBanquetEvents, type BanquetStatus } from "@/lib/banquet";
import { openBanquetBillAction, setBanquetStatusAction } from "./actions";
import { BanquetForm } from "./banquet-form";
import styles from "./banquet.module.css";

const currency = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 0,
});
const money = (paise: number) => currency.format(paise / 100);

const statuses: { value: BanquetStatus; label: string }[] = [
  { value: "ENQUIRY", label: "Enquiry" },
  { value: "CONFIRMED", label: "Confirmed" },
  { value: "COMPLETED", label: "Completed" },
  { value: "CANCELLED", label: "Cancelled" },
];

export default async function BanquetPage() {
  await requireAdmin();
  const events = await listBanquetEvents().catch((error: unknown) => {
    console.error("Could not load banquet events", error);
    return null;
  });

  if (!events) {
    return (
      <section className={styles.page} aria-label="Banquet and events">
        <p role="alert">Banquet events could not be loaded. Refresh to retry.</p>
      </section>
    );
  }

  const confirmedCount = events.filter((e) => e.status === "CONFIRMED").length;
  const totalAdvance = events
    .filter((e) => e.status !== "CANCELLED")
    .reduce((sum, e) => sum + e.advance_paise, 0);

  return (
    <section className={styles.page} aria-label="Banquet and events">
      <div className={styles.metrics}>
        <div className={styles.metric}><small>Total events</small><strong>{events.length}</strong></div>
        <div className={styles.metric}><small>Confirmed</small><strong>{confirmedCount}</strong></div>
        <div className={styles.metric}><small>Advance collected</small><strong>{money(totalAdvance)}</strong></div>
      </div>

      <BanquetForm />

      {events.length === 0 ? (
        <p className={styles.empty}>No banquet events yet.</p>
      ) : (
        <div className={styles.scroll} tabIndex={0} role="region" aria-label="Banquet events list">
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">Event</th>
                <th scope="col">Host</th>
                <th scope="col">Hall</th>
                <th scope="col">Date</th>
                <th scope="col">Total</th>
                <th scope="col">Advance</th>
                <th scope="col">Balance</th>
                <th scope="col">Status</th>
                <th scope="col">Bill</th>
              </tr>
            </thead>
            <tbody>
              {events.map((e) => (
                <tr key={e.id}>
                  <td><strong>{e.event_name}</strong></td>
                  <td>{e.host_name}<br /><small>{e.phone}</small></td>
                  <td>{e.hall_name}</td>
                  <td>{e.event_date}</td>
                  <td>{money(e.total_paise)}</td>
                  <td>{money(e.advance_paise)}</td>
                  <td>{money(Math.max(0, e.total_paise - e.advance_paise))}</td>
                  <td>
                    <div className={styles.actions}>
                      {statuses.map((s) => (
                        <form key={s.value} action={setBanquetStatusAction}>
                          <input type="hidden" name="id" value={e.id} />
                          <input type="hidden" name="status" value={s.value} />
                          <PendingSubmit
                            disabled={e.status === s.value}
                            className={e.status === s.value ? styles.actionBtnActive : styles.actionBtn}
                          >
                            {s.label}
                          </PendingSubmit>
                        </form>
                      ))}
                    </div>
                  </td>
                  <td>
                    <form action={openBanquetBillAction}>
                      <input type="hidden" name="id" value={e.id} />
                      <PendingSubmit className={styles.textButton}>Bill</PendingSubmit>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
