import { randomUUID } from "node:crypto";
import { accounts } from "./accounts";

export type BanquetStatus = "ENQUIRY" | "CONFIRMED" | "COMPLETED" | "CANCELLED";

export type BanquetEvent = {
  id: string;
  event_name: string;
  host_name: string;
  phone: string;
  hall_name: string;
  event_date: string;
  total_paise: number;
  advance_paise: number;
  status: BanquetStatus;
  created_at: string;
};

export async function listBanquetEvents(): Promise<BanquetEvent[]> {
  const db = accounts();
  const { rows } = await db.query<BanquetEvent>(
    `SELECT id, event_name, host_name, phone, hall_name, event_date,
            total_paise, advance_paise, status, created_at::text AS created_at
     FROM public.pms_banquet_events
     ORDER BY event_date ASC, created_at DESC
     LIMIT 100`,
  );
  return rows;
}

export async function createBanquetEvent(input: {
  eventName: string;
  hostName: string;
  phone: string;
  hallName: string;
  eventDate: string;
  totalPaise: number;
  advancePaise: number;
}) {
  const db = accounts();
  await db.query(
    `INSERT INTO public.pms_banquet_events
       (id, event_name, host_name, phone, hall_name, event_date, total_paise, advance_paise)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      "bnq_" + randomUUID().replace(/-/g, "").slice(0, 12),
      input.eventName,
      input.hostName,
      input.phone,
      input.hallName,
      input.eventDate,
      input.totalPaise,
      input.advancePaise,
    ],
  );
}

export async function updateBanquetStatus(id: string, status: BanquetStatus) {
  const db = accounts();
  await db.query(`UPDATE public.pms_banquet_events SET status = $2 WHERE id = $1`, [id, status]);
}

export async function ensureBanquetBooking(eventId: string, recordedBy: string): Promise<string | null> {
  const client = await accounts().connect();
  try {
    await client.query("BEGIN");
    const { rows: [event] } = await client.query<BanquetEvent & { booking_id: string | null }>(
      "SELECT * FROM public.pms_banquet_events WHERE id = $1 FOR UPDATE", [eventId],
    );
    if (!event || event.status === "CANCELLED") {
      await client.query("ROLLBACK");
      return null;
    }
    const reference = "BNQ-" + event.id.replace(/^bnq_/, "").toUpperCase().slice(0, 6);
    const { rows: [previous] } = await client.query<{ id: string }>(
      "SELECT id FROM public.bookings WHERE booking_number = $1 AND user_email = 'banquet@kohinoor.local' FOR UPDATE",
      [reference],
    );
    const bookingId = event.booking_id ?? previous?.id ?? "bkg_bnq_" + randomUUID().replaceAll("-", "");
    if (!event.booking_id && !previous) {
      const amount = Math.round(event.total_paise / 100);
      await client.query(
        "INSERT INTO public.bookings (id,booking_number,user_email,guest_name,guest_phone,guest_email,room_title,room_image,rooms_count,nights,check_in,check_out,status,room_price,total_amount,taxes,grand_total,payment_method,payment_status,source) VALUES ($1,$2,'banquet@kohinoor.local',$3,$4,'',$5,'',1,1,$6,$6,'CONFIRMED',$7,$7,0,$7,'AT_HOTEL',$8,'BANQUET')",
        [bookingId, reference, event.host_name, event.phone, event.hall_name + " - " + event.event_name,
          event.event_date, amount, event.advance_paise >= event.total_paise && event.total_paise > 0 ? "PAID" : "PENDING"],
      );
    }
    if (!event.booking_id && event.advance_paise > 0) {
      await client.query(
        "INSERT INTO public.pms_booking_payments (id, booking_id, amount_paise, reference, opening_balance, recorded_by) SELECT $1,$2,$3,'Banquet advance',true,$4 WHERE NOT EXISTS (SELECT 1 FROM public.pms_booking_payments WHERE booking_id = $2)",
        [randomUUID(), bookingId, event.advance_paise, recordedBy],
      );
    }
    await client.query("UPDATE public.pms_banquet_events SET booking_id = $2 WHERE id = $1", [event.id, bookingId]);
    await client.query("COMMIT");
    return bookingId;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
