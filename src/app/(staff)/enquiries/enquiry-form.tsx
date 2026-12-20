"use client";

import { showActionToast } from "@/components/action-toast";
import { useActionState, useState } from "react";
import { addEnquiryAction } from "./actions";
import styles from "./enquiries.module.css";

export function EnquiryForm() {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(async (prev: { error?: string; message?: string }, form: FormData) => {
    const res = await addEnquiryAction(prev, form);
    showActionToast(res);
    if (res.message) setOpen(false);
    return res;
  }, {});

  if (!open) {
    return (
      <button type="button" className={styles.textButton} onClick={() => setOpen(true)}>
        + Add enquiry
      </button>
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Add enquiry"
      onClick={(e) => { if (e.target === e.currentTarget) setOpen(false); }}
      style={{
        position: "fixed", inset: 0, zIndex: 50,
        background: "rgba(28, 25, 23, 0.35)",
        display: "grid", placeItems: "center", padding: 16,
      }}
    >
      <form
        action={action}
        className={styles.form}
        style={{ background: "#fff", width: "min(100%, 560px)", boxShadow: "0 12px 32px rgba(0,0,0,0.14)" }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <h2 style={{ margin: 0, fontSize: "1rem", fontWeight: 600 }}>Add enquiry</h2>
          <button type="button" className={styles.textButton} onClick={() => setOpen(false)}>Close</button>
        </div>
        <div className={styles.fields}>
          <label>Guest name<input name="guestName" maxLength={120} required disabled={pending} /></label>
          <label>Phone<input name="phone" type="tel" maxLength={24} required disabled={pending} /></label>
          <label>Email (optional)<input name="email" type="email" maxLength={254} disabled={pending} /></label>
          <label>Check-in (optional)<input name="checkIn" type="date" disabled={pending} /></label>
          <label>Check-out (optional)<input name="checkOut" type="date" disabled={pending} /></label>
          <label className={styles.fullWidth}>Notes<textarea name="notes" rows={2} maxLength={500} disabled={pending} /></label>
        </div>
        {state.error && <p role="alert" style={{ margin: 0, color: "#991b1b", fontSize: ".8rem" }}>{state.error}</p>}
        <div className={styles.formActions}>
          <button type="submit" className={"button " + styles.button} disabled={pending} aria-busy={pending}>{pending ? "Saving…" : "Save enquiry"}</button>
          <button type="button" className={styles.textButton} onClick={() => setOpen(false)}>Cancel</button>
        </div>
      </form>
    </div>
  );
}
