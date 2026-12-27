import { accounts } from "./accounts";
import { encryptGuestId } from "./kyc-crypto.mjs";

export type IdType = "AADHAAR" | "PAN" | "PASSPORT" | "DRIVING_LICENCE" | "VOTER_ID";

export type GuestKyc = {
  booking_id: string;
  id_type: IdType;
  id_last4: string;
  id_number?: string;
  updated_at: string;
};

export async function getGuestKyc(bookingId: string): Promise<GuestKyc | null> {
  const db = accounts();
  const { rows: [row] } = await db.query<GuestKyc>(
    `SELECT booking_id, id_type, CASE WHEN id_number LIKE 'v1:%' THEN split_part(id_number, ':', 5)
                 ELSE right(regexp_replace(id_number, '[^A-Za-z0-9]', '', 'g'), 4) END AS id_last4,
                 id_number,
            updated_at::text AS updated_at
     FROM public.pms_guest_kyc
     WHERE booking_id = $1`,
    [bookingId],
  );
  return row ?? null;
}

export async function saveGuestKyc(bookingId: string, idType: IdType, idNumber: string) {
  const db = accounts();
  const result = await db.query(
    `INSERT INTO public.pms_guest_kyc (booking_id, id_type, id_number, updated_at)
     SELECT $1, $2, $3, NOW() FROM public.bookings WHERE id = $1
     ON CONFLICT (booking_id)
     DO UPDATE SET id_type = EXCLUDED.id_type, id_number = EXCLUDED.id_number, updated_at = NOW()`,
    [bookingId, idType, encryptGuestId(idNumber, bookingId, idType)],
  );
  if (result.rowCount !== 1) throw new Error("Booking not found.");
}

export async function saveGuestKycByReference(bookingNumber: string, idType: IdType, idNumber: string) {
  const db = accounts();
  const { rows: [row] } = await db.query<{ id: string }>(
    `SELECT id FROM public.bookings WHERE booking_number = $1 LIMIT 1`,
    [bookingNumber],
  );
  if (row) await saveGuestKyc(row.id, idType, idNumber);
}
