"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import type { IdType } from "@/lib/kyc";
import { validGuestId } from "@/lib/guest-id";
import { physicalRoomNumbers } from "@/lib/room-settings";
import { saveWalkIn } from "@/lib/walk-in";
import { validDay } from "../data";

function field(form: FormData, name: string) {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
}

export async function createWalkIn(_previous: { error?: string }, form: FormData): Promise<{ error?: string }> {
  const admin = await requireAdmin();
  const activeStay = field(form, "saveMode") === "stay";
  const requestId = field(form, "requestId");
  const category = field(form, "category");
  const guest = field(form, "guest");
  const phone = field(form, "phone");
  const email = field(form, "email");
  const guestAddress = field(form, "guestAddress");
  const invoiceNote = field(form, "invoiceNote");
  const checkIn = validDay(field(form, "checkIn"));
  const checkOut = validDay(field(form, "checkOut"));
  const checkInTime = field(form, "checkInTime");
  const checkOutTime = activeStay ? null : field(form, "checkOutTime");
  const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
  const assignedRooms = form.getAll("roomNumber").map(String);
  const inventory = physicalRoomNumbers(category);
  const stay = Number(field(form, "stay"));
  const adults = Number(field(form, "adults"));
  const children = Number(field(form, "children"));
  const idType = field(form, "idType") as IdType;
  const idNumber = field(form, "idNumber");

  if (!/^[0-9a-f]{32}$/.test(requestId) || !guest || guest.length > 120 ||
      !/^[+\d() .-]{7,24}$/.test(phone) || phone.replace(/\D/g, "").length < 7 ||
      (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) ||
      guestAddress.length > 500 || invoiceNote.length > 200) {
    return { error: "Enter valid guest details." };
  }
  if (idNumber && !validGuestId(idType, idNumber)) return { error: "Enter a valid guest ID number." };
  if (!checkIn || !checkOut || !timePattern.test(checkInTime) || checkOut < checkIn) {
    return { error: "Enter the check-in date and time, and a checkout date on or after check-in." };
  }
  if (!activeStay && (!checkOutTime || !timePattern.test(checkOutTime) || checkOut + "T" + checkOutTime <= checkIn + "T" + checkInTime)) {
    return { error: "Enter the actual checkout date and time after check-in." };
  }
  if (activeStay && (!guestAddress || !validGuestId(idType, idNumber) || form.get("idVerified") !== "on")) {
    return { error: "Enter the guest address, valid ID and confirm ID verification before check-in." };
  }
  if (activeStay && Date.parse(checkIn + "T" + checkInTime + "+05:30") > Date.now()) {
    return { error: "Enter the actual check-in date and time for an active stay." };
  }
  let invoiceAt: string | undefined;
  if (!activeStay) {
    const invoiceDate = field(form, "invoiceDate");
    const invoiceTime = field(form, "invoiceTime");
    if ((invoiceDate || invoiceTime) && (!validDay(invoiceDate) || !timePattern.test(invoiceTime))) {
      return { error: "Enter both invoice date and invoice time." };
    }
    const issued = new Date((invoiceDate || checkOut) + "T" + (invoiceTime || checkOutTime) + "+05:30");
    if (!Number.isFinite(issued.getTime()) || issued.getTime() > Date.now()) {
      return { error: "Enter an invoice date and time up to the current time. Stay dates can be in the future." };
    }
    invoiceAt = issued.toISOString();
  }
  if (!Number.isInteger(stay) || stay < 1 || stay > 3650) {
    return { error: "Enter the number of stay days." };
  }
  if (!assignedRooms.length || new Set(assignedRooms).size !== assignedRooms.length ||
      assignedRooms.some((room) => !inventory.includes(room)) ||
      !Number.isInteger(adults) || adults < 1 || adults > 100 ||
      !Number.isInteger(children) || children < 0 || children > 100) {
    return { error: "Select your room numbers and enter valid guest counts." };
  }

  const roomRate = Number(field(form, "roomRate"));
  const roomTotal = Number(field(form, "roomTotal"));
  const gstText = field(form, "gst");
  const gst = Number(gstText);
  if (!field(form, "roomRate") || !field(form, "roomTotal") || !field(form, "gst") ||
      !Number.isInteger(roomRate) || roomRate < 0 || roomRate > 100_000 ||
      !Number.isInteger(roomTotal) || roomTotal < 0 || roomTotal > 1_000_000 ||
      !/^\d{1,6}(?:\.\d{1,2})?$/.test(gstText) || gst < 0 || gst > 500_000) {
    return { error: "Enter the room rate and room total in whole rupees, and GST in rupees and paise. Enter 0 for zero GST." };
  }

  const amount = field(form, "amountReceived");
  const mode = field(form, "paymentMode");
  const reference = field(form, "paymentReference");
  let payment: Parameters<typeof saveWalkIn>[0]["payment"];
  if (!/^\d{1,9}(?:\.\d{1,2})?$/.test(amount) || Math.round(Number(amount) * 100) > (activeStay ? 150_000_000 : roomTotal * 100 + Math.round(gst * 100))) {
    return { error: activeStay ? "Enter a valid advance amount." : "Enter the actual amount received, from zero up to the invoice total." };
  }
  if (Number(amount) > 0) {
    if (mode !== "CASH" && mode !== "UPI" && mode !== "CARD") {
      return { error: "Select a payment mode for the amount received." };
    }
    if (mode !== "CASH" && !/^[A-Z0-9][A-Z0-9/-]{5,79}$/i.test(reference)) {
      return { error: "Enter a valid transaction reference for UPI or card." };
    }
    payment = { amountPaise: Math.round(Number(amount) * 100), mode, reference: mode === "CASH" ? null : reference.toUpperCase() };
  }

  const booking = await saveWalkIn({
    requestId, category, guest, phone, email, guestAddress, invoiceNote, activeStay,
    checkIn, checkOut, checkInTime, checkOutTime, assignedRooms, stay, adults, children,
    roomRate, roomTotal, gst, payment, issuedBy: admin.email, invoiceAt,
    kyc: idNumber ? { type: idType, number: idNumber } : undefined,
  }).catch((error: unknown) => {
    console.error("Walk-in could not be saved", error);
    return { error: "Walk-in could not be saved. Please try again." } as const;
  });
  if ("error" in booking) return { error: booking.error };
  revalidatePath("/reservations");
  revalidatePath("/billing");
  revalidatePath("/reports");
  revalidatePath("/housekeeping");
  revalidatePath("/");
  if (!booking.invoice) redirect("/?booking=" + encodeURIComponent("walkin_" + requestId) + "&saved=" + encodeURIComponent(booking.reference));
  redirect("/billing?bill=" + encodeURIComponent("walkin_" + requestId));
}
