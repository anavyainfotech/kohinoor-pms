"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { createBanquetEvent, ensureBanquetBooking, updateBanquetStatus, type BanquetStatus } from "@/lib/banquet";

const allowed = new Set<BanquetStatus>(["ENQUIRY", "CONFIRMED", "COMPLETED", "CANCELLED"]);

export async function addBanquetEventAction(
  _prev: { error?: string; message?: string },
  formData: FormData,
): Promise<{ error?: string; message?: string }> {
  await requireAdmin();
  const eventName = String(formData.get("eventName") ?? "").trim();
  const hostName = String(formData.get("hostName") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim();
  const hallName = String(formData.get("hallName") ?? "").trim();
  const eventDate = String(formData.get("eventDate") ?? "").trim();
  const totalInr = Number(formData.get("total") ?? 0);
  const advanceInr = Number(formData.get("advance") ?? 0);

  if (!eventName || !hostName || !hallName || !/^\d{4}-\d{2}-\d{2}$/.test(eventDate)) {
    return { error: "Fill in event name, host name, hall, and event date." };
  }
  if (!phone || phone.replace(/\D/g, "").length < 7) {
    return { error: "Enter a valid phone number." };
  }
  if (!Number.isFinite(totalInr) || totalInr < 0 || !Number.isFinite(advanceInr) || advanceInr < 0 || advanceInr > totalInr || totalInr > 10_000_000) {
    return { error: "Enter valid total and advance amounts." };
  }

  await createBanquetEvent({
    eventName,
    hostName,
    phone,
    hallName,
    eventDate,
    totalPaise: Math.round(totalInr * 100),
    advancePaise: Math.round(advanceInr * 100),
  });
  revalidatePath("/banquet");
  return { message: "Event added." };
}

export async function setBanquetStatusAction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "").trim();
  const status = String(formData.get("status") ?? "").trim() as BanquetStatus;
  if (!id || !allowed.has(status)) return;
  await updateBanquetStatus(id, status);
  revalidatePath("/banquet");
}

export async function openBanquetBillAction(formData: FormData) {
  const admin = await requireAdmin();
  const id = String(formData.get("id") ?? "").trim();
  if (!id) return;
  const bookingId = await ensureBanquetBooking(id, admin.email);
  if (!bookingId) return;
  revalidatePath("/billing");
  redirect("/billing?bill=" + bookingId);
}
