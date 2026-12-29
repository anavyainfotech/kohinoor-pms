"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { accounts as pool } from "@/lib/accounts";
import { setRoomHousekeepingStatus } from "@/lib/housekeeping";
import { getDraftBill, issueInvoiceForLockedBooking } from "@/lib/billing";
import { physicalRoomNumbers } from "@/lib/room-settings";
import { availableRoomNumbers } from "@/lib/walk-in";
import { hotelToday, validDay } from "./data";

type ActionState = { error?: string; message?: string };

export async function checkInBookingAction(bookingId: string, _state: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();
  const address = String(formData.get("guestAddress") ?? "").trim();
  if (!address || address.length > 500 || formData.get("idVerified") !== "on") {
    return { error: "Enter the guest address and confirm ID verification." };
  }

  const client = await pool().connect();
  try {
    await client.query("BEGIN");
    // Use the same category lock as the website and walk-in room assignment.
    const { rows: [category] } = await client.query<{ id: string; booking_limit: number | null }>(
      `SELECT r.id, s.total_rooms AS booking_limit
       FROM public.bookings b JOIN public.rooms r ON r.id = b.room_id
       LEFT JOIN public.admin_room_settings s ON s.room_id = r.id
       WHERE b.id = $1 FOR UPDATE OF r`,
      [bookingId],
    );
    const { rows: [booking] } = await client.query<{
      status: string;
      room_id: string;
      rooms_count: number | null;
      assigned_room_numbers: string[] | null;
      check_in: string;
      check_out: string;
      arrived_at: Date | null;
    }>(
      `SELECT b.status, b.room_id, b.rooms_count, b.assigned_room_numbers, b.check_in::text, b.check_out::text, d.arrived_at
       FROM public.bookings b LEFT JOIN public.pms_walk_in_details d ON d.booking_id = b.id
       WHERE b.id = $1 FOR UPDATE OF b`,
      [bookingId],
    );
    if (!booking || booking.status !== "CONFIRMED" || category?.id !== booking.room_id) {
      await client.query("ROLLBACK");
      return { error: "This booking is no longer available for check-in." };
    }
    if (booking.arrived_at) {
      await client.query("COMMIT");
      return { message: "Guest is already checked in." };
    }

    const { rowCount: hasId } = await client.query("SELECT 1 FROM public.pms_guest_kyc WHERE booking_id = $1 AND NULLIF(TRIM(id_number), '') IS NOT NULL", [bookingId]);
    if (!hasId) {
      await client.query("ROLLBACK");
      return { error: "Save the guest ID in Guest KYC before checking in." };
    }
    const arrivalTime = String(formData.get("arrivalTime") ?? "");
    const arrivedAt = new Date(arrivalTime + "+05:30");
    if (!/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/.test(arrivalTime) ||
        arrivalTime.slice(0, 10) !== booking.check_in || !Number.isFinite(arrivedAt.getTime()) || arrivedAt.getTime() > Date.now()) {
      await client.query("ROLLBACK");
      return { error: "Enter an actual arrival time on the check-in date." };
    }
    const roomCount = booking.rooms_count ?? 1;
    const assigned = [...new Set(booking.assigned_room_numbers ?? [])];
    const inventory = physicalRoomNumbers(booking.room_id);
    if (assigned.length > roomCount || assigned.some((room) => !inventory.includes(room))) {
      await client.query("ROLLBACK");
      return { error: "Check the assigned rooms in Edit Stay / Room before check-in." };
    }

    const { numbers, count } = await availableRoomNumbers(client, booking.room_id, booking.check_in, booking.check_out,
      category.booking_limit, { excludeBookingId: bookingId, cleanOnly: true, assigned });
    const rooms = [...assigned, ...numbers.filter((room) => !assigned.includes(room))].slice(0, roomCount);
    if (count < roomCount || rooms.length < roomCount || rooms.some((room) => !numbers.includes(room))) {
      await client.query("ROLLBACK");
      return { error: "The assigned rooms are unavailable or not clean. Check Housekeeping or update the room assignment." };
    }

    await client.query("UPDATE public.bookings SET assigned_room_numbers = $2 WHERE id = $1",
      [bookingId, JSON.stringify(rooms)]);
    await client.query(
      `INSERT INTO public.pms_walk_in_details (booking_id, guest_address, arrived_at, id_verified)
       VALUES ($1, $2, $3, true)
       ON CONFLICT (booking_id) DO UPDATE SET guest_address = EXCLUDED.guest_address,
         arrived_at = EXCLUDED.arrived_at, check_in_time = NULL, id_verified = true`,
      [bookingId, address, arrivedAt.toISOString()],
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Could not check in booking", error);
    return { error: "Could not check in. Please try again." };
  } finally {
    client.release();
  }

  revalidatePath("/reservations");
  revalidatePath("/housekeeping");
  revalidatePath("/");
  return { message: "Guest checked in." };
}

export async function checkOutBookingAction(bookingId: string, checkOutTime?: string): Promise<ActionState> {
  const admin = await requireAdmin();
  const checkout = checkOutTime ? new Date(checkOutTime + "+05:30") : new Date();
  if (checkOutTime && (!/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/.test(checkOutTime) ||
      !validDay(checkOutTime.slice(0, 10)) || !Number.isFinite(checkout.getTime()))) {
    return { error: "Enter a valid checkout date and time." };
  }
  if (checkout.getTime() > Date.now()) {
    const now = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }).format(new Date());
    return { error: "Checkout cannot be in the future. Enter the actual date and time, up to " + now + " IST." };
  }
  const checkoutDay = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata" }).format(checkout);
  const client = await pool().connect();
  let invoiceNumber: string;
  try {
    await client.query("BEGIN");
    const { rows: [booking] } = await client.query<{
      room_id: string;
      status: string;
      assigned_room_numbers: string[] | null;
      arrived_at: Date | null;
    }>(
      `SELECT b.room_id, b.status, b.assigned_room_numbers, d.arrived_at
       FROM public.bookings b LEFT JOIN public.pms_walk_in_details d ON d.booking_id = b.id
       WHERE b.id = $1 FOR UPDATE OF b`,
      [bookingId],
    );
    if (!booking?.arrived_at || booking.status !== "CONFIRMED") {
      await client.query("ROLLBACK");
      return { error: "Only an active, checked-in stay can be checked out." };
    }

    const bill = await getDraftBill(bookingId, client);
    if (!bill) throw new Error("Booking bill was not found.");
    if (bill.booking.manual_walk_in && !checkOutTime) {
      await client.query("ROLLBACK");
      return { error: "Enter the actual checkout date and time." };
    }
    const balance = bill.checkoutBalance;
    if (balance > 0) {
      await client.query("ROLLBACK");
      return { error: `Balance due: ₹${(balance / 100).toFixed(2)}. Record payment before checking out.` };
    }

    const arrival = bill.booking.check_in_time ? new Date(bill.booking.check_in + "T" + bill.booking.check_in_time + "+05:30") : new Date(booking.arrived_at);
    if (checkoutDay < bill.booking.check_in || checkout < arrival) {
      await client.query("ROLLBACK");
      return { error: "Checkout cannot be before the check-in date and time." };
    }
    const invoice = await issueInvoiceForLockedBooking(client, bill, admin.email, {
      checkout: { date: checkoutDay, at: checkout.toISOString(), time: checkOutTime?.slice(11) ?? null },
      manualWalkIn: Boolean(bill.booking.manual_walk_in),
    });
    if ("error" in invoice) {
      await client.query("ROLLBACK");
      return { error: invoice.error };
    }
    invoiceNumber = invoice.number;
    await client.query("UPDATE public.bookings SET status = 'COMPLETED', check_out = $2 WHERE id = $1", [bookingId, checkoutDay]);
    await client.query("UPDATE public.pms_walk_in_details SET check_out_time = $2::time WHERE booking_id = $1", [bookingId, checkOutTime?.slice(11) ?? null]);
    for (const roomNumber of checkoutDay === hotelToday() ? booking.assigned_room_numbers ?? [] : []) {
      await setRoomHousekeepingStatus(booking.room_id, roomNumber, "DIRTY", client, { afterCheckout: true });
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Could not check out booking", error);
    return { error: "Could not check out. Please try again." };
  } finally {
    client.release();
  }

  revalidatePath("/reservations");
  revalidatePath("/billing");
  revalidatePath("/housekeeping");
  revalidatePath("/reports");
  revalidatePath("/");
  return { message: `Checked out. Invoice ${invoiceNumber} is ready to print.` };
}


