import { accounts } from "@/lib/accounts";
import { physicalRoomNumbers } from "@/lib/room-settings";

export const WEEK_LENGTH = 7;

export function savedWalkInReference(value: unknown) {
  return typeof value === "string" && /^KH-WI-(?:[A-F0-9]{8}|[A-F0-9]{32})$/.test(value) ? value : "";
}

export type Reservation = {
  id: string;
  booking_number: string;
  guest_name: string;
  room_id: string;
  room_title: string;
  check_in: string;
  check_out: string;
  occupancy_end?: string;
  rooms_count: number;
  assigned_room_numbers: string[] | null;
  status: string;
  source: string | null;
};

type CalendarBlock = {
  id: string;
  room_id: string;
  room_number: string | null;
  start_date: string;
  end_date: string;
};

const bookingColumns = `id, booking_number, guest_name, room_id, room_title, check_in, check_out,
                        rooms_count, assigned_room_numbers, status, source`;

export function hotelToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
}

export function validDay(value: string) {
  if (!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return "";
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : "";
}

export function shiftDay(value: string, days: number) {
  const date = new Date(value);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export async function getReservationCalendar(start: string) {
  const end = shiftDay(start, WEEK_LENGTH);
  const { rows: [data] } = await accounts().query<{
    categories: { id: string; title: string }[];
    bookings: Reservation[];
    blocks: CalendarBlock[];
  }>(`
    WITH stay_dates AS (
      SELECT ${bookingColumns}, CASE WHEN status = 'CONFIRMED' AND EXISTS (SELECT 1 FROM public.pms_walk_in_details d WHERE d.booking_id = b.id AND d.arrived_at IS NOT NULL)
          AND check_out::date < (NOW() AT TIME ZONE 'Asia/Kolkata')::date THEN $2::text
        WHEN status = 'CONFIRMED' AND EXISTS (SELECT 1 FROM public.pms_walk_in_details d WHERE d.booking_id = b.id AND d.arrived_at IS NOT NULL)
          AND check_out::date = (NOW() AT TIME ZONE 'Asia/Kolkata')::date THEN to_char((NOW() AT TIME ZONE 'Asia/Kolkata')::date + 1, 'YYYY-MM-DD')
        ELSE check_out END AS occupancy_end
      FROM public.bookings b
      WHERE status IN ('CONFIRMED', 'COMPLETED') AND check_in < $2
    ), stays AS (
      SELECT * FROM stay_dates WHERE occupancy_end > $1 OR (check_in = occupancy_end AND occupancy_end = $1)
    ), restrictions AS (
      SELECT id, room_id, NULL::text AS room_number, start_date, end_date
      FROM public.blocked_dates WHERE start_date < $2 AND end_date > $1
      UNION ALL
      SELECT id, room_id, room_number, start_date, end_date
      FROM public.room_outages WHERE start_date < $2 AND end_date > $1
    )
    SELECT
      COALESCE((SELECT jsonb_agg(jsonb_build_object('id', r.id, 'title', r.title)) FROM public.rooms r), '[]') AS categories,
      COALESCE((SELECT jsonb_agg(s ORDER BY s.check_in, s.check_out, s.id) FROM stays s), '[]') AS bookings,
      COALESCE((SELECT jsonb_agg(b ORDER BY b.start_date, b.end_date, b.id) FROM restrictions b), '[]') AS blocks
  `, [start, end]);

  return {
    bookings: data.bookings,
    blocks: data.blocks,
    rooms: data.categories.flatMap((category) => physicalRoomNumbers(category.id).map((number) => ({
      number,
      categoryId: category.id,
      category: category.title,
    }))).sort((a, b) => Number(a.number) - Number(b.number)),
  };
}

export type BookingDetails = Reservation & {
  guest_phone: string | null;
  guest_email: string | null;
  nights: number;
  adults: number | null;
  children: number | null;
  room_price: number;
  total_amount: number;
  taxes: number;
  grand_total: number;
  payment_method: string | null;
  payment_status: string | null;
  special_request: string | null;
  created_at: Date | null;
  payment_amount: string | null;
  payment_mode: "CASH" | "UPI" | "CARD" | null;
  payment_reference: string | null;
  guest_address: string | null;
  id_verified: boolean | null;
  arrived_at: Date | null;
  check_in_time: string | null;
  check_out_time: string | null;
  checked_out_at: string | null;
  invoice_issued_at: string | null;
  manual_walk_in: boolean;
};

export async function getBookingDetails(id: string) {
  const { rows: [booking] } = await accounts().query<BookingDetails>(
    `SELECT ${bookingColumns}, guest_phone, guest_email, nights, adults, children,
            room_price, total_amount, taxes, grand_total, payment_method, payment_status,
            special_request, created_at,
            COALESCE((SELECT SUM(CASE WHEN p.refund_of IS NULL THEN p.amount_paise ELSE -p.amount_paise END) / 100 FROM public.pms_booking_payments p WHERE p.booking_id = b.id),
              d.payment_amount, CASE WHEN b.payment_status = 'PAID' THEN b.grand_total END)::text AS payment_amount,
            COALESCE(payment.mode, d.payment_mode, CASE WHEN b.payment_status = 'PAID' AND b.payment_method = 'UPI' THEN 'UPI' END) AS payment_mode,
            CASE WHEN payment.mode IS NOT NULL THEN payment.reference ELSE d.payment_reference END AS payment_reference,
            d.guest_address, d.id_verified, d.arrived_at,
            LEFT(d.check_in_time::text, 5) AS check_in_time, LEFT(d.check_out_time::text, 5) AS check_out_time,
            i.snapshot->'booking'->>'checked_out_at' AS checked_out_at, i.issued_at::text AS invoice_issued_at,
            (COALESCE(d.manual_walk_in, false) OR COALESCE((i.snapshot->'booking'->>'manual_walk_in')::boolean, false)) AS manual_walk_in
     FROM public.bookings b LEFT JOIN public.pms_walk_in_details d ON d.booking_id = b.id
     LEFT JOIN public.pms_final_invoices i ON i.booking_id = b.id
     LEFT JOIN LATERAL (
       SELECT p.mode, p.reference FROM public.pms_booking_payments p
       WHERE p.booking_id = b.id AND NOT p.opening_balance AND p.refund_of IS NULL
         AND NOT EXISTS (SELECT 1 FROM public.pms_booking_payments refund WHERE refund.refund_of = p.id) ORDER BY p.recorded_at DESC, p.id DESC LIMIT 1
     ) payment ON true
     WHERE b.id = $1`,
    [id],
  );
  return booking ?? null;
}
