import { BookingSavedToast } from "@/components/action-toast";
import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, BedDouble, CalendarDays, DoorOpen } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { getDraftBill } from "@/lib/billing";
import { getFrontDesk, type DeskBooking } from "@/lib/front-desk";
import { getGuestKyc } from "@/lib/kyc";
import { BookingDetailsOverlay } from "./reservations/booking-detail-content";
import { getBookingDetails, hotelToday, savedWalkInReference } from "./reservations/data";
import { BookingOverlay } from "./reservations/booking-overlay";
import { WalkInContent } from "./reservations/new/walk-in-content";
import { DraftBillModal } from "./billing/draft-bill-modal";
import { ReservationsRefresh } from "./reservations/reservations-refresh";
import { RoomOccupancyChart } from "./room-occupancy-chart";
import styles from "./front-desk.module.css";

const dateLabel = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

const hotelHour = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  hour: "numeric",
  hourCycle: "h23",
});

function BookingList({ id, title, empty, bookings, actionLabel }: {
  id: string;
  title: string;
  empty: string;
  bookings: DeskBooking[];
  actionLabel: string;
}) {
  return (
    <section id={id} className={styles.panel} aria-labelledby={id + "-heading"}>
      <h2 id={id + "-heading"}>{title}</h2>
      {bookings.length === 0 ? <p className={styles.empty}>{empty}</p> : (
        <ul className={styles.list}>
          {bookings.map((booking) => (
            <li key={booking.id}>
              <div>
                <strong>{booking.guest_name || "Guest"}</strong>
                <small>{booking.booking_number}</small>
              </div>
              <div>
                <span>{booking.room_title}</span>
                <small>{booking.assigned_room_numbers?.length
                  ? "Room " + booking.assigned_room_numbers.join(", ")
                  : booking.rooms_count + (booking.rooms_count === 1 ? " room" : " rooms")}</small>
              </div>
              {booking.status === "COMPLETED" && <small>Completed</small>}
              {id === "departures" && booking.arrived_at && booking.status === "CONFIRMED" ? (
                <Link href={"/?bill=" + booking.id} scroll={false}>Settle &amp; Check Out</Link>
              ) : (
                <Link href={"/?booking=" + booking.id + (id === "arrivals" ? "&checkIn=1" : "")} scroll={false}>
                  {id === "departures" ? "Manage" : actionLabel}
                </Link>
              )}
              {!(id === "departures" && booking.arrived_at && booking.status === "CONFIRMED") &&
                <Link href={"/?bill=" + booking.id} scroll={false}>Bill</Link>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default async function FrontDesk({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const showNew = params.new === "1";
  const saved = savedWalkInReference(params.saved);
  const bookingId = !showNew && typeof params.bill === "string" && /^[a-zA-Z0-9_-]{1,160}$/.test(params.bill) ? params.bill : "";
  const detailId = !showNew && !bookingId && typeof params.booking === "string" && /^[a-zA-Z0-9_-]{1,160}$/.test(params.booking) ? params.booking : "";
  const [desk, bill, booking, kyc] = await Promise.all([
    getFrontDesk().catch((error: unknown) => {
      console.error("Could not load Front Desk", error);
      return null;
    }),
    bookingId ? getDraftBill(bookingId).catch(() => null) : Promise.resolve(null),
    detailId ? getBookingDetails(detailId).catch(() => null) : Promise.resolve(null),
    detailId ? getGuestKyc(detailId).catch(() => null) : Promise.resolve(null),
  ]);

  if (!desk) {
    return (
      <div className="page-heading">
        <p role="alert">Front Desk could not load. Refresh to try again.</p>
        <ReservationsRefresh />
      </div>
    );
  }

  const hour = Number(hotelHour.format(new Date()));
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  const metrics = [
    { label: "Arrivals today", count: desk.arrivals.length, icon: ArrowDownLeft, target: "arrivals" },
    { label: "Departures today", count: desk.departures.length, icon: ArrowUpRight, target: "departures" },
    { label: "Ongoing stays", count: desk.ongoing.length, icon: BedDouble, target: "ongoing" },
    { label: "Bookable tonight", count: desk.availability.reduce((sum, item) => sum + item.available, 0), icon: DoorOpen, target: "availability" },
  ];

  return (
    <div className={styles.desk}>
      <div className="page-heading">
        <div className={styles.heading}>
          <h2 className={styles.greeting}>{greeting}, Hotel Kohinoor</h2>
          <time className={styles.date} dateTime={desk.day}>
            <CalendarDays size={17} aria-hidden="true" />
            {dateLabel.format(new Date(desk.day))}
          </time>
        </div>
        <div className={styles.actions}>
          <ReservationsRefresh />
          <Link className="button" href="/?new=1" scroll={false} prefetch={false}>+ New walk-in</Link>
          <Link className="button" href="/reservations">Open reservations</Link>
        </div>
      </div>
      {saved && <BookingSavedToast reference={saved} />}

      <nav className={styles.metrics} aria-label="Front Desk summary">
        {metrics.map(({ label, count, icon: Icon, target }) => (
          <a className={styles.metric} key={target} href={"#" + target}>
            <span className={styles.icon}><Icon size={20} aria-hidden="true" /></span>
            <span><strong>{count}</strong><small>{label}</small></span>
          </a>
        ))}
      </nav>

      <div className={styles.sections}>
        <RoomOccupancyChart days={desk.occupancy} />
        <section id="availability" className={styles.panel} aria-labelledby="availability-heading">
          <div className={styles.panelHeading}>
            <h2 id="availability-heading">Room availability tonight</h2>
            <Link href="/rooms">View rooms</Link>
          </div>
          {desk.availability.length === 0 ? <p className={styles.empty}>No room categories listed.</p> : (
            <ul className={styles.list}>
              {desk.availability.map((category) => (
                <li key={category.id}>
                  <span>{category.title}</span>
                  <span className={styles.availability}>{category.available} available</span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <BookingList id="arrivals" title="Arrivals today" empty="No arrivals scheduled today." bookings={desk.arrivals} actionLabel="Check in" />
        <BookingList id="departures" title="Departures today" empty="No departures scheduled today." bookings={desk.departures} actionLabel="Check out" />
        <BookingList id="ongoing" title="Ongoing stays" empty="No ongoing bookings for today." bookings={desk.ongoing} actionLabel="Manage" />
      </div>
      {showNew && (
        <BookingOverlay title="New walk-in booking" closeHref="/" drawer>
          <WalkInContent today={hotelToday()} cancelHref="/" returnTo="desk" />
        </BookingOverlay>
      )}
      {detailId && <BookingDetailsOverlay drawer key={detailId + (params.checkIn === "1" ? "-check-in" : "")} booking={booking} kyc={kyc} openCheckIn={params.checkIn === "1"}
        billHref={`/?bill=${encodeURIComponent(detailId)}&returnToBooking=1`} closeHref="/" />}
      {bookingId && <DraftBillModal key={"bill-" + bookingId} bill={bill}
        closeHref={params.returnToBooking === "1" ? `/?booking=${encodeURIComponent(bookingId)}` : "/"} />}
    </div>
  );
}