export async function cancelBookingAction(bookingId: string): Promise<ActionState> {
  await requireAdmin();
  const client = await pool().connect();
  try {
    await client.query("BEGIN");
    const { rows: [booking] } = await client.query<{ status: string }>(
      "SELECT status FROM public.bookings WHERE id = $1 FOR UPDATE", [bookingId],
    );
    if (booking?.status !== "CONFIRMED") {
      await client.query("ROLLBACK");
      return { error: "Only confirmed bookings can be cancelled." };
    }
    const bill = await getDraftBill(bookingId, client);
    if (bill?.canCheckOut || bill?.invoice) {
      await client.query("ROLLBACK");
      return { error: "This guest is already checked in. Complete checkout to close the stay." };
    }
    if (!bill || bill.received > 0) {
      await client.query("ROLLBACK");
      return { error: "Record the refund of the received payment before cancelling this booking." };
    }
    await client.query("UPDATE public.bookings SET status = 'CANCELLED' WHERE id = $1", [bookingId]);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Could not cancel booking", error);
    return { error: "Could not cancel booking. Please try again." };
  } finally {
    client.release();
  }
  revalidatePath("/reservations");
  revalidatePath("/billing");
  revalidatePath("/reports");
  revalidatePath("/");
  return { message: "Booking cancelled." };
}

