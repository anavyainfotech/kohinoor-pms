"use client";

import { useActionState, useState } from "react";
import { Dropdown } from "@/components/dropdown";
import { showActionToast, useActionToast } from "@/components/action-toast";
import type { BillingSettings, BillRecipient } from "@/lib/billing";
import { createBillCharge, deleteBillCharge, finalizeBill, updateBillingSettings, updateBillRecipient, updateActiveStayCharges, recordRefund } from "./actions";
import styles from "./billing.module.css";

const silentFeedback = {};

function Feedback({ state, toast = true }: { state: { error?: string; message?: string }; toast?: boolean }) {
  useActionToast(toast ? state : silentFeedback);
  if (state.error) return <p className={styles.error} role="alert">{state.error}</p>;
  return state.message ? <p role="status">{state.message}</p> : null;
}

export function BillingSettingsForm({ settings, gstinIssue }: { settings: BillingSettings | null; gstinIssue: boolean }) {
  const [state, action, pending] = useActionState(updateBillingSettings, {});
  const [values, setValues] = useState({
    legalName: settings?.legal_name ?? "",
    billingAddress: settings?.billing_address ?? "",
    gstin: settings?.gstin ?? "",
    invoicePrefix: settings?.invoice_prefix ?? "",
    roomThreshold: settings ? String(Number(settings.room_gst_threshold_paise) / 100) : "",
    roomGstAtOrBelow: settings ? String(settings.room_gst_at_or_below_bps / 100) : "",
    roomGst: settings ? String(settings.room_gst_bps / 100) : "",
    extraGst: settings?.extra_gst_bps == null ? "" : String(settings.extra_gst_bps / 100),
  });
  function field(name: keyof typeof values) {
    return { name, value: values[name], onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      const value = event.currentTarget.value;
      setValues((current) => ({ ...current, [name]: value }));
    } };
  }
  return (
    <form action={action} className={styles.form}>
      <fieldset className={styles.fields} disabled={pending}>
        <legend>Hotel billing details</legend>
        <label>Legal name<input {...field("legalName")} maxLength={150} required /></label>
        <label>GSTIN<input {...field("gstin")} minLength={15} maxLength={15} autoCapitalize="characters" required /></label>
        <label className={styles.fullWidth}>Billing address<textarea {...field("billingAddress")} rows={3} maxLength={500} required /></label>
        <label>Invoice series prefix<input {...field("invoicePrefix")} maxLength={8} autoCapitalize="characters" required /></label>
      </fieldset>
      <fieldset className={styles.fields} disabled={pending}>
        <legend>GST rates</legend>
        <label>Nightly rate threshold (INR)<input {...field("roomThreshold")} type="number" min="0" step="0.01" required /></label>
        <label>Room GST at or below threshold (%)<input {...field("roomGstAtOrBelow")} type="number" min="0" max="100" step="0.01" required /></label>
        <label>Room GST above threshold (%)<input {...field("roomGst")} type="number" min="0" max="100" step="0.01" required /></label>
        <label>Default extra charge GST (%)<input {...field("extraGst")} type="number" min="0" max="100" step="0.01" /></label>
        <p className={styles.fullWidth}>Use the rates approved for the hotel. The room threshold is applied per room, per night.</p>
      </fieldset>
      {gstinIssue && <p className={styles.notice}>The saved GSTIN failed its check-digit validation. Verify it against the registration certificate before issuing invoices.</p>}
      <Feedback state={state} />
      <button className={"button " + styles.button} type="submit" disabled={pending} aria-busy={pending}>Save billing settings</button>
    </form>
  );
}

