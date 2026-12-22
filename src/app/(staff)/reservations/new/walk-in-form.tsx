"use client";

import Link from "next/link";
import { useActionState, useState, useTransition } from "react";
import { useActionToast } from "@/components/action-toast";
import { Dropdown } from "@/components/dropdown";
import { createWalkIn, loadWalkInRooms } from "./actions";
import styles from "./walk-in.module.css";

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
  const [category, setCategory] = useState("");
  const [idType, setIdType] = useState("AADHAAR");
  const [rate, setRate] = useState("");
  const [values, setValues] = useState({
    guest: "", phone: "", email: "", checkIn: today, checkOut: tomorrow, rooms: "1", adults: "1", children: "0",
    amountReceived: "", paymentReference: "", arrivalTime: arrivalDefault,
  });
  const [paid, setPaid] = useState(false);
  const [paymentMode, setPaymentMode] = useState("");
  const [checkInNow, setCheckInNow] = useState(false);
  const [idVerified, setIdVerified] = useState(false);
  const [address, setAddress] = useState("");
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
          ...(name === "checkIn" ? { arrivalTime: value === today ? arrivalDefault : "" } : {}),
        }));
      },
    };
  }
  const selected = options.find((option) => option.value === category);

  return (
    <form action={action} className={styles.form}>
      <input type="hidden" name="requestId" value={requestId} />
      {returnTo && <input type="hidden" name="returnTo" value={returnTo} />}
      <fieldset disabled={pending} className={styles.fields}>
        <legend>Guest details</legend>
        <label>Guest name<input {...input("guest")} autoComplete="off" maxLength={120} required /></label>
        <label>Phone<input {...input("phone")} type="tel" maxLength={24} required /></label>
        <details className={styles.fullWidth} onInvalidCapture={(event) => { event.currentTarget.open = true; }}>
          <summary className={styles.optionalSummary}>Email and guest ID (optional)</summary>
          <div className={styles.optionalFields}>
            <label>Email (optional)<input {...input("email")} type="email" maxLength={254} /></label>
            <div className={styles.roomField}>
              <span>ID type (optional)</span>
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
            <label>ID number (optional)<input name="idNumber" autoComplete="off" maxLength={40} placeholder="e.g. 1234 5678 9012" /></label>
          </div>
        </details>
      </fieldset>
      <fieldset disabled={pending} className={styles.fields}>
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
        <details className={styles.fullWidth} onInvalidCapture={(event) => { event.currentTarget.open = true; }}>
          <summary className={styles.optionalSummary}>Stay options · {values.checkIn} to {values.checkOut} · {values.rooms} room(s)</summary>
          <div className={styles.optionalFields}>
            <label>Check-in<input {...input("checkIn")} type="date" required /></label>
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
          </div>
        </details>
      </fieldset>
      <fieldset disabled={pending} className={styles.fields}>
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
          </>
        )}
      </fieldset>
      {canCheckIn && (
        <fieldset disabled={pending} className={styles.fields}>
          <legend>Check-in</legend>
          <label className={styles.checkbox + " " + styles.fullWidth}>
            <input name="checkInNow" type="checkbox" checked={checkInNow} onChange={(event) => setCheckInNow(event.target.checked)} />{values.checkIn < today ? "Record past check-in" : "Check in now"}
          </label>
          {checkInNow && (
            <>
              <label>Arrival time (IST)<input {...input("arrivalTime")} type="datetime-local" min={values.checkIn + "T00:00"} max={values.checkIn + "T23:59"} required /></label>
              <label className={styles.checkbox}><input name="idVerified" type="checkbox" checked={idVerified}
                onChange={(event) => setIdVerified(event.target.checked)} required />Guest ID verified</label>
              <label className={styles.fullWidth}>Guest address<textarea name="guestAddress" value={address} rows={2}
                onChange={(event) => setAddress(event.target.value)} maxLength={500} required /></label>
            </>
          )}
        </fieldset>
      )}
      {state.error && <p role="alert" className={styles.error}>{state.error}</p>}
      <div className={styles.actions}>
        <button className="button" type="submit" disabled={pending || !category || (paid && !paymentMode)} aria-busy={pending}>Save walk-in booking</button>
        <Link href={cancelHref} scroll={false} replace>Cancel</Link>
      </div>
    </form>
  );
}
