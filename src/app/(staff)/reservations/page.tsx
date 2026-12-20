import { BookingSavedToast } from "@/components/action-toast";
import Link from "next/link";
import { Plus } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { getDraftBill } from "@/lib/billing";
import { getGuestKyc } from "@/lib/kyc";
import { DraftBillModal } from "../billing/draft-bill-modal";
import { ReservationsRefresh } from "./reservations-refresh";
import { BookingOverlay } from "./booking-overlay";
import { BookingDetailsOverlay } from "./booking-detail-content";
import { WalkInContent } from "./new/walk-in-content";
import { RoomCalendar } from "./room-calendar";
import { WeekDatePicker } from "./week-date-picker";
import { getBookingDetails, getReservationCalendar, hotelToday, savedWalkInReference, validDay } from "./data";
import styles from "./reservations.module.css";

const firstStart = "1900-01-08";
const lastStart = "9999-12-17";

export default async function Reservations({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const today = hotelToday();
  const saved = savedWalkInReference(params.saved);
  const requestedStart = typeof params.start === "string" ? validDay(params.start) : "";
  const start = requestedStart && requestedStart >= firstStart && requestedStart <= lastStart ? requestedStart : today;
  const showNew = params.new === "1";
  const bookingId = !showNew && typeof params.booking === "string" && /^[a-zA-Z0-9_-]{1,160}$/.test(params.booking)
    ? params.booking : "";
  const calendarHref = "/reservations?start=" + start;
  const bookingHref = calendarHref + "&booking=" + encodeURIComponent(bookingId);
  const showBill = Boolean(bookingId) && params.bill === "1";
  const [week, booking, kyc, bill] = await Promise.all([
    getReservationCalendar(start).catch(() => null),
    bookingId && !showBill ? getBookingDetails(bookingId).catch(() => null) : Promise.resolve(null),
    bookingId && !showBill ? getGuestKyc(bookingId).catch(() => null) : Promise.resolve(null),
    showBill ? getDraftBill(bookingId).catch(() => null) : Promise.resolve(null),
  ]);

  return (
    <section aria-label="Room Calendar">
      <div className={styles.heading}>
        <p className={styles.description}>View reservations and room blocks for the selected week.</p>
        <div className={styles.headingActions}>
          <ReservationsRefresh autoRefresh={!showNew && !bookingId} />
          <WeekDatePicker key={start} start={start} today={today} first={firstStart} last={lastStart} />
          <Link href={calendarHref + "&new=1"} scroll={false} prefetch={false} className={"button " + styles.newBooking}>
            <Plus size={16} aria-hidden="true" /> New Booking
          </Link>
        </div>
      </div>
      {saved && <BookingSavedToast reference={saved} />}
      {week ? <RoomCalendar data={week} start={start} today={today} /> : (
        <p role="alert">Room calendar could not be loaded. Refresh to retry.</p>
      )}
      {showNew && (
        <BookingOverlay key="new" title="New walk-in booking" closeHref={calendarHref}>
          <WalkInContent today={today} cancelHref={calendarHref} />
        </BookingOverlay>
      )}
      {bookingId && !showBill && (
        <BookingDetailsOverlay key={bookingId} booking={booking} kyc={kyc} billHref={bookingHref + "&bill=1"} closeHref={calendarHref} />
      )}
      {showBill && <DraftBillModal key={"bill-" + bookingId} bill={bill} closeHref={bookingHref} />}
    </section>
  );
}