export function RecipientForm({ bookingId, recipient }: { bookingId: string; recipient: BillRecipient | null }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(updateBillRecipient.bind(null, bookingId), {});
  const [name, setName] = useState(recipient?.company_name ?? "");
  const [gstin, setGstin] = useState(recipient?.gstin ?? "");
  const [address, setAddress] = useState(recipient?.billing_address ?? "");
  if (!open) {
    return (
      <button type="button" className={styles.textButton} onClick={() => setOpen(true)}>
        {recipient ? "Edit invoice recipient" : "+ Add invoice recipient"}
      </button>
    );
  }
  return (
    <form action={action} className={styles.form}>
      <fieldset className={styles.fields} disabled={pending}>
        <legend>Invoice Recipient</legend>
        <label>Company name<input name="companyName" value={name} onChange={(event) => setName(event.target.value)} maxLength={150} /></label>
        <label>Guest GSTIN (optional)<input name="gstin" value={gstin} onChange={(event) => setGstin(event.target.value)} maxLength={15} autoCapitalize="characters" /></label>
        <label className={styles.fullWidth}>Billing address<textarea name="billingAddress" value={address} onChange={(event) => setAddress(event.target.value)} rows={2} maxLength={500} /></label>
      </fieldset>
      <Feedback state={state} />
      <div className={styles.formActions}>
        <button className={"button " + styles.button} type="submit" disabled={pending} aria-busy={pending}>Save billing details</button>
        <button type="button" className={styles.textButton} onClick={() => setOpen(false)}>Cancel</button>
      </div>
    </form>
  );
}

export function ActiveStayChargesForm({ bookingId, revision, expectedCheckout, stay, roomRate, roomTotal, gst }: {
  bookingId: string;
  revision: string;
  expectedCheckout: string;
  stay: number;
  roomRate: number;
  roomTotal: number;
  gst: number;
}) {
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState({
    expectedCheckout, stay: String(stay), roomRate: String(roomRate), roomTotal: String(roomTotal), gst: String(gst),
  });
  const [state, action, pending] = useActionState(async (previous: { error?: string; message?: string }, form: FormData) => {
    const result = await updateActiveStayCharges(bookingId, revision, previous, form);
    showActionToast(result);
    if (result.message) setOpen(false);
    return result;
  }, {});
  function input(name: keyof typeof values) {
    return { name, value: values[name], onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
      const value = event.currentTarget.value;
      setValues((current) => ({ ...current, [name]: value }));
    } };
  }
  if (!open) return <button type="button" className="button" onClick={() => setOpen(true)}>Update stay &amp; charges</button>;
  return (
    <form action={action} className={styles.form}>
      <fieldset className={styles.fields} disabled={pending}>
        <legend>Update stay &amp; charges</legend>
        <label>Expected check-out date<input {...input("expectedCheckout")} type="date" required /></label>
        <label>Stay billed so far (days)<input {...input("stay")} type="number" min={1} max={3650} step={1} required /></label>
        <label>Rate per room (INR)<input {...input("roomRate")} type="number" min={0} max={100000} step={1} required /></label>
        <label>Total room charges so far (INR)<input {...input("roomTotal")} type="number" min={0} max={1000000} step={1} required /></label>
        <label>Total GST so far (INR)<input {...input("gst")} type="number" min={0} max={500000} step="0.01" required /></label>
        <p className={styles.fullWidth}>Enter the cumulative room charges and GST for the stay. Previous advances and payments remain recorded.</p>
      </fieldset>
      <Feedback state={state} toast={false} />
      <div className={styles.formActions}>
        <button className={"button " + styles.button} type="submit" disabled={pending} aria-busy={pending}>Save updated charges</button>
        <button type="button" className={styles.textButton} disabled={pending} onClick={() => setOpen(false)}>Cancel</button>
      </div>
    </form>
  );
}

export function ExtraChargeForm({ bookingId, firstChargeId }: { bookingId: string; firstChargeId: string }) {
  const [open, setOpen] = useState(false);
  const [chargeId, setChargeId] = useState(firstChargeId);
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [sac, setSac] = useState("");
  const [rate, setRate] = useState("");
  const [state, action, pending] = useActionState(async (previous: { error?: string; message?: string }, form: FormData) => {
    const result = await createBillCharge(bookingId, previous, form);
    if (result.message) {
      setChargeId(crypto.randomUUID());
      setDescription("");
      setAmount("");
      setSac("");
      setRate("");
    }
    return result;
  }, {});
  if (!open) {
    return (
      <button type="button" className={styles.textButton} onClick={() => setOpen(true)}>
        + Add extra charge
      </button>
    );
  }
  return (
    <form action={action} className={styles.form}>
      <input type="hidden" name="chargeId" value={chargeId} />
      <fieldset className={styles.fields} disabled={pending}>
        <legend>Add extra charge</legend>
        <label>Description<input name="description" value={description} onChange={(event) => setDescription(event.target.value)} maxLength={150} required /></label>
        <label>Amount before GST<input aria-label="Amount before GST in rupees" name="amount" value={amount} onChange={(event) => setAmount(event.target.value)} type="number" min="0.01" max="1000000" step="0.01" required /></label>
        <label>SAC or HSN<input name="sac" value={sac} onChange={(event) => setSac(event.target.value)} inputMode="numeric" pattern="[0-9]{4,8}" required /></label>
        <label>GST override (%)<input name="rate" value={rate} onChange={(event) => setRate(event.target.value)} type="number" min="0" max="100" step="0.01" placeholder="Use default rate" /></label>
      </fieldset>
      <Feedback state={state} />
      <div className={styles.formActions}>
        <button className={"button " + styles.button} type="submit" disabled={pending} aria-busy={pending}>Add charge</button>
        <button type="button" className={styles.textButton} onClick={() => setOpen(false)}>Cancel</button>
      </div>
    </form>
  );
}

