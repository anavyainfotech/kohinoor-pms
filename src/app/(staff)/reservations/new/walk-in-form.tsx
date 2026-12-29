"use client";

import Link from "next/link";
import { useActionState, useRef, useState } from "react";
import { useActionToast } from "@/components/action-toast";
import { Dropdown } from "@/components/dropdown";
import { validGuestId } from "@/lib/guest-id";
import { createWalkIn } from "./actions";
import styles from "./walk-in.module.css";

type RoomOption = { value: string; label: string; numbers: string[] };

export function WalkInForm({ options, requestId, cancelHref }: {
  options: RoomOption[];
  requestId: string;
  cancelHref: string;
}) {
  const [state, action, pending] = useActionState(createWalkIn, {});
  useActionToast(state);
  const [saveMode, setSaveMode] = useState<"stay" | "invoice">("stay");
  const [verified, setVerified] = useState(false);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [category, setCategory] = useState("");
  const [rooms, setRooms] = useState<string[]>([]);
  const [idType, setIdType] = useState("AADHAAR");
  const [paymentMode, setPaymentMode] = useState("");
  const [error, setError] = useState("");
  const [values, setValues] = useState({
    guest: "", phone: "", email: "", guestAddress: "", invoiceNote: "", idNumber: "",
    checkIn: "", checkInTime: "", checkOut: "", checkOutTime: "", stay: "", adults: "1", children: "0",
    roomRate: "", roomTotal: "", gst: "", amountReceived: "", paymentReference: "", invoiceDate: "", invoiceTime: "",
  });
  const formRef = useRef<HTMLFormElement>(null);
  const selected = options.find((option) => option.value === category);
  const paid = Number(values.amountReceived) > 0;
  const total = values.roomTotal !== "" && values.gst !== "" ? (Math.round(Number(values.roomTotal) * 100) + Math.round(Number(values.gst) * 100)) / 100 : null;
  const money = (value: number) => value.toLocaleString("en-IN", { style: "currency", currency: "INR" });
  const stepLabels = ["Guest details", "Room & stay", "Payment"];

  function input(name: keyof typeof values) {
    return {
      name, value: values[name],
      onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
        const value = event.currentTarget.value;
        setValues((previous) => ({ ...previous, [name]: value }));
        setError("");
      },
    };
  }

  function validateStep(current: number) {
    const fieldset = formRef.current?.querySelectorAll("fieldset")[current - 1];
    for (const control of fieldset?.querySelectorAll("input") ?? []) {
      if (!control.reportValidity()) return false;
    }
    if (current === 1 && saveMode === "stay" && (!values.guestAddress.trim() || !validGuestId(idType, values.idNumber.trim()) || !verified)) {
      setError("Enter the guest address, valid ID and confirm verification for an active stay.");
      return false;
    }
    if (current === 1 && values.idNumber && !validGuestId(idType, values.idNumber.trim())) {
      setError("Enter a valid guest ID number.");
      return false;
    }
    if (current === 2) {
      if (!category || !rooms.length) {
        setError("Select the room type and room number(s).");
        return false;
      }
      if (values.checkOut < values.checkIn || (saveMode === "invoice" && values.checkOut + "T" + values.checkOutTime <= values.checkIn + "T" + values.checkInTime)) {
        setError(saveMode === "stay" ? "Expected checkout date cannot be before check-in." : "Check-out must be after check-in.");
        return false;
      }
    }
    if (current === 3) {
      if (saveMode === "invoice" && Boolean(values.invoiceDate) !== Boolean(values.invoiceTime)) {
        setError("Enter both invoice date and invoice time.");
        return false;
      }
      if (saveMode === "invoice" && !values.invoiceDate && Date.parse(values.checkOut + "T" + values.checkOutTime + "+05:30") > Date.now()) {
        setError("Enter the invoice date and time to issue a bill before the entered checkout.");
        return false;
      }
      if (total === null) {
        setError("Enter the total room amount and GST amount.");
        return false;
      }
      if (saveMode === "invoice" && Number(values.amountReceived) > total) {
        setError("Received amount cannot exceed the invoice total.");
        return false;
      }
      if (paid && !paymentMode) {
        setError("Select a payment mode for the amount received.");
        return false;
      }
      if (paid && (paymentMode === "UPI" || paymentMode === "CARD") && !/^[A-Z0-9][A-Z0-9/-]{5,79}$/i.test(values.paymentReference.trim())) {
        setError("Enter a valid transaction reference.");
        return false;
      }
    }
    return true;
  }

  function goTo(next: 1 | 2 | 3) {
    setError("");
    if (next > step) {
      for (let current = step; current < next; current++) {
        if (!validateStep(current)) {
          setStep(current as 1 | 2 | 3);
          return;
        }
      }
    }
    setStep(next);
  }

  return (
    <form ref={formRef} action={action} className={styles.form}
      onInvalid={(event) => {
        const fieldset = (event.target as HTMLElement).closest("fieldset");
        const index = Array.from(event.currentTarget.querySelectorAll("fieldset")).indexOf(fieldset!);
        if (index >= 0 && index <= 2) setStep((index + 1) as 1 | 2 | 3);
      }}
      onSubmit={(event) => {
        for (let current = 1; current <= 3; current++) {
          if (!validateStep(current)) {
            event.preventDefault();
            setStep(current as 1 | 2 | 3);
            return;
          }
        }
      }}>
      <input type="hidden" name="requestId" value={requestId} />
      <div className={styles.steps} style={{ gridTemplateColumns: "repeat(2, minmax(0, 1fr))" }}>
        <button type="button" className={saveMode === "stay" ? styles.activeStep : ""} disabled={pending} onClick={() => { setSaveMode("stay"); setError(""); setStep(1); }}>Active stay</button>
        <button type="button" className={saveMode === "invoice" ? styles.activeStep : ""} disabled={pending} onClick={() => { setSaveMode("invoice"); setError(""); setStep(1); }}>Manual Invoice / Invoice now</button>
      </div>
      <input type="hidden" name="saveMode" value={saveMode} />
      <div className={styles.steps}>
        {stepLabels.map((label, index) => (
          <button key={label} type="button" disabled={pending} aria-current={step === index + 1 ? "step" : undefined}
            className={step === index + 1 ? styles.activeStep : ""} onClick={() => goTo((index + 1) as 1 | 2 | 3)}>
            {index + 1}. {label}
          </button>
        ))}
      </div>

      <fieldset disabled={pending} className={styles.fields} style={{ display: step === 1 ? undefined : "none" }}>
        <legend>Guest details</legend>
        <label>Guest name<input {...input("guest")} autoFocus maxLength={120} required /></label>
        <label>Phone<input {...input("phone")} type="tel" maxLength={24} required /></label>
        <label>Email (optional)<input {...input("email")} type="email" maxLength={254} /></label>
        <label className={styles.fullWidth}>Guest address<input {...input("guestAddress")} maxLength={500} required={saveMode === "stay"} /></label>
        <div className={styles.roomField}>
          <span>ID type</span>
          <Dropdown name="idType" label="ID type" value={idType} onChange={(value) => { setIdType(value); setVerified(false); setError(""); }} disabled={pending}
            options={[{ value: "AADHAAR", label: "Aadhaar" }, { value: "PAN", label: "PAN" }, { value: "PASSPORT", label: "Passport" }, { value: "DRIVING_LICENCE", label: "Driving Licence" }, { value: "VOTER_ID", label: "Voter ID" }]} />
        </div>
        <label>ID number{saveMode === "invoice" ? " (optional)" : ""}<input {...input("idNumber")} maxLength={40} autoComplete="off" required={saveMode === "stay"} onChange={(event) => { input("idNumber").onChange(event); setVerified(false); }} /></label>
        {saveMode === "stay" && <label className={styles.checkbox}><input type="checkbox" name="idVerified" checked={verified} required onChange={(event) => { setVerified(event.target.checked); setError(""); }} /> Guest ID verified</label>}
        <label>Invoice note / Dept (optional)<input {...input("invoiceNote")} maxLength={200} /></label>
      </fieldset>

      <fieldset disabled={pending} className={styles.fields} style={{ display: step === 2 ? undefined : "none" }}>
        <legend>Room &amp; stay</legend>
        <div className={styles.roomField + " " + styles.fullWidth}>
          <span>Room type</span>
          <Dropdown name="category" label="Room type" value={category} options={options} disabled={pending}
            placeholder="Select room type" onChange={(value) => { setCategory(value); setRooms([]); setError(""); }} />
        </div>
        <div className={styles.fullWidth}>
          <span className={styles.fieldLabel}>Room numbers {rooms.length > 0 && "(" + rooms.length + " selected)"}</span>
          <div className={styles.roomChoices}>
            {selected?.numbers.map((number) => (
              <label key={number} className={styles.roomChoice}>
                <input type="checkbox" name="roomNumber" value={number} checked={rooms.includes(number)}
                  onChange={(event) => { setRooms((previous) => event.target.checked ? [...previous, number] : previous.filter((room) => room !== number)); setError(""); }} />
                {number}
              </label>
            ))}
            {!selected && <small>Select a room type first.</small>}
          </div>
        </div>
        <div className={styles.stayFields}>
          <label>Check-in date<input {...input("checkIn")} type="date" required /></label>
          <label>Check-in time (IST)<input {...input("checkInTime")} type="time" required /></label>
          <label>{saveMode === "stay" ? "Expected check-out date" : "Check-out date"}<input {...input("checkOut")} type="date" min={values.checkIn || undefined} required /></label>
          {saveMode === "invoice" && <label>Check-out time (IST)<input {...input("checkOutTime")} type="time" required /></label>}
        </div>
        <label>{saveMode === "stay" ? "Stay billed so far (days)" : "Stay (days)"}<input {...input("stay")} type="number" min={1} max={3650} step={1} required /></label>
        <label>Adults<input {...input("adults")} type="number" min={1} max={100} required /></label>
        <label>Children<input {...input("children")} type="number" min={0} max={100} required /></label>
      </fieldset>

      <fieldset disabled={pending} className={styles.fields} style={{ display: step === 3 ? undefined : "none" }}>
        <legend>Payment</legend>
        {saveMode === "invoice" && <div className={styles.stayFields}>
          <label>Invoice date (optional)<input {...input("invoiceDate")} type="date" required={Boolean(values.invoiceTime)} /></label>
          <label>Invoice time (IST)<input {...input("invoiceTime")} type="time" required={Boolean(values.invoiceDate)} /></label>
          <small className={styles.fullWidth}>For a bill issued before checkout, enter the invoice date and time. Past-stay bills can use the entered checkout date and time.</small>
        </div>}
        <label>Rate per room (₹)<input {...input("roomRate")} type="number" min={0} max={100000} step={1} required /></label>
        <label>{saveMode === "stay" ? "Room charges so far (₹)" : "Total room amount for stay (₹)"}<input {...input("roomTotal")} type="number" min={0} max={1000000} step={1} placeholder={saveMode === "stay" ? "Enter 0 if undecided" : undefined} required /></label>
        <label>{saveMode === "stay" ? "GST so far (₹)" : "GST amount (₹)"}<input {...input("gst")} type="number" min={0} max={500000} step="0.01" required placeholder="Enter 0 if no GST" /></label>
        <div className={styles.amountSummary}>
          <span>{saveMode === "stay" ? "Current bill total" : "Invoice total"}</span><strong>{total === null ? "—" : money(total)}</strong>
        </div>
        <label>{saveMode === "stay" ? "Advance received (₹)" : "Amount received (₹)"}<input {...input("amountReceived")} type="number" min={0} max={saveMode === "stay" ? 1500000 : total ?? undefined} step="0.01" placeholder="Enter 0 if unpaid" required /></label>
        {paid && (
          <div className={styles.roomField}>
            <span>Payment mode</span>
            <Dropdown name="paymentMode" label="Payment mode" value={paymentMode} disabled={pending} placeholder="Select mode"
              options={[{ value: "CASH", label: "Cash" }, { value: "UPI", label: "UPI" }, { value: "CARD", label: "Card" }]} onChange={(value) => { setPaymentMode(value); setError(""); }} />
          </div>
        )}
        {paid && (paymentMode === "UPI" || paymentMode === "CARD") &&
          <label>Transaction reference<input {...input("paymentReference")} maxLength={80} required /></label>}
        <div className={styles.amountSummary}>
          <span>{total !== null && Number(values.amountReceived) > total ? "Advance credit" : "Balance due"}</span><strong>{total === null || values.amountReceived === "" ? "—" : money(Math.abs(Math.round(total * 100) - Math.round(Number(values.amountReceived) * 100)) / 100)}</strong>
        </div>
      </fieldset>

      {(error || state.error) && <p role="alert" className={styles.error}>{error || state.error}</p>}
      <div className={styles.actions}>
        {step > 1 && <button type="button" className={styles.checkRooms} disabled={pending} onClick={() => goTo((step - 1) as 1 | 2)}>Back</button>}
        {step < 3
          ? <button type="button" className="button" disabled={pending} onClick={() => goTo((step + 1) as 2 | 3)}>Next</button>
          : <button type="submit" className="button" disabled={pending} aria-busy={pending}>{pending ? "Saving..." : saveMode === "stay" ? "Save Stay & Advance" : "Save & Open Invoice"}</button>}
        <Link href={cancelHref} scroll={false} replace>Cancel</Link>
      </div>
    </form>
  );
}
