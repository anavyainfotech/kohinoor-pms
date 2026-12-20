import { accounts } from "./accounts";

export type GuestSummary = {
  guest_key: string;
  guest_name: string;
  guest_phone: string | null;
  guest_email: string | null;
  stays_count: number;
  last_check_in: string;
  last_booking_id: string;
  kyc_label: string | null;
};

export async function listGuests(query = ""): Promise<GuestSummary[]> {
  const db = accounts();
  const term = query.trim();
  const pattern = term ? `%${term}%` : null;

  const { rows } = await db.query<GuestSummary>(
    `SELECT COALESCE(NULLIF(TRIM(b.guest_phone), ''), NULLIF(TRIM(b.guest_email), ''), b.guest_name) AS guest_key,
            MAX(b.guest_name) AS guest_name,
            MAX(NULLIF(TRIM(b.guest_phone), '')) AS guest_phone,
            MAX(NULLIF(TRIM(b.guest_email), '')) AS guest_email,
            COUNT(*)::int AS stays_count,
            MAX(b.check_in)::text AS last_check_in,
            (ARRAY_AGG(b.id ORDER BY b.check_in DESC, b.id DESC))[1] AS last_booking_id,
            MAX(CASE WHEN k.id_number IS NOT NULL THEN k.id_type || ' · ' || '•••• ' || CASE WHEN k.id_number LIKE 'v1:%' THEN split_part(k.id_number, ':', 5)
                 ELSE right(regexp_replace(k.id_number, '[^A-Za-z0-9]', '', 'g'), 4) END END) AS kyc_label
     FROM public.bookings b
     LEFT JOIN public.pms_guest_kyc k ON k.booking_id = b.id
     WHERE b.status IN ('CONFIRMED', 'COMPLETED')
       AND NOT b.pms_guest_directory_hidden
       AND ($1::text IS NULL OR b.guest_name ILIKE $1 OR b.guest_phone ILIKE $1 OR b.guest_email ILIKE $1)
     GROUP BY COALESCE(NULLIF(TRIM(b.guest_phone), ''), NULLIF(TRIM(b.guest_email), ''), b.guest_name)
     ORDER BY MAX(b.check_in) DESC, MAX(b.guest_name) ASC
     LIMIT 100`,
    [pattern],
  );
  return rows;
}
