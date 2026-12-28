import { randomBytes } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { accounts } from "./accounts";
import { autoCleanDueSql } from "./housekeeping";
import { physicalRoomNumbers } from "./room-settings";

type WalkIn = {
  requestId: string;
  category: string;
  guest: string;
  phone: string;
  email: string;
  checkIn: string;
  checkOut: string;
  rooms: number;
  adults: number;
  children: number;
  nightlyRate: number;
  customTotal?: number;
  customTaxes?: number;
  arrivalTime?: string;
  guestAddress?: string;
  invoiceNote?: string;
  preferredRoom?: string;
  payment?: { amountPaise: number; mode: "CASH" | "UPI" | "CARD"; reference: string | null };
  arrival?: { address: string; time: string };
};

export async function availableRoomNumbers(
  client: Pool | PoolClient, category: string, checkIn: string, checkOut: string, bookingLimit: number | null,
  options: { excludeBookingId?: string; cleanOnly?: boolean; assigned?: string[] } = {},
) {
  const inventory = physicalRoomNumbers(category);
  // Day-use stays occupy the check-in date in date-based inventory.
  const inventoryEnd = checkIn === checkOut
    ? new Date(Date.parse(checkOut) + 86_400_000).toISOString().slice(0, 10)
    : checkOut;
  const { rows: [availability] } = await client.query<{
    blocked: boolean;
    outages: string[];
    unclean: string[];
    holds: number;
    bookings: { rooms_count: number | null; assigned_room_numbers: string[] }[];
  }>(
    `SELECT EXISTS (
       SELECT 1 FROM public.blocked_dates WHERE room_id = $1 AND start_date < $3 AND end_date > $2
     ) AS blocked,
     ARRAY(
       SELECT DISTINCT room_number FROM public.room_outages WHERE room_id = $1 AND start_date < $3 AND end_date > $2
     ) AS outages,
     ARRAY(
       SELECT room_number FROM public.pms_housekeeping_status
       WHERE $5::boolean AND NOT ($2::text::date < (NOW() AT TIME ZONE 'Asia/Kolkata')::date) AND room_id = $1 AND status <> 'CLEAN' AND NOT ${autoCleanDueSql}
     ) AS unclean,
     COALESCE((
       SELECT SUM(rooms_count) FROM public.booking_holds
       WHERE room_id = $1 AND expires_at > NOW() AND check_in < $3 AND check_out > $2
     ), 0)::int AS holds,
     COALESCE((
       SELECT jsonb_agg(jsonb_build_object('rooms_count', rooms_count, 'assigned_room_numbers', assigned_room_numbers))
       FROM public.bookings WHERE room_id = $1 AND check_in < $3
         AND (status = 'CONFIRMED' OR (status = 'COMPLETED' AND $2::text::date < (NOW() AT TIME ZONE 'Asia/Kolkata')::date))
         AND (check_out > $2 OR (check_in = check_out AND check_out = $2))
         AND ($4::text IS NULL OR id <> $4)
     ), '[]') AS bookings`,
    [category, checkIn, inventoryEnd, options.excludeBookingId ?? null, options.cleanOnly ?? false],
  );

  const taken = new Set(availability.outages);
  let unassigned = availability.holds;
  let reserved = availability.holds;
  for (const booking of availability.bookings) {
    const assigned = new Set(booking.assigned_room_numbers.filter((room) => inventory.includes(room)));
    assigned.forEach((room) => taken.add(room));
    const count = booking.rooms_count ?? 0;
    unassigned += Math.max(0, count - assigned.size);
    reserved += count;
  }
  const serviceable = inventory.filter((room) => !availability.outages.includes(room)).length;
  const capacity = Math.min(bookingLimit ?? inventory.length, serviceable);
  const candidates = inventory.filter((room) => !taken.has(room) && !availability.unclean.includes(room));
  const assigned = candidates.filter((room) => options.assigned?.includes(room));
  const unallocated = candidates.filter((room) => !assigned.includes(room));
  const available = [...assigned, ...unallocated.slice(unassigned)];
  const count = availability.blocked ? 0 : Math.max(0, Math.min(capacity - reserved, available.length));
  return { numbers: count > 0 ? available : [], count };
}

export async function findWalkInRooms(category: string, checkIn: string, checkOut: string, cleanOnly = false) {
  const db = accounts();
  const { rows: [room] } = await db.query<{ booking_limit: number | null }>(
    `SELECT s.total_rooms AS booking_limit FROM public.rooms r
     LEFT JOIN public.admin_room_settings s ON s.room_id = r.id
     WHERE r.id = $1 AND COALESCE(s.is_listed, TRUE)`,
    [category],
  );
  return room ? availableRoomNumbers(db, category, checkIn, checkOut, room.booking_limit, { cleanOnly }) : { numbers: [], count: 0 };
}

