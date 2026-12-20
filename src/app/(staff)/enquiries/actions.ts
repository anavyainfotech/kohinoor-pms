"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { createEnquiry, updateEnquiryStatus, type EnquiryStatus } from "@/lib/enquiries";

const allowed = new Set<EnquiryStatus>(["NEW", "FOLLOW_UP", "CONVERTED", "CLOSED"]);

export async function addEnquiryAction(
  _prev: { error?: string; message?: string },
  formData: FormData,
): Promise<{ error?: string; message?: string }> {
  await requireAdmin();
  const guestName = String(formData.get("guestName") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const checkIn = String(formData.get("checkIn") ?? "").trim();
  const checkOut = String(formData.get("checkOut") ?? "").trim();
  const notes = String(formData.get("notes") ?? "").trim();

  if (!guestName || guestName.length > 120) return { error: "Enter a guest name." };
  if (!phone || phone.replace(/\D/g, "").length < 7) return { error: "Enter a valid phone number." };

  await createEnquiry({ guestName, phone, email, checkIn, checkOut, notes });
  revalidatePath("/enquiries");
  return { message: "Enquiry added." };
}

export async function setEnquiryStatusAction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "").trim();
  const status = String(formData.get("status") ?? "").trim() as EnquiryStatus;
  const source = formData.get("source") === "Website" ? "Website" : "PMS";
  if (!id || !allowed.has(status)) return;
  await updateEnquiryStatus(id, status, source);
  revalidatePath("/enquiries");
}
