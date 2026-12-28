"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { useActionToast } from "@/components/action-toast";
import { Dropdown } from "@/components/dropdown";
import { createWalkIn, loadWalkInRooms } from "./actions";
import styles from "./walk-in.module.css";

const V_D = [
  [0,1,2,3,4,5,6,7,8,9],[1,2,3,4,0,6,7,8,9,5],[2,3,4,0,1,7,8,9,5,6],[3,4,0,1,2,8,9,5,6,7],[4,0,1,2,3,9,5,6,7,8],
  [5,9,8,7,6,0,4,3,2,1],[6,5,9,8,7,1,0,4,3,2],[7,6,5,9,8,2,1,0,4,3],[8,7,6,5,9,3,2,1,0,4],[9,8,7,6,5,4,3,2,1,0],
];
const V_P = [
  [0,1,2,3,4,5,6,7,8,9],[1,5,7,6,2,8,3,0,9,4],[5,8,0,3,7,9,6,1,4,2],[8,9,1,6,0,4,3,5,2,7],
  [9,4,5,3,1,2,6,8,7,0],[4,2,8,6,5,7,3,9,0,1],[2,7,9,3,8,0,6,4,1,5],[7,0,4,6,9,1,3,2,5,8],
];
function isValidAadhaar(raw: string): boolean {
  const digits = raw.replace(/\D/g, "");
  if (!/^[2-9]\d{11}$/.test(digits)) return false;
  let c = 0;
  for (let i = 0; i < digits.length; i++) {
    c = V_D[c][V_P[i % 8][Number(digits[digits.length - 1 - i])]];
  }
  return c === 0;
}

type RoomOption = { value: string; label: string; price: number; capacity: number };

