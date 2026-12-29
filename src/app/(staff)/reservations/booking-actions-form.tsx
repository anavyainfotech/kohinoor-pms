"use client";

import Link from "next/link";

import { useActionState, useState, useTransition } from "react";
import { showActionToast, useActionToast } from "@/components/action-toast";
import type { BookingDetails } from "./data";
import styles from "./booking-overlay.module.css";
import {
  cancelBookingAction,
  checkInBookingAction,
  checkOutBookingAction,
  updateBookingStayAction,
} from "./booking-actions";

export function BookingActionsForm({ booking, billHref, openCheckIn = false }: {
  booking: BookingDetails;
  billHref: string;
  openCheckIn?: boolean;
}) {
  const [checkingIn, setCheckingIn] = useState(openCheckIn);
  const [checkInState, checkInAction, checkInPending] = useActionState(checkInBookingAction.bind(null, booking.id), {});
  const [editing, setEditing] = useState(false);
  const [pendingAction, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{ error?: string; message?: string }>({});
  const [editState, editAction, editPending] = useActionState(
    updateBookingStayAction.bind(null, booking.id),
    {},
  );

  useActionToast(checkInState);
  useActionToast(editState);

  if (booking.status !== "CONFIRMED") return null;

  const isCheckedIn = Boolean(booking.arrived_at);
  const busy = pendingAction || editPending || checkInPending;

  function runAction(fn: () => Promise<{ error?: string; message?: string }>) {
    setFeedback({});
    startTransition(async () => {
      const res = await fn();
      showActionToast(res);
      setFeedback(res);
    });
  }

  return (
    <div className={styles.bookingActions}>
      <div className={styles.bookingActionRow}>
        <button type="button" className="button" disabled={busy} onClick={() => { setCheckingIn(false); setEditing((value) => !value); }}>
          {editing ? "Close Edit" : "Edit Stay / Room"}
        </button>
        {!isCheckedIn ? (
          <button type="button" className="button" disabled={busy} onClick={() => { setEditing(false); setCheckingIn((open) => !open); }}>
            {checkingIn ? "Close Check-in" : booking.assigned_room_numbers?.length ? "Check In" : "Assign Room & Check In"}
          </button>
        ) : (
          <Link className="button" href={billHref} scroll={false} prefetch={false}>
            Check Out
          </Link>
        )}
        {!isCheckedIn && (
          <button type="button" disabled={busy} onClick={() => {
            if (window.confirm("Cancel this booking?")) runAction(() => cancelBookingAction(booking.id));
          }} className={styles.cancelBooking}>Cancel Booking</button>
        )}
      </div>
      {pendingAction && <span data-pms-pending aria-hidden="true" />}

      {(feedback.error || editState.error || checkInState.error) && (
        <p role="alert" style={{ margin: 0, color: "#991b1b", fontSize: ".8rem" }}>
          {feedback.error || editState.error || checkInState.error}
        </p>
      )}
      {(feedback.message || editState.message) && (
        <p role="status" style={{ margin: 0, fontSize: ".8rem" }}>
          {feedback.message || editState.message}
        </p>
      )}

      {!isCheckedIn && checkingIn && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm Check-in"
          style={{
            position: "fixed", inset: 0, zIndex: 60, background: "rgba(15, 23, 42, 0.45)",
            display: "grid", placeItems: "center", padding: 16,
          }}
        >
          <form
            action={checkInAction}
            style={{
              width: "min(400px, 100%)", background: "#fff", borderRadius: 12, padding: 20,
              display: "grid", gap: 14, boxShadow: "0 20px 45px rgba(15, 23, 42, 0.25)",
            }}
          >
            <h3 style={{ margin: 0, fontSize: "1.05rem" }}>Confirm Check-in</h3>
            <p style={{ margin: 0, fontSize: "0.85rem", opacity: 0.8 }}>
              Check in <strong>{booking.guest_name}</strong> ({booking.booking_number})?
            </p>
            <label>Guest address<input name="guestAddress" defaultValue={booking.guest_address ?? ""} maxLength={500} required /></label>
            <label>Arrival time (IST)<input name="arrivalTime" type="datetime-local" defaultValue={booking.check_in + "T" + (booking.check_in_time ?? new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" }).format(new Date()))} required /></label>
            <label><input name="idVerified" type="checkbox" required /> Guest ID verified</label>
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
              <button type="button" onClick={() => setCheckingIn(false)} disabled={busy}
                style={{ padding: "8px 14px", borderRadius: 8, border: "1px solid #d6d3d1", background: "#fff", cursor: "pointer" }}>
                Cancel
              </button>
              <button className="button" type="submit" disabled={busy} aria-busy={checkInPending}>
                Confirm Check-in
              </button>
            </div>
          </form>
        </div>
      )}

      {editing && (
        <form action={editAction} style={{ display: "grid", gap: 10, paddingTop: 8, borderTop: "1px solid #e7e5e4" }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}>
            <label style={{ display: "grid", gap: 4, fontSize: ".8rem" }}>
              Check-in
              <input type="date" name="checkIn" defaultValue={booking.check_in} required disabled={busy} style={{ minHeight: 34, padding: "4px 8px", border: "1px solid #d6d3d1", borderRadius: 7 }} />
            </label>
            <label style={{ display: "grid", gap: 4, fontSize: ".8rem" }}>
              {booking.manual_walk_in ? "Expected check-out" : "Check-out"}
              <input type="date" name="checkOut" defaultValue={booking.check_out} required disabled={busy} style={{ minHeight: 34, padding: "4px 8px", border: "1px solid #d6d3d1", borderRadius: 7 }} />
            </label>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}>
            <label style={{ display: "grid", gap: 4, fontSize: ".8rem" }}>
              Check-in time (IST)
              <input type="time" name="checkInTime" defaultValue={booking.check_in_time ?? ""} required={booking.manual_walk_in} disabled={busy} style={{ minHeight: 34, padding: "4px 8px", border: "1px solid #d6d3d1", borderRadius: 7 }} />
            </label>
            {booking.manual_walk_in ? <label style={{ display: "grid", gap: 4, fontSize: ".8rem" }}>Stay billed so far (days)<input type="number" name="stay" defaultValue={booking.nights} min={1} max={3650} required disabled={busy} /></label> : (
              <label style={{ display: "grid", gap: 4, fontSize: ".8rem" }}>Check-out time (IST)<input type="time" name="checkOutTime" defaultValue={booking.check_out_time ?? ""} disabled={busy} style={{ minHeight: 34, padding: "4px 8px", border: "1px solid #d6d3d1", borderRadius: 7 }} /></label>
            )}
          </div>
          <small>{booking.manual_walk_in ? "Actual checkout time is entered when checking out. Room charges can be updated in the bill." : "Leave times blank to use the recorded check-in and checkout times."}</small>
          <label style={{ display: "grid", gap: 4, fontSize: ".8rem" }}>
            Assigned room numbers (comma-separated)
            <input
              type="text"
              name="assignedRooms"
              defaultValue={booking.assigned_room_numbers?.join(", ") ?? ""}
              placeholder="e.g. 101, 102"
              disabled={busy}
              style={{ minHeight: 34, padding: "4px 8px", border: "1px solid #d6d3d1", borderRadius: 7 }}
            />
          </label>
          <div style={{ display: "flex", gap: 10 }}>
            <button type="submit" className="button" disabled={busy} aria-busy={editPending}>
              Save Changes
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

export function CheckoutButton({ bookingId, disabled = false, savedCheckout, manualCheckout = false }: { bookingId: string; disabled?: boolean; savedCheckout?: string; manualCheckout?: boolean }) {
  const [open, setOpen] = useState(false);
  function currentHotelDateTime() {
    return new Intl.DateTimeFormat("sv-SE", {
      timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
    }).format(new Date()).replace(" ", "T");
  }
  const defaultOut = currentHotelDateTime();
  const [latestCheckout, setLatestCheckout] = useState(defaultOut);
  const [checkOutTime, setCheckOutTime] = useState(manualCheckout ? "" : savedCheckout || defaultOut);
  const [state, submit, pending] = useActionState(async (_prev: { error?: string }, formData: FormData) => {
    const collect = Number(formData.get("collectAmount") ?? 0);
    if (collect > 0) {
      const { recordPayment } = await import("../billing/actions");
      const payForm = new FormData();
      payForm.set("amount", String(collect));
      payForm.set("method", String(formData.get("collectMethod") || "CASH"));
      payForm.set("reference", "Checkout payment");
      const payRes = await recordPayment(bookingId, {}, payForm);
      if (payRes?.error) {
        showActionToast(payRes);
        return payRes;
      }
    }
    const checkOutTime = String(formData.get("checkOutTime") || "");
    const result = await checkOutBookingAction(bookingId, checkOutTime || undefined);
    showActionToast(result);
    if (!result.error) setOpen(false);
    return result;
  }, {});
  return (
    <>
      <button className="button" type="button" disabled={disabled || pending} onClick={() => { const now = currentHotelDateTime(); setLatestCheckout(now); setCheckOutTime(manualCheckout ? "" : savedCheckout || now); setOpen(true); }}>
        Check Out
      </button>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm Check-out"
          style={{
            position: "fixed", inset: 0, zIndex: 60, background: "rgba(15, 23, 42, 0.45)",
            display: "grid", placeItems: "center", padding: 16,
          }}
        >
          <form
            action={submit}
            style={{
              width: "min(400px, 100%)", background: "#fff", borderRadius: 12, padding: 20,
              display: "grid", gap: 14, boxShadow: "0 20px 45px rgba(15, 23, 42, 0.25)",
            }}
          >
            <h3 style={{ margin: 0, fontSize: "1.05rem" }}>Confirm Check-out</h3>
            <label style={{ display: "grid", gap: 6, fontSize: "0.85rem" }}>
              Actual check-out date and time (IST)
              <input
                type="datetime-local"
                name="checkOutTime"
                value={checkOutTime}
                max={latestCheckout}
                onFocus={() => setLatestCheckout(currentHotelDateTime())}
                onChange={(e) => { setLatestCheckout(currentHotelDateTime()); setCheckOutTime(e.target.value); }}
                required
                style={{ padding: "8px 10px", borderRadius: 8, border: "1px solid #d6d3d1" }}
              />
            </label>
            {state.error && <p role="alert" style={{ margin: 0, color: "#b91c1c", fontSize: "0.82rem" }}>{state.error}</p>}
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
              <button type="button" onClick={() => setOpen(false)} disabled={pending}
                style={{ padding: "8px 14px", borderRadius: 8, border: "1px solid #d6d3d1", background: "#fff", cursor: "pointer" }}>
                Cancel
              </button>
              <button className="button" type="submit" disabled={disabled || pending} aria-busy={pending}>
                Confirm Check-out
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
