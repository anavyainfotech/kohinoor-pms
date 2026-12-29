import { accounts } from "./accounts";
import { physicalRoomNumbers } from "./room-settings";

export type DeskBooking = {
  id: string;
  booking_number: string;
  guest_name: string;
  room_title: string;
  check_in: string;
  check_out: string;
  rooms_count: number;
  assigned_room_numbers: string[] | null;
  arrived_at: string | null;
  manual_walk_in?: boolean;
  status: "CONFIRMED" | "COMPLETED";
};

type DeskInventory = {
  day: string;
  id: string;
  title: string;
  booking_limit: number | null;
  blocked: boolean;
  outages: string[];
  reserved: number;
  held: number;
};

export type DeskOccupancy = { day: string; booked: number; available: number; blocked: number; held: number };

export async function getFrontDesk({ inventoryDays = 7 }: { inventoryDays?: number } = {}) {
  const { rows: [snapshot] } = await accounts().query<{
    day: string;
    bookings: DeskBooking[];
    inventory: DeskInventory[];
    days: string[];
  }>(`
    WITH hotel_day AS (
      SELECT to_char(NOW() AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS day
    ), week AS (
      SELECT to_char(d.day::date + offsets.value, 'YYYY-MM-DD') AS day
      FROM hotel_day d CROSS JOIN generate_series(0, $1::integer - 1) AS offsets(value)
    ), desk_bookings AS (
      SELECT b.id, b.booking_number, b.guest_name, b.room_title, b.check_in, b.check_out,
             b.rooms_count, b.assigned_room_numbers, b.status, a.arrived_at, a.manual_walk_in
      FROM public.bookings b CROSS JOIN hotel_day d
      LEFT JOIN public.pms_walk_in_details a ON a.booking_id = b.id
      WHERE (b.status = 'CONFIRMED' AND b.check_in <= d.day AND (b.check_out >= d.day OR a.arrived_at IS NOT NULL))
         OR (b.status = 'COMPLETED' AND b.check_out = d.day)
    ), inventory AS (
      SELECT d.day, r.id, r.title, s.total_rooms AS booking_limit,
             EXISTS (
               SELECT 1 FROM public.blocked_dates b
               WHERE b.room_id = r.id AND b.start_date <= d.day AND b.end_date > d.day
             ) AS blocked,
             ARRAY(
               SELECT DISTINCT o.room_number FROM public.room_outages o
               WHERE o.room_id = r.id AND o.start_date <= d.day AND o.end_date > d.day
             ) AS outages,
             COALESCE((
               SELECT SUM(b.rooms_count) FROM public.bookings b
               WHERE b.room_id = r.id AND b.status = 'CONFIRMED'
                 AND b.check_in <= d.day
                 AND (b.check_out > d.day OR (b.check_in = d.day AND b.check_out = d.day)
                   OR ((b.check_out < (SELECT day FROM hotel_day) OR d.day = (SELECT day FROM hotel_day))
                     AND EXISTS (SELECT 1 FROM public.pms_walk_in_details a WHERE a.booking_id = b.id AND a.arrived_at IS NOT NULL)))
             ), 0) AS reserved,
             COALESCE((
               SELECT SUM(h.rooms_count) FROM public.booking_holds h
               WHERE h.room_id = r.id AND h.expires_at > NOW()
                 AND h.check_in <= d.day AND h.check_out > d.day
             ), 0) AS held
      FROM public.rooms r CROSS JOIN week d
      LEFT JOIN public.admin_room_settings s ON s.room_id = r.id
      WHERE COALESCE(s.is_listed, TRUE)
    )
    SELECT d.day,
           COALESCE((SELECT jsonb_agg(b ORDER BY b.guest_name, b.booking_number, b.id) FROM desk_bookings b), '[]') AS bookings,
           COALESCE((SELECT jsonb_agg(i ORDER BY i.day, i.title, i.id) FROM inventory i), '[]') AS inventory,
           ARRAY(SELECT w.day FROM week w ORDER BY w.day) AS days
    FROM hotel_day d
  `, [inventoryDays]);

  const { day, bookings, inventory, days } = snapshot;
  const occupancy = new Map(days.map((date): [string, DeskOccupancy] => [
    date, { day: date, booked: 0, available: 0, blocked: 0, held: 0 },
  ]));
  const availability = [];
  for (const category of inventory) {
    const rooms = physicalRoomNumbers(category.id);
    if (!rooms.length) continue;
    const baseline = Math.min(category.booking_limit ?? rooms.length, rooms.length);
    const serviceable = rooms.filter((number) => !category.outages.includes(number)).length;
    const capacity = category.blocked ? 0 : Math.min(baseline, serviceable);
    const available = Math.max(0, capacity - category.reserved - category.held);
    const date = occupancy.get(category.day);
    if (date) {
      date.booked += category.reserved;
      date.held += category.held;
      date.blocked += baseline - capacity;
      date.available += available;
    }
    if (category.day === day) availability.push({ id: category.id, title: category.title, available });
  }
  return {
    day,
    arrivals: bookings.filter((booking) => booking.status === "CONFIRMED" && booking.check_in === day && !booking.arrived_at),
    departures: bookings.filter((booking) => booking.check_out === day),
    ongoing: bookings.filter((booking) => booking.status === "CONFIRMED" && (Boolean(booking.arrived_at) ||
      ((booking.check_out > day || booking.check_in === booking.check_out) && (booking.check_in < day || Boolean(booking.arrived_at))))),
    availability,
    occupancy: [...occupancy.values()],
  };
}