export function WalkInForm({ options, today, tomorrow, arrivalDefault, requestId, cancelHref, returnTo }: {
  options: RoomOption[];
  today: string;
  tomorrow: string;
  arrivalDefault: string;
  requestId: string;
  cancelHref: string;
  returnTo?: "desk";
}) {
  const [state, action, pending] = useActionState(createWalkIn, {});
  useActionToast(state);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [category, setCategory] = useState("");
  const [idType, setIdType] = useState("AADHAAR");
  const [rate, setRate] = useState("");
  const [customTotal, setCustomTotal] = useState("");
  const [customTaxes, setCustomTaxes] = useState("");
  const [values, setValues] = useState({
    guest: "", phone: "", email: "", checkIn: today, checkOut: tomorrow, rooms: "1", adults: "1", children: "0",
    amountReceived: "", paymentReference: "", arrivalTime: arrivalDefault,
  });
  const [paid, setPaid] = useState(false);
  const [paymentMode, setPaymentMode] = useState("CASH");
  const [upiId, setUpiId] = useState("");
  useEffect(() => {
    if (paymentMode !== "UPI" || upiId) return;
    fetch("/api/settings/upi")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { upiId?: string } | null) => { if (d?.upiId) setUpiId(d.upiId); })
      .catch(() => {});
  }, [paymentMode, upiId]);
  const [checkInNow, setCheckInNow] = useState(false);
  const [idVerified, setIdVerified] = useState(false);
  const [idNumber, setIdNumber] = useState("");
  const aadhaarDigits = idNumber.replace(/\D/g, "");
  const aadhaarStatus = idType === "AADHAAR" && aadhaarDigits.length === 12
    ? (isValidAadhaar(aadhaarDigits) ? "valid" : "invalid")
    : null;
  const [address, setAddress] = useState("");
  const formRef = useRef<HTMLFormElement>(null);
  const lastLookedUpPhone = useRef("");
  useEffect(() => {
    const digits = values.phone.replace(/\D/g, "");
    if (digits.length < 10 || digits === lastLookedUpPhone.current) return;
    lastLookedUpPhone.current = digits;
    fetch(`/api/guests/lookup?phone=${encodeURIComponent(digits)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { found?: boolean; guestName?: string; email?: string } | null) => {
        if (!data?.found) return;
        setValues((prev) => ({
          ...prev,
          guest: prev.guest || data.guestName || "",
          email: prev.email || (data.email && !data.email.endsWith(".local") ? data.email : ""),
        }));
      })
      .catch(() => {});
  }, [values.phone]);
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        formRef.current?.requestSubmit();
      } else if (e.altKey && e.key.toLowerCase() === "c") {
        e.preventDefault();
        setCheckInNow((v) => !v);
      } else if (e.altKey && e.key.toLowerCase() === "p") {
        e.preventDefault();
        setPaid((v) => !v);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
  const [roomLookup, setRoomLookup] = useState<{ key: string; numbers: string[]; count: number; error?: string }>();
  const [preferredRoom, setPreferredRoom] = useState("");
  const [checkingRooms, startRoomCheck] = useTransition();
  const canCheckIn = Boolean(values.checkIn) && values.checkIn <= today;
  const cleanOnly = values.checkIn === today && checkInNow;
  const lookupKey = [category, values.checkIn, values.checkOut, cleanOnly].join("/");
  const currentRooms = roomLookup?.key === lookupKey ? roomLookup : undefined;

  const roomNumbers = currentRooms?.numbers ?? [];
  const selectedRoomNeedsCheck = Boolean(preferredRoom && !roomNumbers.includes(preferredRoom));

  function checkRooms() {
    startRoomCheck(async () => {
      try {
        const result = await loadWalkInRooms(category, values.checkIn, values.checkOut, cleanOnly);
        setRoomLookup({ key: lookupKey, ...result });
      } catch {
        setRoomLookup({ key: lookupKey, numbers: [], count: 0, error: "Could not check rooms. Try again." });
      }
    });
  }
  function input(name: keyof typeof values) {
    return {
      name,
      value: values[name],
      onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
        const value = event.currentTarget.value;
        setValues((current) => ({
          ...current,
          [name]: value,
          ...(name === "checkIn" && value
            ? {
                arrivalTime:
                  value === today
                    ? arrivalDefault
                    : `${value}T${current.arrivalTime.split("T")[1] || arrivalDefault.split("T")[1] || "12:00"}`,
              }
            : {}),
        }));
      },
    };
  }
  const selected = options.find((option) => option.value === category);

  return (
    <form ref={formRef} action={action} className={styles.form}>
      <input type="hidden" name="requestId" value={requestId} />
      {returnTo && <input type="hidden" name="returnTo" value={returnTo} />}
      <div style={{ display: "flex", gap: 8, marginBottom: 4 }}>
        {([
          [1, "1. Guest"],
          [2, "2. Stay"],
          [3, "3. Payment"],
        ] as const).map(([num, label]) => (
          <button
            key={num}
            type="button"
            onClick={() => setStep(num)}
            style={{
              flex: 1, padding: "7px 10px", borderRadius: 8, fontSize: "0.8rem", fontWeight: 600, cursor: "pointer",
              border: "1px solid var(--pms-blue-border, #cbd5e1)",
              background: step === num ? "var(--pms-blue, #1d4ed8)" : "var(--workspace-chrome, #f8fafc)",
              color: step === num ? "#fff" : "inherit",
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <fieldset disabled={pending} className={styles.fields} style={{ display: step === 1 ? undefined : "none" }}>
        <legend>Guest details</legend>
        <label>Guest name<input {...input("guest")} autoFocus autoComplete="off" maxLength={120} required /></label>
        <label>Phone<input {...input("phone")} type="tel" maxLength={24} required /></label>
        <div className={styles.roomField}>
          <span>ID type</span>
          <Dropdown
            name="idType"
            label="ID type"
            value={idType}
            options={[
              { value: "AADHAAR", label: "Aadhaar" },
              { value: "PASSPORT", label: "Passport" },
              { value: "DRIVING_LICENCE", label: "Driving Licence" },
              { value: "VOTER_ID", label: "Voter ID" },
            ]}
            disabled={pending}
            onChange={setIdType}
          />
        </div>
        <label>
          <span>
            ID number{" "}
            {aadhaarStatus === "valid" && <small style={{ color: "#15803d", fontWeight: 600 }}>✓ Valid Aadhaar</small>}
            {aadhaarStatus === "invalid" && <small style={{ color: "#b91c1c", fontWeight: 600 }}>✗ Invalid Aadhaar</small>}
          </span>
          <input
            name="idNumber"
            value={idNumber}
            onChange={(e) => {
              const val = idType === "AADHAAR"
                ? e.target.value.replace(/\D/g, "").slice(0, 12)
                : e.target.value;
              setIdNumber(val);
              if (idType === "AADHAAR") {
                setIdVerified(val.length === 12 && isValidAadhaar(val));
              }
            }}
            autoComplete="off"
            maxLength={40}
            placeholder="e.g. 1234 5678 9012"
          />
        </label>
        <label style={{ gridColumn: "span 3" }}>Guest address<input type="text" name="guestAddress" value={address}
          onChange={(event) => setAddress(event.target.value)} maxLength={500} required={checkInNow} /></label>
        <label>Email (optional)<input {...input("email")} type="email" maxLength={254} /></label>
        <label style={{ gridColumn: "span 2" }}>Invoice note / Dept (optional)<input name="invoiceNote" autoComplete="off" maxLength={200} placeholder="e.g. Govt Dept / Reference" /></label>
      </fieldset>
      <fieldset disabled={pending} className={styles.fields} style={{ display: step === 2 ? undefined : "none" }}>
        <legend>Stay</legend>
        <div className={styles.roomField}>
          <span>Room type</span>
          <Dropdown name="category" label="Room type" value={category} options={options} disabled={pending}
            placeholder="Select room type" onChange={(value) => {
              setCategory(value);
              setPreferredRoom("");
              const configuredRate = options.find((option) => option.value === value)?.price;
              setRate(configuredRate == null ? "" : String(configuredRate));
            }} />
        </div>
        <label>Nightly room rate (₹)<input name="nightlyRate" type="number" min={1} max={100000} value={rate} onChange={(event) => setRate(event.target.value)} required /></label>
        <label>Total room amount (₹)<input name="customTotal" type="number" min={1} max={1000000} value={customTotal} onChange={(event) => setCustomTotal(event.target.value)} placeholder="Enter amount" required /></label>
        <label>GST amount (₹)<input name="customTaxes" type="number" min={0} max={500000} value={customTaxes} onChange={(event) => setCustomTaxes(event.target.value)} placeholder="0" /></label>
        <label>Check-in<input {...input("checkIn")} type="date" required /></label>
        <label>Arrival time (IST)<input {...input("arrivalTime")} type="datetime-local" required={checkInNow} /></label>
        <label>Check-out<input {...input("checkOut")} type="date" min={values.checkIn || today} required /></label>
        <label>Rooms<input {...input("rooms")} type="number" min={1} max={selected?.capacity ?? 1} required /></label>
        <label>Adults<input {...input("adults")} type="number" min={1} required /></label>
        <label>Children<input {...input("children")} type="number" min={0} required /></label>
        <div className={styles.assignment}>
          <div className={styles.roomField}>
            <span>Room number (optional)</span>
            <Dropdown name="preferredRoom" label="Room number" value={preferredRoom}
              options={[{ value: "", label: "Auto-assign" }, ...(selectedRoomNeedsCheck ? [preferredRoom, ...roomNumbers] : roomNumbers).map((number) => ({ value: number, label: "Room " + number }))]}
              disabled={pending || checkingRooms || (!roomNumbers.length && !preferredRoom)} onChange={setPreferredRoom} />
          </div>
          <button type="button" className={styles.checkRooms} onClick={checkRooms}
            disabled={!category || !values.checkIn || values.checkOut < values.checkIn || checkingRooms || pending} aria-busy={checkingRooms}>
            Check available rooms
          </button>
          {selectedRoomNeedsCheck && <small role="status">Selected room will be verified when you save.</small>}
          {currentRooms && <small role="status">{currentRooms.error ?? (currentRooms.count + " available for this stay")}</small>}
        </div>
        {canCheckIn && (
          <>
            <label className={styles.checkbox + " " + styles.fullWidth}>
              <input name="checkInNow" type="checkbox" checked={checkInNow} onChange={(event) => {
                const checked = event.target.checked;
                setCheckInNow(checked);
                if (checked && !values.arrivalTime) {
                  setValues((prev) => ({ ...prev, arrivalTime: arrivalDefault }));
                }
              }} />{values.checkIn < today ? "Record past check-in" : "Check in now"}
            </label>
            <label className={styles.checkbox}><input name="idVerified" type="checkbox" checked={idVerified}
              onChange={(event) => setIdVerified(event.target.checked)} required={checkInNow} />Guest ID verified</label>
          </>
        )}
      </fieldset>
      <fieldset disabled={pending} className={styles.fields} style={{ display: step === 3 ? undefined : "none" }}>
        <legend>Payment</legend>
        <label className={styles.checkbox + " " + styles.fullWidth}>
          <input type="checkbox" name="paid" checked={paid} onChange={(event) => setPaid(event.target.checked)} />Payment already received
        </label>
        {paid && (
          <>
            <label>Amount received (INR)<input {...input("amountReceived")} type="number" min="0.01" step="0.01" required /></label>
            <div className={styles.roomField}>
              <span>Payment mode</span>
              <Dropdown name="paymentMode" label="Payment mode" value={paymentMode} onChange={setPaymentMode} disabled={pending}
                options={[{ value: "CASH", label: "Cash" }, { value: "UPI", label: "UPI" }, { value: "CARD", label: "Card" }]} />
            </div>
            {(paymentMode === "UPI" || paymentMode === "CARD") &&
              <label>Transaction reference<input {...input("paymentReference")} maxLength={100} required /></label>}
            {paymentMode === "UPI" && Number(values.amountReceived) > 0 && (
              <div className={styles.fullWidth} style={{ display: "flex", alignItems: "center", gap: 14, padding: 10, borderRadius: 8, background: "var(--workspace-chrome, #f8fafc)", border: "1px solid var(--pms-blue-border, #e2e8f0)" }}>
                {upiId ? (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={`https://api.qrserver.com/v1/create-qr-code/?size=140x140&data=${encodeURIComponent(`upi://pay?pa=${upiId}&pn=Hotel%20Kohinoor&am=${Number(values.amountReceived).toFixed(2)}&cu=INR`)}`}
                      alt="UPI QR Code"
                      width={120}
                      height={120}
                      style={{ borderRadius: 6, background: "#fff", padding: 4 }}
                    />
                    <div style={{ fontSize: "0.82rem" }}>
                      <strong>Scan &amp; Pay ₹{Number(values.amountReceived).toLocaleString("en-IN")}</strong>
                      <div style={{ opacity: 0.75 }}>UPI ID: {upiId}</div>
                    </div>
                  </>
                ) : (
                  <small>UPI ID not set. Add it in <Link href="/settings">Settings → Payment Method (UPI QR)</Link>.</small>
                )}
              </div>
            )}
          </>
        )}
      </fieldset>
      {state.error && <p role="alert" className={styles.error}>{state.error}</p>}
      <div className={styles.actions}>
        {step > 1 && (
          <button type="button" className={styles.checkRooms} onClick={() => setStep((s) => (s === 3 ? 2 : 1))}>
            ← Back
          </button>
        )}
        {step < 3 ? (
          <button className="button" type="button" onClick={() => setStep((s) => (s === 1 ? 2 : 3))}>
            Next →
          </button>
        ) : (
          <button className="button" type="submit" disabled={pending || !category || (paid && !paymentMode)} aria-busy={pending}>
            Save walk-in booking
          </button>
        )}
        <Link href={cancelHref} scroll={false} replace>Cancel</Link>
      </div>
    </form>
  );
}
