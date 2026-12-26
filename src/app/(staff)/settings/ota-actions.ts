"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { saveOtaFeedUrl, syncBookingComIcal } from "@/lib/ota-sync";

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
