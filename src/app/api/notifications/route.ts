import { accounts } from "@/lib/accounts";
import { getAdmin } from "@/lib/auth";

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

export async function GET() {
  const admin = await getAdmin();
  if (!admin) return json({ error: "Unauthorized" }, 401);

  try {
    const { rows } = await accounts().query(
      `SELECT n.id::text AS id, n.booking_id AS "bookingId", b.booking_number AS "reference", n.kind,
              n.created_at AS "createdAt", (MAX(n.id) OVER ())::text AS "throughId"
       FROM public.pms_notifications n
       JOIN public.bookings b ON b.id = n.booking_id
       LEFT JOIN public.pms_notification_reads r ON r.notification_id = n.id AND r.staff_id = $1
       WHERE r.notification_id IS NULL AND (n.kind <> 'UPI_PENDING'
          OR (b.status = 'CONFIRMED' AND b.payment_method = 'UPI' AND b.payment_status = 'PENDING'))
       ORDER BY n.created_at DESC, n.id DESC
       LIMIT 40`,
      [admin.id],
    );
    return json({ notifications: rows });
  } catch {
    return json({ error: "Notifications could not load." }, 503);
  }
}