export async function updateBookingStayAction(
  bookingId: string,
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireAdmin();
  const checkIn = validDay(String(formData.get("checkIn") ?? "").trim());
  const checkOut = validDay(String(formData.get("checkOut") ?? "").trim());
  const checkInTime = String(formData.get("checkInTime") ?? "") || null;
  const checkOutTime = String(formData.get("checkOutTime") ?? "") || null;
  const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
  if ((checkInTime && !timePattern.test(checkInTime)) || (checkOutTime && !timePattern.test(checkOutTime))) {
    return { error: "Enter valid check-in and check-out times." };
  }
  const roomsRaw = String(formData.get("assignedRooms") ?? "");
  if (!checkIn || !checkOut || checkOut < checkIn) {
    return { error: "Enter valid check-in and check-out dates." };
  }
  const nights = (Date.parse(checkOut) - Date.parse(checkIn)) / 86_400_000;
  const manualStay = String(formData.get("stay") ?? "");
  const assigned = roomsRaw.split(",").map((room) => room.trim()).filter(Boolean);

  let client;
  try {
    client = await pool().connect();
    await client.query("BEGIN");
    // Match the lock order used at check-in and when creating bookings.
    const { rows: [category] } = await client.query<{ id: string; booking_limit: number | null }>(
      `SELECT r.id, s.total_rooms AS booking_limit
       FROM public.bookings b JOIN public.rooms r ON r.id = b.room_id
       LEFT JOIN public.admin_room_settings s ON s.room_id = r.id
       WHERE b.id = $1 FOR UPDATE OF r`,
      [bookingId],
    );
    const { rows: [booking] } = await client.query<{
      room_id: string; rooms_count: number | null; source: string | null; nights: number;
      check_in: string; check_out: string; assigned_room_numbers: string[] | null; manual_walk_in: boolean | null; arrived_at: Date | null;
    }>(
      `SELECT b.room_id, b.rooms_count, b.source, b.nights, b.check_in::text, b.check_out::text, b.assigned_room_numbers, d.manual_walk_in, d.arrived_at
       FROM public.bookings b LEFT JOIN public.pms_walk_in_details d ON d.booking_id = b.id
       WHERE b.id = $1 AND b.status = 'CONFIRMED' FOR UPDATE OF b`,
      [bookingId],
    );
    if (!booking || !category || category.id !== booking.room_id) {
      await client.query("ROLLBACK");
      return { error: "This booking is no longer available for editing." };
    }
    const manualActive = Boolean(booking.manual_walk_in && booking.arrived_at);
    const billedDays = manualActive ? (manualStay ? Number(manualStay) : booking.nights) : nights;
    const arrival = manualActive && checkInTime ? new Date(checkIn + "T" + checkInTime + "+05:30") : null;
    if (nights > (manualActive ? 3650 : 365) || (manualActive && (!Number.isInteger(billedDays) || billedDays < 1 || billedDays > 3650 || !arrival || arrival.getTime() > Date.now()))) {
      await client.query("ROLLBACK");
      return { error: "Enter valid stay dates and manual stay days and arrival time." };
    }
    if (nights === 0 && booking.source !== "WALK_IN") {
      await client.query("ROLLBACK");
      return { error: "Same-day checkout is available for walk-in bookings." };
    }
    if (nights === 0 && checkInTime && checkOutTime && checkOutTime <= checkInTime) {
      await client.query("ROLLBACK");
      return { error: "For a same-day stay, check-out time must be after check-in time." };
    }
    const roomCount = booking.rooms_count ?? 1;
    const inventory = physicalRoomNumbers(booking.room_id);
    if ((booking.arrived_at && assigned.length !== roomCount) || assigned.length > roomCount || new Set(assigned).size !== assigned.length ||
        assigned.some((room) => !inventory.includes(room))) {
      await client.query("ROLLBACK");
      return { error: "Enter distinct room numbers from the booked room category." };
    }
    const roomsChanged = assigned.length !== (booking.assigned_room_numbers ?? []).length || assigned.some((room) => !booking.assigned_room_numbers?.includes(room));
    if (roomsChanged || checkIn !== booking.check_in || checkOut !== booking.check_out) {
      const availability = await availableRoomNumbers(client, booking.room_id, checkIn, checkOut,
        category.booking_limit, { excludeBookingId: bookingId, assigned, cleanOnly: Boolean(booking.arrived_at && roomsChanged) });
      if (availability.count < roomCount || assigned.some((room) => !availability.numbers.includes(room))) {
        await client.query("ROLLBACK");
        return { error: "The selected room assignment is unavailable for these dates." };
      }
    }
    await client.query(
      `UPDATE public.bookings SET check_in = $2, check_out = $3, nights = $4, assigned_room_numbers = $5::jsonb
       WHERE id = $1`,
      [bookingId, checkIn, checkOut, billedDays, JSON.stringify(assigned)],
    );
    if (manualActive && arrival) {
      await client.query("UPDATE public.pms_walk_in_details SET check_in_time = $2::time, arrived_at = $3, check_out_time = NULL WHERE booking_id = $1",
        [bookingId, checkInTime, arrival.toISOString()]);
    } else {
      await client.query(
        `INSERT INTO public.pms_walk_in_details (booking_id, check_in_time, check_out_time)
         VALUES ($1, $2::time, $3::time)
         ON CONFLICT (booking_id) DO UPDATE SET check_in_time = EXCLUDED.check_in_time,
           check_out_time = EXCLUDED.check_out_time`,
        [bookingId, checkInTime, checkOutTime],
      );
    }
    await client.query("COMMIT");
  } catch (error) {
    await client?.query("ROLLBACK").catch(() => undefined);
    console.error("Could not update booking dates or room assignment", error);
    return { error: "Could not save changes to this booking. Please try again." };
  } finally {
    client?.release();
  }

  revalidatePath("/reservations");
  revalidatePath("/");
  revalidatePath("/billing");
  return { message: "Stay dates, times and room assignment updated." };
}
