import { NextResponse } from "next/server";
import { accounts } from "@/lib/accounts";

let ready: Promise<void> | null = null;
function ensureTable() {
  if (!ready) {
    ready = accounts()
      .query(
        `CREATE TABLE IF NOT EXISTS public.pms_payment_settings (
          id TEXT PRIMARY KEY DEFAULT 'default',
          upi_id TEXT,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )`,
      )
      .then(() => undefined);
  }
  return ready;
}

export async function GET() {
  await ensureTable();
  const { rows } = await accounts().query<{ upi_id: string | null }>(
    `SELECT upi_id FROM public.pms_payment_settings WHERE id = 'default' LIMIT 1`,
  );
  return NextResponse.json({ upiId: rows[0]?.upi_id ?? "" });
}
