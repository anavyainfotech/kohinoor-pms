import type { PoolClient } from "pg";

export async function lockUpiReference(client: PoolClient, reference: string) {
  const normalized = reference.trim().toUpperCase();
  await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", ["pms-upi:" + normalized]);
  const { rows: [result] } = await client.query<{ used: boolean }>(
    `SELECT EXISTS (SELECT 1 FROM public.pms_walk_in_details WHERE payment_mode = 'UPI' AND UPPER(TRIM(payment_reference)) = $1)
       OR EXISTS (SELECT 1 FROM public.pms_booking_payments WHERE mode = 'UPI' AND UPPER(TRIM(reference)) = $1) AS used`,
    [normalized],
  );
  return result.used;
}
