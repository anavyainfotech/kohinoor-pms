"use client";

import { useActionState, useState } from "react";
import { showActionToast, useActionToast } from "@/components/action-toast";
import type { BillingSettings, BillRecipient } from "@/lib/billing";
import { createBillCharge, deleteBillCharge, finalizeBill, updateBillingSettings, updateBillRecipient } from "./actions";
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
      <button className={"button " + styles.button} type="submit" disabled={pending} aria-busy={pending}>{pending ? "Saving…" : "Save billing settings"}</button>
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
        <button className={"button " + styles.button} type="submit" disabled={pending} aria-busy={pending}>{pending ? "Saving…" : "Save billing details"}</button>
        <button type="button" className={styles.textButton} onClick={() => setOpen(false)}>Cancel</button>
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
        <button className={"button " + styles.button} type="submit" disabled={pending} aria-busy={pending}>{pending ? "Adding…" : "Add charge"}</button>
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
      <button className={"button " + styles.button} type="submit" disabled={pending || blocked} aria-busy={pending}>{pending ? "Finalizing…" : "Finalize Invoice"}</button>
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
        {pending ? "Removing…" : "Remove"}
      </button>
      <Feedback state={state} toast={false} />
    </form>
  );
}
