import { formatStayDateTime } from "@/lib/stay-time";
import type { ReactNode } from "react";
import type { BookingDetails } from "./data";
import type { GuestKyc } from "@/lib/kyc";
import { BookingActionsForm } from "./booking-actions-form";
import { BookingOverlay } from "./booking-overlay";
import { GuestKycForm } from "./kyc-form";
import styles from "./booking-overlay.module.css";

const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
const day = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" });
const timestamp = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

function label(value: string | null) {
  return value?.replaceAll("_", " ").toLowerCase().replace(/^./, (letter) => letter.toUpperCase());
}

function Section({ title, fields, children }: {
  title: string;
  fields: [string, string | number | null | undefined][];
  children?: ReactNode;
}) {
  return (
    <section className={styles.detailGroup}>
      <h3>{title}</h3>
      <dl>
        {fields.map(([name, value]) => (
          <div key={name}><dt>{name}</dt><dd>{value === "" || value == null ? "—" : value}</dd></div>
        ))}
      </dl>
      {children}
    </section>
  );
}

export function BookingDetailContent({ booking, kyc, billAction }: {
  booking: BookingDetails;
  kyc: GuestKyc | null;
  billAction?: ReactNode;
}) {
  const amountReceived = booking.payment_amount === null ? null : Number(booking.payment_amount);
  return (
    <div className={styles.bookingDetails}>
      <div className={styles.detailColumn}>
        <Section title="Reservation" fields={[
          ["Booking ID", booking.booking_number],
          ["Source", booking.source === "WALK_IN" ? "Walk-in" : label(booking.source) ?? "Website"],
          ["Status", label(booking.status)],
          [booking.manual_walk_in && booking.status === "COMPLETED" ? "Invoice date" : "Booked on", booking.manual_walk_in && booking.status === "COMPLETED" ? (booking.invoice_issued_at ? timestamp.format(new Date(booking.invoice_issued_at)) : null) : booking.created_at ? timestamp.format(booking.created_at) : null],
        ]} />
        <Section title="Stay" fields={[
          ["Check-in", formatStayDateTime(booking.check_in, booking.check_in_time, booking.arrived_at, day)],
          [booking.manual_walk_in && booking.status === "CONFIRMED" ? "Expected check-out" : "Check-out", formatStayDateTime(booking.check_out, booking.check_out_time, booking.checked_out_at, day)],
          ["Stay", booking.manual_walk_in ? booking.nights : booking.room_price > 0 ? Math.max(1, Math.round(booking.total_amount / booking.room_price)) : booking.nights], ["Room type", booking.room_title], ["Rooms booked", booking.rooms_count],
          ["Assigned rooms", booking.assigned_room_numbers?.join(", ") || "Unassigned"],
        ]} />
        {booking.arrived_at && <Section title="Arrival verification" fields={[
          ["Actual arrival", timestamp.format(booking.arrived_at)],
          ["Guest ID", booking.id_verified ? "Verified" : null],
          ["Address", booking.guest_address],
        ]} />}
        {booking.special_request && <Section title="Notes" fields={[["Special request", booking.special_request]]} />}
      </div>
      <div className={styles.detailColumn}>
        <Section title="Guest" fields={[
          ["Name", booking.guest_name], ["Phone", booking.guest_phone], ["Email", booking.guest_email],
          ...(booking.manual_walk_in ? [["Address", booking.guest_address] as [string, string | null]] : []),
          ["Adults", booking.adults], ["Children", booking.children],
          ...(kyc ? [["Guest ID", `${label(kyc.id_type)} · ${kyc.id_number && !kyc.id_number.startsWith("v1:") ? kyc.id_number : "•••• " + kyc.id_last4}`] as [string, string]] : []),
        ]}>
          {!kyc && <div className={styles.guestKyc}><GuestKycForm bookingId={booking.id} /></div>}
        </Section>
        <Section title="Payment" fields={[
          ["Status", label(booking.payment_status)], ["Method", label(booking.payment_method)],
          [booking.manual_walk_in ? "Rate per room" : "Nightly room rate", money.format(booking.room_price)], ["Subtotal", money.format(booking.total_amount)],
          ["Taxes", money.format(booking.taxes)], ["Total", money.format(booking.grand_total)],
          ...(amountReceived === null ? [] : [
            ["Amount received", money.format(amountReceived)],
            [booking.manual_walk_in && amountReceived > booking.grand_total ? "Advance credit" : "Balance due", money.format(booking.manual_walk_in ? Math.abs(booking.grand_total - amountReceived) : Math.max(0, booking.grand_total - amountReceived))],
            ["Latest payment mode", booking.payment_mode === "UPI" ? "UPI" : label(booking.payment_mode)],
            ["Latest transaction reference", booking.payment_reference],
          ] as [string, string | number | null | undefined][]),
        ]} />
        {billAction && <div className={styles.actions}>{billAction}</div>}
      </div>
    </div>
  );
}

export function BookingDetailsOverlay({ booking, billHref, closeHref, kyc, openCheckIn, drawer }: {
  booking: BookingDetails | null;
  billHref: string;
  closeHref: string;
  kyc: GuestKyc | null;
  openCheckIn?: boolean;
  drawer?: boolean;
}) {
  const billAction = null;
  const bookingActions = booking?.status === "CONFIRMED" && (
    <BookingActionsForm booking={booking} billHref={billHref} openCheckIn={openCheckIn} />
  );

  return (
    <BookingOverlay
      title={booking?.guest_name || "Booking details"}
      closeHref={closeHref}
      drawer={drawer}
      className={drawer ? undefined : `${styles.workflowModal} ${styles.bookingDetailsModal}`}
      actions={drawer ? undefined : billAction}
      footer={drawer ? undefined : bookingActions}
    >
      {booking ? (
        <>
          {drawer && bookingActions}
          <BookingDetailContent booking={booking} kyc={kyc} billAction={drawer ? billAction : undefined} />
        </>
      ) : <p role="alert">Booking details could not be loaded. Reopen the booking to retry.</p>}
    </BookingOverlay>
  );
}
