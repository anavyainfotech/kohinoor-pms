import { LinkPending } from "@/components/link-pending";
import Link from "next/link";
import { shiftDay, WEEK_LENGTH, type getReservationCalendar } from "./data";
import styles from "./reservations.module.css";

type CalendarData = Awaited<ReturnType<typeof getReservationCalendar>>;
type Entry = { key: string; label: string; code?: string; start: string; end: string; expectedCheckout?: string };
type Row = { key: string; name: string; category: string; entries: Entry[] };

const dayLabel = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

function CalendarRow({ row, days, start }: { row: Row; days: string[]; start: string }) {
  const end = shiftDay(days[0], WEEK_LENGTH);
  const lanes: number[] = [];
  return (
    <div className={styles.calendarRow}>
      <div className={styles.roomLabel}><strong>{row.name}</strong><small>{row.category}</small></div>
      <div className={styles.track}>
        {row.entries.sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end)).map((entry) => {
          const first = entry.start <= days[0] ? 0 : days.indexOf(entry.start);
          const last = entry.start === entry.end ? first + 1 : entry.end >= end ? WEEK_LENGTH : days.indexOf(entry.end);
          if (first < 0 || last <= first) return null;
          const freeLane = lanes.findIndex((occupiedUntil) => occupiedUntil <= first);
          const lane = freeLane < 0 ? lanes.length : freeLane;
          lanes[lane] = last;
          const detail = [entry.label, entry.code, entry.expectedCheckout ? "Checked in - expected checkout " + entry.expectedCheckout : entry.start + " to " + entry.end].filter(Boolean).join(" · ");
          const placement = { gridColumn: (first + 1) + " / " + (last + 1), gridRow: lane + 1 };
          return entry.code ? (
            <Link key={entry.key} href={"/reservations?start=" + start + "&booking=" + encodeURIComponent(entry.key)}
              scroll={false} prefetch={false} style={placement} className={styles.bookingBar} title={detail} aria-label={detail}>
              {entry.label}
              <LinkPending />
            </Link>
          ) : (
            <span key={entry.key} style={placement} className={styles.blockBar} title={detail}>{entry.label}</span>
          );
        })}
      </div>
    </div>
  );
}

export function RoomCalendar({ data, start, today }: { data: CalendarData; start: string; today: string }) {
  const days = Array.from({ length: WEEK_LENGTH }, (_, index) => shiftDay(start, index));
  const roomRows = new Map<string, Row>();
  for (const room of data.rooms) {
    roomRows.set(room.number, { key: room.number, name: room.number, category: room.category, entries: [] });
  }

  const unassigned = new Map<string, Row>();
  for (const booking of data.bookings) {
    const name = booking.guest_name || "Guest";
    const guest = booking.source === "WALK_IN" ? name + " (Walk-in)" : name;
    const entry = { key: booking.id, label: guest, code: booking.booking_number, start: booking.check_in, end: booking.occupancy_end ?? booking.check_out, expectedCheckout: booking.occupancy_end && booking.occupancy_end !== booking.check_out ? booking.check_out : undefined };
    const assigned = new Set((booking.assigned_room_numbers ?? []).map(String));
    let allocated = 0;
    for (const number of assigned) {
      const row = roomRows.get(number);
      if (row) {
        row.entries.push(entry);
        allocated += 1;
      }
    }
    const remaining = booking.rooms_count - allocated;
    if (remaining > 0) {
      const row = unassigned.get(booking.room_id) ?? {
        key: "unassigned-" + booking.room_id, name: "Unassigned", category: booking.room_title, entries: [],
      };
      row.entries.push({ ...entry, label: guest + " · " + remaining + (remaining === 1 ? " room" : " rooms") });
      unassigned.set(booking.room_id, row);
    }
  }

  for (const block of data.blocks) {
    for (const room of data.rooms) {
      if (room.categoryId === block.room_id && (block.room_number === null || block.room_number === room.number)) {
        roomRows.get(room.number)?.entries.push({
          key: "block-" + block.id,
          label: block.room_number === null ? "Blocked" : "Out of service",
          start: block.start_date,
          end: block.end_date,
        });
      }
    }
  }

  const rows = [...roomRows.values(), ...unassigned.values()];
  return (
    <>
      <div className={styles.legend}><span>Reservation</span><span>Blocked or out of service</span></div>
      {rows.length === 0 ? <p className="panel empty-state">No rooms configured.</p> : (
        <div className={styles.scroll} tabIndex={0} role="region" aria-label="Seven-day room calendar">
          <div className={styles.calendar}>
            <div className={styles.calendarRow}>
              <div className={styles.dayHeader}>Room</div>
              <div className={styles.days}>
                {days.map((day) => (
                  <time key={day} dateTime={day} className={styles.dayHeader} aria-current={day === today ? "date" : undefined}>
                    {dayLabel.format(new Date(day))}
                  </time>
                ))}
              </div>
            </div>
            {rows.map((row) => <CalendarRow key={row.key} row={row} days={days} start={start} />)}
          </div>
        </div>
      )}
    </>
  );
}
