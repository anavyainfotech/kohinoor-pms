import { LinkPending } from "@/components/link-pending";
import { PendingSubmit } from "@/components/pending-submit";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { listEnquiries, type EnquiryStatus } from "@/lib/enquiries";
import { setEnquiryStatusAction } from "./actions";
import { EnquiryForm } from "./enquiry-form";
import styles from "./enquiries.module.css";

const statuses: { value: EnquiryStatus; label: string }[] = [
  { value: "NEW", label: "New" },
  { value: "FOLLOW_UP", label: "Follow-up" },
  { value: "CONVERTED", label: "Converted" },
  { value: "CLOSED", label: "Closed" },
];

export default async function EnquiriesPage() {
  await requireAdmin();
  const enquiries = await listEnquiries().catch((error: unknown) => {
    console.error("Could not load enquiries", error);
    return null;
  });

  if (!enquiries) {
    return (
      <section className={styles.page} aria-label="Enquiries">
        <p role="alert">Enquiries could not be loaded. Refresh to retry.</p>
      </section>
    );
  }

  const newCount = enquiries.filter((e) => e.status === "NEW").length;
  const followCount = enquiries.filter((e) => e.status === "FOLLOW_UP").length;
  const convertedCount = enquiries.filter((e) => e.status === "CONVERTED").length;

  return (
    <section className={styles.page} aria-label="Enquiries">
      <div className={styles.metrics}>
        <div className={styles.metric}><small>Total</small><strong>{enquiries.length}</strong></div>
        <div className={styles.metric}><small>New</small><strong>{newCount}</strong></div>
        <div className={styles.metric}><small>Follow-up</small><strong>{followCount}</strong></div>
        <div className={styles.metric}><small>Converted</small><strong>{convertedCount}</strong></div>
      </div>

      <EnquiryForm />

      {enquiries.length === 0 ? (
        <p className={styles.empty}>No enquiries yet.</p>
      ) : (
        <div className={styles.scroll} tabIndex={0} role="region" aria-label="Enquiries list">
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">Guest</th>
                <th scope="col">Source</th>
                <th scope="col">Phone</th>
                <th scope="col">Dates</th>
                <th scope="col">Notes</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {enquiries.map((e) => (
                <tr key={e.id}>
                  <td><strong>{e.guest_name}</strong></td>
                  <td>{e.source}</td>
                  <td>{e.phone}</td>
                  <td>{e.check_in ? `${e.check_in}${e.check_out ? " → " + e.check_out : ""}` : "—"}</td>
                  <td>{e.notes ?? "—"}</td>
                  <td>
                    <div className={styles.actions}>
                      {statuses.map((s) => (
                        <form key={s.value} action={setEnquiryStatusAction}>
                          <input type="hidden" name="id" value={e.id} />
                          <input type="hidden" name="source" value={e.source} />
                          <input type="hidden" name="status" value={s.value} />
                          <PendingSubmit
                            disabled={e.status === s.value}
                            className={e.status === s.value ? styles.actionBtnActive : styles.actionBtn}
                          >
                            {s.label}
                          </PendingSubmit>
                        </form>
                      ))}
                      <Link href="/reservations?new=1" className={styles.actionBtn}>
                        Create Booking
                        <LinkPending />
                      </Link>
                    </div>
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
