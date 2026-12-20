import { BookingSavedToast } from "@/components/action-toast";
import { LinkPending } from "@/components/link-pending";
import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, BedDouble, CalendarDays, DoorOpen } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { getFrontDesk, type DeskBooking } from "@/lib/front-desk";
import { hotelToday, savedWalkInReference } from "./reservations/data";
import { BookingOverlay } from "./reservations/booking-overlay";
import { BillDialogContent, BookingDialogContent, LoadingDialog, loadBillDialog, loadBookingDialog } from "./reservations/loading-dialogs";
import { WalkInContent } from "./reservations/new/walk-in-content";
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

const bookingViews = {
  arrivals: { title: "Arrivals today", empty: "No arrivals scheduled today." },
  departures: { title: "Departures today", empty: "No departures scheduled today." },
  ongoing: { title: "Ongoing stays", empty: "No ongoing bookings for today." },
} as const;

function BookingList({ id, title, empty, bookings, detailHref = "/?" }: {
  id: string;
  title: string;
  empty: string;
  bookings: DeskBooking[];
  detailHref?: string;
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
                <Link href={detailHref + "bill=" + encodeURIComponent(booking.id)} scroll={false}>Settle &amp; Check Out<LinkPending /></Link>
              ) : (
                <Link href={detailHref + "booking=" + encodeURIComponent(booking.id) + (id === "arrivals" ? "&checkIn=1" : "")} scroll={false}>
                  {id === "arrivals" ? "Check in" : "Manage"}
                  <LinkPending />
                </Link>
              )}
              {!(id === "departures" && booking.arrived_at && booking.status === "CONFIRMED") &&
                <Link href={detailHref + "bill=" + encodeURIComponent(booking.id)} scroll={false}>Bill<LinkPending /></Link>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function AvailabilityList({ categories }: { categories: Awaited<ReturnType<typeof getFrontDesk>>["availability"] }) {
  return (
    <section id="availability" className={styles.panel} aria-labelledby="availability-heading">
      <div className={styles.panelHeading}>
        <h2 id="availability-heading">Room availability tonight</h2>
        <Link href="/rooms">View rooms</Link>
      </div>
      {categories.length === 0 ? <p className={styles.empty}>No room categories listed.</p> : (
        <ul className={styles.list}>
          {categories.map((category) => (
            <li key={category.id}>
              <span>{category.title}</span>
              <span className={styles.availability}>{category.available} available</span>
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
  const requestedView = params.view;
  const view = requestedView === "arrivals" || requestedView === "departures" ||
    requestedView === "ongoing" || requestedView === "availability" ? requestedView : null;
  const viewHref = view ? "/?view=" + view : "/";
  const detailHref = view ? viewHref + "&" : "/?";
  const showNew = !view && params.new === "1";
  const saved = savedWalkInReference(params.saved);
  const bookingId = !showNew && typeof params.bill === "string" && /^[a-zA-Z0-9_-]{1,160}$/.test(params.bill) ? params.bill : "";
  const detailId = !showNew && !bookingId && typeof params.booking === "string" && /^[a-zA-Z0-9_-]{1,160}$/.test(params.booking) ? params.booking : "";
  const inventoryDays = view === null ? 7 : view === "availability" ? 1 : 0;
  const bookingData = detailId ? loadBookingDialog(detailId) : null;
  const billData = bookingId ? loadBillDialog(bookingId) : null;
  const desk = await getFrontDesk({ inventoryDays }).catch((error: unknown) => {
    console.error("Could not load Front Desk", error);
    return null;
  });
  const billCloseHref = params.returnToBooking === "1" ? `${detailHref}booking=${encodeURIComponent(bookingId)}` : viewHref;

  if (!desk) {
    return (
      <div className="page-heading">
        <p role="alert">Front Desk could not load. Refresh to try again.</p>
        <ReservationsRefresh />
        {view && <Link href="/">Back to Front Desk</Link>}
      </div>
    );
  }

  const hour = Number(hotelHour.format(new Date()));
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  const metrics = [
    { label: "Arrivals today", count: desk.arrivals.length, icon: ArrowDownLeft, href: "/?view=arrivals" },
    { label: "Departures today", count: desk.departures.length, icon: ArrowUpRight, href: "/?view=departures" },
    { label: "Ongoing stays", count: desk.ongoing.length, icon: BedDouble, href: "/?view=ongoing" },
    { label: "Bookable tonight", count: desk.availability.reduce((sum, item) => sum + item.available, 0), icon: DoorOpen, href: "/?view=availability" },
  ];

  return (
    <div className={styles.desk}>
      <div className="page-heading">
        <div className={styles.heading}>
          <h2 className={styles.greeting}>{view ? "Front Desk" : `${greeting}, Hotel Kohinoor`}</h2>
          <time className={styles.date} dateTime={desk.day}>
            <CalendarDays size={17} aria-hidden="true" />
            {dateLabel.format(new Date(desk.day))}
          </time>
        </div>
        <div className={styles.actions}>
          <ReservationsRefresh autoRefresh={!showNew && !detailId && !bookingId} />
          {view ? <Link className="button" href="/">Back to Front Desk</Link> : (
            <>
              <Link className="button" href="/?new=1" scroll={false} prefetch={false}>+ New walk-in<LinkPending /></Link>
              <Link className="button" href="/reservations">Open reservations</Link>
            </>
          )}
        </div>
      </div>
      {saved && <BookingSavedToast reference={saved} />}

      {view === "availability" ? <AvailabilityList categories={desk.availability} /> : view ? (
        <BookingList id={view} {...bookingViews[view]} bookings={desk[view]} detailHref={detailHref} />
      ) : (
        <>
          <nav className={styles.metrics} aria-label="Front Desk summary">
            {metrics.map(({ label, count, icon: Icon, href }) => (
              <Link className={styles.metric} key={href} href={href}>
                <span className={styles.icon}><Icon size={20} aria-hidden="true" /></span>
                <span><strong>{count}</strong><small>{label}</small></span>
                <LinkPending />
              </Link>
            ))}
          </nav>

          <div className={styles.sections}>
            <RoomOccupancyChart days={desk.occupancy} />
            <AvailabilityList categories={desk.availability} />
            <BookingList id="arrivals" {...bookingViews.arrivals} bookings={desk.arrivals} />
            <BookingList id="departures" {...bookingViews.departures} bookings={desk.departures} />
            <BookingList id="ongoing" {...bookingViews.ongoing} bookings={desk.ongoing} />
          </div>
        </>
      )}

      {showNew && (
        <LoadingDialog title="New walk-in booking" closeHref="/">
          <BookingOverlay title="New walk-in booking" closeHref="/">
            <WalkInContent today={hotelToday()} cancelHref="/" returnTo="desk" />
          </BookingOverlay>
        </LoadingDialog>
      )}
      {bookingData && (
        <LoadingDialog key={detailId + (params.checkIn === "1" ? "-check-in" : "")} title="Booking details" closeHref={viewHref}>
          <BookingDialogContent data={bookingData} openCheckIn={params.checkIn === "1"}
            billHref={`${detailHref}bill=${encodeURIComponent(detailId)}&returnToBooking=1`} closeHref={viewHref} />
        </LoadingDialog>
      )}
      {billData && (
        <LoadingDialog key={"bill-" + bookingId} title="Bill" closeHref={billCloseHref}>
          <BillDialogContent data={billData} closeHref={billCloseHref} />
        </LoadingDialog>
      )}
    </div>
  );
}
