import { LinkPending } from "@/components/link-pending";
import { BookingSavedToast } from "@/components/action-toast";
import Link from "next/link";
import { Plus } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { ReservationsRefresh } from "./reservations-refresh";
import { BookingOverlay } from "./booking-overlay";
import { BillDialogContent, BookingDialogContent, LoadingDialog, loadBillDialog, loadBookingDialog } from "./loading-dialogs";
import { WalkInContent } from "./new/walk-in-content";
import { RoomCalendar } from "./room-calendar";
import { WeekDatePicker } from "./week-date-picker";
import { getReservationCalendar, hotelToday, savedWalkInReference, validDay } from "./data";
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
  const bookingData = bookingId && !showBill ? loadBookingDialog(bookingId) : null;
  const billData = showBill ? loadBillDialog(bookingId) : null;
  const week = await getReservationCalendar(start).catch(() => null);

  return (
    <section aria-label="Room Calendar">
      <div className={styles.heading}>
        <p className={styles.description}>View reservations and room blocks for the selected week.</p>
        <div className={styles.headingActions}>
          <ReservationsRefresh autoRefresh={!showNew && !bookingId} />
          <WeekDatePicker key={start} start={start} today={today} first={firstStart} last={lastStart} />
          <Link href={calendarHref + "&new=1"} scroll={false} prefetch={false} className={"button " + styles.newBooking}>
            <Plus size={16} aria-hidden="true" /> New Booking
            <LinkPending />
          </Link>
        </div>
      </div>
      {saved && <BookingSavedToast reference={saved} />}
      {week ? <RoomCalendar data={week} start={start} today={today} /> : (
        <p role="alert">Room calendar could not be loaded. Refresh to retry.</p>
      )}
      {showNew && (
        <LoadingDialog key="new" title="New walk-in booking" closeHref={calendarHref}>
          <BookingOverlay title="New walk-in booking" closeHref={calendarHref}>
            <WalkInContent today={today} cancelHref={calendarHref} />
          </BookingOverlay>
        </LoadingDialog>
      )}
      {bookingData && (
        <LoadingDialog key={bookingId} title="Booking details" closeHref={calendarHref}>
          <BookingDialogContent data={bookingData} billHref={bookingHref + "&bill=1"} closeHref={calendarHref} />
        </LoadingDialog>
      )}
      {billData && (
        <LoadingDialog key={"bill-" + bookingId} title="Bill" closeHref={bookingHref}>
          <BillDialogContent data={billData} closeHref={bookingHref} />
        </LoadingDialog>
      )}
    </section>
  );
}
