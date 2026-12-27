import { NextResponse } from "next/server";
import { accounts } from "@/lib/accounts";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const phone = (searchParams.get("phone") ?? "").replace(/\D/g, "").slice(-10);
  if (phone.length < 10) {
    return NextResponse.json({ found: false });
  }

  const { rows } = await accounts().query<{
    guest_name: string | null;
    guest_email: string | null;
  }>(
    `SELECT guest_name, guest_email
     FROM public.bookings
     WHERE regexp_replace(COALESCE(guest_phone, ''), '\\D', '', 'g') LIKE '%' || $1
     ORDER BY created_at DESC
     LIMIT 1`,
    [phone],
  );

  if (!rows[0]) {
    return NextResponse.json({ found: false });
  }

  return NextResponse.json({
    found: true,
    guestName: rows[0].guest_name ?? "",
    email: rows[0].guest_email ?? "",
  });
}