export async function saveWalkIn(input: WalkIn) {
  const id = "walkin_" + input.requestId;
  const inventory = physicalRoomNumbers(input.category);
  const client = await accounts().connect();
  try {
    await client.query("BEGIN");
    // The website and PMS both lock the same category before checking inventory.
    const { rows: [category] } = await client.query<{ title: string; image: string; limit: number | null; listed: boolean }>(
      `SELECT r.title, r.image, s.total_rooms AS limit, COALESCE(s.is_listed, TRUE) AS listed
       FROM public.rooms r LEFT JOIN public.admin_room_settings s ON s.room_id = r.id
       WHERE r.id = $1 FOR UPDATE OF r`,
      [input.category],
    );
    const existing = await client.query<{ booking_number: string; check_in: string }>(
      "SELECT booking_number, check_in FROM public.bookings WHERE id = $1 AND source = 'WALK_IN'", [id],
    );
    if (existing.rows[0]) {
      await client.query("COMMIT");
      return { reference: existing.rows[0].booking_number, checkIn: existing.rows[0].check_in };
    }
    if (!category?.listed || !inventory.length) {
      await client.query("ROLLBACK");
      return { error: "This room category is unavailable." };
    }

    const { numbers: available, count } = await availableRoomNumbers(client, input.category, input.checkIn, input.checkOut, category.limit,
      { cleanOnly: Boolean(input.arrival) });
    if (input.preferredRoom && !available.includes(input.preferredRoom)) {
      await client.query("ROLLBACK");
      return { error: "The selected room is no longer available. Check room availability again or choose Auto-assign." };
    }
    if (count < input.rooms) {
      await client.query("ROLLBACK");
      return { error: "Not enough rooms are available for this stay. Try another room type or date, or check Housekeeping for clean rooms." };
    }
    const assigned = input.preferredRoom
      ? [input.preferredRoom, ...available.filter((room) => room !== input.preferredRoom)].slice(0, input.rooms)
      : available.slice(0, input.rooms);

    const nights = Math.max(1, (Date.parse(input.checkOut) - Date.parse(input.checkIn)) / 86_400_000);
    const includedGuestsPerRoom = input.category === "room-single-bed-non-ac" ? 1 : 2;
    const extraGuests = Math.max(0, input.adults - input.rooms * includedGuestsPerRoom);
    const chargeableDays = Math.max(1, nights);
    const total = input.customTotal && input.customTotal > 0
      ? Math.round(input.customTotal)
      : (input.nightlyRate * input.rooms + extraGuests * 250) * chargeableDays;
    const taxes = input.customTaxes !== undefined
      ? Math.max(0, Math.round(input.customTaxes))
      : (input.nightlyRate > 1000 && !input.category.endsWith("-non-ac") ? Math.round(total * 0.05) : 0);

    const grandTotal = total + taxes;
    const amountPaise = input.payment?.amountPaise ?? 0;
    if (amountPaise > grandTotal * 100) {
      await client.query("ROLLBACK");
      return { error: "Amount received cannot exceed the booking total." };
    }

    if (input.invoiceNote) {
      await client.query(`ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS invoice_note TEXT`).catch(() => {});
    }
    let booking: { booking_number: string; check_in: string } | undefined;
    let created = false;
    for (let attempt = 0; attempt < 5 && !booking; attempt++) {
      const reference = "KH-WI-" + randomBytes(4).toString("hex").toUpperCase();
      const inserted = await client.query<{ booking_number: string; check_in: string }>(
        `INSERT INTO public.bookings (
          id, booking_number, user_id, user_email, room_id, room_title, room_image,
          check_in, check_out, nights, rooms_count, adults, children, room_price,
          total_amount, taxes, grand_total, status, payment_method, payment_status,
          guest_name, guest_phone, guest_email, created_at, source, assigned_room_numbers
        ) VALUES (
          $1, $2, NULL, $3, $4, $5, $6,
          $7, $8, $9, $10, $11, $12, $13,
          $14, $15, $16, 'CONFIRMED', 'AT_HOTEL', $17,
          $18, $19, $3, NOW(), 'WALK_IN', $20
        ) ON CONFLICT DO NOTHING RETURNING booking_number, check_in`,
        [id, reference, input.email, input.category, category.title, category.image, input.checkIn, input.checkOut,
          nights, input.rooms, input.adults, input.children, input.nightlyRate, total, taxes, grandTotal,
          amountPaise === grandTotal * 100 ? "PAID" : "PENDING", input.guest, input.phone, JSON.stringify(assigned)],
      );
      booking = inserted.rows[0];
      created = Boolean(booking);
      if (!booking) {
        const retry = await client.query<{ booking_number: string; check_in: string }>(
          "SELECT booking_number, check_in FROM public.bookings WHERE id = $1 AND source = 'WALK_IN'", [id],
        );
        booking = retry.rows[0];
      }
    }
    if (!booking) throw new Error("Walk-in booking reference could not be allocated.");

    if (created && (input.payment || input.arrival)) {
      await client.query(
        `INSERT INTO public.pms_walk_in_details
          (booking_id, payment_amount, payment_mode, payment_reference, guest_address, id_verified, arrived_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [id, input.payment ? (amountPaise / 100).toFixed(2) : null, input.payment?.mode ?? null,
          input.payment?.reference ?? null, input.arrival?.address ?? null, Boolean(input.arrival), input.arrival?.time ?? null],
      );
    }

    await client.query("COMMIT");
    return { reference: booking.booking_number, checkIn: booking.check_in };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
