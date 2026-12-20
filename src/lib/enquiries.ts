import { randomUUID } from "node:crypto";
import { accounts } from "./accounts";

export type EnquiryStatus = "NEW" | "FOLLOW_UP" | "CONVERTED" | "CLOSED";

export type Enquiry = {
  id: string;
  source: "PMS" | "Website";
  guest_name: string;
  phone: string;
  email: string | null;
  check_in: string | null;
  check_out: string | null;
  notes: string | null;
  status: EnquiryStatus;
  created_at: string;
};

export async function listEnquiries(): Promise<Enquiry[]> {
  const db = accounts();
  const { rows } = await db.query<Enquiry>(
    `SELECT * FROM (
       SELECT id, 'PMS'::text AS source, guest_name, phone, email, check_in, check_out, notes, status, created_at::text AS created_at
       FROM public.pms_enquiries
       UNION ALL
       SELECT id, 'Website'::text AS source, name AS guest_name, phone, email, NULL::text AS check_in, NULL::text AS check_out,
              CASE WHEN subject IS NOT NULL AND message IS NOT NULL THEN subject || ': ' || message
                   ELSE COALESCE(subject, message) END AS notes,
              CASE WHEN UPPER(status) IN ('NEW', 'FOLLOW_UP', 'CONVERTED', 'CLOSED') THEN UPPER(status) ELSE 'NEW' END AS status,
              created_at::text AS created_at
       FROM public.contact_inquiries
     ) all_enquiries
     ORDER BY created_at DESC
     LIMIT 100`,
  );
  return rows;
}

export async function createEnquiry(input: {
  guestName: string;
  phone: string;
  email?: string | null;
  checkIn?: string | null;
  checkOut?: string | null;
  notes?: string | null;
}) {
  const db = accounts();
  await db.query(
    `INSERT INTO public.pms_enquiries (id, guest_name, phone, email, check_in, check_out, notes)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      "enq_" + randomUUID().replace(/-/g, "").slice(0, 12),
      input.guestName,
      input.phone,
      input.email || null,
      input.checkIn || null,
      input.checkOut || null,
      input.notes || null,
    ],
  );
}

export async function updateEnquiryStatus(id: string, status: EnquiryStatus, source: "PMS" | "Website" = "PMS") {
  const db = accounts();
  if (source === "Website") {
    await db.query(`UPDATE public.contact_inquiries SET status = $2, updated_at = NOW() WHERE id = $1`, [id, status]);
  } else {
    await db.query(`UPDATE public.pms_enquiries SET status = $2 WHERE id = $1`, [id, status]);
  }
}
