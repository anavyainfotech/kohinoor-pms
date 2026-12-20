"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { accounts as pool } from "@/lib/accounts";
import { setRoomHousekeepingStatus } from "@/lib/housekeeping";
import { getDraftBill, issueInvoiceForLockedBooking } from "@/lib/billing";
import { physicalRoomNumbers } from "@/lib/room-settings";
import { availableRoomNumbers } from "@/lib/walk-in";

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

    const roomCount = booking.rooms_count ?? 1;
    const assigned = [...new Set(booking.assigned_room_numbers ?? [])];
    const inventory = physicalRoomNumbers(booking.room_id);
    if (assigned.length > roomCount || assigned.some((room) => !inventory.includes(room))) {
      await client.query("ROLLBACK");
      return { error: "Check the assigned rooms in Edit Dates / Room before check-in." };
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
       VALUES ($1, $2, NOW(), true)
       ON CONFLICT (booking_id) DO UPDATE SET guest_address = EXCLUDED.guest_address,
         arrived_at = EXCLUDED.arrived_at, id_verified = true`,
      [bookingId, address],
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

export async function checkOutBookingAction(bookingId: string): Promise<ActionState> {
  const admin = await requireAdmin();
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
    const balance = bill.checkoutBalance;
    if (balance > 0) {
      await client.query("ROLLBACK");
      return { error: `Balance due: ₹${(balance / 100).toFixed(2)}. Record payment before checking out.` };
    }

    const invoice = await issueInvoiceForLockedBooking(client, bill, admin.email);
    if ("error" in invoice) {
      await client.query("ROLLBACK");
      return { error: invoice.error };
    }
    invoiceNumber = invoice.number;
    await client.query("UPDATE public.bookings SET status = 'COMPLETED' WHERE id = $1", [bookingId]);
    for (const roomNumber of booking.assigned_room_numbers ?? []) {
      await setRoomHousekeepingStatus(booking.room_id, roomNumber, "DIRTY", client);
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
  revalidatePath("/");
  return { message: `Checked out. Invoice ${invoiceNumber} is ready to print.` };
}


export async function cancelBookingAction(bookingId: string): Promise<ActionState> {
  await requireAdmin();
  const { rowCount } = await pool().query(
    "UPDATE public.bookings SET status = 'CANCELLED' WHERE id = $1 AND status = 'CONFIRMED'",
    [bookingId],
  );
  if (!rowCount) return { error: "Only confirmed bookings can be cancelled." };
  revalidatePath("/reservations");
  revalidatePath("/");
  return { message: "Booking cancelled." };
}

export async function updateBookingStayAction(
  bookingId: string,
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireAdmin();
  const checkIn = String(formData.get("checkIn") ?? "").trim();
  const checkOut = String(formData.get("checkOut") ?? "").trim();
  const roomsRaw = String(formData.get("assignedRooms") ?? "").trim();

  if (!/^\d{4}-\d{2}-\d{2}$/.test(checkIn) || !/^\d{4}-\d{2}-\d{2}$/.test(checkOut) || checkOut <= checkIn) {
    return { error: "Enter valid check-in and check-out dates (check-out after check-in)." };
  }
  const nights = Math.round((new Date(checkOut).getTime() - new Date(checkIn).getTime()) / 86_400_000);
  if (nights < 1 || nights > 365) return { error: "Stay must be between 1 and 365 nights." };

  const assignedRooms = roomsRaw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  await pool().query(
    `UPDATE public.bookings
     SET check_in = $2, check_out = $3, nights = $4, assigned_room_numbers = $5
     WHERE id = $1 AND status = 'CONFIRMED'`,
    [bookingId, checkIn, checkOut, nights, assignedRooms.length > 0 ? assignedRooms : null],
  );

  revalidatePath("/reservations");
  revalidatePath("/");
  return { message: "Stay dates & room assignment updated." };
}
