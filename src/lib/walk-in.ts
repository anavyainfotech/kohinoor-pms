import { randomBytes, randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { saveGuestKyc, type IdType } from "./kyc";
import { lockUpiReference } from "./payment-reference";
import { accounts } from "./accounts";
import { getDraftBill, issueInvoiceForLockedBooking } from "./billing";
import { autoCleanDueSql } from "./housekeeping";
import { physicalRoomNumbers } from "./room-settings";

type WalkIn = {
  requestId: string;
  activeStay?: boolean;
  category: string;
  guest: string;
  phone: string;
  email: string;
  guestAddress: string;
  invoiceNote: string;
  checkIn: string;
  checkOut: string;
  checkInTime: string;
  checkOutTime: string | null;
  assignedRooms: string[];
  stay: number;
  adults: number;
  children: number;
  roomRate: number;
  roomTotal: number;
  gst: number;
  issuedBy: string;
  invoiceAt?: string;
  kyc?: { type: IdType; number: string };
  payment?: { amountPaise: number; mode: "CASH" | "UPI" | "CARD"; reference: string | null };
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
       FROM public.bookings b WHERE room_id = $1 AND check_in < $3
         AND (status = 'CONFIRMED' OR (status = 'COMPLETED' AND $2::text::date < (NOW() AT TIME ZONE 'Asia/Kolkata')::date))
         AND (check_out > $2 OR (check_in = check_out AND check_out = $2)
           OR (status = 'CONFIRMED' AND $3::text::date > (NOW() AT TIME ZONE 'Asia/Kolkata')::date
             AND (b.check_out::date < (NOW() AT TIME ZONE 'Asia/Kolkata')::date
               OR (b.check_out::date = (NOW() AT TIME ZONE 'Asia/Kolkata')::date AND $2::text::date <= (NOW() AT TIME ZONE 'Asia/Kolkata')::date))
             AND EXISTS (SELECT 1 FROM public.pms_walk_in_details a WHERE a.booking_id = b.id AND a.arrived_at IS NOT NULL)))
         AND ($4::text IS NULL OR id <> $4)
     ), '[]') AS bookings`,
    [category, checkIn, inventoryEnd, options.excludeBookingId ?? null, options.cleanOnly ?? false],
  );

  const taken = new Set(availability.outages);
  let unassigned = availability.holds;
  let reserved = availability.holds;
  for (const booking of availability.bookings) {
    const assigned = new Set((booking.assigned_room_numbers ?? []).filter((room) => inventory.includes(room)));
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

export async function saveWalkIn(input: WalkIn) {
  const id = "walkin_" + input.requestId;
  const arrivalAt = new Date(input.checkIn + "T" + input.checkInTime + ":00+05:30").toISOString();
  const checkoutAt = !input.activeStay && input.checkOutTime
    ? new Date(input.checkOut + "T" + input.checkOutTime + ":00+05:30").toISOString()
    : null;
  if (!input.activeStay && !checkoutAt) return { error: "Enter the checkout time." };
  const invoiceAt = input.activeStay ? null : input.invoiceAt ?? checkoutAt;
  if (!input.activeStay && (!invoiceAt || !Number.isFinite(Date.parse(invoiceAt)) || Date.parse(invoiceAt) > Date.now())) {
    return { error: "Enter an invoice date and time up to the current time." };
  }
  const client = await accounts().connect();
  try {
    await client.query("BEGIN");
    const { rows: [category] } = await client.query<{ title: string; image: string; booking_limit: number | null; listed: boolean }>(
      `SELECT r.title, r.image, s.total_rooms AS booking_limit, COALESCE(s.is_listed, true) AS listed
       FROM public.rooms r LEFT JOIN public.admin_room_settings s ON s.room_id = r.id WHERE r.id = $1 FOR UPDATE OF r`,
      [input.category],
    );
    const { rows: [existing] } = await client.query<{ booking_number: string; invoice_number: string | null }>(
      `SELECT b.booking_number, i.invoice_number FROM public.bookings b
       LEFT JOIN public.pms_final_invoices i ON i.booking_id = b.id
       WHERE b.id = $1 AND b.source = 'WALK_IN'`,
      [id],
    );
    if (existing) {
      await client.query("COMMIT");
      return { reference: existing.booking_number, invoice: existing.invoice_number };
    }
    if (!category || !input.assignedRooms.length ||
        new Set(input.assignedRooms).size !== input.assignedRooms.length ||
        input.assignedRooms.some((room) => !physicalRoomNumbers(input.category).includes(room))) {
      await client.query("ROLLBACK");
      return { error: "Select valid room numbers from the chosen room type." };
    }

    if (input.activeStay) {
      if (!input.guestAddress || !input.kyc) {
        await client.query("ROLLBACK");
        return { error: "Guest address and verified ID are required for check-in." };
      }
      const available = category.listed ? await availableRoomNumbers(client, input.category, input.checkIn, input.checkOut, category.booking_limit, { cleanOnly: true, assigned: input.assignedRooms }) : { count: 0, numbers: [] };
      if (available.count < input.assignedRooms.length || input.assignedRooms.some((room) => !available.numbers.includes(room))) {
        await client.query("ROLLBACK");
        return { error: "The selected rooms are unavailable or not clean for this stay." };
      }
    }

    const grandTotalPaise = input.roomTotal * 100 + Math.round(input.gst * 100);
    const grandTotal = grandTotalPaise / 100;
    const received = input.payment?.amountPaise ?? 0;
    if (received > (input.activeStay ? 150_000_000 : grandTotalPaise)) {
      await client.query("ROLLBACK");
      return { error: "Amount received cannot exceed the invoice total." };
    }
    if (input.payment?.mode === "UPI" && await lockUpiReference(client, input.payment.reference!)) {
      await client.query("ROLLBACK");
      return { error: "That UPI reference is already recorded." };
    }

    let booking: { booking_number: string } | undefined;
    for (let attempt = 0; attempt < 5 && !booking; attempt++) {
      const reference = "KH-WI-" + randomBytes(4).toString("hex").toUpperCase();
      const result = await client.query<{ booking_number: string }>(
        `INSERT INTO public.bookings (
           id, booking_number, user_id, user_email, room_id, room_title, room_image,
           check_in, check_out, nights, rooms_count, adults, children, room_price,
           total_amount, taxes, grand_total, status, payment_method, payment_status,
           guest_name, guest_phone, guest_email, created_at, source, assigned_room_numbers, invoice_note
         ) VALUES (
           $1, $2, NULL, $3, $4, $5, $6,
           $7, $8, $9, $10, $11, $12, $13,
           $14, $15, $16, $22, 'AT_HOTEL', $17,
           $18, $19, $3, NOW(), 'WALK_IN', $20, $21
         ) ON CONFLICT DO NOTHING RETURNING booking_number`,
        [id, reference, input.email, input.category, category.title, category.image,
          input.checkIn, input.checkOut, input.stay, input.assignedRooms.length, input.adults, input.children,
          input.roomRate, input.roomTotal, input.gst, grandTotal,
          received >= grandTotalPaise ? "PAID" : "PENDING", input.guest, input.phone,
          JSON.stringify(input.assignedRooms), input.invoiceNote || null, input.activeStay ? "CONFIRMED" : "COMPLETED"],
      );
      booking = result.rows[0];
      if (!booking) {
        const { rows: [retry] } = await client.query<{ booking_number: string; invoice_number: string | null }>(
          `SELECT b.booking_number, i.invoice_number FROM public.bookings b
           LEFT JOIN public.pms_final_invoices i ON i.booking_id = b.id
           WHERE b.id = $1 AND b.source = 'WALK_IN'`, [id],
        );
        if (retry) {
          await client.query("COMMIT");
          return { reference: retry.booking_number, invoice: retry.invoice_number };
        }
      }
    }
    if (!booking) throw new Error("Walk-in booking reference could not be allocated.");

    await client.query(
      `INSERT INTO public.pms_walk_in_details (booking_id, guest_address, check_in_time, check_out_time, manual_walk_in, arrived_at, id_verified)
       VALUES ($1, $2, $3::time, $4::time, true, $5, $6)`,
      [id, input.guestAddress || null, input.checkInTime, input.activeStay ? null : input.checkOutTime, input.activeStay ? arrivalAt : null, Boolean(input.activeStay)],
    );
    if (input.kyc) await saveGuestKyc(id, input.kyc.type, input.kyc.number, client);
    if (input.payment) {
      await client.query(
        `INSERT INTO public.pms_booking_payments (id, booking_id, amount_paise, mode, reference, recorded_by, recorded_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [randomUUID(), id, received, input.payment.mode, input.payment.reference, input.issuedBy, input.activeStay ? arrivalAt : invoiceAt],
      );
    }

    if (input.activeStay) {
      await client.query("COMMIT");
      return { reference: booking.booking_number, invoice: null };
    }

    if (!checkoutAt) throw new Error("Checkout time missing for completed walk-in.");
    const bill = await getDraftBill(id, client);
    if (!bill) throw new Error("Walk-in bill was not found.");
    const invoice = await issueInvoiceForLockedBooking(client, bill, input.issuedBy, {
      checkout: { date: input.checkOut, time: input.checkOutTime, at: checkoutAt },
      manualWalkIn: true,
      invoiceAt: invoiceAt ?? undefined,
    });
    if ("error" in invoice) {
      await client.query("ROLLBACK");
      return { error: invoice.error };
    }
    await client.query("COMMIT");
    return { reference: booking.booking_number, invoice: invoice.number };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function updateWalkInCharges(input: {
  bookingId: string;
  revision: string;
  expectedCheckout: string;
  stay: number;
  roomRate: number;
  roomTotal: number;
  gst: number;
  updatedBy: string;
}) {
  const client = await accounts().connect();
  try {
    await client.query("BEGIN");
    const { rows: [category] } = await client.query<{ id: string; booking_limit: number | null }>(
      `SELECT r.id, s.total_rooms AS booking_limit
       FROM public.bookings b JOIN public.rooms r ON r.id = b.room_id
       LEFT JOIN public.admin_room_settings s ON s.room_id = r.id WHERE b.id = $1 FOR UPDATE OF r`,
      [input.bookingId],
    );
    const { rows: [locked] } = await client.query<{ status: string; room_id: string }>(
      "SELECT status, room_id FROM public.bookings WHERE id = $1 FOR UPDATE",
      [input.bookingId],
    );
    const bill = locked && await getDraftBill(input.bookingId, client);
    if (!category || !locked || category.id !== locked.room_id || !bill || !bill.editable ||
        locked.status !== "CONFIRMED" || !bill.booking.manual_walk_in || !bill.canCheckOut) {
      await client.query("ROLLBACK");
      return { error: "Only an active walk-in stay can be updated." };
    }
    if (bill.revision !== input.revision) {
      await client.query("ROLLBACK");
      return { error: "The bill changed. Reopen it and review the latest charges and payments." };
    }
    if (input.expectedCheckout < bill.booking.check_in) {
      await client.query("ROLLBACK");
      return { error: "Expected checkout cannot be before check-in." };
    }

    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
    const extensionStart = bill.booking.check_out > today ? bill.booking.check_out : today;
    if (input.expectedCheckout > extensionStart) {
      const assigned = bill.assignedRoomNumbers ?? [];
      const availability = await availableRoomNumbers(client, category.id, extensionStart, input.expectedCheckout, category.booking_limit,
        { excludeBookingId: input.bookingId, assigned });
      if (availability.count < (bill.booking.rooms_count ?? 1) || assigned.some((room) => !availability.numbers.includes(room))) {
        await client.query("ROLLBACK");
        return { error: "The room is unavailable for the extended dates. Review its next reservation before extending." };
      }
    }

    const grandTotalPaise = input.roomTotal * 100 + Math.round(input.gst * 100);
    const runningTotal = bill.charges.every((charge) => charge.tax)
      ? grandTotalPaise + bill.charges.reduce((sum, charge) => sum + charge.amount + (charge.tax?.total ?? 0), 0)
      : null;
    if (bill.openingAmount > 0) {
      await client.query(
        `INSERT INTO public.pms_booking_payments (id, booking_id, amount_paise, opening_balance, recorded_by)
         VALUES ($1, $2, $3, true, $4)`,
        [randomUUID(), input.bookingId, bill.openingAmount, input.updatedBy],
      );
    }
    const paid = runningTotal !== null && bill.received >= runningTotal;
    await client.query(
      `UPDATE public.bookings SET check_out = $2, nights = $3, room_price = $4,
         total_amount = $5, taxes = $6, grand_total = $7, payment_status = $8 WHERE id = $1`,
      [input.bookingId, input.expectedCheckout, input.stay, input.roomRate, input.roomTotal, input.gst,
        grandTotalPaise / 100, paid ? "PAID" : "PENDING"],
    );
    await client.query("COMMIT");
    return { saved: true };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
