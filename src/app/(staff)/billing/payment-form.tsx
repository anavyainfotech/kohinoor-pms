"use client";

import { useActionState, useState } from "react";
import { showActionToast } from "@/components/action-toast";
import { Dropdown } from "@/components/dropdown";
import { recordPayment } from "./actions";
import styles from "./billing.module.css";

const modes = [
  { value: "CASH", label: "Cash" },
  { value: "UPI", label: "UPI" },
  { value: "CARD", label: "Card" },
];

export function BillPaymentForm({ bookingId, paymentId, maximum, suggested, verifyUpi }: {
  bookingId: string;
  paymentId: string;
  maximum: number;
  suggested: number;
  verifyUpi: boolean;
}) {
  const [state, action, pending] = useActionState(async (previous: { error?: string; message?: string }, form: FormData) => {
    const result = await recordPayment(bookingId, previous, form);
    showActionToast(result);
    return result;
  }, {});
  const [amount, setAmount] = useState((suggested / 100).toFixed(2));
  const [mode, setMode] = useState(verifyUpi ? "UPI" : "CASH");
  const [reference, setReference] = useState("");
  const [verified, setVerified] = useState(false);
  const selectedMode = verifyUpi ? "UPI" : mode;

  return (
    <form action={action} className={styles.form}>
      <input type="hidden" name="paymentId" value={paymentId} />
      <fieldset className={styles.fields} disabled={pending}>
        <legend>{verifyUpi ? "Confirm UPI Payment" : "Record Payment"}</legend>
        <label>Amount received (INR)<input name="amount" type="number" min="0.01" step="0.01"
          max={(maximum / 100).toFixed(2)} value={amount} onChange={(event) => setAmount(event.target.value)}
          readOnly={verifyUpi} required /></label>
        {verifyUpi ? <input type="hidden" name="mode" value="UPI" /> : (
          <div className={styles.paymentField}>
            <span>Payment mode</span>
            <Dropdown name="mode" label="Payment mode" value={mode} options={modes} onChange={(value) => {
              setMode(value);
              setReference("");
              setVerified(false);
            }} disabled={pending} />
          </div>
        )}
        {selectedMode !== "CASH" && (
          <label>{selectedMode === "UPI" ? "UPI transaction reference (UTR)" : "Card transaction reference"}
            <input name="reference" value={reference} onChange={(event) => setReference(event.target.value)}
              minLength={6} maxLength={80} autoCapitalize="characters" required />
          </label>
        )}
        {selectedMode === "UPI" && (
          <label className={styles.paymentCheck}>
            <input name="verified" type="checkbox" checked={verified} onChange={(event) => setVerified(event.target.checked)} required />
            UPI credit verified in the hotel account
          </label>
        )}
      </fieldset>
      {state.error && <p className={styles.error} role="alert">{state.error}</p>}
      {state.message && <p role="status">{state.message}</p>}
      <button className={"button " + styles.button} type="submit" disabled={pending} aria-busy={pending}>
        {pending ? "Saving…" : verifyUpi ? "Confirm UPI Payment" : "Record Payment"}
      </button>
    </form>
  );
}
