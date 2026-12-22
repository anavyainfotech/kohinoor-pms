"use client";

import { useRouter } from "next/navigation";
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
  const router = useRouter();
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
        {!isCheckedIn ? (
          <button type="button" className="button" disabled={busy} onClick={() => setCheckingIn((open) => !open)}>
            {checkingIn ? "Close Check-in" : booking.assigned_room_numbers?.length ? "Check In" : "Assign Room & Check In"}
          </button>
        ) : (
          <button type="button" className="button" disabled={busy} onClick={() => runAction(async () => {
            const result = await checkOutBookingAction(booking.id);
            if (result.message) router.replace(billHref, { scroll: false });
            return result;
          })}>
            Check Out
          </button>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={() => setEditing((v) => !v)}
          className={styles.editBooking}
        >
          {editing ? "Close Edit" : "Edit Stay / Room"}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            if (window.confirm("Cancel this booking?")) {
              runAction(() => cancelBookingAction(booking.id));
            }
          }}
          className={styles.cancelBooking}
        >
          Cancel Booking
        </button>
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
        <form action={checkInAction} style={{ display: "grid", gap: 8 }}>
          <label style={{ display: "grid", gap: 4 }}>
            Guest address
            <textarea name="guestAddress" defaultValue={booking.guest_address ?? ""} maxLength={500} required rows={2} disabled={busy} />
          </label>
          <label>
            <input type="checkbox" name="idVerified" required disabled={busy} /> Guest ID verified
          </label>
          <button className="button" type="submit" disabled={busy} aria-busy={checkInPending}>
            Confirm Check-in
          </button>
        </form>
      )}

      {editing && (
        <form action={editAction} style={{ display: "grid", gap: 10, paddingTop: 8, borderTop: "1px solid #e7e5e4" }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}>
            <label style={{ display: "grid", gap: 4, fontSize: ".8rem" }}>
              Check-in
              <input type="date" name="checkIn" defaultValue={booking.check_in} required disabled={busy} style={{ minHeight: 34, padding: "4px 8px", border: "1px solid #d6d3d1", borderRadius: 7 }} />
            </label>
            <label style={{ display: "grid", gap: 4, fontSize: ".8rem" }}>
              Check-out
              <input type="date" name="checkOut" defaultValue={booking.check_out} required disabled={busy} style={{ minHeight: 34, padding: "4px 8px", border: "1px solid #d6d3d1", borderRadius: 7 }} />
            </label>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}>
            <label style={{ display: "grid", gap: 4, fontSize: ".8rem" }}>
              Check-in time (IST)
              <input type="time" name="checkInTime" defaultValue={booking.check_in_time ?? ""} disabled={busy} style={{ minHeight: 34, padding: "4px 8px", border: "1px solid #d6d3d1", borderRadius: 7 }} />
            </label>
            <label style={{ display: "grid", gap: 4, fontSize: ".8rem" }}>
              Check-out time (IST)
              <input type="time" name="checkOutTime" defaultValue={booking.check_out_time ?? ""} disabled={busy} style={{ minHeight: 34, padding: "4px 8px", border: "1px solid #d6d3d1", borderRadius: 7 }} />
            </label>
          </div>
          <small>Leave times blank to use the recorded check-in and checkout times.</small>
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

export function CheckoutButton({ bookingId, disabled = false }: { bookingId: string; disabled?: boolean }) {
  const [state, submit, pending] = useActionState(async () => {
    const result = await checkOutBookingAction(bookingId);
    showActionToast(result);
    return result;
  }, {});
  return (
    <form action={submit}>
      <button className="button" type="submit" disabled={disabled || pending} aria-busy={pending}>
        Check Out
      </button>
      {state.error && <p role="alert">{state.error}</p>}
    </form>
  );
}
