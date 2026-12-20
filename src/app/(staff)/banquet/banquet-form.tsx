"use client";

import { showActionToast } from "@/components/action-toast";
import { useActionState, useState } from "react";
import { addBanquetEventAction } from "./actions";
import styles from "./banquet.module.css";

export function BanquetForm() {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(async (prev: { error?: string; message?: string }, form: FormData) => {
    const res = await addBanquetEventAction(prev, form);
    showActionToast(res);
    if (res.message) setOpen(false);
    return res;
  }, {});

  if (!open) {
    return (
      <button type="button" className={styles.textButton} onClick={() => setOpen(true)}>
        + Add event
      </button>
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Add event"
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
          <h2 style={{ margin: 0, fontSize: "1rem", fontWeight: 600 }}>Add event</h2>
          <button type="button" className={styles.textButton} onClick={() => setOpen(false)}>Close</button>
        </div>
        <div className={styles.fields}>
          <label>Event name<input name="eventName" maxLength={120} placeholder="e.g. Wedding / Conference" required disabled={pending} /></label>
          <label>Host name<input name="hostName" maxLength={120} required disabled={pending} /></label>
          <label>Phone<input name="phone" type="tel" maxLength={24} required disabled={pending} /></label>
          <label>Hall name<input name="hallName" maxLength={80} placeholder="e.g. Kohinoor Hall" required disabled={pending} /></label>
          <label>Event date<input name="eventDate" type="date" required disabled={pending} /></label>
          <label>Total amount (₹)<input name="total" type="number" min="0" step="0.01" defaultValue="0" required disabled={pending} /></label>
          <label>Advance received (₹)<input name="advance" type="number" min="0" step="0.01" defaultValue="0" required disabled={pending} /></label>
        </div>
        {state.error && <p role="alert" style={{ margin: 0, color: "#991b1b", fontSize: ".8rem" }}>{state.error}</p>}
        <div className={styles.formActions}>
          <button type="submit" className={"button " + styles.button} disabled={pending} aria-busy={pending}>{pending ? "Saving…" : "Save event"}</button>
          <button type="button" className={styles.textButton} onClick={() => setOpen(false)}>Cancel</button>
        </div>
      </form>
    </div>
  );
}