export function FinalizeBillForm({ bookingId, revision, blocked }: { bookingId: string; revision: string; blocked: boolean }) {
  const [state, action, pending] = useActionState(async () => {
    const result = await finalizeBill(bookingId, revision);
    showActionToast(result);
    return result;
  }, {});
  return (
    <form action={action} className={styles.form}>
      <p>Finalizing assigns an invoice number and locks the charges and tax breakdown.</p>
      <Feedback state={state} toast={false} />
      <button className={"button " + styles.button} type="submit" disabled={pending || blocked} aria-busy={pending}>Finalize Invoice</button>
    </form>
  );
}

export function RemoveCharge({ bookingId, chargeId, description }: {
  bookingId: string; chargeId: string; description: string;
}) {
  const [state, action, pending] = useActionState(async () => {
    const result = await deleteBillCharge(bookingId, chargeId);
    showActionToast(result);
    return result;
  }, {});
  return (
    <form action={action}>
      <button className={styles.remove} type="submit" disabled={pending} aria-label={"Remove " + description} aria-busy={pending}>
        Remove
      </button>
      <Feedback state={state} toast={false} />
    </form>
  );
}

export function RefundPaymentForm({ bookingId, paymentId, amount }: { bookingId: string; paymentId: string; amount: number }) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState("");
  const [reference, setReference] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [state, action, pending] = useActionState(async (previous: { error?: string; message?: string }, form: FormData) => {
    const result = await recordRefund(bookingId, paymentId, previous, form);
    showActionToast(result);
    if (result.message) setOpen(false);
    return result;
  }, {});
  if (!open) {
    return <button type="button" className={styles.remove} style={{ marginLeft: 8, color: "#991b1b" }} onClick={() => setOpen(true)}>Refund</button>;
  }
  return (
    <form action={action} className={styles.form} style={{ marginTop: 8, minWidth: 180 }}>
      <fieldset className={styles.fields} disabled={pending}>
        <legend>Record full refund</legend>
        <p className={styles.fullWidth}>{(amount / 100).toLocaleString("en-IN", { style: "currency", currency: "INR" })}</p>
        <div className={styles.fullWidth}>
          <span>Refund mode</span>
          <Dropdown name="mode" label="Refund mode" value={mode} placeholder="Select mode" disabled={pending}
            options={[{ value: "CASH", label: "Cash" }, { value: "UPI", label: "UPI" }, { value: "CARD", label: "Card" }]}
            onChange={(value) => { setMode(value); setReference(""); setConfirmed(false); }} />
        </div>
        {mode && mode !== "CASH" && <label className={styles.fullWidth}>Refund reference<input name="reference" value={reference} onChange={(event) => setReference(event.target.value)} minLength={6} maxLength={80} required /></label>}
        <label className={styles.paymentCheck}><input type="checkbox" name="confirmed" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} required /> Refund has been paid to the guest</label>
      </fieldset>
      <Feedback state={state} toast={false} />
      <div className={styles.formActions}>
        <button className={"button " + styles.button} type="submit" disabled={pending || !mode || !confirmed}>Record refund</button>
        <button type="button" className={styles.textButton} disabled={pending} onClick={() => setOpen(false)}>Cancel</button>
      </div>
    </form>
  );
}
