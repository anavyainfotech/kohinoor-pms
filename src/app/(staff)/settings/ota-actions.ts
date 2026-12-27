"use server";

import { revalidatePath } from "next/cache";
import { accounts } from "@/lib/accounts";
import { requireAdmin } from "@/lib/auth";
import { saveOtaFeedUrl, syncBookingComIcal } from "@/lib/ota-sync";

export async function saveUpiIdAction(formData: FormData) {
  await requireAdmin();
  const upiId = String(formData.get("upiId") ?? "").trim() || null;
  await accounts().query(
    `CREATE TABLE IF NOT EXISTS public.pms_payment_settings (
      id TEXT PRIMARY KEY DEFAULT 'default',
      upi_id TEXT,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`,
  );
  await accounts().query(
    `INSERT INTO public.pms_payment_settings (id, upi_id, updated_at)
     VALUES ('default', $1, NOW())
     ON CONFLICT (id) DO UPDATE SET upi_id = EXCLUDED.upi_id, updated_at = NOW()`,
    [upiId],
  );
  revalidatePath("/settings");
}

export async function saveOtaFeedAction(formData: FormData) {
  await requireAdmin();
  const roomId = String(formData.get("roomId") ?? "").trim();
  const url = String(formData.get("icalUrl") ?? "").trim();
  if (!roomId) return;
  await saveOtaFeedUrl(roomId, url || null);
  revalidatePath("/settings");
}

export async function syncOtaNowAction(formData: FormData) {
  await requireAdmin();
  const roomId = String(formData.get("roomId") ?? "").trim() || undefined;
  await syncBookingComIcal(roomId);
  revalidatePath("/settings");
  revalidatePath("/reservations");
}
