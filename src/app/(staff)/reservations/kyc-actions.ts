"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { saveGuestKyc, type IdType } from "@/lib/kyc";

import { validGuestId } from "@/lib/guest-id";

const allowed = new Set<IdType>(["AADHAAR", "PAN", "PASSPORT", "DRIVING_LICENCE", "VOTER_ID"]);

export async function updateGuestKycAction(
  bookingId: string,
  _prev: { error?: string; message?: string },
  formData: FormData,
): Promise<{ error?: string; message?: string }> {
  await requireAdmin();
  const idType = String(formData.get("idType") ?? "").trim() as IdType;
  const idNumber = String(formData.get("idNumber") ?? "").trim();

  if (!allowed.has(idType)) return { error: "Select a valid ID type." };
  if (idNumber.length < 4 || idNumber.length > 40) return { error: "Enter a valid ID number (4–40 characters)." };
  if (idType === "AADHAAR" && !validGuestId(idType, idNumber)) return { error: "Enter a valid 12-digit Aadhaar number." };
  if (idType === "PAN" && !/^[A-Z]{5}\d{4}[A-Z]$/.test(idNumber.toUpperCase())) return { error: "Enter a valid PAN (e.g. ABCDE1234F)." };

  try {
    await saveGuestKyc(bookingId, idType, idNumber.replace(/\s+/g, "").toUpperCase());
  } catch {
    return { error: "Could not securely save the guest ID. Check the PMS configuration." };
  }
  revalidatePath("/");
  revalidatePath("/guests");
  revalidatePath("/reservations");
  return { message: "Guest ID saved." };
}
